"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { updateOrderAction } from "@/app/admin/actions";
import { money } from "@/lib/utils";
import { FreeDeliveryBadge } from "@/components/FreeDeliveryBadge";
import {
  shippingForZone,
  type DeliveryFees,
  type DeliveryZone,
} from "@/lib/delivery";
import {
  deliveryOfferApplies,
  type DeliveryOffer,
} from "@/lib/delivery-offer";
import type { Order, OrderItem, ProductStockOption } from "@/lib/types";

const REMOVED_VALUE = "__product_removed__";

type RowSnapshot = {
  name: string;
  price: number;
  color: string | null;
};

type ItemRow = {
  /** Stable local key — the form posts repeated fields, not this value. */
  key: number;
  productId: string;
  size: string;
  colorId: string;
  qty: number;
  /** Only used when the product is no longer in the catalogue. */
  snapshot?: RowSnapshot;
};

type ColorOption = { id: string; name: string; stock: number };

export type OrderEditInitial = Order & { items: OrderItem[] };

function clampQty(value: number) {
  return Math.min(9999, Math.max(1, Math.trunc(Number.isFinite(value) ? value : 1)));
}

function blankRow(key: number): ItemRow {
  return { key, productId: "", size: "", colorId: "", qty: 1 };
}

/** Distinct sizes offered by the product's variants, in catalogue order. */
function sizesFor(product: ProductStockOption | null): string[] {
  const sizes: string[] = [];
  for (const variant of product?.variants ?? []) {
    const size = (variant.size ?? "").trim();
    if (size && !sizes.includes(size)) sizes.push(size);
  }
  return sizes;
}

/**
 * Colours available for the chosen size. Products without variant sizes fall
 * back to the legacy colour list, matching the storefront and manual receipts.
 */
function colorOptionsFor(
  product: ProductStockOption | null,
  size: string,
  hasSizes: boolean,
): ColorOption[] {
  if (!product) return [];

  if (!hasSizes) {
    return product.colors.map((color) => ({
      id: color.id,
      name: color.name,
      stock: color.stock,
    }));
  }

  const seen = new Map<string, ColorOption>();
  for (const variant of product.variants) {
    if ((variant.size ?? "").trim() !== size || !variant.colorId) continue;
    const existing = seen.get(variant.colorId);
    if (existing) {
      existing.stock += variant.stock;
    } else {
      seen.set(variant.colorId, {
        id: variant.colorId,
        name: variant.colorName ?? "Colour",
        stock: variant.stock,
      });
    }
  }
  return [...seen.values()];
}

function SaveButton({ blocked }: { blocked: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className="btn btn-primary btn-sm"
      disabled={pending || blocked}
    >
      {pending ? "Saving…" : "Save order"}
    </button>
  );
}

