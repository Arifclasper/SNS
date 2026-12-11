import Link from "next/link";
import { STORE_NUMBER_LOCALE } from "@/lib/config";
import type { VisitorChart, VisitorChartMode } from "@/lib/queries";

const MODES: { mode: VisitorChartMode; label: string }[] = [
  { mode: "day", label: "Day" },
  { mode: "month", label: "Month" },
  { mode: "year", label: "Year" },
];

function formatNumber(value: number) {
  return value.toLocaleString(STORE_NUMBER_LOCALE);
}

function hasValue(value: string | undefined): value is string {
  return typeof value === "string" && value.length > 0;
}

/** Merges the shared filters with the selected chart mode, dropping chartValue. */
function chartHref(
  basePath: string,
  baseParams: Record<string, string | undefined>,
  mode: VisitorChartMode,
) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(baseParams)) {
    if (hasValue(value)) params.set(key, value);
  }
  params.set("chart", mode);
  return `${basePath}?${params.toString()}`;
}

function ValueInput({ mode, value }: { mode: VisitorChartMode; value: string }) {
  if (mode === "day") {
    return (
      <input
        type="date"
        name="chartValue"
        defaultValue={value}
        aria-label="Pick a day"
        className="input h-8 w-[150px] text-[12px]"
      />
    );
  }

  if (mode === "month") {
    return (
      <input
        type="month"
        name="chartValue"
        defaultValue={value}
        aria-label="Pick a month"
        className="input h-8 w-[145px] text-[12px]"
      />
    );
  }

  return (
    <input
      type="number"
      name="chartValue"
      min={2000}
      max={2100}
      defaultValue={value}
      aria-label="Pick a year"
      className="input h-8 w-[90px] text-[12px]"
    />
  );
}

export function VisitorTrendChart({
  chart,
  basePath,
  baseParams = {},
  title = "Visitor trend",
  compact = false,
}: {
  chart: VisitorChart;
  basePath: string;
  baseParams?: Record<string, string | undefined>;
  title?: string;
  compact?: boolean;
}) {
  const points = chart.points;
  const count = points.length;

  const width = 640;
  const height = compact ? 160 : 200;
  const padTop = compact ? 14 : 18;
  const padRight = 14;
  const padBottom = compact ? 24 : 28;
  const padLeft = compact ? 40 : 44;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;
  const baseY = padTop + plotHeight;

  const max = Math.max(...points.map((point) => point.visitors), 0);
  const x = (index: number) =>
    count <= 1 ? padLeft + plotWidth / 2 : padLeft + (index / (count - 1)) * plotWidth;
  const y = (value: number) =>
    max > 0 ? padTop + plotHeight - (value / max) * plotHeight : baseY;

  const linePath = points
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"} ${x(index).toFixed(2)} ${y(point.visitors).toFixed(2)}`,
    )
    .join(" ");
  const areaPath =
    count > 0
      ? `${linePath} L ${x(count - 1).toFixed(2)} ${baseY.toFixed(2)} L ${x(0).toFixed(2)} ${baseY.toFixed(2)} Z`
      : "";

  const labelStep = count > 24 ? 4 : count > 12 ? 3 : 1;
  const labelIndexes = new Set<number>();
  for (let index = 0; index < count; index += labelStep) {
    labelIndexes.add(index);
  }
  if (count > 0) labelIndexes.add(count - 1);

  const gridValues = [
    { value: max, y: padTop },
    { value: max / 2, y: padTop + plotHeight / 2 },
    { value: 0, y: baseY },
  ];

  const gradientId = `visitor-trend-${chart.mode}-${chart.value.replace(
    /[^a-zA-Z0-9-]/g,
    "",
  )}`;

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <h2 className="text-[13px] font-semibold text-ink">{title}</h2>
            <span className="text-[11px] text-muted">{chart.label}</span>
          </div>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[11px] text-muted">
            <span className="inline-flex items-baseline gap-1">
              <span className="font-display text-[17px] font-semibold tabular-nums text-ink">
                {formatNumber(chart.totalVisitors)}
              </span>
              visitors
            </span>
            <span className="inline-flex items-baseline gap-1">
              <span className="font-display text-[17px] font-semibold tabular-nums text-ink">
                {formatNumber(chart.totalPageViews)}
              </span>
              page views
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 rounded-[8px] bg-raised p-1">
            {MODES.map((mode) => {
              const active = mode.mode === chart.mode;
              return (
                <Link
                  key={mode.mode}
                  href={chartHref(basePath, baseParams, mode.mode)}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-[6px] px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? "bg-ink text-white"
                      : "text-ink-soft hover:bg-surface hover:text-ink"
                  }`}
                >
                  {mode.label}
                </Link>
              );
            })}
          </div>

          <form action={basePath} method="get" className="flex items-end gap-2">
            <input type="hidden" name="chart" value={chart.mode} />
            {Object.entries(baseParams).map(([key, value]) =>
              hasValue(value) ? (
                <input key={key} type="hidden" name={key} value={value} />
              ) : null,
            )}
            <ValueInput mode={chart.mode} value={chart.value} />
            <button type="submit" className="btn btn-secondary btn-sm">
              View
            </button>
          </form>
        </div>
      </div>

      <div className="px-4 pb-3 pt-4">
        <div className="relative">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`Visitor trend for ${chart.label}`}
            className="block h-auto w-full"
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor="var(--color-brand)"
                  stopOpacity="0.28"
                />
                <stop
                  offset="100%"
                  stopColor="var(--color-brand)"
                  stopOpacity="0.02"
                />
              </linearGradient>
            </defs>

            {gridValues.map((grid, index) => (
              <g key={index}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={grid.y}
                  y2={grid.y}
                  stroke="var(--color-line)"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 6}
                  y={grid.y + 3}
                  textAnchor="end"
                  fontSize={9}
                  fill="var(--color-muted)"
                >
                  {formatNumber(Math.round(grid.value))}
                </text>
              </g>
            ))}

            {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="var(--color-brand)"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {points.map((point, index) => (
              <g key={point.key}>
                <title>{`${point.label}: ${point.visitors} visitors · ${point.pageViews} views`}</title>
                <circle
                  cx={x(index)}
                  cy={y(point.visitors)}
                  r={7}
                  fill="transparent"
                />
                <circle
                  cx={x(index)}
                  cy={y(point.visitors)}
                  r={compact ? 2 : 2.4}
                  fill="var(--color-brand)"
                  stroke="var(--color-surface)"
                  strokeWidth={1}
                />
              </g>
            ))}

            {[...labelIndexes]
              .sort((a, b) => a - b)
              .map((index) => {
                const point = points[index];
                if (!point) return null;
                const anchor =
                  index === 0 ? "start" : index === count - 1 ? "end" : "middle";
                return (
                  <text
                    key={point.key}
                    x={x(index)}
                    y={height - 6}
                    textAnchor={anchor}
                    fontSize={9}
                    fill="var(--color-muted)"
                  >
                    {point.label}
                  </text>
                );
              })}
          </svg>

          {chart.totalVisitors === 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="rounded-full border border-line bg-surface/90 px-3 py-1 text-[11px] font-medium text-muted">
                No visits recorded in this period
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
