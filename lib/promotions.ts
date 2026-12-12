/**
 * Owner-managed storefront promotions.
 *
 * Each promotion is a small badge (emoji + optional label + colour) attached to
 * selected products. Badges never reorder products. The same JSON setting also
 * drives the free-delivery rule and the global pre-order switch.
 *
 * Legacy settings are read as a fallback until the owner saves the Promotions
 * page once: `homepage_new_batch`, `stock_clearance_*` and `delivery_offer`.
 */

import { parseHomepageNewBatch } from "./new-batch";

export const PROMOTIONS_KEY = "promotions";
export const MAX_PROMOTION_PRODUCTS = 100;
export const MAX_CUSTOM_PROMOTIONS = 20;

export const STOCK_CLEARANCE_ENABLED_KEY = "stock_clearance_enabled";
export const STOCK_CLEARANCE_PRODUCTS_KEY = "stock_clearance_products";
export const STOCK_CLEARANCE_BADGE = "HOT OFFER";
export const MAX_STOCK_CLEARANCE_PRODUCTS = 2;

export const PROMOTION_TONES = ["pink", "red", "green", "amber", "dark"] as const;
export type PromotionTone = (typeof PROMOTION_TONES)[number];

export type Promotion = {
  enabled: boolean;
  /** Optional; blank renders an emoji-only badge. */
  label: string;
  emoji: string;
  tone: PromotionTone;
  productIds: string[];
};

export type FreeDeliveryPromotion = Promotion & {
  /** `any` = one selected product is enough; `two` = two different ones. */
  mode: "any" | "two";
};

export type PreorderPromotion = {
  enabled: boolean;
  label: string;
  emoji: string;
  tone: PromotionTone;
};

export type CustomPromotion = Promotion & { id: string };

export type PromotionSettings = {
  newArrival: Promotion;
  hotOffer: Promotion;
  freeDelivery: FreeDeliveryPromotion;
  preorder: PreorderPromotion;
  custom: CustomPromotion[];
};

export type PromotionBadge = {
  key: string;
  label: string;
  emoji: string;
  tone: PromotionTone;
};

export const DEFAULT_PROMOTIONS: PromotionSettings = {
  newArrival: {
    enabled: true,
    label: "NEW",
    emoji: "❤️",
    tone: "pink",
    productIds: [],
  },
  hotOffer: {
    enabled: false,
    label: "HOT OFFER",
    emoji: "🔥",
    tone: "red",
    productIds: [],
  },
  freeDelivery: {
    enabled: false,
    label: "FREE DELIVERY",
    emoji: "🚚",
    tone: "green",
    mode: "any",
    productIds: [],
  },
  preorder: {
    enabled: true,
    label: "PRE-ORDER",
    emoji: "⏳",
    tone: "amber",
  },
  custom: [],
};

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;
const LABEL_MAX = 40;
const EMOJI_MAX = 8;

function text(value: unknown, max: number): string {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanTone(value: unknown, fallback: PromotionTone): PromotionTone {
  return PROMOTION_TONES.includes(value as PromotionTone)
    ? (value as PromotionTone)
    : fallback;
}

function cleanIds(value: unknown): string[] {
  const ids: string[] = [];
  if (!Array.isArray(value)) return ids;
  for (const entry of value) {
    const id = String(entry ?? "").trim();
    if (OBJECT_ID_RE.test(id) && !ids.includes(id)) ids.push(id);
    if (ids.length >= MAX_PROMOTION_PRODUCTS) break;
  }
  return ids;
}

function cleanPromotion(
  value: unknown,
  fallback: Promotion,
): Promotion {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ...fallback, productIds: [...fallback.productIds] };
  }
  const data = value as Record<string, unknown>;
  return {
    enabled:
      data.enabled === undefined ? fallback.enabled : data.enabled === true || data.enabled === "1",
    label: data.label === undefined ? fallback.label : text(data.label, LABEL_MAX),
    emoji: data.emoji === undefined ? fallback.emoji : text(data.emoji, EMOJI_MAX),
    tone: cleanTone(data.tone, fallback.tone),
    productIds: data.productIds === undefined ? [...fallback.productIds] : cleanIds(data.productIds),
  };
}

function cleanPreorder(value: unknown): PreorderPromotion {
  const fallback = DEFAULT_PROMOTIONS.preorder;
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ...fallback };
  const data = value as Record<string, unknown>;
  return {
    enabled: data.enabled === undefined ? fallback.enabled : data.enabled === true,
    label: data.label === undefined ? fallback.label : text(data.label, LABEL_MAX),
    emoji: data.emoji === undefined ? fallback.emoji : text(data.emoji, EMOJI_MAX),
    tone: cleanTone(data.tone, fallback.tone),
  };
}

function cleanCustom(value: unknown): CustomPromotion[] {
  if (!Array.isArray(value)) return [];
  const rows: CustomPromotion[] = [];
  value.slice(0, MAX_CUSTOM_PROMOTIONS).forEach((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return;
    const data = entry as Record<string, unknown>;
    const base = cleanPromotion(data, {
      enabled: true,
      label: "",
      emoji: "✨",
      tone: "dark",
      productIds: [],
    });
    rows.push({
      ...base,
      id: text(data.id, 60) || `custom-${index + 1}`,
    });
  });
  return rows;
}

