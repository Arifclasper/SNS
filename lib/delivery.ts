import {
  DEFAULT_FREE_SHIPPING_THRESHOLD,
  DELIVERY_FEE_DHAKA,
  DELIVERY_FEE_OUTSIDE,
} from "./config";

export type DeliveryZone = "dhaka" | "outside";

export type DeliveryFees = {
  dhaka: number;
  outside: number;
  freeThreshold: number;
  freeEnabled: boolean;
};

function fee(value: string | undefined, fallback: string): number {
  const parsed = Number(value ?? fallback);
  if (Number.isFinite(parsed) && parsed >= 0) return Math.trunc(parsed);
  const fallbackNumber = Number(fallback);
  return Number.isFinite(fallbackNumber) ? Math.trunc(fallbackNumber) : 0;
}

export function deliveryFees(settings: Record<string, string | undefined>): DeliveryFees {
  return {
    dhaka: fee(settings.shipping_fee, DELIVERY_FEE_DHAKA),
    outside: fee(settings.shipping_fee_outside, DELIVERY_FEE_OUTSIDE),
    freeThreshold: fee(
      settings.free_shipping_threshold,
      String(DEFAULT_FREE_SHIPPING_THRESHOLD),
    ),
    freeEnabled: (settings.free_shipping_enabled ?? "1").trim() !== "0",
  };
}

export function shippingForZone(
  fees: DeliveryFees,
  zone: DeliveryZone,
  subtotal: number,
  offerFree = false,
): number {
  if (offerFree) return 0;
  if (fees.freeEnabled && subtotal >= fees.freeThreshold) return 0;
  return zone === "outside" ? fees.outside : fees.dhaka;
}
