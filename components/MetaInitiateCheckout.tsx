"use client";

import { useEffect, useRef } from "react";
import { trackMeta } from "@/lib/meta-client";

/** Reports InitiateCheckout once when the checkout form is mounted. */
export function MetaInitiateCheckout({
  value,
  contentIds,
  numItems,
}: {
  value: number;
  contentIds: string[];
  numItems: number;
}) {
  const fired = useRef(false);

  useEffect(() => {
    if (fired.current) return;
    fired.current = true;

    trackMeta("InitiateCheckout", {
      value,
      currency: "BDT",
      content_ids: contentIds,
      content_type: "product",
      num_items: numItems,
    });
  }, [value, contentIds, numItems]);

  return null;
}
