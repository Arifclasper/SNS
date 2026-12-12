"use client";

import { useEffect, useRef } from "react";
import { trackMeta } from "@/lib/meta-client";

/**
 * Reports a ViewContent event for the product page. Renders nothing.
 * Fires once per product identity, even under React strict mode.
 */
export function MetaProductView({
  productId,
  name,
  price,
  category,
}: {
  productId: string;
  name: string;
  price: number;
  category?: string;
}) {
  const firedFor = useRef<string | null>(null);

  useEffect(() => {
    const key = `${productId}::${name}::${price}::${category ?? ""}`;
    if (firedFor.current === key) return;
    firedFor.current = key;

    trackMeta("ViewContent", {
      content_ids: [productId],
      content_name: name,
      content_category: category,
      content_type: "product",
      value: price,
      currency: "BDT",
    });
  }, [productId, name, price, category]);

  return null;
}
