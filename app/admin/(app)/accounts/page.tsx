import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { CallLink } from "@/components/admin/CallLink";
import { FreeDeliveryBadge } from "@/components/FreeDeliveryBadge";
import { LedgerForm } from "@/components/admin/LedgerForm";
import { DeleteLedgerButton } from "@/components/admin/DeleteLedgerButton";
import { RevenueResetForm } from "@/components/admin/RevenueResetForm";
import { getAccountsSummary, getProductStockOptions, listAccountOrders, listLedgerEntries } from "@/lib/queries";
import { outstandingDueInRange, paymentsReceivedInRange } from "@/lib/payment-queries";
import { getRevenueResetState } from "@/lib/revenue-reset";
import {
  formatDayKey,
  ledgerCategoryLabel,
  parseAccountsPeriod,
  type AccountsPeriod,
} from "@/lib/accounts";
import {
  formatDateTime,
  money,
  ORDER_STATUSES,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_STYLE,
} from "@/lib/utils";
import { storeDayKey } from "@/lib/order-code";

export const metadata = { title: "Accounts" };

const PERIODS: { value: AccountsPeriod; label: string }[] = [
  { value: "day", label: "Day" },
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
  { value: "range", label: "Range" },
  { value: "all", label: "All time" },
];

function Stat({
  label,
  value,
  hint,
  tone = "ink",
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "ink" | "brand" | "success" | "danger" | "warning";
}) {
  const toneClass =
    tone === "brand"
      ? "text-brand"
      : tone === "success"
        ? "text-success"
        : tone === "danger"
          ? "text-danger"
          : tone === "warning"
            ? "text-warning"
            : "text-ink";
  return (
    <div className="card p-4">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</p>
      <p className={`mt-1.5 font-display text-[22px] font-semibold tabular-nums ${toneClass}`}>
        {value}
      </p>
      {hint && <p className="mt-0.5 text-[11px] text-muted">{hint}</p>}
    </div>
  );
}

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{
    period?: string;
    d?: string;
    m?: string;
    y?: string;
    from?: string;
    to?: string;
    saved?: string;
    updated?: string;
    deleted?: string;
    error?: string;
    history?: string;
    revenue?: string;
  }>;
}) {
  const sp = await searchParams;
  const range = parseAccountsPeriod(sp);
  const includeHistory = sp.history === "1";
  const { baseline, resets } = await getRevenueResetState();
  const activeBaseline = includeHistory ? null : baseline;

  const [summary, orders, ledger, products, payments, due] = await Promise.all([
    getAccountsSummary(range, activeBaseline),
    listAccountOrders(range, 200, activeBaseline),
    listLedgerEntries(range, activeBaseline),
    getProductStockOptions(),
    paymentsReceivedInRange({ from: range.from, to: range.to }, activeBaseline),
    outstandingDueInRange({ from: range.from, to: range.to }),
  ]);

  const offlineSales = ledger
    .filter((entry) => entry.kind === "income")
    .reduce((sum, entry) => sum + entry.amount, 0);
  const expenses = ledger
    .filter((entry) => entry.kind === "expense")
    .reduce((sum, entry) => sum + entry.amount, 0);
  const net = payments.total + offlineSales - expenses;

  const query = new URLSearchParams();
  query.set("period", range.period);
  if (range.period === "day") query.set("d", range.from);
  if (range.period === "month") query.set("m", range.month);
  if (range.period === "year") query.set("y", range.year);
  if (range.period === "range") {
    query.set("from", range.from);
    query.set("to", range.to);
  }
  if (includeHistory) query.set("history", "1");
  const returnTo = `/admin/accounts?${query.toString()}`;

  // A reset should land on the baseline-only view so the owner sees the new
  // zeroed reporting straight away, even when history was open beforehand.
  const revenueQuery = new URLSearchParams(query);
  revenueQuery.delete("history");
  const revenueReturnTo = `/admin/accounts?${revenueQuery.toString()}`;

  const historyHref = (() => {
    const params = new URLSearchParams(query);
    params.set("history", "1");
    return `/admin/accounts?${params.toString()}`;
  })();
  const baselineHref = (() => {
    const params = new URLSearchParams(query);
    params.delete("history");
    return `/admin/accounts?${params.toString()}`;
  })();

  const periodHref = (period: AccountsPeriod) => {
    const params = new URLSearchParams({ period });
    if (period === "day") params.set("d", range.day);
    if (period === "month") params.set("m", range.month);
    if (period === "year") params.set("y", range.year);
    if (period === "range") {
      params.set("from", range.rangeFrom);
      params.set("to", range.rangeTo);
    }
    if (includeHistory) params.set("history", "1");
    return `/admin/accounts?${params.toString()}`;
  };

  const revenueFlash =
    sp.revenue === "reset"
      ? {
          tone: "success" as const,
          text: "Revenue reset. Reporting now starts from the new baseline; old orders, receipts and dues are unchanged.",
        }
      : sp.revenue === "restored"
        ? {
            tone: "success" as const,
            text: "Previous revenue restored. All activity is counted again and the reset is marked undone in the history.",
          }
        : sp.revenue === "wrong-password"
          ? {
              tone: "danger" as const,
              text: "Incorrect admin password. Nothing was changed.",
            }
          : sp.revenue === "no-reset"
            ? {
                tone: "danger" as const,
                text: "There is no active revenue reset to restore.",
              }
            : null;

  return (
    <>
      <PageHeader
        title="Accounts"
        description="Sales, delivery income and your own ledger of offline sales and costs."
      />

      {(sp.saved || sp.updated || sp.deleted || sp.error) && (
        <div
          className={`mb-5 rounded-[6px] border px-4 py-3 text-[13px] ${
            sp.error
              ? "border-danger/25 bg-danger-soft text-danger"
              : "border-success/25 bg-success-soft text-success"
          }`}
        >
          {sp.error
            ? "That entry could not be removed. Please try again."
            : sp.updated
              ? "Entry updated."
              : sp.saved
                ? "Entry added."
                : "Entry deleted."}
        </div>
      )}

      {revenueFlash && (
        <div
          className={`mb-5 rounded-[6px] border px-4 py-3 text-[13px] ${
            revenueFlash.tone === "danger"
              ? "border-danger/25 bg-danger-soft text-danger"
              : "border-success/25 bg-success-soft text-success"
          }`}
        >
          {revenueFlash.text}
        </div>
      )}

      <div className="mb-5">
        <div className="flex flex-wrap items-center gap-1.5">
          {PERIODS.map((item) => (
            <Link
              key={item.value}
              href={periodHref(item.value)}
              className={`rounded-[6px] px-3 py-1.5 text-[12px] font-medium ${
                range.period === item.value
                  ? "bg-ink text-white"
                  : "text-ink-soft hover:bg-raised"
              }`}
            >
              {item.label}
            </Link>
          ))}
          <span className="ml-auto text-[12px] font-medium text-muted">{range.label}</span>
        </div>

        {baseline && !includeHistory && (
          <p className="mt-1 text-right text-[11px] text-muted">
            Reporting since {formatDateTime(baseline)} · use the Revenue card below to include
            older history.
          </p>
        )}

        {range.period !== "all" && (
          <form
            action="/admin/accounts"
            className="mt-3 flex flex-wrap items-end gap-2"
          >
            <input type="hidden" name="period" value={range.period} />
            {includeHistory && <input type="hidden" name="history" value="1" />}

            {range.period === "day" && (
              <div>
                <label htmlFor="period_day" className="label">
                  Date
                </label>
                <input
                  id="period_day"
                  name="d"
                  type="date"
                  defaultValue={range.from}
                  className="input h-9 w-[170px] text-[13px]"
                />
              </div>
            )}

            {range.period === "month" && (
              <div>
                <label htmlFor="period_month" className="label">
                  Month
                </label>
                <input
                  id="period_month"
                  name="m"
                  type="month"
                  defaultValue={range.month}
                  className="input h-9 w-[170px] text-[13px]"
                />
              </div>
            )}

            {range.period === "year" && (
              <div>
                <label htmlFor="period_year" className="label">
                  Year
                </label>
                <input
                  id="period_year"
                  name="y"
                  type="number"
                  min="2000"
                  max="2100"
                  step="1"
                  defaultValue={range.year}
                  className="input h-9 w-[130px] text-[13px] tabular-nums"
                />
              </div>
            )}

            {range.period === "range" && (
              <>
                <div>
                  <label htmlFor="period_from" className="label">
                    From
                  </label>
                  <input
                    id="period_from"
                    name="from"
                    type="date"
                    defaultValue={range.from}
                    className="input h-9 w-[170px] text-[13px]"
                  />
                </div>
                <div>
                  <label htmlFor="period_to" className="label">
                    To
                  </label>
                  <input
                    id="period_to"
                    name="to"
                    type="date"
                    defaultValue={range.to}
                    className="input h-9 w-[170px] text-[13px]"
                  />
                </div>
              </>
            )}

            <button type="submit" className="btn btn-secondary btn-sm h-9">
              Show
            </button>
          </form>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Delivered orders" value={summary.orders} hint="delivered orders only" />
        <Stat
          label="Product sales"
          value={money(summary.sales)}
          hint="order totals · delivered only"
        />
        <Stat
          label="Delivery collected"
          value={money(summary.delivery)}
          hint="order totals · delivered only"
        />
        <Stat
          label="Gross (website)"
          value={money(summary.gross)}
          hint="order totals, not cash received"
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Stat
          label="Payments received"
          value={money(payments.total)}
          hint={
            includeHistory
              ? "confirmed website payments · all history"
              : baseline
                ? "confirmed website payments · after reset"
                : "confirmed website payments"
          }
          tone="success"
        />
        <Stat
          label="Due on delivery"
          value={money(due.total)}
          hint="booked orders still owing · unaffected by reset"
          tone="warning"
        />
        <Stat
          label="Other sales"
          value={money(offlineSales)}
          hint="Offline or in-person sales"
          tone="success"
        />
        <Stat label="Expenses" value={money(expenses)} hint="From your ledger" tone="danger" />
        <Stat
          label="Net earnings"
          value={money(net)}
          hint="Confirmed payments + other sales − expenses"
          tone="brand"
        />
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {ORDER_STATUSES.map((status) => (
          <span
            key={status}
            className={`rounded-[6px] px-2.5 py-1 text-[11px] font-medium ${
              ORDER_STATUS_STYLE[status] ?? "bg-raised text-muted"
            }`}
          >
            {ORDER_STATUS_LABEL[status] ?? status}{" "}
            <span className="tabular-nums opacity-70">{summary.statuses[status] ?? 0}</span>
          </span>
        ))}
      </div>

      <RevenueResetForm
        baseline={baseline}
        resets={resets}
        includeHistory={includeHistory}
        returnTo={revenueReturnTo}
        historyHref={historyHref}
        baselineHref={baselineHref}
      />

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.35fr_1fr]">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line bg-raised px-4 py-3">
            <h2 className="text-[13px] font-semibold text-ink">Orders in this period</h2>
            <Link href="/admin/orders" className="text-[12px] text-muted link-underline hover:text-ink">
              All orders
            </Link>
          </div>

          {orders.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="font-display text-xl text-ink">No orders yet</p>
              <p className="mt-1 text-[12px] text-muted">
                {baseline && !includeHistory
                  ? `No orders on or after the revenue baseline (${formatDateTime(baseline)}).`
                  : `Nothing was ordered in ${range.label}.`}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="border-b border-line text-left text-[10px] uppercase tracking-[0.12em] text-muted">
                    <th className="px-4 py-2 font-semibold">Order</th>
                    <th className="px-4 py-2 font-semibold">Customer</th>
                    <th className="px-4 py-2 font-semibold">Status</th>
                    <th className="px-4 py-2 text-right font-semibold">Products</th>
                    <th className="px-4 py-2 text-right font-semibold">Delivery</th>
                    <th className="px-4 py-2 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => {
                    const cancelled = order.status === "cancelled";
                    return (
                      <tr key={order.id} className="border-b border-line/70 last:border-0">
                        <td className="px-4 py-2.5">
                          <Link
                            href={`/admin/orders/${order.id}`}
                            className="font-medium text-ink hover:text-brand"
                          >
                            {order.code}
                          </Link>
                          <span className="mt-0.5 block text-[10px] text-muted">
                            {formatDateTime(order.created_at)}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="block text-ink">{order.customer_name}</span>
                          {order.phone && (
                            <span className="flex items-center gap-0.5 text-[10px] tabular-nums text-muted">
                              {order.phone}
                              <CallLink phone={order.phone} compact />
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-block rounded-[5px] px-2 py-0.5 text-[10px] font-medium ${
                              ORDER_STATUS_STYLE[order.status] ?? "bg-raised text-muted"
                            }`}
                          >
                            {ORDER_STATUS_LABEL[order.status] ?? order.status}
                          </span>
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right tabular-nums ${
                            cancelled ? "text-muted line-through" : "text-ink"
                          }`}
                        >
                          {money(order.subtotal)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right tabular-nums ${
                            cancelled ? "text-muted line-through" : "text-muted"
                          }`}
                        >
                          {order.free_delivery_reason === "offer" ? (
                            <FreeDeliveryBadge className={cancelled ? "opacity-60" : ""} />
                          ) : order.shipping === 0 ? (
                            "Free"
                          ) : (
                            money(order.shipping)
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-medium tabular-nums text-ink">
                          {money(order.total)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <p className="border-t border-line px-4 py-2.5 text-[11px] text-muted">
            Only delivered orders are counted in the totals. Unfinished or cancelled orders are
            listed for reference. Showing the latest {orders.length} order
            {orders.length === 1 ? "" : "s"}.
          </p>
        </section>

        <section className="space-y-4">
          <div className="card p-4">
            <h2 className="text-[13px] font-semibold text-ink">Add ledger entry</h2>
            <p className="mt-1 mb-3 text-[12px] text-muted">
              Record offline sales as income, and courier, packaging or ad payments as expenses.
            </p>
            <LedgerForm today={storeDayKey()} returnTo={returnTo} products={products} />
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-line bg-raised px-4 py-3">
              <h2 className="text-[13px] font-semibold text-ink">Ledger</h2>
              <span className="text-[11px] text-muted">{range.label}</span>
            </div>

            {ledger.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <p className="text-[13px] font-medium text-ink">Nothing recorded</p>
                <p className="mt-1 text-[11px] text-muted">
                  Add an offline sale or a cost above and it will appear here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {ledger.map((entry) => (
                  <li key={entry.id} className="flex items-start gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-ink">{entry.title}</p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {formatDayKey(entry.entry_date)} · {ledgerCategoryLabel(entry.category)}
                        {entry.product_name
                          ? ` · ${entry.product_name}${
                              [entry.color_name, entry.size].filter(Boolean).length
                                ? ` (${[entry.color_name, entry.size]
                                    .filter(Boolean)
                                    .join(" · ")})`
                                : ""
                            } × ${entry.qty}`
                          : ""}
                        {entry.note ? ` · ${entry.note}` : ""}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-[13px] font-semibold tabular-nums ${
                        entry.kind === "income" ? "text-success" : "text-danger"
                      }`}
                    >
                      {entry.kind === "income" ? "+" : "−"}
                      {money(entry.amount)}
                    </span>
                    {entry.receipt_id ? (
                      <Link
                        href={`/admin/receipts/${entry.receipt_id}`}
                        className="flex h-7 shrink-0 items-center rounded-[6px] px-2 text-[11px] font-medium text-muted transition-colors hover:bg-raised hover:text-ink"
                        aria-label={`View the receipt for ${entry.title}`}
                        title="This entry belongs to a receipt"
                      >
                        From receipt
                      </Link>
                    ) : (
                      <>
                        <Link
                          href={`/admin/accounts/${entry.id}/edit?return_to=${encodeURIComponent(returnTo)}`}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-muted transition-colors hover:bg-raised hover:text-ink"
                          aria-label={`Edit ${entry.title}`}
                          title="Edit entry"
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M12 20h9" />
                            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                          </svg>
                        </Link>
                        <DeleteLedgerButton id={entry.id} title={entry.title} returnTo={returnTo} />
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line bg-raised px-4 py-2.5 text-[12px]">
              <span className="text-muted">
                +{money(payments.total)} payments · +{money(offlineSales)} other · −
                {money(expenses)} expenses
              </span>
              <span className={`font-semibold tabular-nums ${net >= 0 ? "text-ink" : "text-danger"}`}>
                Net {money(net)}
              </span>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
