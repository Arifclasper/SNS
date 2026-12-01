#!/usr/bin/env node
/**
 * Creates one `product_variants` row per colour × size pair for every product
 * that does not have variants yet.
 *
 * Usage:
 *   node scripts/migrate-variants.mjs                       (dry run)
 *   node scripts/migrate-variants.mjs --apply               (write)
 *   node scripts/migrate-variants.mjs --db SNS_Collection --apply
 *   node scripts/migrate-variants.mjs --product aurora-chronograph --apply
 *
 * Rules:
 *   colours + sizes  one row per (colour, size); the colour's stock sits on the
 *                    first size row, the rest start at 0
 *   colours only     one row per colour, size: null
 *   sizes only       one row per size, color_id: null; product stock on the
 *                    first size row
 *   neither          one row, color_id: null, size: null, product stock
 *
 * The script is idempotent: products that already have variant rows are
 * skipped. It aborts before writing when any product's total stock would
 * change, because a migration must not alter inventory.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PROJECT_ROOT, connectMongo, loadEnv, oid } from "./_mongo.mjs";

loadEnv();

const MAX_SIZES = 30;
const MAX_SIZE_LENGTH = 20;

function usage() {
  return [
    "Usage: node scripts/migrate-variants.mjs [--db <name>] [--apply] [--product <slug>]",
    "",
    "  --db <name>        database to migrate (default: MONGODB_DB or SNS_Collection)",
    "  --apply            write the variant rows and derived stock totals",
    "  --product <slug>   migrate only the product with this slug",
    "",
    "Dry run by default: nothing is written.",
  ].join("\n");
}

function parseArgs(argv) {
  const options = { apply: false, db: null, product: null };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "-h" || arg === "--help") {
      options.help = true;
      continue;
    }
    if (arg === "--apply") {
      options.apply = true;
      continue;
    }

    const equals = arg.indexOf("=");
    const flag = equals > 0 ? arg.slice(0, equals) : arg;
    const inline = equals > 0 ? arg.slice(equals + 1) : undefined;

    if (flag === "--db" || flag === "--product") {
      const value = inline ?? argv[index + 1];
      if (!value || value.startsWith("--")) {
        throw new Error(`${flag} requires a value.\n\n${usage()}`);
      }
      if (inline === undefined) index += 1;
      options[flag.slice(2)] = value;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}\n\n${usage()}`);
  }

  return options;
}

/** Same fallback rules as lib/utils.ts normalizeSizes. */
function parseSizes(value) {
  let source = value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      source = JSON.parse(trimmed);
    } catch {
      source = trimmed.split(",");
    }
  }

  if (!Array.isArray(source)) return [];

  const seen = new Set();
  for (const item of source) {
    const size = String(item ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_SIZE_LENGTH);
    if (size) seen.add(size);
    if (seen.size >= MAX_SIZES) break;
  }
  return [...seen];
}

function stockOf(value) {
  return Math.max(0, Math.trunc(Number(value) || 0));
}

function reportPath(timestamp) {
  const stamp = timestamp.replace(/[:.]/g, "-");
  return path.join(PROJECT_ROOT, "data", `migration-variants-${stamp}.json`);
}

const options = parseArgs(process.argv.slice(2));
if (options.help) {
  console.log(usage());
  process.exit(0);
}

const dbName =
  options.db?.trim() ||
  process.env.MONGODB_DB?.trim() ||
  "SNS_Collection";

const connection = await connectMongo();
const db = connection.client.db(dbName);
const generatedAt = new Date().toISOString();

