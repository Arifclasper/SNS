"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  createManualReceipt,
  updateManualReceipt,
  type AdminState,
} from "@/app/admin/actions";
import { money } from "@/lib/utils";
import { CourierPicker } from "./CourierPicker";
import {
  shippingForZone,
  type DeliveryFees,
  type DeliveryZone,
} from "@/lib/delivery";
import type { ProductStockOption } from "@/lib/types";

type ItemRow = {
  id: number;
  productId: string;
  size: string;
  colorId: string;
  qty: number;
};

type ColorOption = {
  id: string;
  name: string;
  stock: number;
};

type ManualDeliveryZone = DeliveryZone | "free";

export type ManualReceiptFormInitial = {
  id: string;
  customer_name: string;
  phone: string;
  tracking_no: string;
  courier: string | null;
  entry_date: string;
  delivery_zone: string;
  delivery_address: string;
  items: Array<{
    product_id: string | null;
    size: string | null;
    color_id: string | null;
    qty: number;
  }>;
};

function Submit({ label = "Save receipt" }: { label?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>
      {pending ? "Saving…" : label}
    </button>
  );
}

function clampQty(value: number) {
  return Math.min(9999, Math.max(1, Math.trunc(Number.isFinite(value) ? value : 1)));
}

/** Distinct sizes for a product, in the order the variants are returned. */
function sizeOptionsFor(product: ProductStockOption | null) {
  const sizes: string[] = [];
  const stockBySize = new Map<string, number>();

  for (const variant of product?.variants ?? []) {
    if (!variant.size) continue;
    if (!sizes.includes(variant.size)) sizes.push(variant.size);
    stockBySize.set(
      variant.size,
      (stockBySize.get(variant.size) ?? 0) + variant.stock,
    );
  }

  return { sizes, stockBySize };
}

