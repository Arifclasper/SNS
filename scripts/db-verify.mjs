#!/usr/bin/env node
/**
 * Verify a MongoDB database before using it for local development.
 *
 * Usage:
 *   node scripts/db-verify.mjs [--db <name>] [--against <dumpDir>]
 *
 *   --db <name>       database to check (default: MONGODB_DB or SNS_Collection)
 *   --against <dir>   compare against a db:backup directory (_meta.json +
 *                     <collection>.json). Relative paths resolve from the
 *                     project root.
 *
 * Read-only: this script only counts, reads and aggregates. It never writes,
 * updates, deletes or drops anything.
 *
 * Digest scheme (KEEP IN SYNC with scripts/backup-mongo.mjs and
 * scripts/clone-mongo.mjs):
 *   canonical string = EJSON.stringify(docs, { relaxed: false }, 2) where `docs`
 *   is sorted by EJSON.stringify(doc._id, { relaxed: false }) compared as plain
 *   strings (ascending). The backup file `<collection>.json` contains exactly
 *   that canonical string and _meta.json stores its sha256 hex digest.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { EJSON } from "bson";
import { PROJECT_ROOT, connectMongo, loadEnv } from "./_mongo.mjs";

loadEnv();

const EXPECTED_COLLECTIONS = [
  "categories",
  "products",
  "product_colors",
  "orders",
  "order_items",
  "stock_moves",
  "settings",
  "media",
  "reviews",
  "ledger_entries",
  "manual_receipts",
  "counters",
];

/**
 * Collections that a fully migrated database is allowed to have on top of the
 * core schema. Reported as a separate list instead of an unexpected extra.
 */
const EXPECTED_EXTRA_COLLECTIONS = ["product_variants", "tracking_attempts"];

const REQUIRED_SETTINGS = [
  "store_name",
  "currency",
  "store_phone",
  "store_address",
  "shipping_fee",
  "booking_amount",
  "__seeded",
];

const REQUIRED_UNIQUE_INDEXES = [
  { collection: "categories", key: { slug: 1 } },
  { collection: "products", key: { slug: 1 } },
  { collection: "products", key: { sku: 1 } },
  { collection: "product_colors", key: { product_id: 1, name: 1 } },
  { collection: "orders", key: { code: 1 } },
  { collection: "orders", key: { public_token: 1 }, partial: true },
  { collection: "media", key: { public_id: 1 } },
  { collection: "manual_receipts", key: { receipt_no: 1 } },
];

const UNIQUE_FIELDS = [
  { collection: "categories", label: "categories.slug", fields: ["slug"] },
  { collection: "products", label: "products.slug", fields: ["slug"] },
  { collection: "products", label: "products.sku", fields: ["sku"] },
  { collection: "product_colors", label: "product_colors.product_id+name", fields: ["product_id", "name"] },
  { collection: "orders", label: "orders.code", fields: ["code"] },
  { collection: "orders", label: "orders.public_token", fields: ["public_token"], partial: true },
  { collection: "media", label: "media.public_id", fields: ["public_id"] },
  { collection: "manual_receipts", label: "manual_receipts.receipt_no", fields: ["receipt_no"] },
];

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;
const ORDER_CODE_RE = /^SNS-(\d{2})(\d{2})(\d{2})-(\d{4})$/;
const RECEIPT_NO_RE = /^RCPT-(\d{2})(\d{2})(\d{2})-(\d{4})$/;
const EJSON_OPTIONS = { relaxed: false };

const failures = [];
const warnings = [];
const checks = [];
const counts = {};

let client;
let report;
let databaseName = process.env.MONGODB_DB?.trim() || "SNS_Collection";

function usage() {
  return [
    "Usage: node scripts/db-verify.mjs [--db <name>] [--against <dumpDir>]",
    "",
    "  --db <name>       database to check (default: MONGODB_DB or SNS_Collection)",
    "  --against <dir>   compare counts and digests with a db:backup dump",
    "",
    "Read-only. Exits 1 when any check fails; warnings alone do not fail.",
  ].join("\n");
}

