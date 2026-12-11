import Link from "next/link";
import { notFound } from "next/navigation";
import { CallLink } from "@/components/admin/CallLink";
import { DeleteOrderButton } from "@/components/admin/DeleteOrderButton";
import { DownloadReceiptOnLoad } from "@/components/admin/DownloadReceiptOnLoad";
import { MarkOrderSeen } from "@/components/admin/MarkOrderSeen";
import { PageHeader } from "@/components/admin/PageHeader";
import { WhatsAppButton } from "@/components/admin/WhatsAppButton";
import { getOrderById, getOrderItems } from "@/lib/queries";
import {
  saveOrderTracking,
  setOrderPaymentStatus,
  updateOrderStatus,
} from "@/app/admin/actions";
import {
  formatDateTime,
  money,
  ORDER_STATUSES,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_STYLE,
} from "@/lib/utils";
import { COURIERS } from "@/lib/config";

export const metadata = { title: "Order" };

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  cod: "Cash on delivery",
  bkash: "bKash",
  nagad: "Nagad",
};

const PAYMENT_KIND_LABEL: Record<string, string> = {
  full: "Full payment",
  booking: "Booking money",
};

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  paid: "Paid",
  pending: "Pending verification",
  due: "Unpaid",
};

const PAYMENT_STATUS_STYLE: Record<string, string> = {
  paid: "bg-success-soft text-success",
  pending: "bg-warning-soft text-warning",
  due: "bg-raised text-muted",
};

