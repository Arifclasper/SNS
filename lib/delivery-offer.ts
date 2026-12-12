/**
 * Owner-managed product-based free delivery offer.
 *
 * The live rule now lives inside the unified `promotions` setting. The old
 * `delivery_offer` key is kept as a migration fallback until Promotions is
 * saved once.
 */

import { parsePromotions } from "./promotions";

export const DELIVERY_OFFER_KEY = "delivery_offer";
export const MAX_DELIVERY_OFFER_PRODUCTS = 100;

export type DeliveryOfferMode = "any" | "two";

export type DeliveryOffer = {
  enabled: boolean;
  /** `any` = one selected product is enough; `two` = two different ones. */
  mode: DeliveryOfferMode;
  productIds: string[];
};

export function parseDeliveryOffer(
  settings: Record<string, string | undefined>,
): DeliveryOffer {
  // `parsePromotions` maps the legacy `delivery_offer` value automatically when
  // the unified setting has not been saved yet.
  const offer = parsePromotions(settings).freeDelivery;
  return {
    enabled: offer.enabled,
    mode: offer.mode === "two" ? "two" : "any",
    productIds: offer.productIds,
  };
}

export type DeliveryOfferLine = { productId: string };

/** True when the cart matches the owner's free-delivery rule. */
export function deliveryOfferApplies(
  offer: DeliveryOffer,
  lines: DeliveryOfferLine[],
): boolean {
  if (!offer.enabled || offer.productIds.length === 0) return false;

  const selected = new Set(offer.productIds);
  const matched = new Set<string>();
  for (const line of lines) {
    const id = String(line?.productId ?? "");
    if (selected.has(id)) matched.add(id);
  }

  if (offer.mode === "any") return matched.size >= 1;
  return matched.size >= 2;
}

export function deliveryOfferActive(offer: DeliveryOffer): boolean {
  return offer.enabled && offer.productIds.length > 0;
}
