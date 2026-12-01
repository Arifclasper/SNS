#!/usr/bin/env node
/**
 * Create the indexes declared in lib/models.ts and report collection sizes.
 *
 * Usage:
 *   node scripts/db-optimize.mjs [--db <name>]
 *
 * The script is idempotent: an index whose key pattern and options already
 * exist is left untouched. It only creates indexes and never deletes, updates
 * or drops documents, collections or indexes.
 *
 * Keep INDEX_SPECS in sync with the schemas in lib/models.ts.
 */
import { connectMongo, loadEnv } from "./_mongo.mjs";

loadEnv();

const INDEX_SPECS = [
  // categories
  { collection: "categories", key: { slug: 1 }, options: { unique: true } },
  { collection: "categories", key: { parent_id: 1 } },

  // products
  { collection: "products", key: { slug: 1 }, options: { unique: true } },
  { collection: "products", key: { sku: 1 }, options: { unique: true } },
  { collection: "products", key: { category_id: 1 } },
  { collection: "products", key: { position: 1 } },
  { collection: "products", key: { status: 1, created_at: -1 } },
  { collection: "products", key: { status: 1, category_id: 1, position: 1 } },

  // product_colors
  { collection: "product_colors", key: { product_id: 1 } },
  {
    collection: "product_colors",
    key: { product_id: 1, name: 1 },
    options: { unique: true },
  },
  { collection: "product_colors", key: { product_id: 1, position: 1 } },

  // product_variants
  { collection: "product_variants", key: { product_id: 1 } },
  { collection: "product_variants", key: { color_id: 1 } },
  {
    collection: "product_variants",
    key: { product_id: 1, size: 1, color_id: 1 },
    options: { unique: true },
  },
  { collection: "product_variants", key: { product_id: 1, position: 1 } },

  // stock_moves
  { collection: "stock_moves", key: { product_id: 1 } },
  { collection: "stock_moves", key: { created_at: 1 } },
  { collection: "stock_moves", key: { product_id: 1, created_at: -1 } },

  // orders
  { collection: "orders", key: { code: 1 }, options: { unique: true } },
  { collection: "orders", key: { created_at: 1 } },
  { collection: "orders", key: { status: 1, created_at: -1 } },
  {
    collection: "orders",
    key: { public_token: 1 },
    options: {
      unique: true,
      partialFilterExpression: { public_token: { $type: "string" } },
    },
  },

  // order_items
  { collection: "order_items", key: { order_id: 1 } },

  // ledger_entries
  { collection: "ledger_entries", key: { receipt_id: 1 } },
  { collection: "ledger_entries", key: { entry_date: 1 } },
  { collection: "ledger_entries", key: { kind: 1, created_at: -1 } },
  { collection: "ledger_entries", key: { entry_date: -1, created_at: -1 } },

  // manual_receipts
  {
    collection: "manual_receipts",
    key: { receipt_no: 1 },
    options: { unique: true },
  },
  { collection: "manual_receipts", key: { tracking_no: 1 } },
  { collection: "manual_receipts", key: { entry_date: 1 } },
  { collection: "manual_receipts", key: { created_at: 1 } },

  // media
  { collection: "media", key: { public_id: 1 }, options: { unique: true } },

  // reviews
  { collection: "reviews", key: { is_active: 1 } },
  { collection: "reviews", key: { position: 1 } },
  { collection: "reviews", key: { is_active: 1, position: 1 } },

  // tracking_attempts (safe order lookup rate limiting)
  { collection: "tracking_attempts", key: { ip_hash: 1 } },
  {
    collection: "tracking_attempts",
    key: { created_at: 1 },
    options: { expireAfterSeconds: 900 },
  },
];