export default async function OrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    updated?: string;
    saved?: string;
    print?: string;
    error?: string;
    payment?: string;
  }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const order = await getOrderById(id);
  if (!order) notFound();

  const items = await getOrderItems(order.id);
  const itemCount = items.reduce((sum, item) => sum + item.qty, 0);

  const couriers = COURIERS;
  const courierOptions =
    order.courier && !couriers.includes(order.courier)
      ? [...couriers, order.courier]
      : couriers;

  return (
    <>
      <MarkOrderSeen orderId={order.id} />
      <div className="mb-4 flex items-center gap-3">
        <Link href="/admin/orders" className="text-[12px] text-muted hover:text-ink">
          ← Orders
        </Link>
        <span className="text-[12px] text-line-strong">/</span>
        <span className="font-mono text-[12px] text-muted">{order.code}</span>
      </div>

      <PageHeader
        title={order.customer_name}
        description={`Placed ${formatDateTime(order.created_at)} · ${itemCount} ${
          itemCount === 1 ? "item" : "items"
        }`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {order.status === "cancelled" ? (
              <span
                className="btn btn-secondary btn-sm opacity-50"
                aria-disabled="true"
                title="Reactivate this order before editing it"
              >
                Edit order
              </span>
            ) : (
              <Link
                href={`/admin/orders/${order.id}/edit`}
                className="btn btn-secondary btn-sm"
              >
                Edit order
              </Link>
            )}
            <a
              href={`/api/admin/orders/${encodeURIComponent(order.id)}/receipt?inline=1`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              Print customer (A4)
            </a>
            <a
              href={`/api/admin/orders/${encodeURIComponent(order.id)}/receipt`}
              className="btn btn-secondary btn-sm"
              download={`${order.code}.pdf`}
            >
              Download customer (A4)
            </a>
            <a
              href={`/api/admin/orders/${encodeURIComponent(order.id)}/receipt?format=mini&inline=1`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              Print mini (admin)
            </a>
            <a
              href={`/api/admin/orders/${encodeURIComponent(order.id)}/receipt?format=mini`}
              className="btn btn-secondary btn-sm"
              download={`${order.code}-mini.pdf`}
            >
              Download mini
            </a>
            {order.phone && <CallLink phone={order.phone} />}
            <WhatsAppButton order={order} />
          </div>
        }
      />

      {sp.updated && (
        <div className="mb-5 rounded-[6px] border border-success/25 bg-success-soft px-4 py-3 text-[13px] text-success">
          Order updated.
        </div>
      )}
      <DownloadReceiptOnLoad
        href={`/api/admin/orders/${encodeURIComponent(order.id)}/receipt?format=mini`}
        auto={sp.print === "1"}
      />

      {sp.saved && (
        <div className="mb-5 rounded-[6px] border border-success/25 bg-success-soft px-4 py-3 text-[13px] text-success">
          Delivery details saved. The receipt now includes the tracking ID.
        </div>
      )}
      {sp.error && (
        <div className="mb-5 rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {sp.error}
        </div>
      )}
      {sp.payment === "1" && (
        <div className="mb-5 rounded-[6px] border border-success/25 bg-success-soft px-4 py-3 text-[13px] text-success">
          Payment status updated.
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <h2 className="text-[13px] font-semibold text-ink">Items</h2>
              <span className={`pill ${ORDER_STATUS_STYLE[order.status]}`}>
                {ORDER_STATUS_LABEL[order.status]}
              </span>
            </div>

            <ul className="divide-y divide-line">
              {items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-ink">{item.name}</p>
                    <p className="text-[11px] text-muted">
                      {item.sku}
                      {item.color ? ` · ${item.color}` : ""}
                      {item.size ? ` · Size ${item.size}` : ""} · {money(item.unit_price)} each
                    </p>
                  </div>
                  <div className="flex items-center gap-6">
                    <span className="text-[12px] text-muted">× {item.qty}</span>
                    <span className="w-20 text-right text-[13px] font-semibold tabular-nums">
                      {money(item.unit_price * item.qty)}
                    </span>
                  </div>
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
                  {order.shipping === 0 ? "Free" : money(order.shipping)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between border-t border-line pt-2">
                <dt className="font-medium">Total</dt>
                <dd className="font-display text-xl font-semibold tabular-nums">
                  {money(order.total)}
                </dd>
              </div>
            </dl>
          </section>

          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">Delivery details</h2>
            <div className="mt-3 grid gap-4 text-[13px] sm:grid-cols-2">
              <div>
                <p className="text-[11px] uppercase tracking-[0.1em] text-muted">Name</p>
                <p className="mt-0.5 font-medium">{order.customer_name}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.1em] text-muted">Phone</p>
                <p className="mt-0.5 flex items-center gap-1 font-medium">
                  {order.phone}
                  {order.phone && <CallLink phone={order.phone} compact />}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-[11px] uppercase tracking-[0.1em] text-muted">Address</p>
                <p className="mt-0.5 font-medium">
                  {order.address}
                  {order.city ? `, ${order.city}` : ""}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.1em] text-muted">
                  Delivery area
                </p>
                <p className="mt-0.5 font-medium">
                  {order.delivery_zone === "outside" ? "Outside Dhaka" : "Inside Dhaka"}
                </p>
              </div>
              {order.note && (
                <div className="sm:col-span-2">
                  <p className="text-[11px] uppercase tracking-[0.1em] text-muted">Note</p>
                  <p className="mt-1 rounded-[6px] bg-raised px-3 py-2 italic text-ink-soft">
                    “{order.note}”
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-20 xl:self-start">
          <section className="card p-5">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-[13px] font-semibold text-ink">Payment</h2>
              <span className={`pill ${PAYMENT_STATUS_STYLE[order.payment_status]}`}>
                {PAYMENT_STATUS_LABEL[order.payment_status]}
              </span>
            </div>
            <dl className="mt-3 space-y-2.5 text-[13px]">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Method</dt>
                <dd className="font-medium">{PAYMENT_METHOD_LABEL[order.payment_method]}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Kind</dt>
                <dd className="font-medium">
                  {order.payment_kind ? PAYMENT_KIND_LABEL[order.payment_kind] : "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Expected / claimed amount</dt>
                <dd className="font-medium tabular-nums">
                  {order.payment_amount === null ? "—" : money(order.payment_amount)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">TrxID</dt>
                <dd
                  className={`min-w-0 break-all text-right ${
                    order.payment_ref ? "font-mono text-[12px] text-ink-soft" : "text-muted"
                  }`}
                >
                  {order.payment_ref || "Not provided"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Sender</dt>
                <dd
                  className={`text-right ${
                    order.payment_sender ? "font-medium tabular-nums" : "text-muted"
                  }`}
                >
                  {order.payment_sender || "Not provided"}
                </dd>
              </div>
              {order.paid_at && (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Paid at</dt>
                  <dd className="text-right font-medium tabular-nums">
                    {formatDateTime(order.paid_at)}
                  </dd>
                </div>
              )}
            </dl>
            <form action={setOrderPaymentStatus} className="mt-4">
              <input type="hidden" name="id" value={order.id} />
              {order.payment_status === "paid" ? (
                <button
                  type="submit"
                  name="payment_status"
                  value="due"
                  className="btn btn-secondary btn-sm"
                >
                  Mark as unpaid
                </button>
              ) : (
                <button
                  type="submit"
                  name="payment_status"
                  value="paid"
                  className="btn btn-primary btn-sm"
                >
                  Mark payment received
                </button>
              )}
            </form>
          </section>

          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">Delivery tracking</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Saved on the order and added to the receipt PDF for the shipping label.
            </p>
            <form action={saveOrderTracking} className="mt-3 space-y-3">
              <input type="hidden" name="id" value={order.id} />
              <div>
                <label htmlFor="courier" className="label">
                  Courier
                </label>
                <select
                  id="courier"
                  name="courier"
                  defaultValue={order.courier ?? ""}
                  className="input"
                >
                  <option value="">Not assigned</option>
                  {courierOptions.map((courier) => (
                    <option key={courier} value={courier}>
                      {courier}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="tracking_id" className="label">
                  Third-party delivery / fast track ID
                </label>
                <input
                  id="tracking_id"
                  name="tracking_id"
                  defaultValue={order.tracking_id ?? ""}
                  className="input font-mono text-[13px]"
                  placeholder="e.g. PTH-778812"
                  maxLength={64}
                />
                <p className="mt-1 text-[11px] text-muted">
                  Leave blank until the parcel is handed to the courier.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="submit" name="intent" value="save" className="btn btn-secondary btn-sm">
                  Save tracking
                </button>
                <button type="submit" name="intent" value="print" className="btn btn-primary btn-sm">
                  Save &amp; download mini receipt
                </button>
              </div>
            </form>
          </section>

          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">Update status</h2>
            <form action={updateOrderStatus} className="mt-3 space-y-3">
              <input type="hidden" name="id" value={order.id} />
              <select name="status" defaultValue={order.status} className="input">
                {ORDER_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {ORDER_STATUS_LABEL[value]}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn btn-primary w-full">
                Save status
              </button>
            </form>
            <p className="mt-3 text-[11px] leading-relaxed text-muted">
              Cancelling an order returns every item to stock automatically, and records it in
              the stock history.
            </p>
          </section>

          <section className="card border-danger/20 p-5">
            <h2 className="text-[13px] font-semibold text-danger">Danger zone</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Deleting this order restores stock only if the order was not already cancelled,
              and removes the sale from Accounts. This cannot be undone.
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-danger/20 bg-danger-soft/40 px-3 py-2">
              <p className="text-[12px] text-ink-soft">
                Delete order <span className="font-mono">{order.code}</span>
              </p>
              <DeleteOrderButton
                id={order.id}
                code={order.code}
                returnTo="/admin/orders"
              />
            </div>
          </section>

          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">What happens next</h2>
            <ol className="mt-3 space-y-2.5 text-[12px] text-muted">
              <li>1. Call the customer to confirm the address and time.</li>
              <li>2. Pack the items and mark the order as Confirmed.</li>
              <li>3. Hand it to the courier and mark it Shipped.</li>
              <li>4. Mark Delivered once it arrives and is paid.</li>
            </ol>
          </section>
        </aside>
      </div>
    </>
  );
}