try {
  const filter = options.product ? { slug: options.product } : {};
  const products = await db
    .collection("products")
    .find(filter, {
      projection: { name: 1, slug: 1, stock: 1, sizes: 1, created_at: 1 },
    })
    .sort({ created_at: 1, _id: 1 })
    .toArray();

  if (options.product && products.length === 0) {
    throw new Error(`No product found with slug "${options.product}".`);
  }

  const productIds = products.map((product) => product._id);

  const colorRows =
    productIds.length > 0
      ? await db
          .collection("product_colors")
          .find({ product_id: { $in: productIds } })
          .sort({ position: 1, _id: 1 })
          .toArray()
      : [];
  const colorsByProduct = new Map();
  for (const color of colorRows) {
    const key = String(color.product_id);
    const list = colorsByProduct.get(key) ?? [];
    list.push(color);
    colorsByProduct.set(key, list);
  }

  const migratedIds =
    productIds.length > 0
      ? new Set(
          (
            await db
              .collection("product_variants")
              .distinct("product_id", { product_id: { $in: productIds } })
          ).map(String),
        )
      : new Set();

  const inserts = [];
  const colorTotals = new Map();
  const productUpdates = [];
  const details = [];
  const mismatches = [];
  const stockWarnings = [];
  let alreadyMigrated = 0;
  let beforeTotal = 0;
  let afterTotal = 0;
  let plannedVariants = 0;

  for (const product of products) {
    const productId = String(product._id);
    const sizes = parseSizes(product.sizes);
    const colors = colorsByProduct.get(productId) ?? [];
    // With colours present the colour rows are the source of truth: the
    // product-level total can be stale (e.g. a cancelled order restored the
    // aggregate but not a colour). Use the colour sum and report the drift.
    const colourTotal = colors.reduce((sum, color) => sum + stockOf(color.stock), 0);
    const before = colors.length > 0 ? colourTotal : stockOf(product.stock);
    if (colors.length > 0 && stockOf(product.stock) !== colourTotal) {
      stockWarnings.push({
        id: productId,
        slug: product.slug,
        name: product.name,
        productStock: stockOf(product.stock),
        colourTotal,
        difference: colourTotal - stockOf(product.stock),
      });
    }

    if (migratedIds.has(productId)) {
      alreadyMigrated += 1;
      details.push({
        id: productId,
        slug: product.slug,
        name: product.name,
        status: "already_migrated",
        before,
        after: null,
        variants: 0,
      });
      continue;
    }

    const rows = [];

    if (colors.length > 0 && sizes.length > 0) {
      colors.forEach((color) => {
        const colorStock = stockOf(color.stock);
        sizes.forEach((size, sizeIndex) => {
          rows.push({
            product_id: product._id,
            color_id: color._id,
            color_name: color.name,
            size,
            stock: sizeIndex === 0 ? colorStock : 0,
            position: sizeIndex,
          });
        });
      });
    } else if (colors.length > 0) {
      colors.forEach((color, colorIndex) => {
        rows.push({
          product_id: product._id,
          color_id: color._id,
          color_name: color.name,
          size: null,
          stock: stockOf(color.stock),
          position: colorIndex,
        });
      });
    } else if (sizes.length > 0) {
      sizes.forEach((size, sizeIndex) => {
        rows.push({
          product_id: product._id,
          color_id: null,
          color_name: null,
          size,
          stock: sizeIndex === 0 ? before : 0,
          position: sizeIndex,
        });
      });
    } else {
      rows.push({
        product_id: product._id,
        color_id: null,
        color_name: null,
        size: null,
        stock: before,
        position: 0,
      });
    }

    const after = rows.reduce((sum, row) => sum + row.stock, 0);

    for (const row of rows) {
      inserts.push({ ...row, created_at: generatedAt });
    }

    const totals = new Map();
    for (const row of rows) {
      const key = row.color_id == null ? null : String(row.color_id);
      if (key === null) continue;
      totals.set(key, (totals.get(key) ?? 0) + row.stock);
    }
    for (const [colorId, stock] of totals) {
      colorTotals.set(colorId, stock);
    }

    productUpdates.push({ _id: product._id, stock: after });

    beforeTotal += before;
    afterTotal += after;
    plannedVariants += rows.length;

    if (after !== before) {
      mismatches.push({
        id: productId,
        slug: product.slug,
        name: product.name,
        before,
        after,
        difference: after - before,
      });
    }

    details.push({
      id: productId,
      slug: product.slug,
      name: product.name,
      status: "planned",
      colors: colors.length,
      sizes: sizes.length,
      before,
      after,
      variants: rows.length,
      sample: rows.slice(0, 5).map((row) => ({
        color_name: row.color_name,
        size: row.size,
        stock: row.stock,
        position: row.position,
      })),
    });
  }

  const ok = mismatches.length === 0;
  let inserted = 0;
  let colorsUpdated = 0;
  let productsUpdated = 0;

  if (options.apply && ok) {
    if (inserts.length > 0) {
      const result = await db.collection("product_variants").insertMany(inserts, {
        ordered: false,
      });
      inserted = result.insertedCount;
    }

    if (colorTotals.size > 0) {
      const result = await db.collection("product_colors").bulkWrite(
        [...colorTotals].map(([colorId, stock]) => ({
          updateOne: {
            filter: { _id: oid(colorId) },
            update: { $set: { stock } },
          },
        })),
        { ordered: false },
      );
      colorsUpdated = result.modifiedCount;
    }

    if (productUpdates.length > 0) {
      const result = await db.collection("products").bulkWrite(
        productUpdates.map((product) => ({
          updateOne: {
            filter: { _id: product._id },
            update: {
              $set: { stock: product.stock, updated_at: generatedAt },
            },
          },
        })),
        { ordered: false },
      );
      productsUpdated = result.modifiedCount;
    }

    // The app also builds this index on first boot, but creating it here means
    // the guarantee exists the moment the migration finishes on production.
    await db.collection("product_variants").createIndex(
      { product_id: 1, size: 1, color_id: 1 },
      { unique: true, name: "product_id_1_size_1_color_id_1" },
    );
  }

  const report = {
    ok,
    apply: options.apply,
    db: dbName,
    product: options.product,
    generated_at: generatedAt,
    products: products.length,
    alreadyMigrated,
    migrated: products.length - alreadyMigrated,
    plannedVariants,
    insertableVariants: inserts.length,
    totals: { before: beforeTotal, after: afterTotal, difference: afterTotal - beforeTotal },
    mismatches,
    stockWarnings,
    inserted,
    colorsUpdated,
    productsUpdated,
    details,
  };

  if (options.apply) {
    const file = reportPath(generatedAt);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    report.reportFile = file;
  }

  console.log(
    JSON.stringify(
      {
        ok: report.ok,
        apply: report.apply,
        db: report.db,
        product: report.product,
        products: report.products,
        alreadyMigrated: report.alreadyMigrated,
        migrated: report.migrated,
        plannedVariants: report.plannedVariants,
        totals: report.totals,
        mismatches: report.mismatches.slice(0, 10),
        stockWarnings: report.stockWarnings.slice(0, 10),
        inserted: report.inserted,
        colorsUpdated: report.colorsUpdated,
        productsUpdated: report.productsUpdated,
        reportFile: report.reportFile ?? null,
        sample: report.details
          .filter((entry) => entry.status === "planned")
          .slice(0, 5),
      },
      null,
      2,
    ),
  );

  if (!ok) {
    console.error(
      `Aborted: ${mismatches.length} product(s) would change total stock. No database changes were made.`,
    );
    process.exitCode = 1;
  }
} finally {
  await connection.client.close();
}
