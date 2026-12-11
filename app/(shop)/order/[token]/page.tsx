import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClearCart } from "@/components/ClearCart";
import { OrderPaymentPanel } from "@/components/OrderPaymentPanel";
import { OrderStatusTimeline } from "@/components/OrderStatusTimeline";
import { PaymentNotice } from "@/components/PaymentNotice";
import { ReceiptDownload } from "@/components/ReceiptDownload";
import { getOrderByToken, getOrderItems, getSettings } from "@/lib/queries";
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
  const paidAmount =
    order.payment_status !== "due" ? order.payment_amount ?? 0 : 0;
  const remaining = Math.max(0, order.total - paidAmount);
  const paymentPill =
    order.payment_status === "paid"
      ? { label: "Paid", className: "bg-success-soft text-success" }
      : order.payment_status === "pending"
        ? { label: "Pending verification", className: "bg-warning-soft text-warning" }
        : { label: "Unpaid", className: "bg-raised text-muted" };

  return (
    <div className="mx-auto max-w-[760px] px-5 py-14">
      {placed === "1" && <ClearCart />}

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

      {order.payment_status === "paid" ? (
        <div className="mt-8 rounded-[14px] bg-success-soft px-5 py-4">
          <p className="text-[13px] font-semibold text-success">
            Payment received — thank you
          </p>
          <p className="mt-0.5 text-[12px] font-medium text-success">
            {paymentMethodLabel} · {money(order.payment_amount ?? order.total)}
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
                <p className="font-medium text-ink">{item.name}</p>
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
            <dd className="tabular-nums">{order.shipping === 0 ? "Free" : money(order.shipping)}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-muted">Payment</dt>
            <dd>
              <span className={`pill ${paymentPill.className}`}>{paymentPill.label}</span>
            </dd>
          </div>
          {paidAmount > 0 && (
            <div className="flex justify-between">
              <dt className="text-muted">
                {order.payment_status === "pending" ? "Submitted" : "Paid"}
              </dt>
              <dd className="tabular-nums">{money(paidAmount)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-line pt-2">
            <dt className="font-medium">
              {paidAmount > 0 ? "Remaining on delivery" : "Total to pay on delivery"}
            </dt>
            <dd className="font-display text-xl font-semibold tabular-nums">
              {money(paidAmount > 0 ? remaining : order.total)}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {[
          ["1", "We call you", "Within a few hours during shop time to confirm."],
          ["2", "We pack and ship", "Courier picks it up the same or next day."],
          [
            "3",
            order.payment_status === "paid" && remaining <= 0
              ? "Already paid"
              : paidAmount > 0
                ? "Pay the rest on arrival"
                : "You pay on arrival",
            order.payment_status === "paid" && remaining <= 0
              ? "No payment is needed on delivery."
              : paidAmount > 0
                ? `Pay the remaining ${money(remaining)} to the courier.`
                : "Cash to the courier. Inspect before you pay.",
          ],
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
