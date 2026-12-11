"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { ProductArt } from "@/components/ProductArt";
import { ProductStatusToggle } from "@/components/admin/ProductStatusToggle";
import { reorderProducts } from "@/app/admin/product-order-actions";

export type ArrangeProduct = {
  id: string;
  name: string;
  sku: string;
  image: string | null;
  stock: number;
  status: string;
};

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>
      {pending ? "Saving…" : "Save order"}
    </button>
  );
}

export function ProductArrangeList({ products }: { products: ArrangeProduct[] }) {
  const [items, setItems] = useState<ArrangeProduct[]>(products);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  function moveItem(from: number, to: number) {
    setItems((current) => {
      if (
        from === to ||
        from < 0 ||
        to < 0 ||
        from >= current.length ||
        to >= current.length
      ) {
        return current;
      }
      const next = current.slice();
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }

  function resetDrag() {
    setDragIndex(null);
    setOverIndex(null);
  }

  const orderIds = items.map((item) => item.id);

  return (
    <form action={reorderProducts} className="space-y-4">
      <input type="hidden" name="order" value={JSON.stringify(orderIds)} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[60ch] text-[12px] leading-relaxed text-muted">
          Drag to reorder, or use the arrows. Newest products start at the top until
          you save.
        </p>
        <SaveButton />
      </div>

      {items.length === 0 ? (
        <div className="card px-5 py-14 text-center">
          <p className="font-display text-xl text-ink">No products yet</p>
          <p className="mt-1 text-[12px] text-muted">
            Add a product before arranging the storefront order.
          </p>
        </div>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden">
          {items.map((item, index) => (
            <li
              key={item.id}
              draggable
              onDragStart={(event) => {
                setDragIndex(index);
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", item.id);
              }}
              onDragOver={(event) => {
                if (dragIndex === null) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                if (overIndex !== index) setOverIndex(index);
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (dragIndex !== null) moveItem(dragIndex, index);
                resetDrag();
              }}
              onDragEnd={resetDrag}
              className={`flex items-center gap-3 bg-white px-3 py-2.5 transition-colors ${
                dragIndex === index ? "opacity-50" : ""
              } ${
                overIndex === index && dragIndex !== index
                  ? "bg-brand-soft ring-1 ring-inset ring-brand/40"
                  : ""
              }`}
            >
              <span
                className="cursor-grab select-none text-[15px] leading-none text-muted"
                aria-hidden="true"
                title="Drag to reorder"
              >
                ⠿
              </span>

              <div className="h-10 w-10 shrink-0 overflow-hidden bg-raised">
                <ProductArt name={item.name} image={item.image} />
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-ink">{item.name}</p>
                <p className="text-[11px] text-muted">{item.sku}</p>
              </div>

              <ProductStatusToggle
                id={item.id}
                status={item.status}
                name={item.name}
                onStatusChange={(status) =>
                  setItems((current) =>
                    current.map((row) =>
                      row.id === item.id ? { ...row, status } : row,
                    ),
                  )
                }
              />

              <span className="hidden w-16 shrink-0 text-right text-[11px] tabular-nums text-muted sm:block">
                {item.stock} in stock
              </span>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => moveItem(index, index - 1)}
                  disabled={index === 0}
                  className="btn btn-secondary btn-sm px-2.5"
                  aria-label={`Move ${item.name} up`}
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => moveItem(index, index + 1)}
                  disabled={index === items.length - 1}
                  className="btn btn-secondary btn-sm px-2.5"
                  aria-label={`Move ${item.name} down`}
                >
                  ↓
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {items.length > 0 && (
        <div className="flex justify-end">
          <SaveButton />
        </div>
      )}
    </form>
  );
}
