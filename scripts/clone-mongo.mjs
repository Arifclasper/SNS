#!/usr/bin/env node
/**
 * Restore an EJSON dump produced by scripts/backup-mongo.mjs into another
 * database. Never touches the source database.
 *
 * Usage:
 *   node scripts/clone-mongo.mjs --from <dumpDir> [--to <db>] [--drop] [--force]
 *
 * Safety:
 *   - refuses to write to `SNS_Collection` (or the dump's sourceDb) unless --force
 *   - refuses to write to the `admin`, `local` or `config` databases, ever
 *   - refuses to overwrite a non-empty target unless --drop is passed
 *
 * Digest scheme (KEEP IN SYNC with scripts/backup-mongo.mjs):
 *   canonical string = EJSON.stringify(docs, { relaxed: false }, 2) where `docs`
 *   is sorted by EJSON.stringify(doc._id, { relaxed: false }) compared as plain
 *   strings (ascending). The backup file `<collection>.json` is exactly that
 *   canonical string (no trailing newline) and _meta.json stores the sha256 hex
 *   of its utf8 bytes. After restore the same canonical string is rebuilt from
 *   the target database and hashed again. Sorting by the serialized `_id`
 *   handles mixed ObjectId / String `_id` values deterministically.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { EJSON } from "bson";
import { MongoClient } from "mongodb";
import { loadEnv, mongoUri } from "./_mongo.mjs";

loadEnv();

const BACKUP_VERSION = 1;
const BATCH_SIZE = 1000;
const EJSON_OPTIONS = { relaxed: false };
const FORBIDDEN_DATABASES = new Set(["admin", "local", "config"]);

function usage() {
  return [
    "Usage: node scripts/clone-mongo.mjs --from <dumpDir> [--to <db>] [--drop] [--force]",
    "",
    "  --from <dir>  backup directory containing _meta.json (required)",
    "  --to <db>     target database (default: SNS_Collection_local)",
    "  --drop        drop existing target collections before restoring",
    "  --force       allow writing to SNS_Collection / the dump's source database",
  ].join("\n");
}

function parseArgs(argv) {
  const options = { drop: false, force: false, help: false };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--drop") {
      options.drop = true;
      continue;
    }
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

    if (flag === "--from" || flag === "--to") {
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

function sha256(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/** Mongo database names cannot contain these characters (and Windows agrees). */
function assertValidDatabaseName(name) {
  if (!name) throw new Error("Target database name is empty.");
  if (Buffer.byteLength(name, "utf8") > 64) {
    throw new Error(`Target database name "${name}" is longer than 64 bytes.`);
  }
  if (/[\\/."$*<>:|?\0]/.test(name)) {
    throw new Error(
      `Target database name "${name}" contains characters MongoDB does not allow.`,
    );
  }
  if (FORBIDDEN_DATABASES.has(name.toLowerCase())) {
    throw new Error(`Refusing to write to the "${name}" system database.`);
  }
}

function cleanIndex(index) {
  const cleaned = {};
  for (const [key, value] of Object.entries(index)) {
    if (key === "v" || key === "ns" || key === "background") continue;
    cleaned[key] = value;
  }
  return cleaned;
}

function indexSpec(index) {
  const copy = { ...index };
  delete copy.name;
  delete copy.builtin;
  return EJSON.stringify(copy, EJSON_OPTIONS);
}

function indexKey(index) {
  return EJSON.stringify(index?.key ?? {}, EJSON_OPTIONS);
}

async function insertInBatches(collection, documents) {
  for (let offset = 0; offset < documents.length; offset += BATCH_SIZE) {
    const batch = documents.slice(offset, offset + BATCH_SIZE);
    await collection.insertMany(batch, { ordered: false });
  }
}

async function ensureCollection(db, name, existingNames) {
  if (existingNames.has(name)) return;
  try {
    await db.createCollection(name);
  } catch (error) {
    if (error?.code !== 48) throw error; // 48 = NamespaceExists
  }
  existingNames.add(name);
}

let client;
let summary;

try {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    console.log(usage());
    process.exit(0);
  }

  if (!options.from) {
    throw new Error(`--from <dumpDir> is required.\n\n${usage()}`);
  }

  const fromDir = path.resolve(process.cwd(), options.from);
  const metaPath = path.join(fromDir, "_meta.json");

  if (!existsSync(metaPath)) {
    throw new Error(
      `Missing ${metaPath}. Run "npm run db:backup" first to create a dump, ` +
        "then pass its directory with --from.",
    );
  }

  const meta = JSON.parse(readFileSync(metaPath, "utf8"));
  if (meta?.backupVersion !== BACKUP_VERSION) {
    throw new Error(
      `Unsupported backupVersion ${meta?.backupVersion} in ${metaPath} ` +
        `(expected ${BACKUP_VERSION}).`,
    );
  }
  if (!Array.isArray(meta.collections)) {
    throw new Error(`${metaPath} is missing the "collections" array.`);
  }

  const targetDb = options.to ?? "SNS_Collection_local";
  assertValidDatabaseName(targetDb);

  const sourceDb = String(meta.sourceDb ?? "");
  const protectedTarget =
    /^SNS_Collection$/i.test(targetDb) ||
    (sourceDb !== "" &&
      targetDb.toLowerCase() === sourceDb.toLowerCase());

  if (protectedTarget && !options.force) {
    throw new Error(
      `SAFETY ABORT: refusing to restore into "${targetDb}" because it is ` +
        `production (dump source is "${sourceDb}"). ` +
        "Choose another --to database, or pass --force if you are absolutely sure.",
    );
  }

  client = new MongoClient(mongoUri(), { serverSelectionTimeoutMS: 15000 });
  await client.connect();
  const db = client.db(targetDb);

  const existingInfo = await db
    .listCollections({}, { nameOnly: true })
    .toArray();
  const existingNames = new Set(
    existingInfo
      .map((info) => info.name)
      .filter((name) => !name.startsWith("system.")),
  );

  const existingCounts = {};
  for (const name of existingNames) {
    existingCounts[name] = await db.collection(name).countDocuments({});
  }

  const existingWithDocs = Object.entries(existingCounts)
    .filter(([, count]) => count > 0)
    .map(([name]) => name);

  const dropped = [];

  if (existingWithDocs.length > 0) {
    if (!options.drop) {
      throw new Error(
        `Target database "${targetDb}" already has collections with documents. ` +
          "Pass --drop to replace them. Existing counts:\n" +
          JSON.stringify(existingCounts, null, 2),
      );
    }
  }

  if (options.drop) {
    for (const name of [...existingNames].sort()) {
      await db.collection(name).drop().catch((error) => {
        if (error?.code !== 26) throw error; // 26 = NamespaceNotFound
      });
      dropped.push({ collection: name, documents: existingCounts[name] ?? 0 });
    }
    existingNames.clear();
  }

  // Pre-flight: every dump file must match the manifest before we write anything.
  const files = new Map();
  for (const entry of meta.collections) {
    const filePath = path.join(fromDir, `${entry.name}.json`);
    if (!existsSync(filePath)) {
      throw new Error(`Dump is incomplete: missing ${filePath}.`);
    }
    const content = readFileSync(filePath, "utf8");
    const digest = sha256(content);
    if (digest !== entry.digest) {
      throw new Error(
        `Dump file ${filePath} does not match _meta.json ` +
          `(expected ${entry.digest}, got ${digest}). Re-run db:backup.`,
      );
    }
    const documents = EJSON.parse(content);
    if (!Array.isArray(documents)) {
      throw new Error(`${filePath} does not contain an EJSON document array.`);
    }
    if (documents.length !== entry.count) {
      throw new Error(
        `${filePath} has ${documents.length} documents but _meta.json says ${entry.count}.`,
      );
    }
    files.set(entry.name, documents);
  }

  const indexesPath = path.join(fromDir, "_indexes.json");
  let indexesByCollection = {};
  if (existsSync(indexesPath)) {
    indexesByCollection = EJSON.parse(readFileSync(indexesPath, "utf8"));
  }

  for (const entry of meta.collections) {
    const documents = files.get(entry.name);
    const collection = db.collection(entry.name);

    if (documents.length === 0) {
      await ensureCollection(db, entry.name, existingNames);
    } else {
      await insertInBatches(collection, documents);
      existingNames.add(entry.name);
    }
  }

  const indexReport = [];
  const indexConflicts = [];

  for (const entry of meta.collections) {
    const desiredIndexes = Array.isArray(indexesByCollection?.[entry.name])
      ? indexesByCollection[entry.name]
      : [];
    const collection = db.collection(entry.name);
    let current = await collection.indexes();

    for (const rawIndex of desiredIndexes) {
      if (rawIndex?.builtin || rawIndex?.name === "_id_") continue;

      const desired = cleanIndex(rawIndex);
      if (!desired.name || !desired.key) {
        throw new Error(
          `_indexes.json entry for "${entry.name}" is missing name/key.`,
        );
      }

      const byName = current.find((index) => index.name === desired.name);
      const byKey = current.find((index) => indexKey(index) === indexKey(desired));
      const existing = byName ?? byKey;

      if (
        existing &&
        existing.name === desired.name &&
        indexSpec(cleanIndex(existing)) === indexSpec(desired)
      ) {
        indexReport.push({
          collection: entry.name,
          index: desired.name,
          action: "unchanged",
        });
        continue;
      }

      if (existing) {
        await collection.dropIndex(existing.name);
        indexConflicts.push({
          collection: entry.name,
          dropped: existing.name,
          reason:
            existing.name === desired.name
              ? "options differ"
              : "same key, different name",
        });
        current = current.filter((index) => index.name !== existing.name);
      }

      await collection.createIndexes([desired]);
      current.push(desired);
      indexReport.push({
        collection: entry.name,
        index: desired.name,
        action: existing ? "recreated" : "created",
      });
    }
  }

  const rows = [];
  let mismatches = 0;
  let expectedDocuments = 0;
  let actualDocuments = 0;

  for (const entry of meta.collections) {
    const collection = db.collection(entry.name);
    const documents = await collection.find({}).toArray();
    const actualDigest = sha256(canonicalDump(documents));
    const actualCount = documents.length;
    const digestMatch = actualDigest === entry.digest;
    const countMatch = actualCount === entry.count;

    expectedDocuments += entry.count;
    actualDocuments += actualCount;
    if (!digestMatch || !countMatch) mismatches += 1;

    rows.push({
      collection: entry.name,
      expected: entry.count,
      actual: actualCount,
      digestMatch,
    });
  }

  summary = {
    ok: mismatches === 0,
    from: fromDir,
    to: targetDb,
    sourceDb,
    forced: protectedTarget && options.force,
    dropped,
    collections: rows,
    indexes: indexReport,
    indexConflicts,
    totals: {
      collections: meta.collections.length,
      expectedDocuments,
      actualDocuments,
      mismatches,
    },
  };

  if (mismatches > 0) process.exitCode = 1;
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
