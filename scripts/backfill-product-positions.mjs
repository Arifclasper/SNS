import { connectMongo, loadEnv } from "./_mongo.mjs";

/**
 * Gives every product a dense `position` so the manual (Featured) order starts
 * out identical to the old newest-first order.
 *
 * Products created before the `position` field existed have no value at all,
 * and MongoDB sorts a missing field before 0 — which would push brand-new
 * products (default position 0) below the legacy ones. Running this once
 * normalises the collection; running it again is a no-op when the order is
 * already dense.
 *
 * Usage:
 *   node scripts/backfill-product-positions.mjs            (dry run)
 *   node scripts/backfill-product-positions.mjs --apply    (write)
 *   node scripts/backfill-product-positions.mjs --apply --db SNS_Collection
 */

loadEnv();

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const dbArgIndex = args.indexOf("--db");
const dbName =
  (dbArgIndex !== -1 ? args[dbArgIndex + 1] : undefined)?.trim() ||
  process.env.MONGODB_DB?.trim() ||
  "SNS_Collection";

const { client, db } = await connectMongo();

try {
  if (db.databaseName !== dbName) {
    throw new Error(`Connected to "${db.databaseName}" but --db asked for "${dbName}".`);
  }

  const products = await db
    .collection("products")
    .find({}, { projection: { name: 1, slug: 1, created_at: 1, position: 1 } })
    .sort({ created_at: -1, _id: -1 })
    .toArray();

  const changes = [];
  products.forEach((product, index) => {
    if (product.position !== index) {
      changes.push({
        id: product._id,
        name: product.name,
        from: product.position ?? null,
        to: index,
      });
    }
  });

  let modified = 0;
  if (apply && changes.length > 0) {
    const now = new Date().toISOString();
    const result = await db.collection("products").bulkWrite(
      changes.map((change) => ({
        updateOne: {
          filter: { _id: change.id },
          update: { $set: { position: change.to, updated_at: now } },
        },
      })),
      { ordered: false },
    );
    modified = result.modifiedCount;
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        apply,
        db: db.databaseName,
        products: products.length,
        changes: changes.length,
        modified,
        sample: changes.slice(0, 5),
      },
      null,
      2,
    ),
  );
} finally {
  await client.close();
}
