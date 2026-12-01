import { STORE_DATE_LOCALE } from "./config";
import { storeDayKey } from "./order-code";

/**
 * Date-range helpers for the admin Accounts page. Every range is expressed as
 * inclusive `YYYY-MM-DD` keys in the store timezone, so the page, the order
 * aggregation and the ledger all agree on what "this month" means.
 */

export type AccountsPeriod = "day" | "month" | "year" | "range" | "all";

export type AccountsRange = {
  period: AccountsPeriod;
  /** Inclusive bounds. Empty string means unbounded. */
  from: string;
  to: string;
  label: string;
  /** Raw values used to seed the form controls. */
  day: string;
  month: string;
  year: string;
  rangeFrom: string;
  rangeTo: string;
};

export const INCOME_CATEGORIES = [
  { value: "offline-sale", label: "Other sale" },
  { value: "other-income", label: "Other income" },
] as const;

export const EXPENSE_CATEGORIES = [
  { value: "courier", label: "Courier / delivery" },
  { value: "packaging", label: "Packaging" },
  { value: "ads", label: "Ads / marketing" },
  { value: "stock", label: "Stock / products" },
  { value: "rent", label: "Rent / bills" },
  { value: "other", label: "Other" },
] as const;

export function ledgerCategoryLabel(value: string): string {
  const all = [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES];
  return all.find((entry) => entry.value === value)?.label ?? "Other";
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_KEY_RE = /^\d{4}-\d{2}$/;
const YEAR_RE = /^\d{4}$/;

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function utcDate(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function formatDayKey(key: string): string {
  return utcDate(key).toLocaleDateString(STORE_DATE_LOCALE, {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatMonthKey(key: string): string {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(STORE_DATE_LOCALE, {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });
}

export function parseAccountsPeriod(searchParams: {
  period?: string;
  d?: string;
  m?: string;
  y?: string;
  from?: string;
  to?: string;
}): AccountsRange {
  const today = storeDayKey();
  const [todayYear, todayMonth] = today.split("-").map(Number);
  const currentMonth = `${todayYear}-${pad2(todayMonth)}`;
  const currentYear = String(todayYear);

  const day = DATE_KEY_RE.test(searchParams.d ?? "") ? searchParams.d! : today;
  const month = MONTH_KEY_RE.test(searchParams.m ?? "") ? searchParams.m! : currentMonth;
  const year = YEAR_RE.test(searchParams.y ?? "") ? searchParams.y! : currentYear;
  const rawRangeFrom = DATE_KEY_RE.test(searchParams.from ?? "")
    ? searchParams.from!
    : `${currentMonth}-01`;
  const rawRangeTo = DATE_KEY_RE.test(searchParams.to ?? "") ? searchParams.to! : today;
  const [rangeFrom, rangeTo] =
    rawRangeFrom <= rawRangeTo ? [rawRangeFrom, rawRangeTo] : [rawRangeTo, rawRangeFrom];

  const base = { day, month, year, rangeFrom, rangeTo };

  switch (searchParams.period) {
    case "day":
      return { ...base, period: "day", from: day, to: day, label: formatDayKey(day) };

    case "year":
      return {
        ...base,
        period: "year",
        from: `${year}-01-01`,
        to: `${year}-12-31`,
        label: year,
      };

    case "range":
      return {
        ...base,
        period: "range",
        from: rangeFrom,
        to: rangeTo,
        label: `${formatDayKey(rangeFrom)} – ${formatDayKey(rangeTo)}`,
      };

    case "all":
      return { ...base, period: "all", from: "", to: "", label: "All time" };

    case "month":
    default: {
      const [monthYear, monthNumber] = month.split("-").map(Number);
      return {
        ...base,
        period: "month",
        from: `${month}-01`,
        to: `${month}-${pad2(daysInMonth(monthYear, monthNumber))}`,
        label: formatMonthKey(month),
      };
    }
  }
}
