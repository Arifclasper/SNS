/** Owner-picked "new batch" shown first inside the homepage New Arrivals grid. */

export const NEW_BATCH_KEY = "homepage_new_batch";
export const MAX_NEW_BATCH_PRODUCTS = 8;

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;

export type HomepageNewBatch = {
  enabled: boolean;
  productIds: string[];
};

export function parseHomepageNewBatch(
  settings: Record<string, string | undefined>,
): HomepageNewBatch {
  const raw = settings[NEW_BATCH_KEY];
  if (!raw) return { enabled: false, productIds: [] };

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { enabled: false, productIds: [] };
    }
    const data = parsed as Record<string, unknown>;
    const productIds: string[] = [];
    if (Array.isArray(data.productIds)) {
      for (const entry of data.productIds) {
        const id = String(entry ?? "").trim();
        if (OBJECT_ID_RE.test(id) && !productIds.includes(id)) productIds.push(id);
        if (productIds.length >= MAX_NEW_BATCH_PRODUCTS) break;
      }
    }
    return { enabled: data.enabled === true || data.enabled === "1", productIds };
  } catch {
    return { enabled: false, productIds: [] };
  }
}
