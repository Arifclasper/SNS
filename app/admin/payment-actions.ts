"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Order, isObjectId, toObjectId } from "@/lib/models";
import { ready } from "@/lib/mongoose";
import {
  dueAmountOf,
  orderPaymentEvents,
  paidAmountOf,
} from "@/lib/payments";
import { getOrderById, getSettings } from "@/lib/queries";
import { storeContact } from "@/lib/settings";
import { isAuthed } from "@/lib/auth";
import type { OrderPaymentEvent } from "@/lib/types";

/**
 * Owner-only payment controls for an order. The customer can submit a claim,
 * but only these actions ever confirm money, and every confirmed amount is
 * derived from the order or settings — never from the browser.
 */

async function requireAdmin() {
  if (!(await isAuthed())) redirect("/admin/login");
}

function round2(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

/** Clamps an amount to a non-negative value no larger than the order ceiling. */
function clampAmount(value: number, ceiling: number): number {
  return Math.max(0, Math.min(round2(value), round2(ceiling)));
}

/** Only the dashboard or the orders section may be used as a redirect target. */
function safeReturnTo(value: string): string {
  const raw = value.trim();
  if (raw.includes("..") || raw.includes("\\") || raw.includes("//")) {
    return "/admin/orders";
  }

  const isOrders =
    raw === "/admin/orders" ||
    raw.startsWith("/admin/orders?") ||
    raw.startsWith("/admin/orders/");

  return raw === "/admin" || isOrders ? raw : "/admin/orders";
}

function redirectWithPayment(returnTo: string, target: string): never {
  const separator = returnTo.includes("?") ? "&" : "?";
  redirect(`${returnTo}${separator}payment=${target}`);
}

function revalidatePaymentSurfaces(orderId: string, publicToken: string | null) {
  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/accounts");
  if (publicToken) revalidatePath(`/order/${publicToken}`);
  revalidatePath("/", "layout");
}

type PaymentTarget = "unpaid" | "booking" | "full" | "claimed";

function isPaymentTarget(value: string): value is PaymentTarget {
  return value === "unpaid" || value === "booking" || value === "full" || value === "claimed";
}

export async function setOrderPaymentStatus(formData: FormData): Promise<void> {
  await requireAdmin();
  await ready();

  const id = String(formData.get("id") ?? "").trim();
  const targetRaw = String(formData.get("target") ?? "").trim();
  const returnTo = safeReturnTo(String(formData.get("return_to") ?? "/admin/orders"));

  if (!isObjectId(id) || !isPaymentTarget(targetRaw)) {
    redirect("/admin/orders");
  }

  const target = targetRaw;
  const order = await getOrderById(id);
  if (!order) redirect("/admin/orders");

  const settings = await getSettings();
  const contact = storeContact(settings);

  const total = Math.max(0, round2(order.total));
  const events = orderPaymentEvents(order);
  const paidBefore = round2(paidAmountOf(order));
  const dueBefore = Math.max(0, round2(total - paidBefore));
  const now = new Date().toISOString();

  if (target === "unpaid") {
    await Order.updateOne(
      { _id: toObjectId(id) },
      {
        $set: {
          payment_events: [],
          payment_status: "due",
          payment_kind: null,
          payment_amount: null,
          paid_at: null,
          payment_updated_at: now,
          updated_at: now,
        },
      },
    );

    revalidatePaymentSurfaces(id, order.public_token);
    redirectWithPayment(returnTo, "unpaid");
  }

  // Nothing left to confirm. Keep the existing history untouched.
  if (dueBefore <= 0) {
    redirectWithPayment(returnTo, target);
  }

  let kind: OrderPaymentEvent["kind"] = "full";
  let amount = 0;
  let note = "";

  if (target === "booking") {
    kind = "booking";

    if (events.length === 0) {
      // "due or total": with no events the due equals the order total.
      amount = clampAmount(contact.bookingAmount, dueBefore || total);
      note = "Booking money confirmed by owner";
    } else {
      // Booking money is already confirmed; keep the history and just make
      // sure the order reflects the paid state.
      amount = 0;
    }
  } else if (target === "full") {
    kind = "full";
    amount = dueBefore;
    note =
      events.length === 0
        ? "Full payment confirmed by owner"
        : "Remaining payment confirmed by owner";
  } else {
    // Claimed: trust the stored claim, never the request body.
    const hasClaim =
      order.payment_status === "pending" &&
      (order.payment_kind === "booking" || order.payment_kind === "full") &&
      order.payment_amount !== null;

    if (hasClaim && order.payment_kind === "booking") {
      kind = "booking";
      amount = clampAmount(
        Number(order.payment_amount) || contact.bookingAmount,
        dueBefore,
      );
      note = "Claimed booking money confirmed by owner";
    } else if (hasClaim && order.payment_kind === "full") {
      kind = "full";
      amount = dueBefore;
      note = "Claimed full payment confirmed by owner";
    } else {
      // No usable claim — confirming falls back to the full remaining amount.
      kind = "full";
      amount = dueBefore;
      note = "Payment confirmed by owner";
    }
  }

  const nextEvents: OrderPaymentEvent[] =
    amount > 0
      ? [
          ...events,
          {
            kind,
            amount: round2(amount),
            at: now,
            note: note || null,
          },
        ]
      : [...events];

  const paidAfter = round2(
    nextEvents.reduce((sum, event) => sum + event.amount, 0),
  );

  // A zero-value confirmation would create a "paid" order with no money in
  // its history, so treat it as a no-op instead.
  if (paidAfter <= 0) {
    redirectWithPayment(returnTo, target);
  }

  await Order.updateOne(
    { _id: toObjectId(id) },
    {
      $set: {
        payment_events: nextEvents,
        payment_status: "paid",
        // A booking payment that happens to cover the whole order is really a
        // full payment, so keep the stored kind in step with the paid amount.
        payment_kind: paidAfter >= total ? "full" : kind,
        payment_amount: paidAfter,
        paid_at: nextEvents[0]?.at ?? now,
        payment_updated_at: now,
        updated_at: now,
      },
    },
  );

  revalidatePaymentSurfaces(id, order.public_token);
  redirectWithPayment(returnTo, target);
}