export function OrderEditForm({
  initial,
  products,
  fees,
  deliveryOffer,
  returnTo,
  error,
}: {
  initial: OrderEditInitial;
  products: ProductStockOption[];
  fees: DeliveryFees;
  deliveryOffer?: DeliveryOffer;
  returnTo: string;
  error?: string;
}) {
  const [zone, setZone] = useState<DeliveryZone>(
    initial.delivery_zone === "outside" ? "outside" : "dhaka",
  );

  const [rows, setRows] = useState<ItemRow[]>(() => {
    if (initial.items.length === 0) return [blankRow(1)];
    return initial.items.map((item, index) => ({
      key: index + 1,
      productId: item.product_id ?? "",
      size: item.size ?? "",
      colorId: item.color_id ?? "",
      qty: clampQty(item.qty),
      snapshot: {
        name: item.name,
        price: item.unit_price,
        color: item.color,
      },
    }));
  });
  const nextId = useRef(Math.max(1, initial.items.length) + 1);

  const rowData = rows.map((row) => {
    const product = products.find((entry) => entry.id === row.productId) ?? null;
    const removed = !product && Boolean(row.snapshot);

    const catalogueSizes = sizesFor(product);
    const sizeOptions = [...catalogueSizes];
    // Keep a size that has since been removed from the catalogue visible on
    // sized products so the owner can see what was ordered.
    if (catalogueSizes.length > 0 && row.size && !sizeOptions.includes(row.size)) {
      sizeOptions.push(row.size);
    }
    const hasSizes = sizeOptions.length > 0;

    const colorOptions = colorOptionsFor(product, row.size, catalogueSizes.length > 0);
    const productHasColors = Boolean(
      product &&
        (product.colors.length > 0 ||
          product.variants.some((variant) => Boolean(variant.colorId))),
    );
    if (
      productHasColors &&
      row.colorId &&
      !colorOptions.some((color) => color.id === row.colorId)
    ) {
      colorOptions.push({
        id: row.colorId,
        name: row.snapshot?.color ?? "Saved colour",
        stock: 0,
      });
    }
    const needsColor = colorOptions.length > 0;

    const unitPrice = product?.price ?? row.snapshot?.price ?? 0;

    return {
      row,
      product,
      removed,
      sizeOptions,
      catalogueSizes,
      colorOptions,
      needsColor,
      hasSizes,
      unitPrice,
      amount: unitPrice * row.qty,
    };
  });

  const blocked = rowData.some((entry) => entry.removed);
  const subtotal = rowData.reduce((sum, entry) => sum + entry.amount, 0);
  const offerFree = deliveryOffer
    ? deliveryOfferApplies(
        deliveryOffer,
        rows.map((row) => ({ productId: row.productId })),
      )
    : false;
  const shipping = shippingForZone(fees, zone, subtotal, offerFree);
  const total = subtotal + shipping;

  const updateRow = (key: number, patch: Partial<ItemRow>) => {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  };

  const addRow = () => {
    setRows((current) => [...current, blankRow(nextId.current++)]);
  };

  const removeRow = (key: number) => {
    setRows((current) =>
      current.length > 1 ? current.filter((row) => row.key !== key) : current,
    );
  };

  return (
    <form
      action={updateOrderAction}
      className="space-y-5"
      onSubmit={(event) => {
        if (blocked) event.preventDefault();
      }}
    >
      <input type="hidden" name="order_id" value={initial.id} />
      <input type="hidden" name="return_to" value={returnTo} />

      {error && (
        <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {error}
        </div>
      )}

      {blocked && (
        <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          One or more items are no longer in the catalogue. Replace or remove the
          highlighted row before saving.
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="order_customer_name" className="label">
            Customer name
          </label>
          <input
            id="order_customer_name"
            name="customer_name"
            defaultValue={initial.customer_name}
            className="input text-[13px]"
            autoComplete="off"
            required
          />
        </div>

        <div>
          <label htmlFor="order_phone" className="label">
            Phone
          </label>
          <input
            id="order_phone"
            name="phone"
            type="tel"
            defaultValue={initial.phone}
            className="input text-[13px]"
            autoComplete="off"
            required
          />
        </div>

        <div>
          <label htmlFor="order_city" className="label">
            City
          </label>
          <input
            id="order_city"
            name="city"
            defaultValue={initial.city ?? ""}
            className="input text-[13px]"
            autoComplete="off"
          />
        </div>

        <div>
          <label htmlFor="order_delivery_zone" className="label">
            Delivery area
          </label>
          <select
            id="order_delivery_zone"
            name="delivery_zone"
            value={zone}
            onChange={(event) =>
              setZone(event.target.value === "outside" ? "outside" : "dhaka")
            }
            className="input text-[13px]"
            required
          >
            <option value="dhaka">Inside Dhaka — {money(fees.dhaka)}</option>
            <option value="outside">Outside Dhaka — {money(fees.outside)}</option>
          </select>
          <p className="mt-1 text-[10px] text-muted">
            Shipping is recalculated from the current delivery fees.
          </p>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="order_address" className="label">
            Address
          </label>
          <textarea
            id="order_address"
            name="address"
            rows={2}
            defaultValue={initial.address}
            className="input text-[13px]"
            autoComplete="off"
            required
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="order_note" className="label">
            Note <span className="font-normal text-muted">(optional)</span>
          </label>
          <textarea
            id="order_note"
            name="note"
            rows={2}
            defaultValue={initial.note ?? ""}
            className="input text-[13px]"
          />
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[13px] font-semibold text-ink">Items</h3>
            <p className="text-[11px] text-muted">
              Pick the product first, then its size and colour. Amounts preview at the
              current product price × quantity.
            </p>
          </div>
          <button type="button" onClick={addRow} className="btn btn-secondary btn-sm">
            + Add item
          </button>
        </div>

        <div className="mt-2 space-y-2">
          {rowData.map(
            (
              {
                row,
                product,
                removed,
                sizeOptions,
                catalogueSizes,
                colorOptions,
                needsColor,
                hasSizes,
                amount,
              },
              index,
            ) => {
              const gridClass =
                hasSizes && needsColor
                  ? "sm:grid-cols-[minmax(0,1fr)_6rem_9rem_5rem_6rem_2rem]"
                  : hasSizes
                    ? "sm:grid-cols-[minmax(0,1fr)_6rem_5rem_6rem_2rem]"
                    : needsColor
                      ? "sm:grid-cols-[minmax(0,1fr)_9rem_5rem_6rem_2rem]"
                      : "sm:grid-cols-[minmax(0,1fr)_5rem_6rem_2rem]";

              return (
                <div
                  key={row.key}
                  className={`grid gap-2 rounded-[8px] border bg-raised p-3 sm:items-end ${gridClass} ${
                    removed ? "border-danger/40" : "border-line"
                  }`}
                >
                  <div>
                    <label htmlFor={`order_item_product_${row.key}`} className="label">
                      Product
                    </label>
                    <select
                      id={`order_item_product_${row.key}`}
                      name={removed ? undefined : "item_product_id"}
                      value={removed ? REMOVED_VALUE : row.productId}
                      onChange={(event) =>
                        updateRow(row.key, {
                          productId: event.target.value,
                          size: "",
                          colorId: "",
                          qty: 1,
                          snapshot: undefined,
                        })
                      }
                      className="input text-[13px]"
                      required
                    >
                      <option value="">Choose a product</option>
                      {removed && row.snapshot && (
                        <option value={REMOVED_VALUE} disabled>
                          {row.snapshot.name} — {money(row.snapshot.price)} (product removed)
                        </option>
                      )}
                      {products.map((entry) => (
                        <option key={entry.id} value={entry.id}>
                          {entry.name} — {money(entry.price)}
                          {entry.stock <= 0 ? " (out of stock)" : ""}
                        </option>
                      ))}
                    </select>
                    {removed && <input type="hidden" name="item_product_id" value="" />}
                  </div>

                  {hasSizes ? (
                    <div>
                      <label htmlFor={`order_item_size_${row.key}`} className="label">
                        Size
                      </label>
                      <select
                        id={`order_item_size_${row.key}`}
                        name="item_size"
                        value={row.size}
                        onChange={(event) =>
                          updateRow(row.key, { size: event.target.value, colorId: "" })
                        }
                        className="input text-[13px]"
                        required
                      >
                        <option value="">Choose</option>
                        {sizeOptions.map((size) => (
                          <option key={size} value={size}>
                            {size}
                            {!catalogueSizes.includes(size) ? " (no longer offered)" : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <input type="hidden" name="item_size" value="" />
                  )}

                  {needsColor ? (
                    <div>
                      <label htmlFor={`order_item_color_${row.key}`} className="label">
                        Colour
                      </label>
                      <select
                        id={`order_item_color_${row.key}`}
                        name="item_color_id"
                        value={row.colorId}
                        onChange={(event) =>
                          updateRow(row.key, { colorId: event.target.value })
                        }
                        className="input text-[13px]"
                        required
                      >
                        <option value="">Choose</option>
                        {colorOptions.map((color) => (
                          <option key={color.id} value={color.id}>
                            {color.name} — {color.stock} in stock
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <input type="hidden" name="item_color_id" value="" />
                  )}

                  <div>
                    <label htmlFor={`order_item_qty_${row.key}`} className="label">
                      Qty
                    </label>
                    <input
                      id={`order_item_qty_${row.key}`}
                      name="item_qty"
                      type="number"
                      min="1"
                      max="9999"
                      step="1"
                      value={row.qty}
                      onChange={(event) =>
                        updateRow(row.key, { qty: clampQty(Number(event.target.value)) })
                      }
                      className="input text-[13px] tabular-nums"
                      required
                    />
                  </div>

                  <div>
                    <span className="label">Amount</span>
                    <p className="flex h-10 items-center justify-end text-[13px] font-semibold tabular-nums text-ink">
                      {money(amount)}
                    </p>
                    {product && (
                      <p className="mt-0.5 text-right text-[9px] text-muted">
                        {money(product.price)} each
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => removeRow(row.key)}
                    disabled={rows.length === 1}
                    className="flex h-10 w-8 items-center justify-center rounded-[6px] text-[16px] text-muted transition-colors hover:bg-danger-soft hover:text-danger disabled:cursor-not-allowed disabled:opacity-30"
                    aria-label={`Remove item ${index + 1}`}
                  >
                    ×
                  </button>
                </div>
              );
            },
          )}
        </div>
      </div>

      <div className="rounded-[8px] border border-line bg-raised px-4 py-3">
        <div className="flex items-center justify-between text-[12px] text-muted">
          <span>Items subtotal</span>
          <span className="tabular-nums text-ink">{money(subtotal)}</span>
        </div>
        <div className="mt-1 flex items-center justify-between text-[12px] text-muted">
          <span>
            Shipping ({zone === "outside" ? "Outside Dhaka" : "Inside Dhaka"})
          </span>
          <span className="tabular-nums text-ink">
            {shipping === 0 ? (
              offerFree ? (
                <FreeDeliveryBadge />
              ) : (
                "Free"
              )
            ) : (
              money(shipping)
            )}
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
            Total
          </span>
          <span className="font-display text-[22px] font-semibold tabular-nums text-brand">
            {money(total)}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[460px] text-[11px] text-muted">
          Saving replaces the order&apos;s items and updates stock to match the new
          quantities.
        </p>
        <div className="flex items-center gap-2">
          <Link href={returnTo} className="btn btn-secondary btn-sm">
            Cancel
          </Link>
          <SaveButton blocked={blocked} />
        </div>
      </div>
    </form>
  );
}
