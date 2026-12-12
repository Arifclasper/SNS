import { RevenueReset as RevenueResetModel, Setting, revenueResetDTO } from "./models";
import { ready } from "./mongoose";
import { storeDayKey } from "./order-code";
import type { RevenueReset } from "./types";

/**
 * Reversible revenue reporting reset.
 *
 * `revenue_reset_at` stores the ISO timestamp of the latest active baseline.
 * Reporting only counts cash-basis events on/after that instant unless the
 * owner explicitly asks to include history. Orders, payment statuses, receipts,
 * dues, ledger entries and stock moves are never deleted or changed.
 */

/** Setting key holding the active baseline ISO timestamp. */
export const REVENUE_RESET_SETTING = "revenue_reset_at";

/** Rows shown in the Accounts revenue card. Newest first. */
const RESET_HISTORY_LIMIT = 50;

export type RevenueResetState = {
  baseline: string | null;
  resets: RevenueReset[];
};

/** Accepts any parseable timestamp and normalises it to ISO, else null. */
export function parseRevenueResetAt(value: unknown): string | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;

  const time = Date.parse(raw);
  if (Number.isNaN(time)) return null;
  return new Date(time).toISOString();
}

/** Reads the active baseline from an already-loaded settings map. */
export function revenueBaselineFromSettings(
  settings: Record<string, string> | null | undefined,
): string | null {
  if (!settings) return null;
  return parseRevenueResetAt(settings[REVENUE_RESET_SETTING]);
}

/** Store-timezone `YYYY-MM-DD` for the baseline, or "" when there is none. */
export function baselineDayKey(baseline: string | null | undefined): string {
  const parsed = parseRevenueResetAt(baseline);
  if (!parsed) return "";
  return storeDayKey(new Date(parsed));
}

/** Day key for an ISO timestamp, or the leading date of a plain day string. */
function dayKeyFromValue(value: unknown): string {
  const raw = String(value ?? "").trim();
  if (!raw) return "";

  const time = Date.parse(raw);
  if (!Number.isNaN(time)) return storeDayKey(new Date(time));

  const match = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  return match ? match[1] : "";
}

/**
 * True when a timestamp falls on/after the baseline. Payments filtered with
 * this helper keep the cash-basis event time used by `payment-queries`.
 */
export function isAtOrAfterBaseline(
  value: string | null | undefined,
  baseline: string | null | undefined,
): boolean {
  const parsed = parseRevenueResetAt(baseline);
  if (!parsed) return true;

  const raw = String(value ?? "").trim();
  if (!raw) return false;

  const time = Date.parse(raw);
  if (!Number.isNaN(time)) return time >= Date.parse(parsed);

  // Legacy day-only values fall back to store-day comparison.
  return dayKeyFromValue(raw) >= storeDayKey(new Date(parsed));
}

/**
 * True when a `YYYY-MM-DD` day falls on/after the baseline day. Ledger entries
 * and manual receipts only store a store-day, so the reset day itself counts.
 */
export function isDayOnOrAfterBaseline(
  day: string | null | undefined,
  baseline: string | null | undefined,
): boolean {
  const cutoff = baselineDayKey(baseline);
  if (!cutoff) return true;

  const key = dayKeyFromValue(day);
  return Boolean(key) && key >= cutoff;
}

/** Active baseline plus the audit history for the Accounts card. */
export async function getRevenueResetState(): Promise<RevenueResetState> {
  await ready();

  const [setting, docs] = await Promise.all([
    Setting.findById(REVENUE_RESET_SETTING).lean(),
    RevenueResetModel.find()
      .sort({ at: -1, _id: -1 })
      .limit(RESET_HISTORY_LIMIT)
      .lean(),
  ]);

  return {
    baseline: parseRevenueResetAt((setting as any)?.value),
    resets: (docs as any[]).map((doc) => revenueResetDTO(doc) as RevenueReset),
  };
}
