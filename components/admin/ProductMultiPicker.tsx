"use client";

import { useMemo, useState } from "react";
import { ProductArt } from "@/components/ProductArt";
import { money } from "@/lib/utils";

export type ProductPickerOption = {
  id: string;
  name: string;
  image?: string | null;
  price?: number;
  slug?: string;
};

/**
 * Reusable ordered product picker used by delivery offers, homepage batches and
 * promotions. The parent owns the selected IDs and usually posts them as one
 * hidden JSON field.
 */
export function ProductMultiPicker({
  products,
  value,
  onChange,
  max = 100,
  label = "Products",
  hint,
  emptyText = "No products selected yet.",
  searchPlaceholder = "Search products…",
}: {
  products: ProductPickerOption[];
  value: string[];
  onChange: (ids: string[]) => void;
  max?: number;
  label?: string;
  hint?: string;
  emptyText?: string;
  searchPlaceholder?: string;
}) {
  const [query, setQuery] = useState("");

  const selected = useMemo(
    () =>
      value.map((id) => {
        const product = products.find((entry) => entry.id === id);
        return (
          product ?? {
            id,
            name: "Product no longer available",
            image: null,
            price: undefined,
          }
        );
      }),
    [products, value],
  );

  const available = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return products
      .filter((product) => !value.includes(product.id))
      .filter((product) => !needle || product.name.toLowerCase().includes(needle))
      .slice(0, 60);
  }, [products, query, value]);

  function add(id: string) {
    if (!id || value.includes(id) || value.length >= max) return;
    onChange([...value, id]);
    setQuery("");
  }

  function remove(id: string) {
    onChange(value.filter((entry) => entry !== id));
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= value.length) return;
    const next = [...value];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  const atLimit = value.length >= max;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="label mb-0">{label}</span>
        <span className="text-[11px] tabular-nums text-muted">
          {value.length}/{max} selected
        </span>
      </div>
      {hint && <p className="mt-1 text-[11px] leading-relaxed text-muted">{hint}</p>}

      {selected.length > 0 ? (
        <ul className="mt-2 divide-y divide-line rounded-[6px] border border-line bg-surface">
          {selected.map((product, index) => (
            <li key={product.id} className="flex items-center gap-2.5 px-2.5 py-2">
              <div className="h-9 w-9 shrink-0 overflow-hidden rounded-[4px] bg-raised">
                <ProductArt name={product.name} image={product.image ?? null} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-medium text-ink">{product.name}</p>
                {product.price !== undefined && (
                  <p className="text-[10px] tabular-nums text-muted">{money(product.price)}</p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                  className="btn btn-ghost btn-sm h-7 px-2"
                  aria-label={`Move ${product.name} up`}
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => move(index, 1)}
                  disabled={index === selected.length - 1}
                  className="btn btn-ghost btn-sm h-7 px-2"
                  aria-label={`Move ${product.name} down`}
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => remove(product.id)}
                  className="btn btn-ghost btn-sm h-7 px-2 text-danger"
                  aria-label={`Remove ${product.name}`}
                >
                  ×
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 rounded-[6px] border border-dashed border-line bg-raised px-3 py-2 text-[11px] text-muted">
          {emptyText}
        </p>
      )}

      <div className="mt-2">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="input h-9 text-[12px]"
          placeholder={searchPlaceholder}
          disabled={atLimit}
        />
        <div className="mt-1 max-h-48 overflow-y-auto rounded-[6px] border border-line bg-surface">
          {available.length === 0 ? (
            <p className="px-3 py-2 text-[11px] text-muted">
              {atLimit
                ? `You can select up to ${max} products.`
                : query
                  ? "No products match your search."
                  : "Every matching product is already selected."}
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {available.map((product) => (
                <li key={product.id}>
                  <button
                    type="button"
                    onClick={() => add(product.id)}
                    disabled={atLimit}
                    className="flex w-full items-center gap-2.5 px-2.5 py-1.5 text-left transition-colors hover:bg-raised disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <div className="h-7 w-7 shrink-0 overflow-hidden rounded-[4px] bg-raised">
                      <ProductArt name={product.name} image={product.image ?? null} />
                    </div>
                    <span className="min-w-0 flex-1 truncate text-[12px] text-ink">
                      {product.name}
                    </span>
                    {product.price !== undefined && (
                      <span className="shrink-0 text-[10px] tabular-nums text-muted">
                        {money(product.price)}
                      </span>
                    )}
                    <span className="shrink-0 text-[11px] font-medium text-brand">Add</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
