/**
 * Owner-selected suggestion products. The same list powers the cart's
 * "Add more for you" strip and the product page's "You may also like" row.
 *
 * Missing setting = enabled with automatic suggestions, so existing stores keep
 * their current behaviour until the owner saves the new form.
 */

export const PRODUCT_SUGGESTIONS_KEY = "product_suggestions";
export const MAX_PRODUCT_SUGGESTIONS = 12;

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;

export type ProductSuggestions = {
  enabled: boolean;
  productIds: string[];
};

export function parseProductSuggestions(
  settings: Record<string, string | undefined>,
): ProductSuggestions {
  const raw = settings[PRODUCT_SUGGESTIONS_KEY];
  if (raw === undefined) return { enabled: true, productIds: [] };

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { enabled: true, productIds: [] };
    }
    const data = parsed as Record<string, unknown>;
    const productIds: string[] = [];
    if (Array.isArray(data.productIds)) {
      for (const entry of data.productIds) {
        const id = String(entry ?? "").trim();
        if (OBJECT_ID_RE.test(id) && !productIds.includes(id)) productIds.push(id);
        if (productIds.length >= MAX_PRODUCT_SUGGESTIONS) break;
      }
    }
    return {
      enabled: data.enabled !== false && data.enabled !== "0",
      productIds,
    };
  } catch {
    return { enabled: true, productIds: [] };
  }
}
