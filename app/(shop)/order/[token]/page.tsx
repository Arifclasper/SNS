import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClearCart } from "@/components/ClearCart";
import { FreeDeliveryBadge } from "@/components/FreeDeliveryBadge";
import { MetaPurchase } from "@/components/MetaPurchase";
import { OrderPaymentPanel } from "@/components/OrderPaymentPanel";
import { OrderStatusTimeline } from "@/components/OrderStatusTimeline";
import { PaymentNotice } from "@/components/PaymentNotice";
import { ReceiptDownload } from "@/components/ReceiptDownload";
import { getOrderByToken, getOrderItems, getSettings } from "@/lib/queries";
import {
  dueAmountOf,
  paidAmountOf,
  paymentStateLabel,
  paymentStateOf,
  paymentStateTone,
} from "@/lib/payments";
import { storeContact } from "@/lib/settings";
import {
  formatDateTime,
  money,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_STYLE,
} from "@/lib/utils";

export const metadata: Metadata = { title: "Order placed" };

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ placed?: string; pay?: string }>;
}) {
  const { token } = await params;
  const { placed } = await searchParams;

  const order = await getOrderByToken(token);
  if (!order) notFound();

  const items = await getOrderItems(order.id);
  const settings = await getSettings();
  const contact = storeContact(settings);
  const lastUpdated = order.updated_at || order.created_at;

  const paymentMethodLabel =
    order.payment_method === "bkash"
      ? "bKash"
      : order.payment_method === "nagad"
        ? "Nagad"
        : "Cash on delivery";
  const paymentState = paymentStateOf(order);
  const paidAmount = paidAmountOf(order);
  const dueAmount = dueAmountOf(order);
  const paymentTone = paymentStateTone(order);
  const paymentPill = {
    label: paymentStateLabel(order),
    className:
      paymentTone === "success"
        ? "bg-success-soft text-success"
        : paymentTone === "warning"
          ? "bg-warning-soft text-warning"
          : "bg-raised text-muted",
  };
  const thirdStep =
    paymentState === "full_paid"
      ? { title: "Already paid", body: "No payment is needed on delivery." }
      : paymentState === "booking_paid"
        ? {
            title: "Pay the rest on arrival",
            body: `Pay the remaining ${money(dueAmount)} to the courier.`,
          }
        : paymentState === "pending"
          ? {
              title: "Payment under review",
              body: "We are verifying your payment. Keep your TrxID handy and pay any remaining amount on delivery once it is confirmed.",
            }
          : {
              title: "You pay on arrival",
              body: "Cash to the courier. Inspect before you pay.",
            };

  return (
    <div className="mx-auto max-w-[760px] px-5 py-14">
      {placed === "1" && (
        <>
          <ClearCart />
          <MetaPurchase
            orderCode={order.code}
            value={order.total}
            contentIds={items
              .map((item) => item.product_id)
              .filter((id): id is string => Boolean(id))}
            numItems={items.reduce((count, item) => count + item.qty, 0)}
          />
        </>
      )}

      <div className="text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success-soft text-success">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="m5 12 5 5L20 7" />
          </svg>
        </div>
        <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
          Order {order.code}
        </p>
        <h1 className="mt-2 font-display text-[36px] font-semibold text-ink">
          Thank you — it is in.
        </h1>
        <p className="mx-auto mt-3 max-w-[46ch] text-[14px] leading-relaxed text-muted">
          We have your order and will call{" "}
          <span className="font-medium text-ink">{order.phone}</span> shortly to confirm the
          address and delivery time.
        </p>
      </div>

      {paymentState === "booking_paid" || paymentState === "full_paid" ? (
        <div className="mt-8 rounded-[14px] bg-success-soft px-5 py-4">
          <p className="text-[13px] font-semibold text-success">
            {paymentState === "full_paid"
              ? "✓ Full money received"
              : "✓ Booking confirmed"}
          </p>
          <p className="mt-0.5 text-[12px] font-medium text-success">
            {paymentState === "full_paid"
              ? `Paid ${money(paidAmount)} · Nothing due`
              : `Paid ${money(paidAmount)} · Due ${money(dueAmount)} on delivery`}
          </p>
        </div>
      ) : paymentState === "pending" ? (
        <div className="mt-8 rounded-[14px] border border-warning/25 bg-warning-soft px-5 py-4">
          <p className="text-[13px] font-semibold text-warning">
            Payment pending verification
          </p>
          <p className="mt-0.5 text-[12px] font-medium text-warning">
            We have your {paymentMethodLabel} payment details and will confirm them
            shortly. You can pay any remaining amount on delivery.
          </p>
        </div>
      ) : contact.onlinePaymentEnabled ? (
        <>
          <div className="mt-8">
            <PaymentNotice contact={contact} orderCode={order.code} />
          </div>
          <div className="mt-4" id="pay">
            <OrderPaymentPanel
              token={order.public_token ?? token}
              total={order.total}
              bookingAmount={contact.bookingAmount}
              bkashDisplay={contact.bkashDisplay}
              nagadDisplay={contact.nagadDisplay}
              nagadEnabled={Boolean(contact.nagad)}
              paymentStatus={order.payment_status}
              initialOpen={false}
            />
          </div>
        </>
      ) : null}

      {order.has_preorder && (
        <div className="mt-6 rounded-[14px] border border-warning/25 bg-warning-soft px-5 py-4">
          <p className="text-[13px] font-semibold text-warning">Pre-order</p>
          <p className="mt-0.5 text-[12px] font-medium text-warning">
            One or more items in this order are pre-orders. We will dispatch them as
            soon as stock arrives; the rest of your order may ship first.
          </p>
        </div>
      )}

      <ReceiptDownload
        token={order.public_token ?? token}
        code={order.code}
        trackingId={order.tracking_id}
        step={contact.onlinePaymentEnabled ? 3 : null}
      />

      <div className="mt-10 card overflow-hidden">
        <div className="border-b border-line bg-raised px-5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[12px] text-muted">
              Placed {formatDateTime(order.created_at)}
            </span>
            <span
              className={`pill ${
                ORDER_STATUS_STYLE[order.status] ?? "bg-raised text-muted"
              }`}
            >
              {ORDER_STATUS_LABEL[order.status] ?? order.status}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-muted">
            Last updated {formatDateTime(lastUpdated)}
          </p>
        </div>

        <div className="border-b border-line px-5 py-4">
          <OrderStatusTimeline status={order.status} />
        </div>

        <ul className="divide-y divide-line px-5">
          {items.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-4 py-3.5 text-[13px]">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-1.5 font-medium text-ink">
                  {item.name}
                  {item.preorder && (
                    <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-semibold text-warning">
                      Pre-order
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-muted">
                  {item.sku}
                  {item.color ? ` · ${item.color}` : ""}
                  {item.size ? ` · Size ${item.size}` : ""} · {item.qty} ×{" "}
                  {money(item.unit_price)}
                </p>
              </div>
              <span className="font-medium tabular-nums">{money(item.unit_price * item.qty)}</span>
            </li>
          ))}
        </ul>

        <dl className="space-y-2 border-t border-line px-5 py-4 text-[13px]">
          <div className="flex justify-between">
            <dt className="text-muted">Subtotal</dt>
            <dd className="tabular-nums">{money(order.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted">Delivery</dt>
            <dd className="tabular-nums">
              {order.free_delivery_reason === "offer" ? (
                <FreeDeliveryBadge />
              ) : order.shipping === 0 ? (
                "Free"
              ) : (
                money(order.shipping)
              )}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-muted">Payment</dt>
            <dd>
              <span className={`pill ${paymentPill.className}`}>{paymentPill.label}</span>
            </dd>
          </div>
          {paymentState === "pending" &&
            order.payment_amount !== null &&
            order.payment_amount > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted">Submitted</dt>
                <dd className="tabular-nums">{money(order.payment_amount)}</dd>
              </div>
            )}
          {(paymentState === "booking_paid" || paymentState === "full_paid") &&
            paidAmount > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted">Paid</dt>
                <dd className="tabular-nums">{money(paidAmount)}</dd>
              </div>
            )}
          <div className="flex items-baseline justify-between border-t border-line pt-2">
            <dt className="font-medium">
              {paymentState === "booking_paid" || paymentState === "full_paid"
                ? "Remaining on delivery"
                : "Total to pay on delivery"}
            </dt>
            <dd className="font-display text-xl font-semibold tabular-nums">
              {money(
                paymentState === "booking_paid" || paymentState === "full_paid"
                  ? dueAmount
                  : order.total,
              )}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {[
          ["1", "We call you", "Within a few hours during shop time to confirm."],
          ["2", "We pack and ship", "Courier picks it up the same or next day."],
          ["3", thirdStep.title, thirdStep.body],
        ].map(([step, title, body]) => (
          <div key={step} className="rounded-[6px] border border-line p-4">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand text-[11px] font-semibold text-on-brand">
              {step}
            </span>
            <h3 className="mt-2 text-[13px] font-semibold text-ink">{title}</h3>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">{body}</p>
          </div>
        ))}
      </div>

      <div className="mt-10 rounded-[6px] bg-raised px-5 py-4 text-[13px] leading-relaxed text-muted">
        <p className="font-medium text-ink">Delivering to</p>
        <p className="mt-1">
          {order.customer_name}
          <br />
          {order.address}
          {order.city ? `, ${order.city}` : ""}
          <br />
          {order.phone}
        </p>
        {order.note && <p className="mt-2 italic">“{order.note}”</p>}
        {(order.courier || order.tracking_id) && (
          <p className="mt-2">
            {order.courier ? `${order.courier} · ` : ""}
            Tracking: <span className="font-mono">{order.tracking_id ?? "—"}</span>
          </p>
        )}
      </div>

      <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Link href="/products" className="btn btn-secondary">
          Continue shopping
        </Link>
        <Link
          href="/track"
          className="text-[13px] font-medium text-brand transition-colors hover:text-brand-hover"
        >
          Track order
        </Link>
        <Link
          href={`/contact?order=${encodeURIComponent(order.code)}`}
          className="btn btn-secondary btn-sm"
        >
          Ask about this order
        </Link>
      </div>
    </div>
  );
}