function parseArgs(argv) {
  const options = {};

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "-h" || arg === "--help") {
      options.help = true;
      continue;
    }

    const equals = arg.indexOf("=");
    const flag = equals > 0 ? arg.slice(0, equals) : arg;
    const inline = equals > 0 ? arg.slice(equals + 1) : undefined;

    if (flag === "--db" || flag === "--against") {
      const value = inline ?? argv[index + 1];
      if (!value || value.startsWith("--")) {
        throw new Error(`${flag} requires a value.`);
      }
      if (inline === undefined) index += 1;
      options[flag.slice(2)] = value;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}\n\n${usage()}`);
  }

  return options;
}

function sha256(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/** Canonical dump string for one collection. See the digest scheme above. */
function canonicalDump(documents) {
  const sorted = [...documents].sort((left, right) => {
    const leftKey = EJSON.stringify(left?._id, EJSON_OPTIONS);
    const rightKey = EJSON.stringify(right?._id, EJSON_OPTIONS);
    if (leftKey < rightKey) return -1;
    if (leftKey > rightKey) return 1;
    return 0;
  });

  return EJSON.stringify(sorted, EJSON_OPTIONS, 2);
}

/** Creates a check row and records any problem messages as failures. */
function record(name, ok, details, problems = []) {
  checks.push({ name, ok, details });
  if (!ok) failures.push(...(problems.length > 0 ? problems : [`${name}: check failed`]));
}

async function idSet(database, collection) {
  const documents = await database
    .collection(collection)
    .find({}, { projection: { _id: 1 } })
    .toArray();

  return new Set(documents.map((document) => String(document._id)));
}

async function orphanRelation(database, collection, field, target, label, filter = {}) {
  const documents = await database
    .collection(collection)
    .find(filter, { projection: { _id: 1, [field]: 1 } })
    .toArray();

  const orphans = [];
  for (const document of documents) {
    const value = document[field];
    if (value == null) continue;
    if (!target.has(String(value))) {
      orphans.push({ id: String(document._id), value: String(value) });
    }
  }

  return {
    relation: `${collection}.${field} -> ${label}`,
    count: orphans.length,
    examples: orphans.slice(0, 5),
  };
}

async function readIndexes(database, collection) {
  try {
    return await database.collection(collection).indexes();
  } catch (error) {
    if (error?.code === 26 || /ns not found/i.test(String(error?.message ?? ""))) {
      return [];
    }
    throw error;
  }
}

function keySignature(key) {
  return Object.entries(key ?? {})
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([field, direction]) => `${field}:${direction}`)
    .join(",");
}

function findIndex(indexes, required) {
  return (
    indexes.find((index) => {
      if (keySignature(index.key) !== keySignature(required.key)) return false;
      if (required.name && index.name !== required.name) return false;
      if (index.unique !== true) return false;
      if (required.partial) {
        const filter = index.partialFilterExpression ?? {};
        if (filter?.public_token?.$type !== "string") return false;
      }
      return true;
    }) ?? null
  );
}

function displayValue(value) {
  if (value == null) return null;
  if (typeof value === "object") {
    const plain = {};
    for (const [key, entry] of Object.entries(value)) {
      plain[key] = entry == null ? null : String(entry);
    }
    return plain;
  }
  return String(value);
}

async function duplicateReport(database, spec) {
  const match = {};
  for (const field of spec.fields) {
    match[field] = spec.partial
      ? { $type: "string", $ne: "" }
      : { $nin: [null, ""] };
  }

  const groupId =
    spec.fields.length === 1
      ? `$${spec.fields[0]}`
      : Object.fromEntries(spec.fields.map((field) => [field, `$${field}`]));

  const [row] = await database
    .collection(spec.collection)
    .aggregate([
      { $match: match },
      { $group: { _id: groupId, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
      {
        $facet: {
          total: [{ $count: "value" }],
          examples: [
            { $sort: { count: -1 } },
            { $limit: 5 },
            { $project: { _id: 0, value: "$_id", count: 1 } },
          ],
        },
      },
    ])
    .toArray();

  const nullFilter =
    spec.fields.length === 1
      ? { [spec.fields[0]]: null }
      : { $or: spec.fields.map((field) => ({ [field]: null })) };

  const nulls = await database.collection(spec.collection).countDocuments(nullFilter);

  return {
    duplicateKeys: row?.total?.[0]?.value ?? 0,
    nulls,
    examples: (row?.examples ?? []).map((example) => ({
      value: displayValue(example.value),
      count: example.count,
    })),
  };
}

/* ------------------------------- hero rules ------------------------------ */

function heroUrlProblem(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (raw.startsWith("//")) return "protocol-relative URL is not allowed";
  if (raw.startsWith("/")) {
    return raw.length <= 300 ? null : "site-relative URL is longer than 300 characters";
  }

  try {
    const url = new URL(raw);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return raw.length <= 600 ? null : "absolute URL is longer than 600 characters";
    }
  } catch {
    /* not a URL */
  }

  return "must be an absolute http(s) URL or a /path";
}

function parseObjectSetting(settings, key) {
  const raw = String(settings.get(key) ?? "").trim();
  if (!raw) return {};
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("expected a JSON object");
  }
  return parsed;
}

function parseArraySetting(settings, key) {
  const raw = String(settings.get(key) ?? "").trim();
  if (!raw) return [];
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("expected a JSON array");
  return parsed;
}

/**
 * `(product_id, size, color_id)` duplicates for product_variants. Unlike
 * `duplicateReport`, null is a real value here: a product with colours but no
 * sizes stores `size: null`, and the unique index rejects a second such row.
 */
async function variantDuplicateReport(database, present) {
  if (!present) return { duplicateKeys: 0, nulls: 0, examples: [] };

  const [row] = await database
    .collection("product_variants")
    .aggregate([
      {
        $group: {
          _id: {
            product_id: "$product_id",
            size: "$size",
            color_id: "$color_id",
          },
          count: { $sum: 1 },
        },
      },
      { $match: { count: { $gt: 1 } } },
      {
        $facet: {
          total: [{ $count: "value" }],
          examples: [
            { $sort: { count: -1 } },
            { $limit: 5 },
            { $project: { _id: 0, value: "$_id", count: 1 } },
          ],
        },
      },
    ])
    .toArray();

  return {
    duplicateKeys: row?.total?.[0]?.value ?? 0,
    nulls: 0,
    examples: (row?.examples ?? []).map((example) => ({
      value: displayValue(example.value),
      count: example.count,
    })),
  };
}

/**
 * Order lines that name both a colour and a size but have no matching variant
 * row. Only reported as a warning: pre-migration history legitimately lacks
 * variant rows, and a warnings-only check must not fail the database.
 */
async function variantCoverage(database, existingCollections) {
  if (!existingCollections.has("product_variants")) {
    return { checked: 0, missing: 0, examples: [] };
  }

  const variants = await database
    .collection("product_variants")
    .find({}, { projection: { product_id: 1, size: 1, color_id: 1 } })
    .toArray();

  const keys = new Set(
    variants.map(
      (variant) =>
        `${String(variant.product_id)}::${variant.size ?? ""}::${
          variant.color_id ? String(variant.color_id) : ""
        }`,
    ),
  );

  const items = await database
    .collection("order_items")
    .find(
      { color_id: { $ne: null }, size: { $nin: [null, ""] } },
      { projection: { _id: 1, order_id: 1, product_id: 1, color_id: 1, size: 1 } },
    )
    .toArray();

  const missing = items.filter(
    (item) =>
      !keys.has(
        `${item.product_id ? String(item.product_id) : ""}::${item.size}::${
          item.color_id ? String(item.color_id) : ""
        }`,
      ),
  );

  return {
    checked: items.length,
    missing: missing.length,
    examples: missing.slice(0, 5).map((item) => ({
      id: String(item._id),
      order_id: item.order_id ? String(item.order_id) : null,
      product_id: item.product_id ? String(item.product_id) : null,
      color_id: item.color_id ? String(item.color_id) : null,
      size: item.size ?? null,
    })),
  };
}

/* --------------------------------- report -------------------------------- */

try {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    console.log(usage());
    process.exit(0);
  }

  databaseName = options.db ?? (process.env.MONGODB_DB?.trim() || "SNS_Collection");
  const againstDir = options.against
    ? path.resolve(PROJECT_ROOT, options.against)
    : null;

  const connection = await connectMongo();
  client = connection.client;
  const database = client.db(databaseName);

  /* 1. Collections and counts --------------------------------------------- */

  const collectionInfos = await database
    .listCollections({}, { nameOnly: true })
    .toArray();
  const existingCollections = new Set(
    collectionInfos
      .map((info) => info.name)
      .filter((name) => !name.startsWith("system.")),
  );

  for (const name of EXPECTED_COLLECTIONS) {
    counts[name] = await database.collection(name).countDocuments({});
  }
  for (const name of existingCollections) {
    if (!(name in counts)) {
      counts[name] = await database.collection(name).countDocuments({});
    }
  }

  const missingCollections = EXPECTED_COLLECTIONS.filter(
    (name) => !existingCollections.has(name),
  );
  const extraCollections = [...existingCollections]
    .filter((name) => !EXPECTED_COLLECTIONS.includes(name))
    .sort();
  const expectedExtraCollections = extraCollections.filter((name) =>
    EXPECTED_EXTRA_COLLECTIONS.includes(name),
  );
  const unexpectedExtraCollections = extraCollections.filter(
    (name) => !EXPECTED_EXTRA_COLLECTIONS.includes(name),
  );

  const collectionProblems = missingCollections.map(
    (name) => `collections: missing expected collection "${name}"`,
  );

  let backupComparison = null;

  if (againstDir) {
    const metaPath = path.join(againstDir, "_meta.json");

    if (!existsSync(metaPath)) {
      collectionProblems.push(
        `collections: cannot verify --against because ${metaPath} does not exist`,
      );
    } else {
      let meta = null;
      let metaError = null;
      try {
        meta = JSON.parse(readFileSync(metaPath, "utf8"));
      } catch (error) {
        metaError = error instanceof Error ? error.message : String(error);
      }

      if (metaError) {
        collectionProblems.push(
          `collections: cannot read ${metaPath}: ${metaError}`,
        );
      } else if (!Array.isArray(meta?.collections)) {
        collectionProblems.push(
          `collections: ${metaPath} is missing the "collections" array`,
        );
      } else {
        const manifest = new Map();
        for (const entry of meta.collections) {
          const name = String(entry?.name ?? "");
          if (!name) continue;
          manifest.set(name, {
            count: Number.isFinite(entry.count) ? entry.count : null,
            digest:
              typeof entry.digest === "string"
                ? entry.digest.trim().toLowerCase()
                : null,
          });
        }

        backupComparison = {
          dir: againstDir,
          sourceDb: meta.sourceDb ?? null,
          createdAt: meta.createdAt ?? null,
          collections: [],
        };

        const names = [
          ...EXPECTED_COLLECTIONS,
          ...[...manifest.keys()].filter(
            (name) => !EXPECTED_COLLECTIONS.includes(name),
          ),
        ];

        for (const name of names) {
          const entry = manifest.get(name);
          if (!entry) {
            warnings.push(
              `backup: _meta.json has no entry for "${name}"; compared nothing`,
            );
            backupComparison.collections.push({
              collection: name,
              status: "missing-from-manifest",
            });
            continue;
          }

          const actualCount = counts[name] ?? 0;
          const countMatch = entry.count == null ? null : actualCount === entry.count;
          const row = {
            collection: name,
            expected: entry.count,
            actual: actualCount,
            countMatch,
            digestMatch: null,
          };

          if (countMatch === false) {
            collectionProblems.push(
              `backup: ${name} has ${actualCount} document(s), backup has ${entry.count}`,
            );
          }

          if (!entry.digest) {
            row.digest = "unavailable";
          } else {
            const documents = await database.collection(name).find({}).toArray();
            const actualDigest = sha256(canonicalDump(documents));
            row.digestMatch = actualDigest === entry.digest;
            row.digest = row.digestMatch ? "match" : "mismatch";
            if (!row.digestMatch) {
              collectionProblems.push(
                `backup: ${name} digest differs from _meta.json (data is not an exact copy)`,
              );
            }
          }

          backupComparison.collections.push(row);
        }
      }
    }
  }

  record(
    "collections",
    missingCollections.length === 0 && collectionProblems.length === 0,
    {
      expected: EXPECTED_COLLECTIONS,
      missing: missingCollections,
      extra: unexpectedExtraCollections,
      expectedExtra: expectedExtraCollections,
      unexpectedExtra: unexpectedExtraCollections,
      counts,
      backup: backupComparison,
    },
    collectionProblems,
  );

  /* 2. Referential integrity ---------------------------------------------- */

  const ids = {
    categories: await idSet(database, "categories"),
    products: await idSet(database, "products"),
    product_colors: await idSet(database, "product_colors"),
    orders: await idSet(database, "orders"),
  };

  const relations = [];
  relations.push(
    await orphanRelation(database, "categories", "parent_id", ids.categories, "categories"),
  );
  relations.push(
    await orphanRelation(database, "products", "category_id", ids.categories, "categories"),
  );
  relations.push(
    await orphanRelation(database, "product_colors", "product_id", ids.products, "products"),
  );
  relations.push(
    await orphanRelation(database, "order_items", "order_id", ids.orders, "orders"),
  );
  relations.push(
    await orphanRelation(database, "order_items", "product_id", ids.products, "products"),
  );
  relations.push(
    await orphanRelation(database, "order_items", "color_id", ids.product_colors, "product_colors"),
  );
  relations.push(
    await orphanRelation(database, "stock_moves", "product_id", ids.products, "products"),
  );
  relations.push(
    await orphanRelation(database, "product_variants", "product_id", ids.products, "products"),
  );
  relations.push(
    await orphanRelation(
      database,
      "product_variants",
      "color_id",
      ids.product_colors,
      "product_colors",
    ),
  );
  relations.push(
    await orphanRelation(
      database,
      "stock_moves",
      "order_id",
      ids.orders,
      "orders",
      { order_id: { $ne: null } },
    ),
  );
  relations.push(
    await orphanRelation(
      database,
      "ledger_entries",
      "product_id",
      ids.products,
      "products",
      { product_id: { $ne: null } },
    ),
  );
  relations.push(
    await orphanRelation(
      database,
      "ledger_entries",
      "color_id",
      ids.product_colors,
      "product_colors",
      { color_id: { $ne: null } },
    ),
  );

  const receiptDocuments = await database
    .collection("manual_receipts")
    .find({}, { projection: { _id: 1, receipt_no: 1, items: 1 } })
    .toArray();

  const receiptItemOrphans = {
    product_id: [],
    color_id: [],
  };
  for (const receipt of receiptDocuments) {
    const items = Array.isArray(receipt.items) ? receipt.items : [];
    items.forEach((item, itemIndex) => {
      for (const field of ["product_id", "color_id"]) {
        const value = item?.[field];
        if (value == null) continue;
        const target = field === "product_id" ? ids.products : ids.product_colors;
        if (!target.has(String(value))) {
          receiptItemOrphans[field].push({
            receipt_no: receipt.receipt_no ?? String(receipt._id),
            itemIndex,
            value: String(value),
          });
        }
      }
    });
  }

  for (const field of ["product_id", "color_id"]) {
    relations.push({
      relation: `manual_receipts.items[].${field} -> ${
        field === "product_id" ? "products" : "product_colors"
      }`,
      count: receiptItemOrphans[field].length,
      examples: receiptItemOrphans[field].slice(0, 5),
    });
  }

  const orderDocuments = await database
    .collection("orders")
    .find({}, { projection: { _id: 1, code: 1 } })
    .toArray();
  const itemOrderDocuments = await database
    .collection("order_items")
    .find({}, { projection: { order_id: 1 } })
    .toArray();
  const itemOrderIds = new Set(
    itemOrderDocuments.map((item) => String(item.order_id)),
  );
  const ordersWithoutItems = orderDocuments.filter(
    (order) => !itemOrderIds.has(String(order._id)),
  );

  const relationProblems = relations
    .filter((relation) => relation.count > 0)
    .map(
      (relation) =>
        `referential_integrity: ${relation.relation} has ${relation.count} orphan(s)`,
    );

  if (ordersWithoutItems.length > 0) {
    relationProblems.push(
      `referential_integrity: ${ordersWithoutItems.length} order(s) have no order_items rows`,
    );
  }

  record("referential_integrity", relationProblems.length === 0, {
    relations,
    ordersWithoutItems: {
      count: ordersWithoutItems.length,
      examples: ordersWithoutItems.slice(0, 5).map((order) => ({
        id: String(order._id),
        code: order.code ?? null,
      })),
    },
  }, relationProblems);

  /* 3. Settings and hero configuration ------------------------------------ */

  const settingDocuments = await database.collection("settings").find({}).toArray();
  const settings = new Map(
    settingDocuments.map((document) => [
      String(document._id),
      document.value == null ? "" : String(document.value),
    ]),
  );

  const heroProblems = [];
  const heroDuplicateWarnings = [];
  const heroProductRefs = [];
  const heroParsed = {};
  const heroSkipped = [];

  function collectHeroProductId(setting, pathLabel, raw) {
    const id = String(raw ?? "").trim();
    if (!id) return;
    heroProductRefs.push({ setting, path: `${pathLabel}.productId`, id });

    if (!OBJECT_ID_RE.test(id)) {
      heroProblems.push({
        setting,
        path: `${pathLabel}.productId`,
        value: id,
        problem: "not a 24-hex id",
      });
    } else if (!ids.products.has(id)) {
      heroProblems.push({
        setting,
        path: `${pathLabel}.productId`,
        value: id,
        problem: "product does not exist",
      });
    }
  }

  function collectHeroUrls(setting, pathLabel, object) {
    for (const field of ["image", "href"]) {
      const raw = object?.[field];
      if (raw == null || String(raw).trim() === "") continue;
      const problem = heroUrlProblem(raw);
      if (problem) {
        heroProblems.push({
          setting,
          path: `${pathLabel}.${field}`,
          value: String(raw),
          problem,
        });
      }
    }
  }

  for (const key of ["hero_offer", "hero_upcoming", "hero_carousel"]) {
    if (!settings.has(key) || String(settings.get(key)).trim() === "") {
      heroSkipped.push(key);
    }
  }

  if (settings.has("hero_offer") && String(settings.get("hero_offer")).trim() !== "") {
    try {
      const offer = parseObjectSetting(settings, "hero_offer");
      heroParsed.hero_offer = "ok";
      collectHeroProductId("hero_offer", "offer", offer.productId);
      collectHeroUrls("hero_offer", "offer", offer);
    } catch (error) {
      heroParsed.hero_offer = "invalid";
      heroProblems.push({
        setting: "hero_offer",
        problem: `invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }

  if (
    settings.has("hero_upcoming") &&
    String(settings.get("hero_upcoming")).trim() !== ""
  ) {
    try {
      const upcoming = parseObjectSetting(settings, "hero_upcoming");
      heroParsed.hero_upcoming = "ok";
      collectHeroProductId("hero_upcoming", "upcoming", upcoming.productId);
      collectHeroUrls("hero_upcoming", "upcoming", upcoming);
    } catch (error) {
      heroParsed.hero_upcoming = "invalid";
      heroProblems.push({
        setting: "hero_upcoming",
        problem: `invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }

  if (
    settings.has("hero_carousel") &&
    String(settings.get("hero_carousel")).trim() !== ""
  ) {
    try {
      const carousel = parseArraySetting(settings, "hero_carousel");
      heroParsed.hero_carousel = "ok";
      carousel.forEach((slide, index) => {
        if (!slide || typeof slide !== "object" || Array.isArray(slide)) {
          heroProblems.push({
            setting: "hero_carousel",
            path: `carousel[${index}]`,
            problem: "expected a JSON object",
          });
          return;
        }
        collectHeroProductId(
          "hero_carousel",
          `carousel[${index}]`,
          slide.productId,
        );
        collectHeroUrls("hero_carousel", `carousel[${index}]`, slide);
      });
    } catch (error) {
      heroParsed.hero_carousel = "invalid";
      heroProblems.push({
        setting: "hero_carousel",
        problem: `invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }

  const heroRefsById = new Map();
  for (const reference of heroProductRefs) {
    const key = reference.id.toLowerCase();
    const group = heroRefsById.get(key) ?? [];
    group.push(reference);
    heroRefsById.set(key, group);
  }

  const heroDuplicateDetails = [];
  for (const [id, group] of heroRefsById) {
    if (group.length < 2) continue;
    const locations = group
      .map((reference) => `${reference.setting} ${reference.path}`)
      .slice(0, 5);
    heroDuplicateDetails.push({ productId: id, count: group.length, locations });
    heroDuplicateWarnings.push(
      `hero: productId ${id} appears ${group.length} times (${locations.join(
        ", ",
      )}); the app only de-duplicates carousel slides`,
    );
  }
  warnings.push(...heroDuplicateWarnings);

  record(
    "hero_settings",
    heroProblems.length === 0,
    {
      parsed: heroParsed,
      skipped: heroSkipped,
      productIds: heroProductRefs.length,
      duplicateProductIds: heroDuplicateDetails.length,
      duplicates: heroDuplicateDetails,
      problemCount: heroProblems.length,
      problems: heroProblems.slice(0, 5),
    },
    heroProblems
      .slice(0, 5)
      .map(
        (problem) =>
          `hero_settings: ${problem.setting}${
            problem.path ? ` ${problem.path}` : ""
          } ${problem.problem}${problem.value ? ` (${problem.value})` : ""}`,
      ),
  );

  /* 4. Counters ------------------------------------------------------------ */

  const counterDocuments = await database
    .collection("counters")
    .find({}, { projection: { _id: 1, last_value: 1 } })
    .toArray();
  const counters = new Map(
    counterDocuments.map((document) => [
      String(document._id),
      Number(document.last_value),
    ]),
  );

  function counterReport(rows, field, pattern, prefix) {
    const missing = [];
    const undersized = [];
    const nonStandard = [];
    let checked = 0;

    for (const row of rows) {
      const code = String(row[field] ?? "");
      const match = pattern.exec(code);
      if (!match) {
        nonStandard.push(code);
        continue;
      }

      checked += 1;
      const [, year, month, day, sequence] = match;
      const counterId = `${prefix}:20${year}-${month}-${day}`;
      const lastValue = counters.get(counterId);

      if (lastValue == null || Number.isNaN(lastValue)) {
        missing.push({ code, counter: counterId });
      } else if (!(lastValue >= Number(sequence))) {
        undersized.push({
          code,
          counter: counterId,
          last_value: lastValue,
          required: Number(sequence),
        });
      }
    }

    return {
      checked,
      missingCount: missing.length,
      missing: missing.slice(0, 5),
      undersizedCount: undersized.length,
      undersized: undersized.slice(0, 5),
      nonStandardCount: nonStandard.length,
      nonStandard: nonStandard.slice(0, 5),
    };
  }

  const orderCounters = counterReport(
    orderDocuments,
    "code",
    ORDER_CODE_RE,
    "order-day",
  );
  const receiptDocumentsForCounters = await database
    .collection("manual_receipts")
    .find({}, { projection: { _id: 1, receipt_no: 1 } })
    .toArray();
  const receiptCounters = counterReport(
    receiptDocumentsForCounters,
    "receipt_no",
    RECEIPT_NO_RE,
    "receipt-day",
  );

  const counterProblems = [];
  for (const entry of orderCounters.missing) {
    counterProblems.push(
      `counters: missing ${entry.counter} for order ${entry.code}`,
    );
  }
  for (const entry of orderCounters.undersized) {
    counterProblems.push(
      `counters: ${entry.counter} last_value ${entry.last_value} < ${entry.required} required by order ${entry.code}`,
    );
  }
  for (const entry of receiptCounters.missing) {
    counterProblems.push(
      `counters: missing ${entry.counter} for receipt ${entry.code}`,
    );
  }
  for (const entry of receiptCounters.undersized) {
    counterProblems.push(
      `counters: ${entry.counter} last_value ${entry.last_value} < ${entry.required} required by receipt ${entry.code}`,
    );
  }

  if (orderCounters.nonStandardCount > 0) {
    warnings.push(
      `counters: ${orderCounters.nonStandardCount} order code(s) do not match SNS-YYMMDD-NNNN and were skipped`,
    );
  }
  if (receiptCounters.nonStandardCount > 0) {
    warnings.push(
      `counters: ${receiptCounters.nonStandardCount} receipt number(s) do not match RCPT-YYMMDD-NNNN and were skipped`,
    );
  }

  record("counters", counterProblems.length === 0, {
    orders: orderCounters,
    manualReceipts: receiptCounters,
    counterDocuments: counters.size,
  }, counterProblems);

  /* 5. Unique constraints -------------------------------------------------- */

  const indexesByCollection = {};
  const indexNames = {};
  const indexCollections = [
    ...EXPECTED_COLLECTIONS,
    ...EXPECTED_EXTRA_COLLECTIONS.filter((name) => existingCollections.has(name)),
  ];
  for (const name of indexCollections) {
    const indexes = await readIndexes(database, name);
    indexesByCollection[name] = indexes;
    indexNames[name] = indexes.map((index) => index.name);
  }

  const requiredIndexes = [
    ...REQUIRED_UNIQUE_INDEXES,
    ...(existingCollections.has("product_variants")
      ? [
          {
            collection: "product_variants",
            key: { product_id: 1, size: 1, color_id: 1 },
            name: "product_id_1_size_1_color_id_1",
          },
        ]
      : []),
  ];

  const requiredIndexResults = [];
  const indexProblems = [];
  for (const required of requiredIndexes) {
    const found = findIndex(indexesByCollection[required.collection] ?? [], required);
    requiredIndexResults.push({
      collection: required.collection,
      key: keySignature(required.key),
      name: found?.name ?? null,
      present: Boolean(found),
      partial: Boolean(required.partial),
    });
    if (!found) {
      indexProblems.push(
        `unique_constraints: missing unique index on ${required.collection} {${keySignature(
          required.key,
        )}}${required.partial ? " (partial)" : ""}`,
      );
    }
  }

  const duplicates = {};
  const duplicateProblems = [];
  for (const spec of UNIQUE_FIELDS) {
    const result = await duplicateReport(database, spec);
    duplicates[spec.label] = result;
    if (result.duplicateKeys > 0) {
      duplicateProblems.push(
        `unique_constraints: ${spec.label} has ${result.duplicateKeys} duplicated value(s)`,
      );
    }
  }

  const variantDuplicates = await variantDuplicateReport(
    database,
    existingCollections.has("product_variants"),
  );
  duplicates["product_variants.product_id+size+color_id"] = variantDuplicates;
  if (variantDuplicates.duplicateKeys > 0) {
    duplicateProblems.push(
      `unique_constraints: product_variants.product_id+size+color_id has ${variantDuplicates.duplicateKeys} duplicated value(s)`,
    );
  }

  const uniqueProblems = [...indexProblems, ...duplicateProblems];
  record("unique_constraints", uniqueProblems.length === 0, {
    indexNames,
    required: requiredIndexResults,
    duplicates,
  }, uniqueProblems);

  /* 5b. Variant coverage (warnings only) ----------------------------------- */

  const coverage = await variantCoverage(database, existingCollections);
  if (coverage.missing > 0) {
    warnings.push(
      `product_variants: ${coverage.missing} order_item(s) with both a colour and a size have no matching variant`,
    );
  }
  checks.push({
    name: "variant_coverage",
    ok: true,
    details: coverage,
  });

  /* 6. Settings sanity (warnings only) ------------------------------------ */

  const missingSettings = REQUIRED_SETTINGS.filter(
    (key) => !settings.has(key) || String(settings.get(key)).trim() === "",
  );
  for (const key of missingSettings) {
    warnings.push(`settings: missing required key "${key}"`);
  }
  checks.push({
    name: "settings_sanity",
    ok: true,
    details: {
      required: REQUIRED_SETTINGS,
      present: REQUIRED_SETTINGS.filter((key) => !missingSettings.includes(key)),
      missing: missingSettings,
    },
  });

  report = {
    db: databaseName,
    ok: failures.length === 0,
    failures,
    warnings,
    checks,
    counts,
  };
} catch (error) {
  report = {
    db: databaseName,
    ok: false,
    failures: [
      ...failures,
      error instanceof Error ? error.message : String(error),
    ],
    warnings,
    checks,
    counts,
  };
} finally {
  await client?.close();
}

console.log(JSON.stringify(report, null, 2));
process.exitCode = report.ok ? 0 : 1;
