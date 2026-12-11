"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { Order, PaymentAttempt } from "@/lib/models";
import { ready } from "@/lib/mongoose";
import { getOrderByToken, getSettings } from "@/lib/queries";
import { normalizePhone, storeContact } from "@/lib/settings";

const MAX_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

const UNAVAILABLE_ERROR = "Online payment is currently unavailable.";
const RATE_LIMIT_ERROR =
  "Too many payment submissions. Please wait a few minutes and try again.";
const GENERIC_ERROR = "We could not submit your payment. Please try again.";

export type OrderPaymentState = {
  ok?: boolean;
  error?: string;
  fields?: { ref?: string; sender?: string };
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
 * Records a bKash/Nagad payment claim for an order. The customer never marks
 * an order paid: the amount is always taken from the order/settings, and the
 * order moves to `pending` until the owner verifies it in admin.
 */
export async function submitOrderPayment(
  _previous: OrderPaymentState,
  formData: FormData,
): Promise<OrderPaymentState> {
  const token = String(formData.get("token") ?? "").trim();
  const method = String(formData.get("method") ?? "").trim().toLowerCase();
  const kind = String(formData.get("kind") ?? "").trim().toLowerCase();
  const ref = String(formData.get("ref") ?? "").trim();
  const senderRaw = String(formData.get("sender") ?? "").trim();

  if (!token) return { error: "We could not find this order." };
  if (method !== "bkash" && method !== "nagad") {
    return { error: "Choose a payment method." };
  }
  if (kind !== "booking" && kind !== "full") {
    return { error: "Choose an amount to pay." };
  }

  try {
    await ready();

    const settings = await getSettings();
    const contact = storeContact(settings);

    if (!contact.onlinePaymentEnabled) {
      return { error: UNAVAILABLE_ERROR };
    }
    if (method === "nagad" && !contact.nagad) {
      return { error: "Nagad payment is not available right now." };
    }

    const order = await getOrderByToken(token);
    if (!order) return { error: "We could not find this order." };
    if (order.payment_status === "paid") {
      return { error: "This order is already paid." };
    }
    if (order.payment_status === "pending") {
      return { error: "This payment is already awaiting verification." };
    }

    const fields: { ref?: string; sender?: string } = {};

    if (ref.length < 6 || ref.length > 40) {
      fields.ref = "Enter the 6–40 character transaction ID from your payment.";
    }

    const sender = normalizePhone(senderRaw);
    if (sender.length < 10 || sender.length > 15) {
      fields.sender = "Enter the phone number you paid from.";
    }

    if (Object.keys(fields).length > 0) {
      return { error: "Please check the highlighted fields.", fields };
    }

    const ipHash = await hashedClientIp();
    const since = new Date(Date.now() - ATTEMPT_WINDOW_MS);

    const recentAttempts = await PaymentAttempt.countDocuments({
      ip_hash: ipHash,
      created_at: { $gte: since },
    });

    if (recentAttempts >= MAX_ATTEMPTS) {
      return { error: RATE_LIMIT_ERROR };
    }

    // Record the attempt before saving, so a burst of parallel submissions
    // still counts even if the order write is what fails.
    await PaymentAttempt.create({ ip_hash: ipHash, created_at: new Date() });

    // Never trust an amount posted by the browser.
    const amount = kind === "full" ? order.total : contact.bookingAmount;
    const now = new Date().toISOString();

    await Order.updateOne(
      { _id: order.id },
      {
        $set: {
          payment_method: method,
          payment_kind: kind,
          payment_amount: amount,
          payment_ref: ref,
          payment_sender: sender,
          payment_status: "pending",
          updated_at: now,
        },
      },
    );

    revalidatePath(`/order/${token}`);
    revalidatePath(`/admin/orders/${order.id}`);

    return { ok: true };
  } catch (error) {
    console.error("Could not submit order payment", error);
    return { error: GENERIC_ERROR };
  }
}
