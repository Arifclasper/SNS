/** Owner-controlled stock-clearance promotion (max two products). */

export const STOCK_CLEARANCE_ENABLED_KEY = "stock_clearance_enabled";
export const STOCK_CLEARANCE_PRODUCTS_KEY = "stock_clearance_products";
export const STOCK_CLEARANCE_BADGE = "HOT OFFER";
export const MAX_STOCK_CLEARANCE_PRODUCTS = 2;

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;

export type StockClearance = {
  enabled: boolean;
  productIds: string[];
};

export function parseStockClearance(
  settings: Record<string, string | undefined>,
): StockClearance {
  const enabled = settings[STOCK_CLEARANCE_ENABLED_KEY] === "1";
  const raw = settings[STOCK_CLEARANCE_PRODUCTS_KEY];
  const ids: string[] = [];

  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          const id = String(entry ?? "").trim();
          if (OBJECT_ID_RE.test(id) && !ids.includes(id)) ids.push(id);
          if (ids.length >= MAX_STOCK_CLEARANCE_PRODUCTS) break;
        }
      }
    } catch {
      /* ignore malformed settings */
    }
  }

  return { enabled, productIds: ids };
}
