import Link from "next/link";
import { AdminImage } from "@/components/admin/AdminImage";
import { PageHeader } from "@/components/admin/PageHeader";
import { VisitorTrendChart } from "@/components/admin/VisitorTrendChart";
import { CallLink } from "@/components/admin/CallLink";
import { DeleteLedgerButton } from "@/components/admin/DeleteLedgerButton";
import { DeleteOrderButton } from "@/components/admin/DeleteOrderButton";
import { DeleteReceiptButton } from "@/components/admin/DeleteReceiptButton";
import { WhatsAppButton } from "@/components/admin/WhatsAppButton";
import { PaymentQuickActions } from "@/components/admin/PaymentQuickActions";
import { ProductArt } from "@/components/ProductArt";
import { getDashboard, getSettings, getVisitorChart } from "@/lib/queries";
import { dashboardPaymentsThisMonth, recentPaymentEvents } from "@/lib/payment-queries";
import type { PaymentEventRow } from "@/lib/payment-queries";
import {
  isAtOrAfterBaseline,
  isDayOnOrAfterBaseline,
  revenueBaselineFromSettings,
} from "@/lib/revenue-reset";
import {
  dueAmountOf,
  paidAmountOf,
  paymentEventLabel,
  paymentStateLabel,
  paymentStateOf,
  paymentStateTone,
} from "@/lib/payments";
import { unreadMessageCount } from "@/lib/messages";
import { formatDayKey, ledgerCategoryLabel } from "@/lib/accounts";
import type { LedgerEntry, ManualReceipt, Order } from "@/lib/types";
import {
  formatDate,
  money,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_STYLE,
  STORE_TIME_ZONE,
} from "@/lib/utils";
import { STORE_DATE_LOCALE } from "@/lib/config";

const ACTIVITY_GRID =
  "grid grid-cols-[minmax(0,1.4fr)_2.5rem_minmax(0,1fr)_13rem] items-center gap-2";

type DashboardActivity =
  | { kind: "order"; at: string; order: Order & { item_count: number } }
  | { kind: "receipt"; at: string; receipt: ManualReceipt }
  | { kind: "income"; at: string; entry: LedgerEntry }
  | { kind: "expense"; at: string; entry: LedgerEntry }
  | { kind: "payment"; at: string; payment: PaymentEventRow };