function usage() {
  return [
    "Usage: node scripts/db-optimize.mjs [--db <name>]",
    "",
    "  --db <name>  database to optimize (default: MONGODB_DB or SNS_Collection)",
    "",
    "Idempotently creates the indexes declared in lib/models.ts. Reports",
    "document counts, data sizes and index names for every collection.",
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

    if (flag === "--db") {
      const value = inline ?? argv[index + 1];
      if (!value || value.startsWith("--")) {
        throw new Error(`${flag} requires a value.`);
      }
      if (inline === undefined) index += 1;
      options.db = value;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}\n\n${usage()}`);
  }

  return options;
}

function keySignature(key) {
  return Object.entries(key ?? {})
    .map(([field, direction]) => `${field}:${direction}`)
    .join(",");
}

/** Same options we asked for, so a non-unique or non-partial index is not accepted. */
function matchesOptions(index, spec) {
  if (spec.options?.unique && index.unique !== true) return false;
  if (spec.options?.partialFilterExpression) {
    const filter = index.partialFilterExpression ?? {};
    if (filter?.public_token?.$type !== "string") return false;
  }
  return true;
}

function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;

  const units = ["KB", "MB", "GB", "TB"];
  let size = value / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[unit]}`;
}

async function readIndexes(collection) {
  try {
    return await collection.indexes();
  } catch (error) {
    if (
      error?.code === 26 ||
      /ns not found/i.test(String(error?.message ?? ""))
    ) {
      return [];
    }
    throw error;
  }
}

async function collectionStats(database, name) {
  try {
    const [row] = await database
      .collection(name)
      .aggregate([
        { $collStats: { storageStats: {} } },
        {
          $project: {
            _id: 0,
            count: "$storageStats.count",
            size: "$storageStats.size",
          },
        },
      ])
      .toArray();

    return {
      count: Number(row?.count) || 0,
      size: Number(row?.size) || 0,
    };
  } catch {
    const count = await database
      .collection(name)
      .estimatedDocumentCount()
      .catch(() => 0);
    return { count, size: 0 };
  }
}

async function ensureIndexes(database) {
  const created = [];
  const existing = [];
  const failures = [];

  const byCollection = new Map();
  for (const spec of INDEX_SPECS) {
    if (!byCollection.has(spec.collection)) {
      byCollection.set(spec.collection, []);
    }
    byCollection.get(spec.collection).push(spec);
  }

  for (const [name, specs] of byCollection) {
    const collection = database.collection(name);
    const indexes = await readIndexes(collection);

    for (const spec of specs) {
      const signature = keySignature(spec.key);
      const sameKey = indexes.find(
        (index) => keySignature(index.key) === signature,
      );

      if (sameKey) {
        if (matchesOptions(sameKey, spec)) {
          existing.push({ collection: name, signature, name: sameKey.name });
        } else {
          failures.push({
            collection: name,
            signature,
            message:
              `index "${sameKey.name}" exists with different options ` +
              "(expected unique/partial settings); drop and recreate it manually",
          });
        }
        continue;
      }

      try {
        const indexName = await collection.createIndex(
          spec.key,
          spec.options ?? {},
        );
        indexes.push({
          name: indexName,
          key: spec.key,
          unique: spec.options?.unique === true,
          partialFilterExpression: spec.options?.partialFilterExpression,
        });
        created.push({ collection: name, signature, name: indexName });
      } catch (error) {
        failures.push({
          collection: name,
          signature,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  return { created, existing, failures };
}

async function reportCollections(database) {
  const infos = await database
    .listCollections({}, { nameOnly: true })
    .toArray();
  const names = new Set(
    infos
      .map((info) => info.name)
      .filter((name) => !name.startsWith("system.")),
  );
  for (const spec of INDEX_SPECS) names.add(spec.collection);

  const rows = [];
  for (const name of [...names].sort()) {
    const [stats, indexes] = await Promise.all([
      collectionStats(database, name),
      readIndexes(database.collection(name)),
    ]);
    rows.push({
      collection: name,
      count: stats.count,
      size: stats.size,
      indexes: indexes.map((index) => index.name),
    });
  }
  return rows;
}

function printTable(rows) {
  const nameWidth = Math.max(
    10,
    ...rows.map((row) => row.collection.length),
  );
  const countWidth = Math.max(
    9,
    ...rows.map((row) => String(row.count).length),
  );
  const sizeWidth = Math.max(
    9,
    ...rows.map((row) => formatBytes(row.size).length),
  );

  const header = [
    "Collection".padEnd(nameWidth),
    "Documents".padStart(countWidth),
    "Data size".padStart(sizeWidth),
    "Indexes",
  ].join("  ");
  console.log(header);
  console.log("-".repeat(header.length));

  for (const row of rows) {
    console.log(
      [
        row.collection.padEnd(nameWidth),
        String(row.count).padStart(countWidth),
        formatBytes(row.size).padStart(sizeWidth),
        row.indexes.join(", "),
      ].join("  "),
    );
  }
}

let client;

try {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    console.log(usage());
    process.exit(0);
  }

  const connection = await connectMongo();
  client = connection.client;
  const database = options.db ? client.db(options.db) : connection.db;

  const result = await ensureIndexes(database);
  const rows = await reportCollections(database);

  console.log(`MongoDB: ${database.databaseName}`);
  console.log(
    `Index specs: ${INDEX_SPECS.length} ` +
      `(${result.created.length} created, ${result.existing.length} already present)`,
  );
  console.log("");
  printTable(rows);
  console.log("");

  if (result.created.length > 0) {
    console.log("Created indexes:");
    for (const entry of result.created) {
      console.log(`  ${entry.collection}: ${entry.name}`);
    }
  } else {
    console.log("Created indexes: none (database already up to date).");
  }

  if (result.failures.length > 0) {
    console.error("");
    console.error("Index failures:");
    for (const entry of result.failures) {
      console.error(
        `  ${entry.collection} {${entry.signature}}: ${entry.message}`,
      );
    }
    process.exitCode = 1;
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`db:optimize failed: ${message}`);
  if (/not configured/i.test(message)) {
    console.error(
      "Set MONGODB_URI, or MONGODB_USER + MONGODB_PASSWORD + " +
        "(MONGODB_HOSTS or MONGODB_HOST), in .env.local.",
    );
  }
  process.exitCode = 1;
} finally {
  await client?.close();
}
