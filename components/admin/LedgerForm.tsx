"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  addLedgerEntry,
  updateLedgerEntry,
  type AdminState,
} from "@/app/admin/actions";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "@/lib/accounts";
import type { LedgerEntry, ProductStockOption } from "@/lib/types";

function Submit({ editing }: { editing: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>
      {pending ? "Saving…" : editing ? "Save changes" : "Add entry"}
    </button>
  );
}

export function LedgerForm({
  today,
  returnTo,
  products,
  mode = "add",
  initial,
}: {
  today: string;
  returnTo: string;
  products: ProductStockOption[];
  mode?: "add" | "edit";
  initial?: LedgerEntry;
}) {
  const editing = mode === "edit" && Boolean(initial);
  const [state, formAction] = useActionState<AdminState, FormData>(
    editing ? updateLedgerEntry : addLedgerEntry,
    {},
  );
  const [kind, setKind] = useState<"expense" | "income">(initial?.kind ?? "income");
  const [productId, setProductId] = useState(initial?.product_id ?? "");
  const [colorId, setColorId] = useState(initial?.color_id ?? "");
  const [size, setSize] = useState(initial?.size ?? "");
  const [qty, setQty] = useState(Math.max(1, Math.trunc(Number(initial?.qty ?? 1))));

  const categories = kind === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const product = products.find((entry) => entry.id === productId) ?? null;
  const variants = product?.variants ?? [];
  const sizes = product
    ? [...new Set(variants.map((variant) => (variant.size ?? "").trim()).filter(Boolean))]
    : [];
  const needsSize = sizes.length > 0;
  const needsColor =
    Boolean(product && product.colors.length > 0) ||
    variants.some((variant) => Boolean(variant.colorId));

  const colorOptions = product
    ? variants.length > 0
      ? variants
          .filter(
            (variant) =>
              Boolean(variant.colorId) &&
              (needsSize ? (variant.size ?? "").trim() === size : true),
          )
          .map((variant) => ({
            id: variant.colorId!,
            name: variant.colorName ?? "Colour",
            stock: variant.stock,
          }))
      : product.colors
    : [];

  const selectedVariant =
    product &&
    variants.length > 0 &&
    (!needsSize || Boolean(size)) &&
    (!needsColor || Boolean(colorId))
      ? variants.find((variant) => {
          const wantedColor = needsColor ? colorId || null : null;
          return (
            (variant.colorId ?? null) === wantedColor &&
            (needsSize ? (variant.size ?? "").trim() === size : !variant.size)
          );
        })
      : undefined;

  const available = product
    ? variants.length > 0
      ? (selectedVariant?.stock ?? 0)
      : needsColor
        ? (product.colors.find((color) => color.id === colorId)?.stock ?? 0)
        : product.stock
    : 0;

  const selectionReady =
    (!needsSize || Boolean(size)) && (!needsColor || Boolean(colorId));

  // In edit mode the entry's own quantity is already deducted, so allow it back.
  const ownQty =
    editing &&
    initial &&
    initial.kind === "income" &&
    initial.product_id &&
    initial.product_id === productId &&
    (!needsSize || (initial.size ?? "") === size) &&
    (needsColor ? initial.color_id === colorId : !initial.color_id)
      ? initial.qty ?? 0
      : 0;
  const availableForSale = available + ownQty;
  const maxQty = Math.max(1, availableForSale);
  const clampQty = (value: number) =>
    Math.min(maxQty, Math.max(1, Math.trunc(Number.isFinite(value) ? value : 1)));
  const defaultExpenseCategory =
    initial?.kind === "expense" ? initial.category : undefined;

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="return_to" value={returnTo} />
      {editing && initial && <input type="hidden" name="id" value={initial.id} />}

      {state.error && (
        <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-3 py-2 text-[12px] text-danger">
          {state.error}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="ledger_kind" className="label">
            Type
          </label>
          <select
            id="ledger_kind"
            name="kind"
            value={kind}
            onChange={(event) => {
              const next = event.target.value === "income" ? "income" : "expense";
              setKind(next);
              setQty(1);
              if (next === "expense") {
                setProductId("");
                setColorId("");
                setSize("");
              }
            }}
            className="input text-[13px]"
          >
            <option value="income">Income (other sale)</option>
            <option value="expense">Expense</option>
          </select>
        </div>
        <div>
          <label htmlFor="ledger_date" className="label">
            Date
          </label>
          <input
            id="ledger_date"
            name="entry_date"
            type="date"
            defaultValue={initial?.entry_date ?? today}
            className="input text-[13px]"
            required
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="ledger_title" className="label">
            Description
          </label>
          <input
            id="ledger_title"
            name="title"
            defaultValue={initial?.title ?? ""}
            className="input text-[13px]"
            placeholder={kind === "income" ? "Cash sale — 2 sandals" : "Pathao courier — 3 orders"}
            required
          />
        </div>

        <div className={kind === "income" ? "sm:col-span-2" : ""}>
          <label htmlFor="ledger_amount" className="label">
            Amount (৳)
          </label>
          <input
            id="ledger_amount"
            name="amount"
            type="number"
            min="0.01"
            step="0.01"
            defaultValue={initial?.amount ?? undefined}
            className="input tabular-nums text-[13px]"
            placeholder="0"
            required
          />
        </div>

        {kind === "income" ? (
          <input type="hidden" name="category" value="offline-sale" />
        ) : (
          <div>
            <label htmlFor="ledger_category" className="label">
              Category
            </label>
            <select
              id="ledger_category"
              name="category"
              defaultValue={defaultExpenseCategory}
              className="input text-[13px]"
            >
              {categories.map((category) => (
                <option key={category.value} value={category.value}>
                  {category.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {kind === "income" && (
          <>
            <div className={needsSize || needsColor ? "" : "sm:col-span-2"}>
              <label htmlFor="ledger_product" className="label">
                Product <span className="font-normal text-muted">(optional)</span>
              </label>
              <select
                id="ledger_product"
                name="product_id"
                value={productId}
                onChange={(event) => {
                  setProductId(event.target.value);
                  setColorId("");
                  setSize("");
                  setQty(1);
                }}
                className="input text-[13px]"
              >
                <option value="">— No product (plain income) —</option>
                {products.map((entry) => {
                  const entryVariants = entry.variants ?? [];
                  const soldOut = entryVariants.length
                    ? entryVariants.every((variant) => variant.stock <= 0)
                    : entry.colors.length
                      ? entry.colors.every((color) => color.stock <= 0)
                      : entry.stock <= 0;
                  return (
                    <option
                      key={entry.id}
                      value={entry.id}
                      disabled={soldOut && entry.id !== productId}
                    >
                      {entry.name}
                      {soldOut ? " (out of stock)" : ` — ${entry.stock} in stock`}
                    </option>
                  );
                })}
              </select>
            </div>

            {needsSize && (
              <div>
                <label htmlFor="ledger_size" className="label">
                  Size
                </label>
                <select
                  id="ledger_size"
                  name="size"
                  value={size}
                  onChange={(event) => {
                    setSize(event.target.value);
                    setColorId("");
                    setQty(1);
                  }}
                  className="input text-[13px]"
                  required
                >
                  <option value="">Choose a size</option>
                  {sizes.map((entry) => (
                    <option key={entry} value={entry}>
                      {entry}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {needsColor && (
              <div>
                <label htmlFor="ledger_color" className="label">
                  Colour
                </label>
                <select
                  id="ledger_color"
                  name="color_id"
                  value={colorId}
                  onChange={(event) => {
                    setColorId(event.target.value);
                    setQty(1);
                  }}
                  className="input text-[13px]"
                  required
                  disabled={needsSize && !size}
                >
                  <option value="">
                    {needsSize && !size ? "Choose a size first" : "Choose a colour"}
                  </option>
                  {colorOptions.map((color) => (
                    <option
                      key={color.id}
                      value={color.id}
                      disabled={color.stock <= 0 && color.id !== colorId}
                    >
                      {color.name} — {color.stock}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {product && (
              <div className="sm:col-span-2">
                <label htmlFor="ledger_qty" className="label">
                  Quantity sold
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center overflow-hidden rounded-[6px] border border-line-strong bg-white">
                    <button
                      type="button"
                      onClick={() => setQty((value) => Math.max(1, value - 1))}
                      disabled={qty <= 1 || !selectionReady}
                      className="flex h-9 w-9 items-center justify-center text-ink-soft transition-colors hover:bg-raised disabled:opacity-40"
                      aria-label="Decrease quantity"
                    >
                      −
                    </button>
                    <input
                      id="ledger_qty"
                      name="qty"
                      type="number"
                      min="1"
                      max={maxQty}
                      step="1"
                      value={qty}
                      onChange={(event) => setQty(clampQty(Number(event.target.value)))}
                      className="h-9 w-14 border-x border-line-strong bg-white text-center text-[13px] font-semibold tabular-nums outline-none"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setQty((value) => Math.min(maxQty, value + 1))}
                      disabled={qty >= maxQty || !selectionReady}
                      className="flex h-9 w-9 items-center justify-center text-ink-soft transition-colors hover:bg-raised disabled:opacity-40"
                      aria-label="Increase quantity"
                    >
                      +
                    </button>
                  </div>
                  <span className="text-[11px] text-muted">
                    {!selectionReady
                      ? needsSize && !size
                        ? "Choose a size first."
                        : "Choose a colour first."
                      : `${availableForSale} available · stock drops by ${qty}`}
                  </span>
                </div>
              </div>
            )}
          </>
        )}

        <div className={kind === "income" ? "" : "sm:col-span-2"}>
          <label htmlFor="ledger_note" className="label">
            Note <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="ledger_note"
            name="note"
            defaultValue={initial?.note ?? ""}
            className="input text-[13px]"
            placeholder="Anything you want to remember"
          />
        </div>
      </div>

      {editing ? (
        <div className="flex flex-wrap items-center gap-2">
          <Submit editing />
          <Link href={returnTo} className="btn btn-secondary btn-sm">
            Cancel
          </Link>
        </div>
      ) : (
        <Submit editing={false} />
      )}
    </form>
  );
}