export default async function AdminDashboard({
  searchParams,
}: {
  searchParams: Promise<{
    deleted?: string;
    error?: string;
    chart?: string;
    chartValue?: string;
    payment?: string;
  }>;
}) {
  const sp = await searchParams;
  const settings = await getSettings();
  const revenueBaseline = revenueBaselineFromSettings(settings);

  const [data, chart, unreadMessages, monthPayments, recentPayments] = await Promise.all([
    getDashboard(),
    getVisitorChart(sp.chart, sp.chartValue),
    unreadMessageCount().catch(() => 0),
    dashboardPaymentsThisMonth(revenueBaseline),
    recentPaymentEvents(8, revenueBaseline),
  ]);

  const adminName = settings.admin_name?.trim() || "Owner";
  const adminAvatar = settings.admin_avatar ?? "";
  const storeLogo = settings.store_logo?.trim() ?? "";
  const adminInitial = adminName.slice(0, 1).toUpperCase();

  const activities: DashboardActivity[] = [
    ...data.recentOrders.map((order) => ({
      kind: "order" as const,
      at: order.created_at,
      order,
    })),
    // Financial activity respects the revenue baseline; the order feed above
    // stays operational so no unshipped order disappears.
    ...data.recentReceipts
      .filter(
        (receipt) =>
          isDayOnOrAfterBaseline(receipt.entry_date, revenueBaseline) &&
          isAtOrAfterBaseline(receipt.created_at, revenueBaseline),
      )
      .map((receipt) => ({
        kind: "receipt" as const,
        at: receipt.created_at,
        receipt,
      })),
    ...data.recentIncome
      .filter(
        (entry) =>
          isDayOnOrAfterBaseline(entry.entry_date, revenueBaseline) &&
          isAtOrAfterBaseline(entry.created_at, revenueBaseline),
      )
      .map((entry) => ({
        kind: "income" as const,
        at: entry.created_at,
        entry,
      })),
    ...data.recentExpenses
      .filter(
        (entry) =>
          isDayOnOrAfterBaseline(entry.entry_date, revenueBaseline) &&
          isAtOrAfterBaseline(entry.created_at, revenueBaseline),
      )
      .map((entry) => ({
        kind: "expense" as const,
        at: entry.created_at,
        entry,
      })),
    ...recentPayments.map((payment) => ({
      kind: "payment" as const,
      at: payment.at,
      payment,
    })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 10);

  const stats = [
    {
      label: "Products",
      value: String(data.productCount),
      hint: `${data.categoryCount} categories`,
      href: "/admin/products",
      tone: "text-ink",
    },
    {
      label: "Low stock",
      value: String(data.lowStock),
      hint: "at or below threshold",
      href: "/admin/stock?stock=low",
      tone: data.lowStock > 0 ? "text-warning" : "text-ink",
    },
    {
      label: "Out of stock",
      value: String(data.outOfStock),
      hint: "needs restocking",
      href: "/admin/stock?stock=out",
      tone: data.outOfStock > 0 ? "text-danger" : "text-ink",
    },
    {
      label: "New orders",
      value: String(data.newOrders),
      hint: "waiting to confirm",
      href: "/admin/orders?status=new",
      tone: data.newOrders > 0 ? "text-brand" : "text-ink",
    },
    {
      label: "Pre-orders",
      value: String(data.preorderOrders),
      hint: "waiting for stock",
      href: "/admin/orders?preorder=1",
      tone: data.preorderOrders > 0 ? "text-brand" : "text-ink",
    },
    {
      label: "Manual orders",
      value: String(data.manualOrders),
      hint: "offline / manual receipts",
      href: "/admin/receipts",
      tone: data.manualOrders > 0 ? "text-brand" : "text-ink",
    },
    {
      label: "Visitors today",
      value: String(data.visitorsToday),
      hint: "people exploring now",
      href: "/admin/analytics",
      tone: data.visitorsToday > 0 ? "text-brand" : "text-ink",
    },
    {
      label: "Pending reviews",
      value: String(data.pendingReviews),
      hint: "waiting for approval",
      href: "/admin/reviews",
      tone: data.pendingReviews > 0 ? "text-warning" : "text-ink",
    },
    {
      label: "Payments received",
      value: money(monthPayments.total),
      hint: revenueBaseline ? "confirmed payments · after reset" : "confirmed payments",
      href: "/admin/accounts",
      tone: "text-success",
    },
  ];

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={new Date().toLocaleDateString(STORE_DATE_LOCALE, {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
          timeZone: STORE_TIME_ZONE,
        })}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/admin/receipts/new" className="btn btn-secondary btn-sm">
              Create receipt
            </Link>
            <Link href="/admin/products/new" className="btn btn-primary btn-sm">
              + New product
            </Link>
            <Link
              href="/admin/notebook"
              aria-label="Pookie notebook"
              title="Pookie notebook"
              className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-line bg-surface text-ink-soft transition-colors hover:border-brand hover:text-brand"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 3.5h11a2 2 0 0 1 2 2V21l-3.2-2-3.3 2-3.3-2L5 21V5.5a2 2 0 0 1 2-2Z" />
                <path d="M9 8h6M9 12h5" />
              </svg>
            </Link>
            <Link
              href="/admin/messages"
              aria-label={`Messages${unreadMessages > 0 ? `, ${unreadMessages} unread` : ""}`}
              title={`Messages${unreadMessages > 0 ? ` — ${unreadMessages} unread` : ""}`}
              className="relative flex h-8 w-8 items-center justify-center rounded-[6px] border border-line bg-surface text-ink-soft transition-colors hover:border-brand hover:text-brand"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" />
                <path d="m3 7 9 6 9-6" />
              </svg>
              {unreadMessages > 0 && (
                <span className="absolute -right-1 -top-1 flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-danger opacity-75 motion-reduce:animate-none" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-danger" />
                </span>
              )}
            </Link>
            <Link
              href="/admin/products/arrange"
              aria-label="Organize product order"
              title="Organize product order"
              className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-line bg-surface text-ink-soft transition-colors hover:border-brand hover:text-brand"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m3 7 3-4 3 4" />
                <path d="M6 3v18" />
                <path d="m15 17 3 4 3-4" />
                <path d="M18 21V3" />
              </svg>
            </Link>
          </div>
        }
      />

      {sp.deleted && (
        <div className="mb-5 rounded-[6px] border border-success/25 bg-success-soft px-4 py-3 text-[13px] text-success">
          Manual receipt deleted. Stock and accounts were updated.
        </div>
      )}
      {sp.error && (
        <div className="mb-5 rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          That receipt could not be deleted. Please try again.
        </div>
      )}
      {sp.payment && (
        <div className="mb-5 rounded-[6px] border border-success/25 bg-success-soft px-4 py-3 text-[13px] text-success">
          {sp.payment === "booking"
            ? "Payment updated: booking confirmed."
            : sp.payment === "full"
              ? "Payment updated: full money received."
              : sp.payment === "unpaid"
                ? "Payment updated: order marked unpaid."
                : sp.payment === "claimed"
                  ? "Payment updated: claimed money confirmed."
                  : "Payment updated."}
        </div>
      )}

      <section className="card mb-5 flex flex-wrap items-center gap-4 p-5">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink font-display text-[20px] font-semibold text-white ring-2 ring-brand-soft">
          <AdminImage
            src={adminAvatar.trim()}
            fallbackSrc={storeLogo}
            alt={adminAvatar.trim() ? adminName : settings.store_name?.trim() || adminName}
            className="h-full w-full object-cover"
            fallback={adminInitial}
          />
        </span>
        <div className="min-w-0">
          <p className="font-display text-[20px] font-semibold leading-tight text-ink">
            Welcome back, {adminName}
          </p>
          <p className="mt-0.5 text-[12px] text-muted">
            Here is what is happening in your store today.
          </p>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="admin-stat card p-5 transition-all"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
              {stat.label}
            </p>
            <p className={`mt-2 font-display text-[34px] font-semibold leading-none ${stat.tone}`}>
              {stat.value}
            </p>
            <p className="mt-2 text-[11px] text-muted">{stat.hint}</p>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-2">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 className="text-[13px] font-semibold text-ink">Needs restocking</h2>
            <Link href="/admin/stock" className="text-[12px] text-muted hover:text-ink">
              All stock →
            </Link>
          </div>

          {data.lowStockRows.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <p className="text-[13px] font-medium text-ink">Everything is in stock</p>
              <p className="mt-1 text-[12px] text-muted">
                No product is at or below its threshold.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {data.lowStockRows.map((product) => (
                <li key={product.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="h-9 w-9 shrink-0 overflow-hidden bg-raised">
                    <ProductArt name={product.name} image={product.image} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/admin/products/${product.id}`}
                      className="block truncate text-[13px] font-medium text-ink hover:text-brand"
                    >
                      {product.name}
                    </Link>
                    <p className="text-[11px] text-muted">{product.sku}</p>
                  </div>
                  <span
                    className={`pill ${
                      product.stock <= 0
                        ? "bg-danger-soft text-danger"
                        : "bg-warning-soft text-warning"
                    }`}
                  >
                    {product.stock <= 0 ? "Out" : `${product.stock} left`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line px-5 py-3.5">
            <h2 className="text-[13px] font-semibold text-ink">
              Recent orders, payments, receipts, sales and expenses
            </h2>
            <div className="flex items-center gap-3">
              <Link href="/admin/orders" className="text-[12px] text-muted hover:text-ink">
                All orders →
              </Link>
              <Link href="/admin/accounts" className="text-[12px] text-muted hover:text-ink">
                Accounts →
              </Link>
            </div>
          </div>

          {activities.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <p className="text-[13px] font-medium text-ink">Nothing recorded yet</p>
              <p className="mt-1 text-[12px] text-muted">
                Website orders, manual receipts, sales and expenses will appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[560px] px-3 py-3">
                <div
                  className={`${ACTIVITY_GRID} px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted`}
                >
                  <span>Description</span>
                  <span className="text-center">Qty</span>
                  <span>Note</span>
                  <span className="text-right">Money</span>
                </div>

                <ul className="space-y-1.5">
                  {activities.map((activity) => {
                    if (activity.kind === "order") {
                      const order = activity.order;
                      const state = paymentStateOf(order);
                      const paid = paidAmountOf(order);
                      const due = dueAmountOf(order);
                      const tone = paymentStateTone(order);
                      const paymentBadgeClass =
                        tone === "success"
                          ? "bg-success-soft text-success"
                          : tone === "warning"
                            ? "bg-warning-soft text-warning"
                            : "bg-raised text-muted";
                      return (
                        <li
                          key={`order-${order.id}`}
                          className={`${ACTIVITY_GRID} relative rounded-lg border border-sky-300 bg-sky-100 px-2.5 py-2 transition-colors hover:bg-sky-200`}
                        >
                          <Link
                            href={`/admin/orders/${order.id}`}
                            aria-label={`Open order ${order.code} for ${order.customer_name}`}
                            className="absolute inset-0 z-0 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
                          />
                          <div className="pointer-events-none min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="pill shrink-0 bg-sky-600 text-white">
                                Website
                              </span>
                              <p className="truncate text-[12px] font-medium text-sky-950">
                                {order.customer_name}
                              </p>
                              <span className={`pill shrink-0 ${paymentBadgeClass}`}>
                                {paymentStateLabel(order)}
                              </span>
                              {order.status === "new" && !order.admin_seen_at && (
                                <span
                                  className="relative flex h-2 w-2 shrink-0"
                                  title="New order — not opened yet"
                                  aria-label="New order, not opened yet"
                                >
                                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-danger opacity-75 motion-reduce:animate-none" />
                                  <span className="relative inline-flex h-2 w-2 rounded-full bg-danger" />
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-[10px] text-sky-800">
                              {order.code} · {formatDate(order.created_at)}
                            </p>
                            {state === "booking_paid" && (
                              <p className="mt-0.5 truncate text-[10px] font-medium text-success">
                                Booking confirmed · {money(paid)} paid · {money(due)} due
                              </p>
                            )}
                            {state === "full_paid" && (
                              <p className="mt-0.5 truncate text-[10px] font-medium text-success">
                                Full money received · {money(paid)}
                              </p>
                            )}
                          </div>
                          <span className="pointer-events-none text-center text-[12px] font-semibold tabular-nums text-sky-900">
                            {order.item_count > 0 ? order.item_count : "—"}
                          </span>
                          <span className="pointer-events-none truncate text-[11px] text-sky-800">
                            {order.note || "—"}
                          </span>
                          <div className="pointer-events-none relative z-10 flex items-center justify-end gap-1.5">
                            <div className="text-right">
                              <p className="whitespace-nowrap text-[14px] font-bold tabular-nums text-ink">
                                {money(order.total)}
                              </p>
                              <span
                                className={`pill mt-0.5 ${ORDER_STATUS_STYLE[order.status]}`}
                              >
                                {ORDER_STATUS_LABEL[order.status]}
                              </span>
                            </div>
                            <div className="pointer-events-auto flex shrink-0 items-center gap-0.5">
                              <PaymentQuickActions order={order} returnTo="/admin" />
                              <WhatsAppButton order={order} compact />
                              <DeleteOrderButton
                                id={order.id}
                                code={order.code}
                                returnTo="/admin"
                              />
                            </div>
                          </div>
                        </li>
                      );
                    }

                    if (activity.kind === "receipt") {
                      const receipt = activity.receipt;
                      const itemCount = receipt.items.reduce((sum, item) => sum + item.qty, 0);
                      const deliveryZoneLabel =
                        receipt.delivery_zone === "free"
                          ? "Free delivery"
                          : receipt.delivery_zone === "outside"
                            ? "Outside Dhaka"
                            : "Inside Dhaka";
                      return (
                        <li
                          key={`receipt-${receipt.id}`}
                          className={`${ACTIVITY_GRID} relative rounded-lg border border-emerald-300 bg-emerald-100 px-2.5 py-2 transition-colors hover:bg-emerald-200`}
                        >
                          <Link
                            href={`/admin/receipts/${receipt.id}`}
                            aria-label={`Open receipt ${receipt.receipt_no} for ${
                              receipt.customer_name || "walk-in customer"
                            }`}
                            className="absolute inset-0 z-0 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                          />
                          <div className="pointer-events-none min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="pill shrink-0 bg-emerald-600 text-white">
                                Manual
                              </span>
                              <p className="truncate text-[12px] font-medium text-emerald-950">
                                {receipt.customer_name || "Walk-in customer"}
                              </p>
                            </div>
                            <p className="mt-0.5 truncate text-[10px] text-emerald-800">
                              {receipt.receipt_no} · {receipt.tracking_no} ·{" "}
                              {formatDate(receipt.created_at)}
                            </p>
                          </div>
                          <span className="pointer-events-none text-center text-[12px] font-semibold tabular-nums text-emerald-900">
                            {itemCount > 0 ? itemCount : "—"}
                          </span>
                          <span className="pointer-events-none truncate text-[11px] text-emerald-800">
                            {receipt.delivery_address || deliveryZoneLabel}
                          </span>
                          <div className="pointer-events-none relative z-10 flex flex-col items-end gap-1">
                            <p className="whitespace-nowrap text-[14px] font-bold tabular-nums text-ink">
                              {money(receipt.total)}
                            </p>
                            <div className="pointer-events-auto flex shrink-0 items-center gap-0.5">
                              {receipt.phone && <CallLink phone={receipt.phone} compact />}
                              <Link
                                href={`/admin/receipts/${receipt.id}/edit`}
                                className="flex h-7 w-7 items-center justify-center rounded-[6px] text-muted transition-colors hover:bg-raised hover:text-ink"
                                aria-label={`Edit receipt ${receipt.receipt_no}`}
                                title="Edit receipt"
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
                              <DeleteReceiptButton
                                id={receipt.id}
                                returnTo="/admin"
                                label={`Delete receipt ${receipt.receipt_no}`}
                                compact
                              />
                            </div>
                          </div>
                        </li>
                      );
                    }

                    if (activity.kind === "payment") {
                      const payment = activity.payment;
                      return (
                        <li
                          key={`payment-${payment.orderId}-${payment.kind}-${payment.at}`}
                          className={`${ACTIVITY_GRID} relative rounded-lg border border-green-300 bg-green-100 px-2.5 py-2 transition-colors hover:bg-green-200`}
                        >
                          <Link
                            href={`/admin/orders/${payment.orderId}`}
                            aria-label={`Open order ${payment.code} for ${payment.customerName}`}
                            className="absolute inset-0 z-0 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600"
                          />
                          <div className="pointer-events-none min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="pill shrink-0 bg-green-700 text-white">
                                Payment
                              </span>
                              <p className="truncate text-[12px] font-medium text-green-950">
                                {payment.kind === "full"
                                  ? "Full payment"
                                  : paymentEventLabel(payment.kind)}{" "}
                                · {payment.code}
                              </p>
                            </div>
                            <p className="mt-0.5 truncate text-[10px] text-green-800">
                              {formatDate(payment.at)}
                            </p>
                          </div>
                          <span className="pointer-events-none text-center text-[12px] font-semibold tabular-nums text-green-900">
                            —
                          </span>
                          <span className="pointer-events-none truncate text-[11px] text-green-800">
                            {payment.customerName}
                          </span>
                          <div className="pointer-events-none flex items-center justify-end">
                            <p className="whitespace-nowrap text-right text-[14px] font-bold tabular-nums text-green-900">
                              +{money(payment.amount)}
                            </p>
                          </div>
                        </li>
                      );
                    }

                    const entry = activity.entry;
                    const income = activity.kind === "income";
                    return (
                      <li
                        key={`${activity.kind}-${entry.id}`}
                        className={`${ACTIVITY_GRID} rounded-lg border px-2.5 py-2 ${
                          income
                            ? "border-pink-300 bg-pink-100"
                            : "border-red-200 bg-red-50"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`pill shrink-0 text-white ${
                                income ? "bg-pink-700" : "bg-red-600"
                              }`}
                            >
                              {income ? "Sale" : "Expense"}
                            </span>
                            <p
                              className={`truncate text-[12px] font-medium ${
                                income ? "text-pink-950" : "text-red-950"
                              }`}
                            >
                              {entry.title}
                            </p>
                          </div>
                          <p
                            className={`mt-0.5 truncate text-[10px] ${
                              income ? "text-pink-800" : "text-red-700"
                            }`}
                          >
                            {formatDayKey(entry.entry_date)} ·{" "}
                            {income ? "Income" : ledgerCategoryLabel(entry.category)}
                          </p>
                        </div>
                        <span
                          className={`text-center text-[12px] font-semibold tabular-nums ${
                            income ? "text-pink-900" : "text-red-800"
                          }`}
                        >
                          {entry.qty ?? "—"}
                        </span>
                        <span
                          className={`truncate text-[11px] ${
                            income ? "text-pink-800" : "text-red-700"
                          }`}
                        >
                          {entry.note || "—"}
                        </span>
                        <div className="flex items-center justify-end gap-1.5">
                          <p
                            className={`whitespace-nowrap text-right text-[14px] font-bold tabular-nums ${
                              income ? "text-pink-900" : "text-red-700"
                            }`}
                          >
                            {income ? "+" : "−"}
                            {money(entry.amount)}
                          </p>
                          <div className="shrink-0">
                            <DeleteLedgerButton
                              id={entry.id}
                              title={entry.title}
                              returnTo="/admin"
                            />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}
        </section>
      </div>

      <VisitorTrendChart chart={chart} basePath="/admin" compact title="Visitor trend" />

      <section className="mt-6 grid gap-4 sm:grid-cols-3">
        {[
          { href: "/admin/categories", label: "Organise categories", body: "Add, rename and reorder the catalogue." },
          { href: "/admin/products/new", label: "Add a product", body: "Photos, price and stock in one form." },
          { href: "/admin/stock", label: "Adjust stock", body: "Receive, correct or write off units." },
        ].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="admin-quick group rounded-[14px] border border-dashed border-line-strong bg-surface p-5 transition-colors hover:border-brand"
          >
            <p className="text-[13px] font-semibold text-ink group-hover:text-brand">
              {item.label} →
            </p>
            <p className="mt-1 text-[12px] text-muted">{item.body}</p>
          </Link>
        ))}
      </section>
    </>
  );
}