/** Colour options for the chosen size, with per-size stock. */
function colorOptionsForSize(
  product: ProductStockOption | null,
  size: string,
): ColorOption[] {
  const seen = new Map<string, ColorOption>();

  for (const variant of product?.variants ?? []) {
    if (variant.size !== size || !variant.colorId) continue;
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

export function ManualReceiptForm({
  today,
  products,
  fees,
  couriers,
  mode = "create",
  initial,
  returnTo,
}: {
  today: string;
  products: ProductStockOption[];
  fees: DeliveryFees;
  couriers: string[];
  mode?: "create" | "edit";
  initial?: ManualReceiptFormInitial;
  returnTo?: string;
}) {
  const isEdit = mode === "edit" && Boolean(initial);
  const [state, formAction] = useActionState<AdminState, FormData>(
    isEdit ? updateManualReceipt : createManualReceipt,
    {},
  );
  const initialRows: ItemRow[] = initial?.items?.length
    ? initial.items.map((item, index) => ({
        id: index + 1,
        productId: item.product_id ?? "",
        size: item.size ?? "",
        colorId: item.color_id ?? "",
        qty: clampQty(item.qty),
      }))
    : [{ id: 1, productId: "", size: "", colorId: "", qty: 1 }];
  const nextId = useRef(initialRows.length + 1);
  const [zone, setZone] = useState<ManualDeliveryZone>(
    initial?.delivery_zone === "free"
      ? "free"
      : initial?.delivery_zone === "outside"
        ? "outside"
        : "dhaka",
  );
  const [rows, setRows] = useState<ItemRow[]>(initialRows);

  const cancelHref = returnTo ?? (initial ? `/admin/receipts/${initial.id}` : "/admin/receipts");

  const rowData = rows.map((row) => {
    const product = products.find((entry) => entry.id === row.productId) ?? null;
    const { sizes: sizeOptions, stockBySize } = sizeOptionsFor(product);
    const hasSizes = sizeOptions.length > 0;

    // Sized products pick a size first, then a colour for that size. Products
    // without sizes keep the legacy colour list (which may be empty).
    const colorOptions = hasSizes
      ? colorOptionsForSize(product, row.size)
      : (product?.colors.map((color) => ({
          id: color.id,
          name: color.name,
          stock: color.stock,
        })) ?? []);
    const needsColor = colorOptions.length > 0;

    const unitPrice = product?.price ?? 0;
    const amount = unitPrice * row.qty;

    return {
      row,
      product,
      hasSizes,
      sizeOptions,
      stockBySize,
      colorOptions,
      needsColor,
      unitPrice,
      amount,
    };
  });

  const subtotal = rowData.reduce((sum, item) => sum + item.amount, 0);
  const deliveryFee = zone === "free" ? 0 : shippingForZone(fees, zone, subtotal);
  const total = subtotal + deliveryFee;
  const zoneLabel =
    zone === "free"
      ? "Free delivery"
      : zone === "outside"
        ? "Outside Dhaka"
        : "Inside Dhaka";

  const updateRow = (id: number, patch: Partial<ItemRow>) => {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  };

  const addRow = () => {
    setRows((current) => [
      ...current,
      { id: nextId.current++, productId: "", size: "", colorId: "", qty: 1 },
    ]);
  };

  const removeRow = (id: number) => {
    setRows((current) => (current.length > 1 ? current.filter((row) => row.id !== id) : current));
  };

  return (
    <form action={formAction} className="space-y-5">
      {isEdit && initial && (
        <>
          <input type="hidden" name="receipt_id" value={initial.id} />
          <input type="hidden" name="return_to" value={cancelHref} />
        </>
      )}

      {state.error && (
        <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-3 py-2 text-[12px] text-danger">
          {state.error}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="receipt_customer_name" className="label">
            Customer name <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="receipt_customer_name"
            name="customer_name"
            className="input text-[13px]"
            placeholder="Can be left blank"
            autoComplete="off"
            defaultValue={initial?.customer_name}
          />
        </div>

        <div>
          <label htmlFor="receipt_phone" className="label">
            Phone <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="receipt_phone"
            name="phone"
            type="tel"
            className="input text-[13px]"
            placeholder="Can be left blank"
            autoComplete="off"
            defaultValue={initial?.phone}
          />
        </div>

        <div>
          <label htmlFor="receipt_date" className="label">
            Date
          </label>
          <input
            id="receipt_date"
            name="entry_date"
            type="date"
            defaultValue={initial?.entry_date ?? today}
            className="input text-[13px]"
            required
          />
        </div>

        <div>
          <label htmlFor="receipt_tracking" className="label">
            Tracking number
          </label>
          <input
            id="receipt_tracking"
            name="tracking_no"
            className="input text-[13px] font-semibold"
            placeholder="Enter the tracking number"
            autoComplete="off"
            required
            defaultValue={initial?.tracking_no}
          />
        </div>

        <CourierPicker
          initialCourier={initial?.courier ?? null}
          couriers={couriers}
          name="courier"
        />

        <div>
          <label htmlFor="receipt_delivery" className="label">
            Delivery area
          </label>
          <select
            id="receipt_delivery"
            name="delivery_zone"
            value={zone}
            onChange={(event) =>
              setZone(
                event.target.value === "free"
                  ? "free"
                  : event.target.value === "outside"
                    ? "outside"
                    : "dhaka",
              )
            }
            className="input text-[13px]"
            required
          >
            <option value="dhaka">Inside Dhaka — {money(fees.dhaka)}</option>
            <option value="outside">Outside Dhaka — {money(fees.outside)}</option>
            <option value="free">Free delivery — {money(0)}</option>
          </select>
          <p className="mt-1 text-[10px] text-muted">
            The delivery fee is added to the total automatically.
          </p>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="receipt_delivery_address" className="label">
            Delivery location <span className="font-normal text-muted">(optional)</span>
          </label>
          <textarea
            id="receipt_delivery_address"
            name="delivery_address"
            rows={2}
            className="input text-[13px]"
            placeholder="House, road, area"
            autoComplete="off"
            defaultValue={initial?.delivery_address}
          />
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[13px] font-semibold text-ink">Items</h3>
            <p className="text-[11px] text-muted">
              {isEdit
                ? "Choose an inventory item, then its size and colour. Saving reconciles the stock and the linked income entry."
                : "Choose an inventory item, then its size and colour. Saving a receipt reduces stock; the amount uses the product price × quantity."}
            </p>
          </div>
          <button type="button" onClick={addRow} className="btn btn-secondary btn-sm">
            + Add item
          </button>
        </div>

        <div className="mt-2 space-y-2">
          {rowData.map(
            ({
              row,
              product,
              hasSizes,
              sizeOptions,
              stockBySize,
              colorOptions,
              needsColor,
              unitPrice,
              amount,
            }, index) => {
              const gridClass =
                hasSizes && needsColor
                  ? "sm:grid-cols-[minmax(0,1fr)_6rem_9rem_7rem_6rem_2rem]"
                  : hasSizes
                    ? "sm:grid-cols-[minmax(0,1fr)_6rem_7rem_6rem_2rem]"
                    : needsColor
                      ? "sm:grid-cols-[minmax(0,1fr)_9rem_7rem_6rem_2rem]"
                      : "sm:grid-cols-[minmax(0,1fr)_7rem_6rem_2rem]";

              return (
                <div
                  key={row.id}
                  className={`grid gap-2 rounded-[8px] border border-line bg-raised p-3 sm:items-end ${gridClass}`}
                >
                  <div>
                    <label htmlFor={`item_product_${row.id}`} className="label">
                      Item
                    </label>
                    <select
                      id={`item_product_${row.id}`}
                      name="item_product_id"
                      value={row.productId}
                      onChange={(event) =>
                        updateRow(row.id, {
                          productId: event.target.value,
                          size: "",
                          colorId: "",
                          qty: 1,
                        })
                      }
                      className="input text-[13px]"
                      required
                    >
                      <option value="">Choose an inventory item</option>
                      {products.map((entry) => (
                        <option key={entry.id} value={entry.id}>
                          {entry.name} — {money(entry.price)}
                          {entry.stock <= 0 ? " (out of stock)" : ` · ${entry.stock} in stock`}
                        </option>
                      ))}
                    </select>
                  </div>

                  {hasSizes ? (
                    <div>
                      <label htmlFor={`item_size_${row.id}`} className="label">
                        Size
                      </label>
                      <select
                        id={`item_size_${row.id}`}
                        name="item_size"
                        value={row.size}
                        onChange={(event) =>
                          updateRow(row.id, { size: event.target.value, colorId: "" })
                        }
                        className="input text-[13px]"
                        required
                      >
                        <option value="">Choose</option>
                        {sizeOptions.map((size) => {
                          const stock = stockBySize.get(size) ?? 0;
                          return (
                            <option key={size} value={size}>
                              {size}
                              {stock > 0 ? ` · ${stock}` : " (out)"}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  ) : (
                    <input type="hidden" name="item_size" value="" />
                  )}

                  {needsColor ? (
                    <div>
                      <label htmlFor={`item_color_${row.id}`} className="label">
                        Colour
                      </label>
                      <select
                        id={`item_color_${row.id}`}
                        name="item_color_id"
                        value={row.colorId}
                        onChange={(event) => updateRow(row.id, { colorId: event.target.value })}
                        className="input text-[13px]"
                        required
                      >
                        <option value="">Choose</option>
                        {colorOptions.map((color) => (
                          <option
                            key={color.id}
                            value={color.id}
                            disabled={color.stock <= 0}
                          >
                            {color.name} — {color.stock > 0 ? `${color.stock} in stock` : "out of stock"}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <input type="hidden" name="item_color_id" value="" />
                  )}

                  <div>
                    <label htmlFor={`item_qty_${row.id}`} className="label">
                      Quantity
                    </label>
                    <div className="inline-flex h-10 items-center overflow-hidden rounded-[6px] border border-line-strong bg-white">
                      <button
                        type="button"
                        onClick={() => updateRow(row.id, { qty: clampQty(row.qty - 1) })}
                        disabled={row.qty <= 1}
                        className="flex h-full w-8 items-center justify-center text-ink-soft transition-colors hover:bg-raised disabled:opacity-40"
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>
                      <input
                        id={`item_qty_${row.id}`}
                        name="item_qty"
                        type="number"
                        min="1"
                        max="9999"
                        step="1"
                        value={row.qty}
                        onChange={(event) =>
                          updateRow(row.id, { qty: clampQty(Number(event.target.value)) })
                        }
                        className="h-full w-12 border-x border-line-strong bg-white text-center text-[13px] font-semibold tabular-nums outline-none"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => updateRow(row.id, { qty: clampQty(row.qty + 1) })}
                        disabled={row.qty >= 9999}
                        className="flex h-full w-8 items-center justify-center text-ink-soft transition-colors hover:bg-raised disabled:opacity-40"
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="label">Amount</span>
                    <p className="flex h-10 items-center justify-end text-[13px] font-semibold tabular-nums text-ink">
                      {money(amount)}
                    </p>
                    {product && (
                      <p className="mt-0.5 text-right text-[9px] text-muted">
                        {money(unitPrice)} each
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => removeRow(row.id)}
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
          <span>Delivery fee ({zoneLabel})</span>
          <span className="tabular-nums text-ink">
            {deliveryFee === 0 ? "Free" : money(deliveryFee)}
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
        <p className="max-w-[420px] text-[11px] text-muted">
          {isEdit
            ? "The receipt number and created date stay unchanged. Saving reconciles stock and the linked income entry."
            : "The receipt number is generated automatically after saving and stays small on the PDF."}
        </p>
        <div className="flex items-center gap-2">
          <Link href={isEdit ? cancelHref : "/admin/receipts"} className="btn btn-secondary btn-sm">
            Cancel
          </Link>
          <Submit label={isEdit ? "Save changes" : "Save receipt"} />
        </div>
      </div>
    </form>
  );
}
