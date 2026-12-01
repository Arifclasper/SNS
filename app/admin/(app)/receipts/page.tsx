import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { CallLink } from "@/components/admin/CallLink";
import { DeleteReceiptButton } from "@/components/admin/DeleteReceiptButton";
import { listManualReceipts } from "@/lib/queries";
import { formatDayKey } from "@/lib/accounts";
import { money } from "@/lib/utils";

export const metadata = { title: "Receipts" };

export default async function ReceiptsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const page = Math.max(1, Number(sp.page) || 1);
  const result = await listManualReceipts({ q, page });

  const pageHref = (n: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (n > 1) params.set("page", String(n));
    return `/admin/receipts${params.toString() ? `?${params}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Receipts"
        description="Customer receipts you created manually for walk-in and offline sales."
        action={
          <Link href="/admin/receipts/new" className="btn btn-primary btn-sm">
            + Create receipt
          </Link>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <p className="text-[12px] text-muted">
          {result.total} receipt{result.total === 1 ? "" : "s"}
        </p>
        <form className="ml-auto flex items-center gap-2" action="/admin/receipts">
          <input
            name="q"
            defaultValue={q}
            className="input h-8 w-[250px] text-[12px]"
            placeholder="Receipt, tracking, name or phone…"
          />
          <button type="submit" className="btn btn-secondary btn-sm h-8">
            Search
          </button>
        </form>
      </div>

      <div className="card overflow-hidden">
        {result.rows.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <p className="font-display text-xl text-ink">
              {q ? "No matching receipts" : "No receipts yet"}
            </p>
            <p className="mt-1 text-[12px] text-muted">
              {q
                ? "Try a different receipt number, tracking number, customer name or phone."
                : "Create a receipt for a customer and it will appear here."}
            </p>
            {q ? (
              <Link href="/admin/receipts" className="btn btn-secondary btn-sm mt-4">
                Clear search
              </Link>
            ) : (
              <Link href="/admin/receipts/new" className="btn btn-secondary btn-sm mt-4">
                Create the first receipt
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[1040px]">
              <thead>
                <tr>
                  <th>Receipt</th>
                  <th>Tracking no.</th>
                  <th>Customer</th>
                  <th className="text-center">Items</th>
                  <th>Date</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">PDF</th>
                  <th className="text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((receipt) => {
                  const itemCount = receipt.items.reduce((sum, item) => sum + item.qty, 0);
                  const itemsSummary = receipt.items
                    .map((item) => {
                      const size = (item as typeof item & { size?: string | null }).size;
                      return size && !item.description.includes(size)
                        ? `${item.description} · ${size}`
                        : item.description;
                    })
                    .join(" · ");
                  return (
                    <tr key={receipt.id}>
                      <td>
                        <Link
                          href={`/admin/receipts/${receipt.id}`}
                          className="font-mono text-[11px] font-medium text-ink hover:text-brand"
                        >
                          {receipt.receipt_no}
                        </Link>
                      </td>
                      <td>
                        <Link
                          href={`/admin/receipts/${receipt.id}`}
                          className="text-[13px] font-semibold text-ink hover:text-brand"
                        >
                          {receipt.tracking_no}
                        </Link>
                      </td>
                      <td>
                        <p className="text-[13px] font-medium text-ink">
                          {receipt.customer_name || "Walk-in customer"}
                        </p>
                        {receipt.phone && (
                          <span className="mt-0.5 flex items-center gap-0.5 text-[10px] tabular-nums text-muted">
                            {receipt.phone}
                            <CallLink phone={receipt.phone} compact />
                          </span>
                        )}
                      </td>
                      <td className="text-center text-[12px] tabular-nums text-ink-soft">
                        <p>{itemCount}</p>
                        {itemsSummary && (
                          <p className="mx-auto mt-0.5 max-w-[190px] truncate text-[10px] font-normal text-muted">
                            {itemsSummary}
                          </p>
                        )}
                      </td>
                      <td className="text-[12px] text-muted">
                        {formatDayKey(receipt.entry_date)}
                      </td>
                      <td className="text-right text-[13px] font-semibold tabular-nums text-ink">
                        {money(receipt.total)}
                      </td>
                      <td className="text-right">
                        <div className="flex items-center justify-end gap-2 whitespace-nowrap text-[11px]">
                          <a
                            href={`/api/admin/receipts/${encodeURIComponent(receipt.id)}/receipt?inline=1`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-muted hover:text-ink"
                          >
                            Print
                          </a>
                          <a
                            href={`/api/admin/receipts/${encodeURIComponent(receipt.id)}/receipt?format=mini&inline=1`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-muted hover:text-ink"
                            title="Print mini receipt (80mm)"
                          >
                            Mini
                          </a>
                          <a
                            href={`/api/admin/receipts/${encodeURIComponent(receipt.id)}/receipt`}
                            download={`${receipt.receipt_no}.pdf`}
                            className="text-brand hover:text-brand-hover"
                          >
                            Download
                          </a>
                          <Link
                            href={`/admin/receipts/${receipt.id}/edit`}
                            className="text-muted hover:text-ink"
                          >
                            Edit
                          </Link>
                        </div>
                      </td>
                      <td className="text-right">
                        <div className="flex justify-end">
                          <DeleteReceiptButton
                            id={receipt.id}
                            returnTo={pageHref(result.page)}
                            label={`Delete receipt ${receipt.receipt_no}`}
                            compact
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {result.pages > 1 && (
        <nav className="mt-5 flex items-center justify-between" aria-label="Pagination">
          <p className="text-[12px] text-muted">
            Page {result.page} of {result.pages}
          </p>
          <div className="flex items-center gap-1">
            {Array.from({ length: result.pages }, (_, index) => index + 1).map((n) => (
              <Link
                key={n}
                href={pageHref(n)}
                aria-current={n === result.page ? "page" : undefined}
                className={`flex h-8 min-w-8 items-center justify-center rounded-[6px] px-2 text-[12px] font-medium ${
                  n === result.page ? "bg-ink text-white" : "text-ink-soft hover:bg-raised"
                }`}
              >
                {n}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </>
  );
}
