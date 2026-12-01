#!/usr/bin/env node
/**
 * Re-upload recovered original images to Cloudinary and rewrite the expired
 * URLs stored in MongoDB.
 *
 * Usage:
 *   node scripts/image-import.mjs [--from data/images-incoming] [--manifest <path>]
 *     [--db <name>] [--apply] [--live SNS_Collection]
 *
 * Without --apply this is a dry run: it only prints the planned mapping.
 * Files are matched against the manifest's `expectedFilename` values
 * (case-insensitive, any image extension, trailing " (1)" copy suffix allowed).
 */
import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
} from "node:fs";
import path from "node:path";
import { ObjectId } from "mongodb";
import { v2 as cloudinary } from "cloudinary";
import { PROJECT_ROOT, connectMongo, loadEnv } from "./_mongo.mjs";

const PRODUCTION_DB = "SNS_Collection";
const COPY_SUFFIX = /\s*\(\d+\)$/;

function usage(message) {
  if (message) console.error(`Error: ${message}\n`);
  console.error(
    "Usage: node scripts/image-import.mjs [--from data/images-incoming] " +
      "[--manifest <path>] [--db <name>] [--apply] [--live SNS_Collection]",
  );
  process.exit(1);
}

function parseArgs(argv) {
  const options = { from: null, manifest: null, db: null, apply: false, live: null };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === "--apply") {
      options.apply = true;
      continue;
    }

    if (!arg.startsWith("--")) usage(`Unexpected argument: ${arg}`);

    const key = arg.slice(2);
    if (!(key in options) || key === "apply") usage(`Unknown option: ${arg}`);

    const value = argv[i + 1];
    if (value === undefined || value.startsWith("--")) {
      usage(`Missing value for ${arg}`);
    }
    options[key] = value;
    i += 1;
  }

  return options;
}

function resolveFromProject(value) {
  return path.isAbsolute(value) ? value : path.resolve(PROJECT_ROOT, value);
}

function sanitize(message) {
  return String(message ?? "").replace(/\/\/[^/\s@]+@/g, "//***@");
}

function isCloudinaryUrl(value) {
  if (typeof value !== "string") return false;
  try {
    return new URL(value).hostname.toLowerCase().endsWith("cloudinary.com");
  } catch {
    return false;
  }
}

function shortUrl(value) {
  try {
    const url = new URL(value);
    const text = `${url.hostname}${url.pathname}`;
    return text.length > 110 ? `${text.slice(0, 107)}...` : text;
  } catch {
    return String(value).slice(0, 110);
  }
}

function nameWithoutExtension(value) {
  const ext = path.extname(value);
  return ext ? value.slice(0, -ext.length) : value;
}

function matchKey(value) {
  let base = nameWithoutExtension(path.basename(String(value))).trim();
  while (COPY_SUFFIX.test(base)) base = base.replace(COPY_SUFFIX, "").trim();
  return base.toLowerCase();
}

function listFiles(root) {
  if (!existsSync(root)) return [];

  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) files.push(full);
    }
  };
  walk(root);

  return files.sort((a, b) => a.localeCompare(b));
}

function findNewestManifest(dataDir) {
  if (!existsSync(dataDir)) return null;

  const candidates = readdirSync(dataDir)
    .filter((name) => /^image-manifest-.*\.json$/i.test(name))
    .map((name) => {
      const full = path.join(dataDir, name);
      return { full, mtime: statSync(full).mtimeMs, name };
    })
    .sort((a, b) => b.mtime - a.mtime || b.name.localeCompare(a.name));

  return candidates[0]?.full ?? null;
}

/**
 * Picks the best file for a group. Prefers an exact expected filename, then a
 * non-copy name, then the shortest name.
 */
function pickFile(files, aliases) {
  if (files.length === 0) return null;
  const aliasNames = new Set(aliases.map((alias) => alias.toLowerCase()));

  const ranked = files
    .map((file) => {
      const name = path.basename(file);
      let score = name.length / 1000;
      if (aliasNames.has(name.toLowerCase())) score -= 100;
      if (COPY_SUFFIX.test(nameWithoutExtension(name))) score += 10;
      return { file, score };
    })
    .sort((a, b) => a.score - b.score || a.file.localeCompare(b.file));

  return ranked[0].file;
}

