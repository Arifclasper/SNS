import Link from "next/link";
import { notFound } from "next/navigation";
import { CallLink } from "@/components/admin/CallLink";
import { CourierPicker } from "@/components/admin/CourierPicker";
import { DeleteOrderButton } from "@/components/admin/DeleteOrderButton";
import { DownloadReceiptOnLoad } from "@/components/admin/DownloadReceiptOnLoad";
import { MarkOrderSeen } from "@/components/admin/MarkOrderSeen";
import { OrderPaymentControls } from "@/components/admin/OrderPaymentControls";
import { PaymentQuickActions } from "@/components/admin/PaymentQuickActions";
import { PageHeader } from "@/components/admin/PageHeader";
import { WhatsAppButton } from "@/components/admin/WhatsAppButton";
import { FreeDeliveryBadge } from "@/components/FreeDeliveryBadge";
import { getOrderById, getOrderItems, getSettings } from "@/lib/queries";
import { updateOrderStatus } from "@/app/admin/actions";
import { saveOrderTrackingAndPrint, saveOrderTrackingCustom } from "@/app/admin/courier-actions";
import {
  formatDateTime,
  money,
  ORDER_STATUSES,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_STYLE,
} from "@/lib/utils";
import { parseCourierCompanies } from "@/lib/settings";

export const metadata = { title: "Order" };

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

  const [items, settings] = await Promise.all([
    getOrderItems(order.id),
    getSettings(),
  ]);
  const couriers = parseCourierCompanies(settings);
  const itemCount = items.reduce((sum, item) => sum + item.qty, 0);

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
        }${order.has_preorder ? " · Pre-order" : ""}`}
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
      {sp.payment && (
        <div className="mb-5 rounded-[6px] border border-success/25 bg-success-soft px-4 py-3 text-[13px] text-success">
          {sp.payment === "booking"
            ? "Booking money confirmed."
            : sp.payment === "full"
              ? "Full payment confirmed."
              : sp.payment === "unpaid"
                ? "Order marked unpaid."
                : sp.payment === "claimed"
                  ? "Claimed payment confirmed."
                  : "Payment status updated."}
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
                    <p className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-ink">
                      {item.name}
                      {item.preorder && (
                        <span className="pill bg-warning-soft text-warning">
                          Pre-order
                        </span>
                      )}
                    </p>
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

            {order.has_preorder && (
              <p className="border-t border-line bg-warning-soft/50 px-5 py-2.5 text-[11px] font-medium leading-relaxed text-warning">
                Pre-order lines were accepted without deducting stock. Cancelling,
                editing or deleting this order will not return stock for them.
              </p>
            )}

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
          <OrderPaymentControls order={order} returnTo={`/admin/orders/${order.id}`} />

          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">Delivery tracking</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Saved on the order and added to the receipt PDF for the shipping label.
            </p>
            <form action={saveOrderTrackingCustom} className="mt-3 space-y-3">
              <input type="hidden" name="id" value={order.id} />
              <CourierPicker initialCourier={order.courier} couriers={couriers} />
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
                  Required when a courier is selected. Leave blank with “Not assigned”
                  until the parcel is handed over.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="submit" className="btn btn-secondary btn-sm">
                  Save tracking
                </button>
                <button
                  type="submit"
                  formAction={saveOrderTrackingAndPrint}
                  className="btn btn-primary btn-sm"
                >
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

            <div className="mt-4 border-t border-line pt-4">
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                Payment
              </h3>
              <div className="mt-2">
                <PaymentQuickActions
                  order={order}
                  returnTo={`/admin/orders/${order.id}`}
                />
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                Booking paid adds only the booking money to revenue. Mark remaining paid
                adds the balance. Full details and history are in the Payment card above.
              </p>
            </div>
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