/** Legacy stock-clearance setting, kept only for migration into Hot Offer. */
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

type LegacyDeliveryOffer = {
  enabled: boolean;
  mode: "any" | "two";
  productIds: string[];
};

/** Reads the old `delivery_offer` JSON without importing delivery-offer.ts. */
function parseLegacyDeliveryOffer(
  settings: Record<string, string | undefined>,
): LegacyDeliveryOffer | null {
  const raw = settings.delivery_offer;
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const data = parsed as Record<string, unknown>;
    return {
      enabled: data.enabled === true || data.enabled === "1",
      mode: data.mode === "two" ? "two" : "any",
      productIds: cleanIds(data.productIds),
    };
  } catch {
    return null;
  }
}

/**
 * Resolves promotions from the `promotions` JSON setting, falling back to the
 * previous separate settings when it has not been saved yet.
 */
export function parsePromotions(
  settings: Record<string, string | undefined>,
): PromotionSettings {
  const raw = settings[PROMOTIONS_KEY];

  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const data = parsed as Record<string, unknown>;
        const freeFallback = DEFAULT_PROMOTIONS.freeDelivery;
        const free = cleanPromotion(data.freeDelivery, freeFallback) as FreeDeliveryPromotion;
        const freeData =
          data.freeDelivery && typeof data.freeDelivery === "object"
            ? (data.freeDelivery as Record<string, unknown>)
            : {};
        free.mode = freeData.mode === "two" ? "two" : "any";
        return {
          newArrival: cleanPromotion(data.newArrival, DEFAULT_PROMOTIONS.newArrival),
          hotOffer: cleanPromotion(data.hotOffer, DEFAULT_PROMOTIONS.hotOffer),
          freeDelivery: free,
          preorder: cleanPreorder(data.preorder),
          custom: cleanCustom(data.custom),
        };
      }
    } catch {
      /* malformed JSON falls through to legacy defaults */
    }
  }

  const legacyBatch = parseHomepageNewBatch(settings);
  const legacyHot = parseStockClearance(settings);
  const legacyFree = parseLegacyDeliveryOffer(settings);

  return {
    newArrival: {
      ...DEFAULT_PROMOTIONS.newArrival,
      enabled: legacyBatch.enabled,
      productIds: legacyBatch.productIds,
    },
    hotOffer: {
      ...DEFAULT_PROMOTIONS.hotOffer,
      enabled: legacyHot.enabled,
      productIds: legacyHot.productIds,
    },
    freeDelivery: {
      ...DEFAULT_PROMOTIONS.freeDelivery,
      enabled: legacyFree?.enabled ?? false,
      mode: legacyFree?.mode ?? "any",
      productIds: legacyFree?.productIds ?? [],
    },
    preorder: { ...DEFAULT_PROMOTIONS.preorder },
    custom: [],
  };
}

/** Global pre-order switch. */
export function preorderEnabled(settings: Record<string, string | undefined>): boolean {
  return parsePromotions(settings).preorder.enabled;
}

function badgeFor(key: string, promotion: Promotion | PreorderPromotion): PromotionBadge | null {
  if (!promotion.emoji && !promotion.label) return null;
  return {
    key,
    label: promotion.label,
    emoji: promotion.emoji,
    tone: promotion.tone,
  };
}

/**
 * Builds the stacked badges for a set of products. Order is fixed:
 * New Arrival → Hot Offer → Free Delivery → custom (in list order) → Pre-order.
 */
export function promotionBadgesForProducts(
  settings: Record<string, string | undefined>,
  products: { id: string; stock: number }[],
): Record<string, PromotionBadge[]> {
  const promotions = parsePromotions(settings);
  const result: Record<string, PromotionBadge[]> = {};

  for (const product of products) {
    const badges: PromotionBadge[] = [];

    if (promotions.newArrival.enabled && promotions.newArrival.productIds.includes(product.id)) {
      const badge = badgeFor("new-arrival", promotions.newArrival);
      if (badge) badges.push(badge);
    }
    if (promotions.hotOffer.enabled && promotions.hotOffer.productIds.includes(product.id)) {
      const badge = badgeFor("hot-offer", promotions.hotOffer);
      if (badge) badges.push(badge);
    }
    if (
      promotions.freeDelivery.enabled &&
      promotions.freeDelivery.productIds.includes(product.id)
    ) {
      const badge = badgeFor("free-delivery", promotions.freeDelivery);
      if (badge) badges.push(badge);
    }
    for (const custom of promotions.custom) {
      if (!custom.enabled || !custom.productIds.includes(product.id)) continue;
      const badge = badgeFor(`custom-${custom.id}`, custom);
      if (badge) badges.push(badge);
    }
    if (promotions.preorder.enabled && product.stock <= 0) {
      const badge = badgeFor("preorder", promotions.preorder);
      if (badge) badges.push(badge);
    }

    if (badges.length > 0) result[product.id] = badges;
  }

  return result;
}