function targetOf(entry) {
  return `${entry.target_collection}.${entry.field}${
    entry.index === null || entry.index === undefined ? "" : `[${entry.index}]`
  }`;
}

function configureCloudinary() {
  loadEnv();
  if (process.env.CLOUDINARY_URL) {
    cloudinary.config({
      cloudinary_url: process.env.CLOUDINARY_URL,
      secure: true,
    });
  } else {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true,
    });
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  loadEnv();

  const dbName = options.db || process.env.MONGODB_DB?.trim() || PRODUCTION_DB;
  const dataDir = path.join(PROJECT_ROOT, "data");
  const fromDir = options.from
    ? resolveFromProject(options.from)
    : path.join(dataDir, "images-incoming");
  const manifestPath = options.manifest
    ? resolveFromProject(options.manifest)
    : findNewestManifest(dataDir);

  if (!manifestPath) {
    throw new Error(
      `No image manifest found. Run scripts/image-audit.mjs first, or pass --manifest.`,
    );
  }
  if (!existsSync(manifestPath)) {
    throw new Error(`Manifest not found: ${manifestPath}`);
  }

  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (error) {
    throw new Error(`Could not parse manifest: ${sanitize(error.message)}`);
  }
  if (!manifest || !Array.isArray(manifest.entries)) {
    throw new Error("Manifest is missing an entries array.");
  }

  // Production safety gate. Dry runs are always allowed; writes require an
  // explicit confirmation that matches the manifest's database.
  if (options.apply) {
    if (manifest.db !== dbName) {
      console.error(
        `Refusing to apply: manifest was generated for "${manifest.db}" ` +
          `but the target database is "${dbName}".`,
      );
      process.exit(1);
    }
    if (dbName === PRODUCTION_DB && options.live !== manifest.db) {
      console.error(
        `Refusing to apply: "${dbName}" is the production database. ` +
          `Re-run with --live ${manifest.db} to confirm.`,
      );
      process.exit(1);
    }
  }

  // Group entries by oldUrl so one replacement file serves every row that
  // shared that URL (e.g. a product cover copied from its first colour image).
  const groups = new Map();
  let skipped = 0;

  for (const entry of manifest.entries) {
    if (!entry?.oldUrl || entry.status === "ok" || isCloudinaryUrl(entry.oldUrl)) {
      skipped += 1;
      continue;
    }

    const key = entry.oldUrl;
    if (!groups.has(key)) groups.set(key, { oldUrl: key, entries: [], aliases: [] });
    const group = groups.get(key);
    group.entries.push(entry);
    if (
      entry.expectedFilename &&
      !group.aliases.includes(entry.expectedFilename)
    ) {
      group.aliases.push(entry.expectedFilename);
    }
  }

  const files = listFiles(fromDir);
  const filesByKey = new Map();
  for (const file of files) {
    const key = matchKey(file);
    if (!filesByKey.has(key)) filesByKey.set(key, []);
    filesByKey.get(key).push(file);
  }

  const usedFiles = new Set();
  const matched = [];
  const missing = [];

  for (const group of groups.values()) {
    const candidates = [];
    for (const alias of group.aliases) {
      for (const file of filesByKey.get(matchKey(alias)) ?? []) {
        if (!candidates.includes(file)) candidates.push(file);
      }
    }

    const file = pickFile(candidates, group.aliases);
    if (file) {
      group.file = file;
      usedFiles.add(file);
      matched.push({
        file: path.relative(fromDir, file).replace(/\\/g, "/"),
        expectedFilename: group.aliases[0] ?? null,
        aliases: group.aliases,
        oldUrl: group.oldUrl,
        rows: group.entries.length,
        targets: [...new Set(group.entries.map(targetOf))],
      });
    } else {
      for (const alias of group.aliases) {
        missing.push({
          expectedFilename: alias,
          oldUrl: group.oldUrl,
          rows: group.entries.length,
          targets: [...new Set(group.entries.map(targetOf))],
        });
      }
      if (group.aliases.length === 0) {
        missing.push({
          expectedFilename: null,
          oldUrl: group.oldUrl,
          rows: group.entries.length,
          targets: [...new Set(group.entries.map(targetOf))],
        });
      }
    }
  }

  const unusedFiles = files
    .filter((file) => !usedFiles.has(file))
    .map((file) => path.relative(fromDir, file).replace(/\\/g, "/"));

  const planned = [...groups.values()].filter((group) => group.file);

  if (!options.apply) {
    console.log(
      `Dry run against "${dbName}" — no uploads, no database writes. Use --apply to execute.`,
    );
    console.log(
      `Manifest: ${manifestPath}\nFolder: ${fromDir} (${files.length} files)`,
    );
    console.log(`\nPlanned uploads (${planned.length}):`);
    for (const group of planned) {
      const file = path.relative(fromDir, group.file).replace(/\\/g, "/");
      console.log(
        `  ${file}  ->  ${group.entries.length} row(s) [${[
          ...new Set(group.entries.map(targetOf)),
        ].join(", ")}]  ${shortUrl(group.oldUrl)}`,
      );
    }
    if (missing.length > 0) {
      console.log(`\nMissing files (${missing.length}):`);
      for (const item of missing) {
        console.log(`  ${item.expectedFilename ?? "(unknown)"}`);
      }
    }
    console.log(
      JSON.stringify(
        {
          db: dbName,
          manifest: manifestPath,
          apply: false,
          uploaded: 0,
          groupsToFix: groups.size,
          plannedUploads: planned.length,
          rowsToUpdate: planned.reduce(
            (total, group) => total + group.entries.length,
            0,
          ),
          skippedAlreadyOk: skipped,
          matched,
          missing,
          unused: unusedFiles,
          failures: [],
        },
        null,
        2,
      ),
    );
    return;
  }

  configureCloudinary();

  const { client, db: envDb } = await connectMongo();
  const db = options.db ? client.db(dbName) : envDb;

  const uploaded = [];
  const failures = [];
  const rowsUpdated = {};
  const updatedMediaDocs = new Set();
  const settingPlans = new Map();
  let skippedCoveredMedia = 0;

  const bump = (collection, count = 1) => {
    rowsUpdated[collection] = (rowsUpdated[collection] ?? 0) + count;
  };

  const fail = (scope, detail, error) => {
    failures.push({
      scope,
      ...detail,
      error: sanitize(error?.message ?? error),
    });
  };

  try {
    const folder = process.env.CLOUDINARY_FOLDER || "sns-shoes";

    for (const group of planned) {
      // media.secure_url and media.url hold the same asset; one upload and one
      // update is enough for both rows.
      if (
        group.entries.every(
          (entry) =>
            entry.target_collection === "media" &&
            updatedMediaDocs.has(String(entry.doc_id)),
        )
      ) {
        skippedCoveredMedia += group.entries.length;
        continue;
      }

      let asset;
      try {
        asset = await cloudinary.uploader.upload(group.file, {
          folder,
          resource_type: "image",
          unique_filename: true,
          use_filename: true,
          filename_override: path.basename(group.file),
          overwrite: false,
          secure: true,
        });
      } catch (error) {
        fail("upload", { file: group.file }, error);
        continue;
      }

      uploaded.push({
        file: path.relative(fromDir, group.file).replace(/\\/g, "/"),
        public_id: asset.public_id,
        secure_url: asset.secure_url,
        rows: group.entries.length,
      });
      console.log(`Uploaded ${asset.public_id}`);

      for (const entry of group.entries) {
        const collection = entry.target_collection;

        try {
          if (collection === "products" || collection === "product_colors" ||
              collection === "categories" || collection === "reviews") {
            await db
              .collection(collection)
              .updateOne({ _id: new ObjectId(String(entry.doc_id)) }, {
                $set: { image: asset.secure_url },
              });
            bump(collection);
            continue;
          }

          if (collection === "media") {
            if (updatedMediaDocs.has(String(entry.doc_id))) continue;
            await db.collection("media").updateOne(
              { _id: new ObjectId(String(entry.doc_id)) },
              {
                $set: {
                  secure_url: asset.secure_url,
                  url: asset.secure_url,
                  public_id: asset.public_id,
                  format: asset.format,
                  bytes: asset.bytes,
                  width: asset.width,
                  height: asset.height,
                },
              },
            );
            updatedMediaDocs.add(String(entry.doc_id));
            bump("media");
            continue;
          }

          if (collection === "settings") {
            const key = entry.field;
            if (
              key === "hero_offer" ||
              key === "hero_upcoming" ||
              key === "hero_carousel"
            ) {
              let plan = settingPlans.get(key);
              if (!plan) {
                plan = { type: key === "hero_carousel" ? "carousel" : "image", images: new Map(), url: null };
                settingPlans.set(key, plan);
              }
              if (key === "hero_carousel") {
                plan.images.set(Number(entry.index), asset.secure_url);
              } else {
                plan.url = asset.secure_url;
              }
              continue;
            }

            if (
              key === "store_logo" ||
              key === "homepage_watermark" ||
              key === "admin_avatar"
            ) {
              await db
                .collection("settings")
                .updateOne({ _id: key }, { $set: { value: asset.secure_url } });
              bump("settings");
              continue;
            }

            throw new Error(`Unsupported settings key "${key}"`);
          }

          throw new Error(`Unsupported collection "${collection}"`);
        } catch (error) {
          fail("update", { target: targetOf(entry), doc_id: entry.doc_id }, error);
        }
      }
    }

    // JSON settings are written once per key so concurrent carousel rows do not
    // clobber each other.
    for (const [key, plan] of settingPlans) {
      try {
        const doc = await db.collection("settings").findOne({ _id: key });
        if (!doc) throw new Error("settings document not found");

        let parsed;
        if (typeof doc.value === "string") {
          parsed = JSON.parse(doc.value);
        } else if (doc.value && typeof doc.value === "object") {
          parsed = doc.value;
        } else {
          throw new Error("settings value is not JSON");
        }

        let applied = 0;

        if (plan.type === "carousel") {
          if (!Array.isArray(parsed)) throw new Error("expected a JSON array");
          for (const [index, url] of [...plan.images].sort((a, b) => a[0] - b[0])) {
            const slide = parsed[index];
            if (!slide || typeof slide !== "object") {
              fail("settings", {
                target: `settings.hero_carousel[${index}]`,
                doc_id: key,
              }, new Error("carousel slot is missing or not an object"));
              continue;
            }
            slide.image = url;
            applied += 1;
          }
        } else {
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            throw new Error("expected a JSON object");
          }
          parsed.image = plan.url;
          applied = 1;
        }

        if (applied > 0) {
          await db
            .collection("settings")
            .updateOne({ _id: key }, { $set: { value: JSON.stringify(parsed) } });
          bump("settings", applied);
        }
      } catch (error) {
        fail("settings", { doc_id: key }, error);
      }
    }

    const summary = {
      db: dbName,
      manifest: manifestPath,
      apply: true,
      uploaded: uploaded.length,
      uploads: uploaded,
      groupsToFix: groups.size,
      skippedAlreadyOk: skipped,
      skippedCoveredMedia,
      matchedGroups: matched.length,
      rowsUpdated,
      missing,
      unused: unusedFiles,
      failures,
    };

    console.log(JSON.stringify(summary, null, 2));

    if (missing.length > 0) {
      console.error(
        `\n${missing.length} expected file(s) were missing; matched files were still applied.`,
      );
    }
    if (failures.length > 0) {
      console.error(`${failures.length} failure(s) occurred.`);
    }
    if (missing.length > 0 || failures.length > 0) process.exitCode = 1;
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(`Import failed: ${sanitize(error?.message ?? error)}`);
  process.exit(1);
});
