"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { TrackingAttempt } from "@/lib/models";
import { ready } from "@/lib/mongoose";
import { getOrderByCode } from "@/lib/queries";
import { normalizePhone } from "@/lib/settings";

const MAX_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000;

const GENERIC_LOOKUP_ERROR =
  "We could not find an order matching those details. Please check the order number and phone and try again.";
const GENERIC_ERROR = "Order tracking is temporarily unavailable. Please try again.";
const RATE_LIMIT_ERROR =
  "Too many tracking attempts. Please wait a few minutes and try again.";

/** Only the fields the customer needs to identify and follow the order. */
export type TrackedOrder = {
  code: string;
  status: string;
  total: number;
  tracking_id: string | null;
  courier: string | null;
  created_at: string;
  updated_at: string;
  public_token: string | null;
};

export type TrackState = {
  error?: string;
  fields?: { code?: string; phone?: string };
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
 * Looks up a customer order by its human-readable code, but only when the
 * phone number matches. Responses deliberately stay identical whether the
 * order is missing or the phone is wrong, so the form cannot be used to
 * enumerate orders or customer numbers.
 */
export async function trackOrder(
  _previous: TrackState,
  formData: FormData,
): Promise<TrackState> {
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  const phoneInput = String(formData.get("phone") ?? "").trim();
  const phone = normalizePhone(phoneInput);
  const fields = { code, phone: phoneInput };

  if (!code || !phoneInput) {
    return {
      error: "Enter the order number and phone number used at checkout.",
      fields,
    };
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

    if (!phone || phone.length < 6 || phone.length > 15 || code.length > 40) {
      return { error: GENERIC_LOOKUP_ERROR, fields };
    }

    const order = await getOrderByCode(code);
    if (!order || normalizePhone(order.phone) !== phone) {
      return { error: GENERIC_LOOKUP_ERROR, fields };
    }

    return {
      fields,
      order: {
        code: order.code,
        status: order.status,
        total: order.total,
        tracking_id: order.tracking_id ?? null,
        courier: order.courier ?? null,
        created_at: order.created_at,
        updated_at: order.updated_at || order.created_at,
        public_token: order.public_token ?? null,
      },
    };
  } catch (error) {
    console.error("Could not track order", error);
    return { error: GENERIC_ERROR, fields };
  }
}
