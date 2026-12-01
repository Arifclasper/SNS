import { connectMongo } from "./_mongo.mjs";

/**
 * Adds the eight starter customer reviews to the homepage review list.
 *
 * Matching is by customer name and every write is an upsert with
 * `$setOnInsert`, so running the script again never duplicates a review or
 * changes one the owner has edited (including the existing Nipa review).
 *
 * Usage: npm run db:seed-reviews
 */

const REVIEWS = [
  {
    name: "Nusrat Jahan",
    text: "The softest ballerina flats I've ever worn. My daughter loves them!",
    rating: 5,
  },
  {
    name: "Sadia Rahman",
    text: "Beautiful finish, perfect size and fast delivery.",
    rating: 5,
  },
  {
    name: "Ayesha Siddika",
    text: "Bought these for my sister's birthday — she adored the sparkle.",
    rating: 5,
  },
  {
    name: "Farhana Akter",
    text: "Comfortable from day one, no shoe bite at all.",
    rating: 4,
  },
  {
    name: "Sumaiya Islam",
    text: "The colour looks even prettier in person. Ordering another pair.",
    rating: 5,
  },
  {
    name: "Tanjila Akter",
    text: "Perfect party shoes for my little one. Great quality for the price.",
    rating: 5,
  },
  {
    name: "Mim Chowdhury",
    text: "The team called to confirm and the parcel arrived quickly.",
    rating: 5,
  },
  {
    name: "Rima Sultana",
    text: "My go-to pair for weddings and family functions.",
    rating: 4,
  },
];

const { client, db } = await connectMongo();

try {
  const reviews = db.collection("reviews");
  const latest = await reviews.findOne(
    {},
    { sort: { position: -1 }, projection: { position: 1 } },
  );
  let nextPosition = (Number(latest?.position) || 0) + 1;

  let inserted = 0;
  let skipped = 0;

  for (const review of REVIEWS) {
    const result = await reviews.updateOne(
      { name: review.name },
      {
        $setOnInsert: {
          name: review.name,
          rating: review.rating,
          text: review.text,
          image: null,
          images: [],
          is_active: 1,
          position: nextPosition,
          created_at: new Date().toISOString(),
        },
      },
      { upsert: true },
    );

    if (result.upsertedCount > 0) {
      inserted += 1;
      nextPosition += 1;
    } else {
      skipped += 1;
    }
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        db: db.databaseName,
        inserted,
        skipped,
        total: REVIEWS.length,
      },
      null,
      2,
    ),
  );
} finally {
  await client.close();
}
