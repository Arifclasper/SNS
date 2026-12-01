#!/usr/bin/env node
/**
 * Backup a MongoDB database into a portable EJSON dump directory.
 *
 * Usage:
 *   node scripts/backup-mongo.mjs [--db <name>] [--out <dir>] [--force]
 *
 * Output layout (one file per collection):
 *   <out>/<collection>.json   EJSON (relaxed:false) of every document
 *   <out>/_indexes.json       EJSON of every index (the builtin `_id_` is flagged)
 *   <out>/_meta.json          plain JSON manifest: counts + sha256 digests
 *
 * Digest scheme (KEEP IN SYNC with scripts/clone-mongo.mjs):
 *   canonical string = EJSON.stringify(docs, { relaxed: false }, 2) where `docs`
 *   is sorted by EJSON.stringify(doc._id, { relaxed: false }) compared as plain
 *   strings (ascending). The file `<collection>.json` contains exactly that
 *   canonical string (no trailing newline) and the sha256 hex of its utf8 bytes
 *   is the collection digest recorded in _meta.json. Sorting by the serialized
 *   `_id` handles mixed ObjectId / String `_id` values deterministically.
 *
 * Read-only against the source database.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { EJSON } from "bson";
import { PROJECT_ROOT, connectMongo, loadEnv, mongoUri } from "./_mongo.mjs";

loadEnv();

const BACKUP_VERSION = 1;
const EJSON_OPTIONS = { relaxed: false };

function usage() {
  return [
    "Usage: node scripts/backup-mongo.mjs [--db <name>] [--out <dir>] [--force]",
    "",
    "  --db <name>  database to back up (default: MONGODB_DB or SNS_Collection)",
    "  --out <dir>  output directory (default: <project>/data/backup-<YYYYMMDD-HHmmss>)",
    "  --force      delete and recreate --out when it already exists and is not empty",
  ].join("\n");
}

function parseArgs(argv) {
  const options = { force: false, help: false };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--force") {
      options.force = true;
      continue;
    }
    if (arg === "-h" || arg === "--help") {
      options.help = true;
      continue;
    }

    const equals = arg.indexOf("=");
    const flag = equals > 0 ? arg.slice(0, equals) : arg;
    const inline = equals > 0 ? arg.slice(equals + 1) : undefined;

    if (flag === "--db" || flag === "--out") {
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

function timestamp(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

/** Cluster host(s) only — never credentials, never the full URI. */
function hostFromUri(uri) {
  const withoutScheme = uri.replace(/^mongodb(\+srv)?:\/\//i, "");
  const authority = withoutScheme.slice(withoutScheme.lastIndexOf("@") + 1);
  const hostList = authority.split("/")[0];

  return hostList
    .split(",")
    .map((host) =>
      host
        .replace(/^\[([^\]]+)\](?::\d+)?$/, "$1") // IPv6 literal
        .replace(/:\d+$/, ""),
    )
    .join(",");
}

/**
 * Canonical dump string for one collection. See the digest scheme above.
 */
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

function sha256(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/** Drop fields the driver adds back on its own and flag the builtin `_id_`. */
function cleanIndex(index) {
  const cleaned = {};
  for (const [key, value] of Object.entries(index)) {
    if (key === "v" || key === "ns" || key === "background") continue;
    cleaned[key] = value;
  }
  if (index.name === "_id_") cleaned.builtin = true;
  return cleaned;
}

function assertSafeCollectionName(name) {
  if (!name || name.startsWith("system.")) return;
  if (name === "_meta" || name === "_indexes") {
    throw new Error(`Collection "${name}" collides with a dump manifest file.`);
  }
  // Mongo allows names Windows cannot store as a plain file name.
  if (/[\\/:*?"<>|]/.test(name)) {
    throw new Error(
      `Collection "${name}" cannot be stored as "<collection>.json" on Windows.`,
    );
  }
}

let client;
let summary;

try {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    console.log(usage());
    process.exit(0);
  }

  const databaseName =
    options.db ?? (process.env.MONGODB_DB?.trim() || "SNS_Collection");

  const outDir = options.out
    ? path.resolve(process.cwd(), options.out)
    : path.join(PROJECT_ROOT, "data", `backup-${timestamp()}`);

  const filesystemRoot = path.parse(outDir).root;
  if (outDir === filesystemRoot || outDir === PROJECT_ROOT) {
    throw new Error(`Refusing to use "${outDir}" as a backup directory.`);
  }

  if (existsSync(outDir)) {
    const entries = readdirSync(outDir);
    if (entries.length > 0) {
      if (!options.force) {
        throw new Error(
          `Backup directory "${outDir}" already exists and is not empty. ` +
            "Pass --force to delete it and start over.",
        );
      }
      rmSync(outDir, { recursive: true, force: true });
    }
  }
  mkdirSync(outDir, { recursive: true });

  const sourceHost = hostFromUri(mongoUri());

  const connection = await connectMongo();
  client = connection.client;
  const db = client.db(databaseName);

  const createdAt = new Date().toISOString();

  const collectionInfos = await db
    .listCollections({}, { nameOnly: true })
    .toArray();

  const collectionNames = collectionInfos
    .map((info) => info.name)
    .filter((name) => !name.startsWith("system."))
    .sort((left, right) => left.localeCompare(right));

  const metaCollections = [];
  const indexesByCollection = {};
  const counts = {};
  let totalDocuments = 0;

  for (const name of collectionNames) {
    assertSafeCollectionName(name);

    const collection = db.collection(name);
    const documents = await collection.find({}).toArray();
    const canonical = canonicalDump(documents);
    const digest = sha256(canonical);

    writeFileSync(path.join(outDir, `${name}.json`), canonical, "utf8");

    const indexes = (await collection.indexes()).map(cleanIndex);
    indexesByCollection[name] = indexes;

    counts[name] = documents.length;
    totalDocuments += documents.length;
    metaCollections.push({ name, count: documents.length, digest });
  }

  writeFileSync(
    path.join(outDir, "_indexes.json"),
    EJSON.stringify(indexesByCollection, EJSON_OPTIONS, 2),
    "utf8",
  );

  const meta = {
    backupVersion: BACKUP_VERSION,
    createdAt,
    sourceDb: databaseName,
    sourceHost,
    node: process.version,
    collections: metaCollections,
    totals: {
      collections: metaCollections.length,
      documents: totalDocuments,
    },
  };

  writeFileSync(
    path.join(outDir, "_meta.json"),
    `${JSON.stringify(meta, null, 2)}\n`,
    "utf8",
  );

  summary = {
    ok: true,
    outDir,
    sourceDb: databaseName,
    sourceHost,
    createdAt,
    counts,
    totals: meta.totals,
  };
} catch (error) {
  summary = {
    ok: false,
    error: error instanceof Error ? error.message : String(error),
  };
  process.exitCode = 1;
} finally {
  await client?.close();
}

console.log(JSON.stringify(summary, null, 2));
