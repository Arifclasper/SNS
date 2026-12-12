"use client";

import { useEffect, useRef } from "react";
import { trackMeta } from "@/lib/meta-client";

/**
 * Reports Purchase on the order confirmation page. `sessionStorage` marks the
 * order as tracked so reloading the page does not send the event twice. The
 * order code is also used as the event id, which lets Meta deduplicate this
 * browser event against the server-side Conversions API Purchase.
 */
export function MetaPurchase({
  orderCode,
  value,
  contentIds,
  numItems,
}: {
  orderCode: string;
  value: number;
  contentIds: string[];
  numItems: number;
}) {
  const firedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!orderCode || firedFor.current === orderCode) return;
    firedFor.current = orderCode;

    const storageKey = `sns_meta_purchase_${orderCode}`;
    try {
      if (window.sessionStorage.getItem(storageKey) === "1") return;
      window.sessionStorage.setItem(storageKey, "1");
    } catch {
      // Private browsing can block sessionStorage. The ref still prevents a
      // duplicate event during this mount.
    }

    trackMeta(
      "Purchase",
      {
        value,
        currency: "BDT",
        content_ids: contentIds,
        content_type: "product",
        num_items: numItems,
      },
      { eventID: orderCode },
    );
  }, [orderCode, value, contentIds, numItems]);

  return null;
}
