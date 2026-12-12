import Link from "next/link";
import { resetRevenue, restoreRevenue } from "@/app/admin/revenue-actions";
import type { RevenueReset } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

/**
 * Revenue reset card for Admin → Accounts.
 *
 * Server-rendered on purpose: the only interactive pieces are plain forms and
 * a history toggle link, so the admin page needs no extra client JavaScript.
 */
export function RevenueResetForm({
  baseline,
  resets,
  includeHistory,
  returnTo,
  historyHref,
  baselineHref,
}: {
  baseline: string | null;
  resets: RevenueReset[];
  includeHistory: boolean;
  returnTo: string;
  historyHref: string;
  baselineHref: string;
}) {
  return (
    <section className="card mt-4 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[13px] font-semibold text-ink">Revenue</h2>
          <p className="mt-1 text-[12px] text-muted">
            Current baseline:{" "}
            <span className="font-medium text-ink">
              {baseline ? formatDateTime(baseline) : "No reset yet"}
            </span>
          </p>
        </div>

        <Link
          href={includeHistory ? baselineHref : historyHref}
          aria-pressed={includeHistory}
          className={`inline-flex items-center gap-2 rounded-[6px] border px-3 py-1.5 text-[12px] font-medium transition-colors ${
            includeHistory
              ? "border-brand bg-brand-soft text-brand"
              : "border-line-strong bg-surface text-ink-soft hover:border-brand hover:text-brand"
          }`}
        >
          <span
            className={`flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border ${
              includeHistory ? "border-brand bg-brand text-white" : "border-line-strong"
            }`}
            aria-hidden="true"
          >
            {includeHistory && (
              <svg
                width="10"
                height="10"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12.5 10 17.5 19 7" />
              </svg>
            )}
          </span>
          Include history before reset
        </Link>
      </div>

      {includeHistory && baseline && (
        <p className="mt-2 text-[11px] font-medium text-brand">
          Showing all history, including activity before the current baseline.
        </p>
      )}

      <p className="mt-3 rounded-[6px] border border-warning/25 bg-warning-soft px-3 py-2 text-[11px] leading-relaxed text-warning">
        Resetting starts revenue, expense and net reporting from now. Old orders,
        payment statuses and receipts stay exactly as they are, delivery dues stay
        payable, and Restore brings the previous figures back. No order, payment,
        receipt or ledger document is ever deleted.
      </p>

      <form className="mt-3 grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="return_to" value={returnTo} />

        <div>
          <label htmlFor="revenue_password" className="label">
            Admin password
          </label>
          <input
            id="revenue_password"
            name="password"
            type="password"
            autoComplete="off"
            spellCheck={false}
            className="input text-[13px]"
            placeholder="Current login password"
            required
          />
        </div>

        <div>
          <label htmlFor="revenue_reason" className="label">
            Reason <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="revenue_reason"
            name="reason"
            maxLength={200}
            className="input text-[13px]"
            placeholder="e.g. New financial year"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
          <button
            type="submit"
            formAction={resetRevenue}
            className="btn btn-danger btn-sm"
          >
            Reset revenue
          </button>
          {baseline && (
            <button
              type="submit"
              formAction={restoreRevenue}
              className="btn btn-secondary btn-sm"
            >
              Restore previous revenue
            </button>
          )}
          <span className="text-[11px] text-muted">
            Both actions need the current admin password.
          </span>
        </div>
      </form>

      <div className="mt-5 border-t border-line pt-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-[12px] font-semibold text-ink">Reset history</h3>
          <span className="text-[11px] text-muted">
            {resets.length === 0 ? "No resets yet" : `${resets.length} entries`}
          </span>
        </div>

        {resets.length === 0 ? (
          <p className="mt-2 text-[11px] text-muted">
            Resets and restores will be listed here with the date, owner and reason.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {resets.map((reset) => {
              const active = Boolean(baseline && reset.at === baseline);
              return (
                <li
                  key={reset.id}
                  className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] font-medium text-ink">
                      {formatDateTime(reset.at)}
                      {active && (
                        <span className="pill ml-2 bg-brand-soft text-brand">
                          Current baseline
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      by {reset.by}
                      {reset.reason ? ` · ${reset.reason}` : ""}
                    </p>
                    {reset.undone_at && (
                      <p className="mt-0.5 text-[11px] text-warning">
                        Restored {formatDateTime(reset.undone_at)}
                        {reset.undone_by ? ` by ${reset.undone_by}` : ""}
                      </p>
                    )}
                  </div>
                  <span
                    className={`pill shrink-0 ${
                      reset.undone_at
                        ? "bg-warning-soft text-warning"
                        : active
                          ? "bg-success-soft text-success"
                          : "bg-raised text-muted"
                    }`}
                  >
                    {reset.undone_at ? "Undone" : active ? "Active" : "Superseded"}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
