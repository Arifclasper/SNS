#!/usr/bin/env node
/**
 * Read-only image URL audit.
 *
 * Collects every image URL stored in MongoDB (products, product colours,
 * categories, reviews, settings, media), checks each unique URL over HTTP and
 * writes a CSV report plus a JSON manifest that can be used by
 * image-import.mjs to re-upload recovered originals to Cloudinary.
 *
 * Usage:
 *   node scripts/image-audit.mjs [--db <name>] [--out <csvPath>] [--limit <n>]
 *
 * Nothing is written to MongoDB. `--limit` caps the number of documents read
 * per collection (useful for a quick smoke test).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PROJECT_ROOT, connectMongo, loadEnv } from "./_mongo.mjs";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36";

const CSV_COLUMNS = [
  "target_collection",
  "doc_id",
  "doc_label",
  "field",
  "index",
  "status",
  "http_status",
  "host",
  "content_type",
  "url",
  "expected_filename",
];

const IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "avif",
  "svg",
  "bmp",
  "ico",
]);

const CONTENT_TYPE_EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/svg+xml": "svg",
  "image/bmp": "bmp",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
};

const PLAIN_SETTING_KEYS = ["store_logo", "homepage_watermark", "admin_avatar"];
const JSON_SETTING_KEYS = ["hero_offer", "hero_upcoming", "hero_carousel"];
const SETTING_ORDER = [...PLAIN_SETTING_KEYS, ...JSON_SETTING_KEYS];

function usage(message) {
  if (message) console.error(`Error: ${message}\n`);
  console.error(
    "Usage: node scripts/image-audit.mjs [--db <name>] [--out <csvPath>] [--limit <n>]",
  );
  process.exit(1);
}

function parseArgs(argv) {
  const options = { db: null, out: null, limit: null };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (!arg.startsWith("--")) usage(`Unexpected argument: ${arg}`);

    const key = arg.slice(2);
    if (!(key in options)) usage(`Unknown option: ${arg}`);

    const value = argv[i + 1];
    if (value === undefined || value.startsWith("--")) {
      usage(`Missing value for ${arg}`);
    }
    options[key] = value;
    i += 1;
  }

  if (options.limit !== null) {
    const parsed = Number(options.limit);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      usage(`--limit must be a positive integer, got "${options.limit}"`);
    }
    options.limit = parsed;
  }

  return options;
}

function slugify(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function stem(value) {
  const text = String(value ?? "");
  const ext = path.extname(text);
  return ext ? text.slice(0, -ext.length) : text;
}

function isHttpUrl(value) {
  return typeof value === "string" && /^https?:\/\//i.test(value.trim());
}

function isCloudinaryUrl(value) {
  if (!isHttpUrl(value)) return false;
  try {
    return new URL(value).hostname.toLowerCase().endsWith("cloudinary.com");
  } catch {
    return false;
  }
}

function hostOf(value) {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return "invalid";
  }
}

function extFromUrl(value) {
  try {
    const pathname = new URL(value).pathname;
    const match = /\.([a-z0-9]+)$/i.exec(pathname);
    if (!match) return null;
    const ext = match[1].toLowerCase();
    if (!IMAGE_EXTENSIONS.has(ext)) return null;
    return ext === "jpeg" ? "jpg" : ext;
  } catch {
    return null;
  }
}

function extFromContentType(value) {
  const type = String(value ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  return CONTENT_TYPE_EXTENSIONS[type] ?? null;
}

function timestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

function csvCell(value) {
  const text = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function toCsv(rows) {
  const lines = [CSV_COLUMNS.join(",")];
  for (const row of rows) {
    lines.push(CSV_COLUMNS.map((column) => csvCell(row[column])).join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}

async function request(url, method) {
  const headers = { "user-agent": USER_AGENT };
  if (method === "GET") headers.Range = "bytes=0-0";

  const response = await fetch(url, {
    method,
    redirect: "follow",
    headers,
    signal: AbortSignal.timeout(15000),
  });

  return {
    status: response.status,
    contentType: response.headers.get("content-type") ?? "",
  };
}

function isOkStatus(status) {
  return typeof status === "number" && status >= 200 && status < 400;
}

async function checkUrl(url) {
  let head = null;

  try {
    head = await request(url, "HEAD");
  } catch {
    /* fall through to GET */
  }

  if (head && isOkStatus(head.status)) {
    return {
      status: "ok",
      httpStatus: head.status,
      contentType: head.contentType,
    };
  }

  // HEAD failed or returned 4xx/5xx: retry once with a ranged GET. Some CDNs
  // reject HEAD even for perfectly valid assets.
  try {
    const get = await request(url, "GET");
    return {
      status: isOkStatus(get.status) ? "ok" : "broken",
      httpStatus: get.status,
      contentType: get.contentType,
    };
  } catch {
    if (head) {
      return {
        status: "broken",
        httpStatus: head.status,
        contentType: head.contentType,
      };
    }
    return {
      status: "error",
      httpStatus: null,
      contentType: "",
    };
  }
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let cursor = 0;

  const workers = Array.from(
    { length: Math.max(1, Math.min(limit, items.length)) },
    async () => {
      while (true) {
        const index = cursor;
        cursor += 1;
        if (index >= items.length) return;
        results[index] = await fn(items[index], index);
      }
    },
  );

  await Promise.all(workers);
  return results;
}

