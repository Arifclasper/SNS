"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { saveStockClearanceSettings, type AdminState } from "@/app/admin/actions";
import { ProductArt } from "@/components/ProductArt";
import { money } from "@/lib/utils";

type StockClearanceProduct = {
  id: string;
  name: string;
  image: string | null;
  slug: string;
  price: number;
};

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Save promotion"}
    </button>
  );
}

export function StockClearanceForm({
  products,
  enabled,
  selected,
}: {
  products: StockClearanceProduct[];
  enabled: boolean;
  selected: [string, string];
}) {
  const [state, formAction] = useActionState<AdminState, FormData>(
    saveStockClearanceSettings,
    {},
  );
  const [chosen, setChosen] = useState<[string, string]>([selected[0], selected[1]]);

  function choose(index: 0 | 1, value: string) {
    setChosen((current) => {
      const next: [string, string] = [current[0], current[1]];
      next[index] = value;
      return next;
    });
  }

  return (
    <form action={formAction} className="mt-4 space-y-4">
      {state.error && (
        <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {state.error}
        </div>
      )}

      <div>
        <label
          htmlFor="stock-clearance-enabled"
          className="flex items-center gap-2 text-[13px] font-medium text-ink"
        >
          <input
            id="stock-clearance-enabled"
            type="checkbox"
            name="stock_clearance_enabled"
            defaultChecked={enabled}
            className="h-4 w-4 accent-brand"
          />
          Stock clearance mode
        </label>
        <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
          When on, these two products replace the two small hero boxes, appear first in New
          Arrivals with a HOT OFFER badge, and the admin console switches to its fire theme.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {([0, 1] as const).map((index) => {
          const product = products.find((item) => item.id === chosen[index]) ?? null;
          return (
            <div key={index}>
              <label htmlFor={`stock-product-${index}`} className="label">
                Product {index + 1}
              </label>
              <select
                id={`stock-product-${index}`}
                name={`stock_product_${index}`}
                value={chosen[index]}
                onChange={(event) => choose(index, event.target.value)}
                className="input text-[13px]"
              >
                <option value="">Choose a product…</option>
                {products.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>

              {product && (
                <div className="mt-2 flex items-center gap-3 rounded-[6px] border border-line bg-raised p-2.5">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-[4px] border border-line bg-raised">
                    <ProductArt name={product.name} image={product.image} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-medium text-ink">
                      {product.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">{money(product.price)}</p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/admin/products/new"
          target="_blank"
          className="btn btn-ghost btn-sm"
        >
          + Add new product
        </Link>
        <p className="text-[11px] leading-relaxed text-muted">
          The new-product page opens in a new tab, so you can create one and come back here.
        </p>
      </div>

      <div className="border-t border-line pt-4">
        <Submit />
      </div>
    </form>
  );
}
