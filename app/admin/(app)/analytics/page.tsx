import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { VisitorTrendChart } from "@/components/admin/VisitorTrendChart";
import { STORE_DATE_LOCALE, STORE_NUMBER_LOCALE } from "@/lib/config";
import {
  getAnalytics,
  getVisitorChart,
  shiftDayKey,
  storeDayKey,
} from "@/lib/queries";
import { STORE_TIME_ZONE } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Visitors" };

type RangeKey = "today" | "yesterday" | "7d" | "30d" | "day";

const PRESETS: { value: RangeKey; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
];

const PAGE_LABELS: Record<string, string> = {
  "/": "Home",
  "/products": "Shop",
  "/cart": "Cart",
  "/checkout": "Checkout",
  "/contact": "Contact",
  "/track": "Track order",
};

function isRealDay(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function formatDayLong(day: string) {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString(STORE_DATE_LOCALE, {
    timeZone: "UTC",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatNumber(value: number) {
  return value.toLocaleString(STORE_NUMBER_LOCALE);
}

function percentOf(value: number, total: number) {
  if (total <= 0) return 0;
  return Math.round((value / total) * 1000) / 10;
}

function pageLabel(path: string) {
  const clean = path.split(/[?#]/)[0];
  if (PAGE_LABELS[clean]) return PAGE_LABELS[clean];
  if (clean.startsWith("/product/")) return "Product page";
  if (clean.startsWith("/category/")) return "Category page";
  if (clean.startsWith("/order/")) return "Order status";
  return clean || "/";
}

/** Collapses the referrer hostnames the tracker may store into readable channels. */
function sourceLabel(host: string) {
  const value = host.trim().toLowerCase().replace(/^www\./, "");
  if (!value || value === "direct") return "Direct";
  if (/(^|\.)(facebook\.com|fb\.com)$/.test(value)) return "Facebook";
  if (/(^|\.)instagram\.com$/.test(value)) return "Instagram";
  if (/(^|\.)google\.[a-z.]+$/.test(value)) return "Google";
  if (value === "wa.me" || /(^|\.)whatsapp\.com$/.test(value)) return "WhatsApp";
  return value;
}

type Change = { text: string; tone: string };

function changeVsPrevious(current: number, previous: number, comparison: string): Change {
  if (previous <= 0) {
    return current <= 0
      ? { text: `no change vs ${comparison}`, tone: "text-muted" }
      : { text: `new vs ${comparison}`, tone: "text-success" };
  }

  const percent = Math.round(((current - previous) / previous) * 100);
  if (percent === 0) {
    return { text: `no change vs ${comparison}`, tone: "text-muted" };
  }
  return {
    text: `${percent > 0 ? "+" : "−"}${Math.abs(percent)}% vs ${comparison}`,
    tone: percent > 0 ? "text-success" : "text-danger",
  };
}

function conversionChange(
  current: number,
  previous: number,
  comparison: string,
): Change {
  const delta = Math.round((current - previous) * 10) / 10;
  if (delta === 0) {
    return { text: `no change vs ${comparison}`, tone: "text-muted" };
  }
  return {
    text: `${delta > 0 ? "+" : "−"}${Math.abs(delta).toFixed(1)} pp vs ${comparison}`,
    tone: delta > 0 ? "text-success" : "text-danger",
  };
}

function Kpi({
  label,
  value,
  change,
  hint,
}: {
  label: string;
  value: string;
  change: Change;
  hint?: string;
}) {
  return (
    <div className="card p-4">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
        {label}
      </p>
      <p className="mt-1.5 font-display text-[24px] font-semibold tabular-nums text-ink">
        {value}
      </p>
      <p className={`mt-1 text-[11px] font-medium ${change.tone}`}>{change.text}</p>
      {hint && <p className="mt-0.5 text-[10px] text-muted">{hint}</p>}
    </div>
  );
}

function EmptyRow({ children }: { children: React.ReactNode }) {
  return <li className="px-4 py-8 text-center text-[12px] text-muted">{children}</li>;
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{
    range?: string;
    date?: string;
    chart?: string;
    chartValue?: string;
  }>;
}) {
  const sp = await searchParams;
  const today = storeDayKey();

  let range: RangeKey = "today";
  let from = today;
  let to = today;

  if (sp.range === "yesterday") {
    range = "yesterday";
    from = to = shiftDayKey(today, -1);
  } else if (sp.range === "7d") {
    range = "7d";
    from = shiftDayKey(today, -6);
  } else if (sp.range === "30d") {
    range = "30d";
    from = shiftDayKey(today, -29);
  } else if (sp.range === "day" && isRealDay(sp.date)) {
    range = "day";
    const selectedDay = sp.date;
    from = selectedDay;
    to = selectedDay;
  }

  const spanDays =
    Math.round(
      (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
        86400000,
    ) + 1;
  const previousTo = shiftDayKey(from, -1);
  const previousFrom = shiftDayKey(previousTo, -(Math.max(1, spanDays) - 1));

  const [data, previous, chart] = await Promise.all([
    getAnalytics(from, to),
    getAnalytics(previousFrom, previousTo),
    getVisitorChart(sp.chart, sp.chartValue),
  ]);

  const comparison =
    range === "7d"
      ? "previous 7 days"
      : range === "30d"
        ? "previous 30 days"
        : range === "today"
          ? "yesterday"
          : "the previous day";

  const kpis: {
    label: string;
    value: string;
    change: Change;
    hint?: string;
  }[] = [
    {
      label: "Unique visitors",
      value: formatNumber(data.visitors),
      change: changeVsPrevious(data.visitors, previous.visitors, comparison),
    },
    {
      label: "Page views",
      value: formatNumber(data.pageViews),
      change: changeVsPrevious(data.pageViews, previous.pageViews, comparison),
    },
    {
      label: "Product views",
      value: formatNumber(data.productViews),
      change: changeVsPrevious(data.productViews, previous.productViews, comparison),
    },
    {
      label: "Orders",
      value: formatNumber(data.orders),
      change: changeVsPrevious(data.orders, previous.orders, comparison),
    },
    {
      label: "Conversion",
      value: `${data.conversion.toFixed(1)}%`,
      change: conversionChange(data.conversion, previous.conversion, comparison),
      hint: "orders ÷ visitors",
    },
  ];

  const multiDay = from !== to;
  const maxVisitors = Math.max(...data.daily.map((point) => point.visitors), 0);
  const rangeText = multiDay
    ? `${formatDayLong(from)} – ${formatDayLong(to)}`
    : formatDayLong(from);

  const sourceTotals = new Map<string, number>();
  for (const row of data.sources) {
    const label = sourceLabel(row.source);
    sourceTotals.set(label, (sourceTotals.get(label) ?? 0) + row.views);
  }
  const sources = [...sourceTotals.entries()]
    .map(([label, views]) => ({ label, views }))
    .sort((a, b) => b.views - a.views);

  const deviceTotals = new Map<string, number>();
  for (const row of data.devices) {
    const key = row.device.trim().toLowerCase() || "desktop";
    deviceTotals.set(key, (deviceTotals.get(key) ?? 0) + row.views);
  }
  const knownDevices = ["mobile", "tablet", "desktop"];
  const otherDevices = [...deviceTotals.keys()].filter(
    (device) => !knownDevices.includes(device),
  );
  const devices = [...knownDevices, ...otherDevices].map((device) => ({
    device,
    views: deviceTotals.get(device) ?? 0,
  }));
  const totalDevices = devices.reduce((sum, device) => sum + device.views, 0);

  return (
    <>
      <PageHeader
        title="Visitors"
        description="First-party storefront traffic: who visited, what they looked at, and where they came from."
      />

      <section className="card mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 p-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESETS.map((preset) => (
              <Link
                key={preset.value}
                href={`/admin/analytics?range=${preset.value}`}
                className={`rounded-[6px] px-3 py-1.5 text-[12px] font-medium ${
                  range === preset.value
                    ? "bg-ink text-white"
                    : "text-ink-soft hover:bg-raised"
                }`}
              >
                {preset.label}
              </Link>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-muted">Showing {rangeText}</p>
        </div>

        <form action="/admin/analytics" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="range" value="day" />
          <div>
            <label htmlFor="analytics_date" className="label">
              Open a day
            </label>
            <input
              id="analytics_date"
              name="date"
              type="date"
              max={today}
              defaultValue={range === "day" ? from : today}
              className="input h-9 w-[170px] text-[13px]"
            />
          </div>
          <button type="submit" className="btn btn-secondary btn-sm h-9">
            View day
          </button>
        </form>
      </section>

      <div className="mb-5">
        <VisitorTrendChart
          chart={chart}
          basePath="/admin/analytics"
          baseParams={{ range: sp.range, date: sp.date }}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {kpis.map((kpi) => (
          <Kpi
            key={kpi.label}
            label={kpi.label}
            value={kpi.value}
            change={kpi.change}
            hint={kpi.hint}
          />
        ))}
      </div>

      <section className="card mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h2 className="text-[13px] font-semibold text-ink">Daily breakdown</h2>
          <span className="text-[11px] text-muted">
            {multiDay
              ? `${data.daily.length} days · peak ${formatNumber(maxVisitors)} visitors/day`
              : "Single day"}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="border-b border-line text-left text-[10px] uppercase tracking-[0.12em] text-muted">
                <th className="px-4 py-2 font-semibold">Date</th>
                <th className="px-4 py-2 text-right font-semibold">Visitors</th>
                <th className="px-4 py-2 text-right font-semibold">Page views</th>
                <th className="px-4 py-2 text-right font-semibold">Orders</th>
              </tr>
            </thead>
            <tbody>
              {data.daily.map((point) => (
                <tr
                  key={point.day}
                  className="border-b border-line/70 last:border-0"
                >
                  <td className="px-4 py-2.5 text-ink">{formatDayLong(point.day)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-ink">
                    {formatNumber(point.visitors)}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-muted">
                    {formatNumber(point.pageViews)}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-muted">
                    {formatNumber(point.orders)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="border-t border-line bg-raised px-4 py-2.5 text-[11px] text-muted">
          Orders exclude cancelled orders and are grouped by the day they were placed
          in {STORE_TIME_ZONE}.
        </p>
      </section>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-2">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h2 className="text-[13px] font-semibold text-ink">Top pages</h2>
            <span className="text-[11px] text-muted">By page views</span>
          </div>
          {data.topPages.length === 0 ? (
            <ul>
              <EmptyRow>No page views recorded in this period.</EmptyRow>
            </ul>
          ) : (
            <ul className="divide-y divide-line">
              {data.topPages.map((page) => {
                const label = pageLabel(page.path);
                return (
                  <li
                    key={page.path}
                    className="flex items-center justify-between gap-3 px-4 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-ink">
                        {label}
                      </p>
                      {label !== page.path && (
                        <p className="truncate text-[10px] text-muted">{page.path}</p>
                      )}
                    </div>
                    <span className="pill shrink-0 bg-raised text-muted">
                      {formatNumber(page.views)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h2 className="text-[13px] font-semibold text-ink">
              Top products viewed
            </h2>
            <span className="text-[11px] text-muted">By page views</span>
          </div>
          {data.topProducts.length === 0 ? (
            <ul>
              <EmptyRow>No product pages viewed in this period.</EmptyRow>
            </ul>
          ) : (
            <ul className="divide-y divide-line">
              {data.topProducts.map((product, index) => (
                <li
                  key={`${product.slug}-${index}`}
                  className="flex items-center justify-between gap-3 px-4 py-2.5"
                >
                  <Link
                    href={`/product/${product.slug}`}
                    className="min-w-0 truncate text-[13px] font-medium text-ink transition-colors hover:text-brand"
                  >
                    {product.name ?? product.slug}
                  </Link>
                  <span className="shrink-0 text-[12px] tabular-nums text-muted">
                    {formatNumber(product.views)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-2">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h2 className="text-[13px] font-semibold text-ink">Traffic sources</h2>
            <span className="text-[11px] text-muted">Share of page views</span>
          </div>
          {sources.length === 0 ? (
            <ul>
              <EmptyRow>No referrers recorded in this period.</EmptyRow>
            </ul>
          ) : (
            <ul className="divide-y divide-line">
              {sources.map((source) => {
                const percent = percentOf(source.views, data.pageViews);
                return (
                  <li key={source.label} className="px-4 py-2.5">
                    <div className="flex items-center justify-between gap-3 text-[12px]">
                      <span className="truncate font-medium text-ink">
                        {source.label}
                      </span>
                      <span className="shrink-0 tabular-nums text-muted">
                        {formatNumber(source.views)} · {percent}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-raised">
                      <div
                        className="h-full rounded-full bg-brand/70"
                        style={{ width: `${Math.min(100, percent)}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h2 className="text-[13px] font-semibold text-ink">Devices</h2>
            <span className="text-[11px] text-muted">Share of page views</span>
          </div>
          {totalDevices === 0 ? (
            <ul>
              <EmptyRow>No device data recorded in this period.</EmptyRow>
            </ul>
          ) : (
            <ul className="divide-y divide-line">
              {devices.map((device) => {
                const percent = percentOf(device.views, totalDevices);
                return (
                  <li
                    key={device.device}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <span className="pill bg-raised capitalize text-ink-soft">
                      {device.device}
                    </span>
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-raised">
                        <div
                          className="h-full rounded-full bg-brand/70"
                          style={{ width: `${Math.min(100, percent)}%` }}
                        />
                      </div>
                      <span className="w-[86px] shrink-0 text-right text-[12px] tabular-nums text-muted">
                        {formatNumber(device.views)} · {percent}%
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <p className="mt-6 border-t border-line pt-4 text-[11px] leading-relaxed text-muted">
        Counts are first-party page views recorded with a random visitor cookie. No IP
        addresses, names or contact details are stored. Days are {STORE_TIME_ZONE}.
      </p>
    </>
  );
}
