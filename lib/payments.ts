import type { Order, OrderPaymentEvent } from "./types";

/**
 * Helpers for the owner-confirmed payment history on an order.
 *
 * Orders created before `payment_events` existed still have `payment_amount`
 * and `paid_at`; the legacy fallback treats that as one confirmed payment so
 * historical revenue and receipts keep working without a migration.
 */

export type PaymentOrderLike = Pick<
  Order,
  | "total"
  | "payment_status"
  | "payment_kind"
  | "payment_amount"
  | "paid_at"
  | "payment_events"
  | "payment_updated_at"
  | "updated_at"
  | "created_at"
>;

export type PaymentState = "unpaid" | "pending" | "booking_paid" | "full_paid";

export function orderPaymentEvents(order: PaymentOrderLike): OrderPaymentEvent[] {
  const raw = Array.isArray(order.payment_events) ? order.payment_events : [];
  const events = raw
    .map((event) => {
      const amount = Number(event?.amount) || 0;
      if (amount <= 0) return null;
      return {
        kind: event?.kind === "booking" ? ("booking" as const) : ("full" as const),
        amount,
        at: String(event?.at ?? ""),
        note: event?.note ?? null,
      };
    })
    .filter((event): event is OrderPaymentEvent => Boolean(event));

  if (events.length > 0) return events;

  if (order.payment_status === "paid") {
    const amount = Number(order.payment_amount ?? order.total) || 0;
    if (amount <= 0) return [];
    return [
      {
        kind: order.payment_kind === "booking" ? "booking" : "full",
        amount,
        at: order.paid_at || order.payment_updated_at || order.updated_at || order.created_at,
        note: "Confirmed payment",
      },
    ];
  }

  return [];
}

export function paidAmountOf(order: PaymentOrderLike): number {
  return orderPaymentEvents(order).reduce((sum, event) => sum + event.amount, 0);
}

export function dueAmountOf(order: PaymentOrderLike): number {
  const total = Number(order.total) || 0;
  return Math.max(0, Math.round((total - paidAmountOf(order)) * 100) / 100);
}

export function paymentStateOf(order: PaymentOrderLike): PaymentState {
  if (order.payment_status === "pending") return "pending";
  if (order.payment_status !== "paid") return "unpaid";
  return dueAmountOf(order) > 0 ? "booking_paid" : "full_paid";
}

export function paymentStateLabel(order: PaymentOrderLike): string {
  switch (paymentStateOf(order)) {
    case "booking_paid":
      return "Booking confirmed";
    case "full_paid":
      return "Full money received";
    case "pending":
      return "Pending verification";
    default:
      return "Unpaid";
  }
}

export function paymentStateTone(
  order: PaymentOrderLike,
): "success" | "warning" | "muted" {
  switch (paymentStateOf(order)) {
    case "booking_paid":
    case "full_paid":
      return "success";
    case "pending":
      return "warning";
    default:
      return "muted";
  }
}

/** Amount the next owner action would add to confirmed revenue. */
export function remainingPaymentOf(order: PaymentOrderLike): number {
  return dueAmountOf(order);
}

export function latestPaymentAt(order: PaymentOrderLike): string | null {
  const events = orderPaymentEvents(order);
  if (events.length === 0) return null;
  return events.reduce((latest, event) => (event.at > latest ? event.at : latest), events[0].at);
}

export function paymentEventLabel(kind: OrderPaymentEvent["kind"]): string {
  return kind === "booking" ? "Booking money" : "Remaining / full payment";
}
