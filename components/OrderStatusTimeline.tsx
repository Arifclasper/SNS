import { cx, formatDateTime, ORDER_STATUS_LABEL } from "@/lib/utils";

const TIMELINE_STEPS = ["new", "confirmed", "packed", "shipped", "delivered"] as const;

function CheckIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m5 12 5 5L20 7" />
    </svg>
  );
}

/**
 * Read-only progress line for a customer's order. `status` comes straight from
 * the database; unknown values fall back to the first step so the component is
 * safe to render for orders created before a status existed.
 */
export function OrderStatusTimeline({
  status,
  updatedAt,
}: {
  status: string;
  updatedAt?: string | null;
}) {
  const normalized = String(status ?? "").trim().toLowerCase();

  if (normalized === "cancelled") {
    return (
      <section aria-label="Order status">
        <div className="flex items-start gap-3 rounded-[8px] border border-danger/25 bg-danger-soft px-4 py-3.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-danger text-white">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-danger">
              {ORDER_STATUS_LABEL.cancelled}
            </p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-danger/80">
              This order was cancelled. If this looks wrong, please contact us.
            </p>
            {updatedAt && (
              <p className="mt-1 text-[11px] text-danger/70">
                Last updated {formatDateTime(updatedAt)}
              </p>
            )}
          </div>
        </div>
      </section>
    );
  }

  const foundIndex = TIMELINE_STEPS.indexOf(
    normalized as (typeof TIMELINE_STEPS)[number],
  );
  const currentIndex = foundIndex >= 0 ? foundIndex : 0;
  const currentLabel = ORDER_STATUS_LABEL[TIMELINE_STEPS[currentIndex]] ?? "New";

  return (
    <section
      aria-label="Order status"
      className="rounded-[8px] border border-line bg-surface px-4 py-4 sm:px-5"
    >
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
        Order progress
      </p>

      <div className="relative mt-4">
        <span
          aria-hidden="true"
          className="absolute left-[10%] right-[10%] top-4 h-[2px] bg-line"
        />
        <span
          aria-hidden="true"
          className="absolute left-[10%] top-4 h-[2px] bg-brand transition-[width] duration-300"
          style={{ width: `${currentIndex * 20}%` }}
        />

        <ol className="relative grid grid-cols-5 gap-1">
          {TIMELINE_STEPS.map((step, index) => {
            const complete = index < currentIndex;
            const current = index === currentIndex;

            return (
              <li
                key={step}
                aria-current={current ? "step" : undefined}
                className="flex flex-col items-center text-center"
              >
                <span
                  className={cx(
                    "flex h-8 w-8 items-center justify-center rounded-full border-2 text-[11px] font-semibold",
                    complete && "border-brand bg-brand text-on-brand",
                    current &&
                      "border-brand bg-surface text-brand ring-4 ring-brand-soft",
                    !complete &&
                      !current &&
                      "border-line-strong bg-raised text-muted",
                  )}
                >
                  {complete ? <CheckIcon /> : index + 1}
                </span>
                <span
                  className={cx(
                    "mt-2 text-[10px] leading-tight sm:text-[12px]",
                    current && "font-semibold text-ink",
                    complete && !current && "font-medium text-ink-soft",
                    !complete && !current && "text-muted",
                  )}
                >
                  {ORDER_STATUS_LABEL[step] ?? step}
                  <span className="sr-only">
                    {current
                      ? ` (current status: ${currentLabel})`
                      : complete
                        ? " (completed)"
                        : " (upcoming)"}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {updatedAt && (
        <p className="mt-4 text-[11px] text-muted">
          Last updated {formatDateTime(updatedAt)}
        </p>
      )}
    </section>
  );
}
