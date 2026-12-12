import { ready } from "./mongoose";
import { Order as OrderModel, orderDTO } from "./models";
import {
  dueAmountOf,
  orderPaymentEvents,
} from "./payments";
import { storeDayKey } from "./order-code";
import { isAtOrAfterBaseline } from "./revenue-reset";
import { STORE_TIME_ZONE } from "./utils";
import type { Order, OrderPaymentEvent } from "./types";

/**
 * Cash-basis payment reporting for the admin dashboard and Accounts page.
 *
 * A payment only counts on the day the owner confirmed it (`payment_events.at`),
 * not on the day the order was placed. Orders created before `payment_events`
 * existed fall back to `paid_at` / `payment_amount` through
 * `orderPaymentEvents`, so historical totals keep working.
 *
 * The optional revenue baseline only hides events for reporting; no order or
 * payment document is changed.
 */

/** Inclusive `YYYY-MM-DD` bounds. Empty string means unbounded. */
export type PaymentRange = { from: string; to: string };

export type PaymentEventRow = {
  orderId: string;
  code: string;
  customerName: string;
  kind: OrderPaymentEvent["kind"];
  amount: number;
  at: string;
};

export type PaymentsReceivedResult = {
  total: number;
  booking: number;
  full: number;
  events: PaymentEventRow[];
};

export type OutstandingDueResult = {
  total: number;
  count: number;
};

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Fields every payment query needs to evaluate events and dues. */
const PAYMENT_ORDER_FIELDS = {
  code: 1,
  customer_name: 1,
  total: 1,
  payment_events: 1,
  payment_status: 1,
  payment_kind: 1,
  payment_amount: 1,
  paid_at: 1,
  payment_updated_at: 1,
  updated_at: 1,
  created_at: 1,
  public_token: 1,
} as const;

const ORDER_DAY_EXPR = {
  $dateToString: {
    format: "%Y-%m-%d",
    date: { $dateFromString: { dateString: "$created_at" } },
    timezone: STORE_TIME_ZONE,
  },
};

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

function cleanRange(range: PaymentRange): PaymentRange {
  const from = DATE_KEY_RE.test(range.from) ? range.from : "";
  const to = DATE_KEY_RE.test(range.to) ? range.to : "";
  if (from && to && from > to) return { from: to, to: from };
  return { from, to };
}

/** Store-day key for an ISO payment timestamp, with a lenient fallback. */
function eventDayKey(at: string): string {
  const value = String(at ?? "").trim();
  if (!value) return "";

  const date = new Date(value);
  if (!Number.isNaN(date.getTime())) return storeDayKey(date);

  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  return match ? match[1] : "";
}

function inRange(day: string, range: PaymentRange): boolean {
  if (!range.from && !range.to) return true;
  if (!day) return false;
  if (range.from && day < range.from) return false;
  if (range.to && day > range.to) return false;
  return true;
}

function toPaymentEventRow(order: Order, event: OrderPaymentEvent): PaymentEventRow {
  return {
    orderId: order.id,
    code: order.code,
    customerName: order.customer_name,
    kind: event.kind,
    amount: Number(event.amount) || 0,
    at: event.at,
  };
}

/**
 * Confirmed payments whose event timestamp falls inside the range. Returns
 * the cash total split by booking vs final/full payments.
 *
 * Pass the active revenue baseline to ignore payments confirmed before a
 * reporting reset. History mode passes null so every event counts again.
 */
export async function paymentsReceivedInRange(
  range: PaymentRange,
  baseline: string | null = null,
): Promise<PaymentsReceivedResult> {
  await ready();
  const bounds = cleanRange(range);

  const docs = await OrderModel.find({ payment_status: "paid" })
    .select(PAYMENT_ORDER_FIELDS)
    .lean();

  let booking = 0;
  let full = 0;
  const events: PaymentEventRow[] = [];

  for (const doc of docs as any[]) {
    const order = orderDTO(doc) as Order;
    for (const event of orderPaymentEvents(order)) {
      if (!inRange(eventDayKey(event.at), bounds)) continue;
      if (!isAtOrAfterBaseline(event.at, baseline)) continue;

      const amount = Number(event.amount) || 0;
      if (event.kind === "booking") booking += amount;
      else full += amount;
      events.push(toPaymentEventRow(order, event));
    }
  }

  events.sort((a, b) => b.at.localeCompare(a.at));

  return {
    total: roundMoney(booking + full),
    booking: roundMoney(booking),
    full: roundMoney(full),
    events,
  };
}

/**
 * Money still owed on delivery for booked orders created in the range.
 * Cancelled orders are ignored; only owner-confirmed payments count, so
 * unverified submissions do not inflate the figure.
 *
 * Deliberately not filtered by the revenue baseline: old orders keep their
 * dues after a reporting reset.
 */
export async function outstandingDueInRange(
  range: PaymentRange,
): Promise<OutstandingDueResult> {
  await ready();
  const bounds = cleanRange(range);

  const pipeline: any[] = [
    { $match: { status: { $ne: "cancelled" }, payment_status: "paid" } },
    { $addFields: { day: ORDER_DAY_EXPR } },
  ];

  if (bounds.from || bounds.to) {
    const day: Record<string, string> = {};
    if (bounds.from) day.$gte = bounds.from;
    if (bounds.to) day.$lte = bounds.to;
    pipeline.push({ $match: { day } });
  }

  pipeline.push({ $project: PAYMENT_ORDER_FIELDS });

  const docs = await OrderModel.aggregate(pipeline);
  let total = 0;
  let count = 0;

  for (const doc of docs as any[]) {
    const order = orderDTO(doc) as Order;
    const due = dueAmountOf(order);
    if (due <= 0) continue;
    total += due;
    count += 1;
  }

  return { total: roundMoney(total), count };
}

/**
 * Latest confirmed payments across orders, newest first. The optional
 * baseline hides events confirmed before a revenue reset.
 */
export async function recentPaymentEvents(
  limit = 8,
  baseline: string | null = null,
): Promise<PaymentEventRow[]> {
  await ready();
  const safeLimit = Math.min(50, Math.max(1, Math.trunc(limit) || 8));

  const docs = await OrderModel.find({ payment_status: "paid" })
    .select(PAYMENT_ORDER_FIELDS)
    .sort({ payment_updated_at: -1, paid_at: -1, updated_at: -1, created_at: -1 })
    .limit(Math.max(safeLimit * 4, 24))
    .lean();

  const events: PaymentEventRow[] = [];
  for (const doc of docs as any[]) {
    const order = orderDTO(doc) as Order;
    for (const event of orderPaymentEvents(order)) {
      if (!isAtOrAfterBaseline(event.at, baseline)) continue;
      events.push(toPaymentEventRow(order, event));
    }
  }

  events.sort((a, b) => b.at.localeCompare(a.at));
  return events.slice(0, safeLimit);
}

/**
 * Confirmed payments received from the first of the store month until today.
 * The dashboard passes the active baseline so a reset starts the visible
 * figure from zero.
 */
export async function dashboardPaymentsThisMonth(
  baseline: string | null = null,
): Promise<PaymentsReceivedResult> {
  const today = storeDayKey();
  return paymentsReceivedInRange({ from: `${today.slice(0, 8)}01`, to: today }, baseline);
}