function settingValue(raw) {
  return typeof raw === "string" ? JSON.parse(raw) : raw;
}

function addEntry(entries, entry) {
  entries.push({
    target_collection: entry.target_collection,
    doc_id: String(entry.doc_id),
    doc_label: entry.doc_label,
    field: entry.field,
    index: entry.index ?? null,
    oldUrl: entry.oldUrl,
    base: entry.base,
  });
}

async function collectEntries(db, limit) {
  const entries = [];

  // products -----------------------------------------------------------------
  const allProducts = await db
    .collection("products")
    .find({})
    .project({ _id: 1, slug: 1, name: 1, image: 1 })
    .sort({ _id: 1 })
    .toArray();

  const productSlugs = new Map(
    allProducts.map((product) => [
      String(product._id),
      slugify(product.slug || product.name || String(product._id)),
    ]),
  );

  const productDocs = limit ? allProducts.slice(0, limit) : allProducts;
  for (const product of productDocs) {
    if (!isHttpUrl(product.image)) continue;
    const slug = productSlugs.get(String(product._id)) || "unknown-product";
    addEntry(entries, {
      target_collection: "products",
      doc_id: product._id,
      doc_label: product.slug || String(product._id),
      field: "image",
      oldUrl: product.image,
      base: `${slug}__main`,
    });
  }

  // product_colors -----------------------------------------------------------
  let colorQuery = db.collection("product_colors").find({}).sort({ _id: 1 });
  if (limit) colorQuery = colorQuery.limit(limit);
  const colors = await colorQuery.toArray();
  for (const color of colors) {
    if (!isHttpUrl(color.image)) continue;
    const productSlug =
      productSlugs.get(String(color.product_id)) || "unknown-product";
    const colorSlug = slugify(color.name || "color");
    addEntry(entries, {
      target_collection: "product_colors",
      doc_id: color._id,
      doc_label: color.name || String(color._id),
      field: "image",
      oldUrl: color.image,
      base: `${productSlug}__${colorSlug}`,
    });
  }

  // categories ---------------------------------------------------------------
  let categoryQuery = db.collection("categories").find({}).sort({ _id: 1 });
  if (limit) categoryQuery = categoryQuery.limit(limit);
  const categories = await categoryQuery.toArray();
  for (const category of categories) {
    if (!isHttpUrl(category.image)) continue;
    addEntry(entries, {
      target_collection: "categories",
      doc_id: category._id,
      doc_label: category.slug || String(category._id),
      field: "image",
      oldUrl: category.image,
      base: `category__${slugify(category.slug || category.name || category._id)}`,
    });
  }

  // reviews ------------------------------------------------------------------
  let reviewQuery = db.collection("reviews").find({}).sort({ _id: 1 });
  if (limit) reviewQuery = reviewQuery.limit(limit);
  const reviews = await reviewQuery.toArray();
  for (const review of reviews) {
    if (!isHttpUrl(review.image)) continue;
    addEntry(entries, {
      target_collection: "reviews",
      doc_id: review._id,
      doc_label: String(review._id),
      field: "image",
      oldUrl: review.image,
      base: `review__${slugify(String(review._id))}`,
    });
  }

  // settings -----------------------------------------------------------------
  const settingDocs = await db.collection("settings").find({}).toArray();
  const settings = new Map(settingDocs.map((doc) => [String(doc._id), doc]));

  for (const key of PLAIN_SETTING_KEYS) {
    const doc = settings.get(key);
    if (!doc || !isHttpUrl(doc.value)) continue;
    addEntry(entries, {
      target_collection: "settings",
      doc_id: key,
      doc_label: key,
      field: key,
      oldUrl: doc.value,
      base: `settings__${key}`,
    });
  }

  for (const key of JSON_SETTING_KEYS) {
    const doc = settings.get(key);
    if (!doc) continue;

    let parsed;
    try {
      parsed = settingValue(doc.value);
    } catch {
      console.error(`Warning: settings.${key} is not valid JSON, skipping.`);
      continue;
    }

    if (key === "hero_carousel") {
      if (!Array.isArray(parsed)) continue;
      parsed.slice(0, 12).forEach((slide, index) => {
        if (!isHttpUrl(slide?.image)) return;
        addEntry(entries, {
          target_collection: "settings",
          doc_id: key,
          doc_label: key,
          field: key,
          index,
          oldUrl: slide.image,
          base: `hero__carousel-${index}`,
        });
      });
    } else {
      if (!isHttpUrl(parsed?.image)) continue;
      const suffix = key === "hero_offer" ? "offer" : "upcoming";
      addEntry(entries, {
        target_collection: "settings",
        doc_id: key,
        doc_label: key,
        field: key,
        oldUrl: parsed.image,
        base: `hero__${suffix}`,
      });
    }
  }

  // media --------------------------------------------------------------------
  let mediaQuery = db.collection("media").find({}).sort({ _id: 1 });
  if (limit) mediaQuery = mediaQuery.limit(limit);
  const mediaDocs = await mediaQuery.toArray();
  for (const media of mediaDocs) {
    const filename =
      media.original_filename ||
      (media.public_id ? path.posix.basename(String(media.public_id)) : "") ||
      String(media._id);
    const label = filename;
    const base = `media__${slugify(stem(filename))}`;

    for (const field of ["secure_url", "url"]) {
      if (!isHttpUrl(media[field])) continue;
      addEntry(entries, {
        target_collection: "media",
        doc_id: media._id,
        doc_label: label,
        field,
        oldUrl: media[field],
        base,
      });
    }
  }

  return entries;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  loadEnv();

  const dbName =
    options.db || process.env.MONGODB_DB?.trim() || "SNS_Collection";
  const stamp = timestamp();

  const defaultCsv = path.join(
    PROJECT_ROOT,
    "data",
    `image-report-${stamp}.csv`,
  );
  const csvPath = options.out
    ? path.resolve(PROJECT_ROOT, options.out)
    : defaultCsv;
  const manifestPath = options.out
    ? `${csvPath.replace(/\.csv$/i, "")}.json`
    : path.join(PROJECT_ROOT, "data", `image-manifest-${stamp}.json`);

  if (path.resolve(csvPath) === path.resolve(manifestPath)) {
    usage("--out must be a .csv path (the manifest is derived from it).");
  }

  const { client, db: envDb } = await connectMongo();
  const db = options.db ? client.db(dbName) : envDb;

  try {
    console.error(`Scanning database "${dbName}" (read-only)...`);
    const entries = await collectEntries(db, options.limit);
    const uniqueUrls = [...new Set(entries.map((entry) => entry.oldUrl))];
    console.error(
      `Found ${entries.length} image rows (${uniqueUrls.length} unique URLs). Checking over HTTP...`,
    );

    const urlInfo = new Map();
    await mapLimit(uniqueUrls, 8, async (url) => {
      urlInfo.set(url, await checkUrl(url));
    });

    const rows = entries.map((entry) => {
      const info = urlInfo.get(entry.oldUrl) ?? {
        status: "error",
        httpStatus: null,
        contentType: "",
      };
      const ext =
        extFromUrl(entry.oldUrl) ||
        extFromContentType(info.contentType) ||
        "jpg";

      return {
        target_collection: entry.target_collection,
        doc_id: entry.doc_id,
        doc_label: entry.doc_label,
        field: entry.field,
        index: entry.index === null ? "" : entry.index,
        status: info.status,
        http_status: info.httpStatus ?? "",
        host: hostOf(entry.oldUrl),
        content_type: info.contentType,
        url: entry.oldUrl,
        expected_filename: `${entry.base}.${ext}`,
        id: [
          entry.target_collection,
          entry.doc_id,
          entry.field,
          entry.index === null ? "" : entry.index,
        ].join(":"),
      };
    });

    const byStatus = { ok: 0, broken: 0, error: 0 };
    const byHost = {};
    const needed = new Set();

    for (const row of rows) {
      byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
      byHost[row.host] = (byHost[row.host] ?? 0) + 1;
      if (row.status !== "ok" && !isCloudinaryUrl(row.url)) {
        needed.add(row.expected_filename);
      }
    }

    const filesNeeded = [...needed].sort();
    const totals = {
      rows: rows.length,
      uniqueUrls: uniqueUrls.length,
      byStatus,
    };

    mkdirSync(path.dirname(csvPath), { recursive: true });
    writeFileSync(csvPath, toCsv(rows), "utf8");

    const manifest = {
      generatedAt: new Date().toISOString(),
      db: dbName,
      totals,
      entries: rows.map((row) => ({
        id: row.id,
        target_collection: row.target_collection,
        doc_id: row.doc_id,
        doc_label: row.doc_label,
        field: row.field,
        index: row.index === "" ? null : row.index,
        oldUrl: row.url,
        expectedFilename: row.expected_filename,
        status: row.status,
        httpStatus: row.http_status === "" ? null : row.http_status,
      })),
    };
    mkdirSync(path.dirname(manifestPath), { recursive: true });
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

    console.log(`CSV: ${csvPath}`);
    console.log(`Manifest: ${manifestPath}`);
    console.log(
      JSON.stringify(
        {
          db: dbName,
          rows: rows.length,
          uniqueUrls: uniqueUrls.length,
          byStatus,
          byHost,
          filesNeeded,
          filesNeededCount: filesNeeded.length,
        },
        null,
        2,
      ),
    );
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(`Audit failed: ${error?.message ?? error}`);
  process.exit(1);
});
