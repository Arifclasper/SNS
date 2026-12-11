"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CartSuggestion } from "@/lib/types";
import { money } from "@/lib/utils";
import { useCart } from "./CartProvider";
import { ProductArt } from "./ProductArt";

const ADDED_FEEDBACK_MS = 1500;

export function CartSuggestions({
  suggestions,
  limit,
}: {
  suggestions: CartSuggestion[];
  limit: number;
}) {
  const { lines, add } = useCart();
  const [addedId, setAddedId] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const maxItems = Number.isFinite(limit)
    ? Math.min(4, Math.max(1, Math.trunc(limit)))
    : 1;

  // Hide products already in the cart, but keep the just-added card visible long
  // enough to show its "Added ✓" confirmation before it disappears.
  const cartIds = new Set(lines.map((line) => line.productId));
  const items = suggestions
    .filter((item) => !cartIds.has(item.id) || item.id === addedId)
    .slice(0, maxItems);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function quickAdd(item: CartSuggestion) {
    add({
      productId: item.id,
      name: item.name,
      slug: item.slug,
      sku: item.sku,
      price: item.price,
      image: item.image,
      size: null,
      colorId: null,
      color: null,
    });
    setAddedId(item.id);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setAddedId(null), ADDED_FEEDBACK_MS);
  }

  if (items.length === 0) return null;

  return (
    <section className="pt-5 pb-1" aria-labelledby="cart-suggestions-heading">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-brand">
            More to love
          </p>
          <h2
            id="cart-suggestions-heading"
            className="mt-0.5 font-display text-[16px] font-semibold text-ink"
          >
            Add more for you
          </h2>
        </div>
        <Link
          href="/products"
          className="shrink-0 pb-0.5 text-[11px] font-medium text-brand transition-colors hover:text-brand-hover"
        >
          View all →
        </Link>
      </div>

      <ul className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-4 xl:grid-cols-6">
        {items.map((item) => (
          <li key={item.id} className="flex min-w-0 flex-col">
            <Link
              href={`/product/${item.slug}`}
              className="block aspect-square overflow-hidden rounded-[8px] border border-line bg-raised"
            >
              <ProductArt
                name={item.name}
                image={item.image}
                sizes="(min-width:1280px) 120px, (min-width:640px) 20vw, 30vw"
              />
            </Link>

            <Link
              href={`/product/${item.slug}`}
              className="mt-1.5 line-clamp-2 min-h-[2.4em] text-[11px] font-medium leading-snug text-ink transition-colors hover:text-brand"
            >
              {item.name}
            </Link>
            <p className="mt-0.5 text-[11px] font-semibold tabular-nums text-ink">
              {money(item.price)}
            </p>

            <div className="mt-1.5">
              {item.can_quick_add && item.stock > 0 ? (
                <button
                  type="button"
                  onClick={() => quickAdd(item)}
                  className="btn btn-primary h-[26px] w-full px-1.5 text-[10px]"
                >
                  <span aria-live="polite">
                    {addedId === item.id ? "Added ✓" : "Add to cart"}
                  </span>
                  <span className="sr-only"> · {item.name}</span>
                </button>
              ) : (
                <Link
                  href={`/product/${item.slug}`}
                  className="btn btn-secondary h-[26px] w-full px-1.5 text-[10px]"
                  aria-label={`Choose size for ${item.name}`}
                >
                  Choose size
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
