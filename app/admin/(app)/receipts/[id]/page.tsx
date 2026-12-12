import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/PageHeader";
import { CallLink } from "@/components/admin/CallLink";
import { DeleteReceiptButton } from "@/components/admin/DeleteReceiptButton";
import { getManualReceiptById } from "@/lib/queries";
import { formatDayKey } from "@/lib/accounts";
import { formatDateTime, money } from "@/lib/utils";

export const metadata = { title: "Receipt" };

export default async function ReceiptDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const receipt = await getManualReceiptById(id);
  if (!receipt) notFound();

  const itemCount = receipt.items.reduce((sum, item) => sum + item.qty, 0);
  const deliveryZoneLabel =
    receipt.delivery_zone === "free"
      ? "Free delivery"
      : receipt.delivery_zone === "outside"
        ? "Outside Dhaka"
        : "Inside Dhaka";

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <Link href="/admin/receipts" className="text-[12px] text-muted hover:text-ink">
          ← Receipts
        </Link>
        <span className="text-[12px] text-line-strong">/</span>
        <span className="font-mono text-[12px] text-muted">{receipt.receipt_no}</span>
      </div>

      <PageHeader
        title={receipt.customer_name || "Walk-in customer"}
        description={`Receipt ${receipt.receipt_no} · ${formatDayKey(receipt.entry_date)} · ${itemCount} ${
          itemCount === 1 ? "item" : "items"
        }`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/admin/receipts/${receipt.id}/edit`}
              className="btn btn-secondary btn-sm"
            >
              Edit receipt
            </Link>
            <a
              href={`/api/admin/receipts/${encodeURIComponent(receipt.id)}/receipt?inline=1`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              Print customer (A4)
            </a>
            <a
              href={`/api/admin/receipts/${encodeURIComponent(receipt.id)}/receipt`}
              className="btn btn-secondary btn-sm"
              download={`${receipt.receipt_no}.pdf`}
            >
              Download customer (A4)
            </a>
            <a
              href={`/api/admin/receipts/${encodeURIComponent(receipt.id)}/receipt?format=mini&inline=1`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              Print mini (admin)
            </a>
            <a
              href={`/api/admin/receipts/${encodeURIComponent(receipt.id)}/receipt?format=mini`}
              className="btn btn-secondary btn-sm"
              download={`${receipt.receipt_no}-mini.pdf`}
            >
              Download mini
            </a>
            <DeleteReceiptButton id={receipt.id} returnTo="/admin/receipts" />
          </div>
        }
      />

      {sp.saved && (
        <div className="mb-5 rounded-[6px] border border-success/25 bg-success-soft px-4 py-3 text-[13px] text-success">
          Receipt saved. You can print or download it now.
        </div>
      )}

      <section className="card mb-6 p-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
          Tracking number
        </p>
        <p className="mt-1 break-all font-display text-[32px] font-semibold leading-tight text-brand">
          {receipt.tracking_no}
        </p>
        <p className="mt-2 font-mono text-[11px] text-muted">
          Receipt no. {receipt.receipt_no}
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 className="text-[13px] font-semibold text-ink">Items</h2>
            <span className="text-[11px] text-muted">
              {money(receipt.total)} total
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="data-table min-w-[520px]">
              <thead>
                <tr>
                  <th>Item</th>
                  <th className="text-center">Qty</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {receipt.items.map((rawItem, index) => {
                  const item = rawItem as typeof rawItem & { size?: string | null };
                  const variantLabel = [item.color_name, item.size]
                    .filter((part) => Boolean(part))
                    .join(" · ");
                  return (
                    <tr key={`${item.description}-${index}`}>
                      <td>
                        <p className="text-[13px] font-medium text-ink">{item.description}</p>
                        {variantLabel && (
                          <p className="mt-0.5 text-[11px] text-muted">{variantLabel}</p>
                        )}
                      </td>
                      <td className="text-center text-[12px] tabular-nums text-ink-soft">
                        {item.qty}
                      </td>
                      <td className="text-right text-[13px] tabular-nums text-ink">
                        {money(item.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="border-t border-line bg-raised px-5 py-3">
            <div className="flex items-center justify-between text-[12px] text-muted">
              <span>Items subtotal</span>
              <span className="tabular-nums text-ink">{money(receipt.subtotal)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[12px] text-muted">
              <span>
                Delivery fee (
                {deliveryZoneLabel})
              </span>
              <span className="tabular-nums text-ink">
                {receipt.delivery_fee === 0 ? "Free" : money(receipt.delivery_fee)}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                Total
              </span>
              <span className="font-display text-[20px] font-semibold tabular-nums text-brand">
                {money(receipt.total)}
              </span>
            </div>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-[13px] font-semibold text-ink">Customer</h2>
          <dl className="mt-3 space-y-3 text-[12px]">
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                Name
              </dt>
              <dd className="mt-0.5 text-[13px] text-ink">
                {receipt.customer_name || "Not provided"}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                Phone
              </dt>
              <dd className="mt-0.5 flex items-center gap-1 text-[13px] tabular-nums text-ink">
                {receipt.phone || "Not provided"}
                {receipt.phone && <CallLink phone={receipt.phone} compact />}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                Delivery location
              </dt>
              <dd className="mt-0.5 whitespace-pre-line text-[13px] text-ink">
                {receipt.delivery_address || "Not provided"}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                Delivery area
              </dt>
              <dd className="mt-0.5 text-[13px] text-ink">
                {deliveryZoneLabel}
                {" · "}
                {receipt.delivery_fee === 0 ? "Free" : money(receipt.delivery_fee)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                Receipt date
              </dt>
              <dd className="mt-0.5 text-[13px] text-ink">
                {formatDayKey(receipt.entry_date)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                Created
              </dt>
              <dd className="mt-0.5 text-[13px] text-ink">
                {formatDateTime(receipt.created_at)}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </>
  );
}
