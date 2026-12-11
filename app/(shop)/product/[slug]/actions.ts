"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { Product, Review, ReviewAttempt, isObjectId, toObjectId } from "@/lib/models";
import { ready } from "@/lib/mongoose";

const MAX_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

const RATE_LIMIT_ERROR =
  "Too many review submissions. Please wait a few minutes and try again.";
const PRODUCT_ERROR = "This product is no longer available.";
const GENERIC_ERROR = "Your review could not be submitted. Please try again.";

export type ReviewSubmitState = {
  ok?: boolean;
  error?: string;
  fields?: { name?: string; text?: string };
};

/**
 * Hashes the caller's IP before it ever touches the database. The raw address
 * is only read from the proxy headers and is never stored or logged.
 */
async function hashedClientIp(): Promise<string> {
  const requestHeaders = await headers();
  const forwarded = requestHeaders.get("x-forwarded-for") ?? "";
  const ip =
    forwarded.split(",")[0]?.trim() ||
    requestHeaders.get("x-real-ip")?.trim() ||
    "unknown";

  return createHash("sha256").update(ip).digest("hex");
}

/**
 * Stores a customer review as pending. The owner has to post it from the admin
 * console before it appears on the product page. A honeypot and a per-IP rate
 * limit keep the public form from being used for spam.
 */
export async function submitProductReview(
  _previous: ReviewSubmitState,
  formData: FormData,
): Promise<ReviewSubmitState> {
  // Silently drop bots that fill the hidden field; pretend it worked.
  const honeypot = String(formData.get("website") ?? "").trim();
  if (honeypot) return { ok: true };

  const productId = String(formData.get("product_id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const text = String(formData.get("text") ?? "").trim().slice(0, 700);
  const ratingInput = String(formData.get("rating") ?? "").trim();
  const parsedRating = Math.trunc(Number(ratingInput || 5));
  const rating = Number.isFinite(parsedRating)
    ? Math.min(5, Math.max(1, parsedRating))
    : 5;

  const fields: ReviewSubmitState["fields"] = {};
  if (name.length < 2) fields.name = "Enter your name (at least 2 characters).";
  if (text.length < 5) fields.text = "Write a short review (at least 5 characters).";

  if (Object.keys(fields).length > 0) {
    return { error: "Please check the highlighted fields.", fields };
  }

  if (!isObjectId(productId)) return { error: PRODUCT_ERROR };

  try {
    await ready();

    const ipHash = await hashedClientIp();
    const since = new Date(Date.now() - ATTEMPT_WINDOW_MS);

    const recentAttempts = await ReviewAttempt.countDocuments({
      ip_hash: ipHash,
      created_at: { $gte: since },
    });

    if (recentAttempts >= MAX_ATTEMPTS) {
      return { error: RATE_LIMIT_ERROR };
    }

    await ReviewAttempt.create({ ip_hash: ipHash, created_at: new Date() });

    const product = await Product.findOne({
      _id: toObjectId(productId),
      status: "active",
    })
      .select({ _id: 1 })
      .lean();
    if (!product) return { error: PRODUCT_ERROR };

    await Review.create({
      name,
      rating,
      text,
      image: null,
      images: [],
      product_id: toObjectId(productId),
      status: "pending",
      is_active: 0,
      position: 0,
      created_at: new Date().toISOString(),
    });

    return { ok: true };
  } catch (error) {
    console.error("Could not submit product review", error);
    return { error: GENERIC_ERROR };
  }
}
