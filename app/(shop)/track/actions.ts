"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { TrackingAttempt } from "@/lib/models";
import { ready } from "@/lib/mongoose";
import { getOrderByCode } from "@/lib/queries";

const MAX_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000;

const LOOKUP_ERROR =
  "We could not find an order with that number. Please check it and try again.";
const GENERIC_ERROR = "Order tracking is temporarily unavailable. Please try again.";
const RATE_LIMIT_ERROR =
  "Too many tracking attempts. Please wait a few minutes and try again.";

/**
 * Only the fields the customer needs to follow the order. The lookup is
 * deliberately *not* allowed to reveal names, phone numbers, addresses, order
 * totals or the private order token: anyone who guesses a sequential order
 * code could otherwise read another customer's details.
 */
export type TrackedOrder = {
  code: string;
  status: string;
  tracking_id: string | null;
  courier: string | null;
  created_at: string;
  updated_at: string;
};

export type TrackState = {
  error?: string;
  fields?: { code?: string };
  order?: TrackedOrder;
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
 * Looks up a customer order by its human-readable code. No phone number is
 * required. A per-IP rate limit keeps bulk guessing impractical, and the
 * response is limited to tracking-safe fields.
 */
export async function trackOrder(
  _previous: TrackState,
  formData: FormData,
): Promise<TrackState> {
  const code = String(formData.get("code") ?? "")
    .replace(/\s+/g, "")
    .trim()
    .toUpperCase();
  const fields = { code };

  if (!code) {
    return { error: "Enter your order number.", fields };
  }

  if (code.length > 40) {
    return { error: LOOKUP_ERROR, fields };
  }

  try {
    await ready();

    const ipHash = await hashedClientIp();
    const since = new Date(Date.now() - ATTEMPT_WINDOW_MS);

    const recentAttempts = await TrackingAttempt.countDocuments({
      ip_hash: ipHash,
      created_at: { $gte: since },
    });

    if (recentAttempts >= MAX_ATTEMPTS) {
      return { error: RATE_LIMIT_ERROR, fields };
    }

    await TrackingAttempt.create({ ip_hash: ipHash, created_at: new Date() });

    const order = await getOrderByCode(code);
    if (!order) {
      return { error: LOOKUP_ERROR, fields };
    }

    return {
      fields,
      order: {
        code: order.code,
        status: order.status,
        tracking_id: order.tracking_id ?? null,
        courier: order.courier ?? null,
        created_at: order.created_at,
        updated_at: order.updated_at || order.created_at,
      },
    };
  } catch (error) {
    console.error("Could not track order", error);
    return { error: GENERIC_ERROR, fields };
  }
}
