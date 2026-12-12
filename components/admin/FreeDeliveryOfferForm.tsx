"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { saveDeliveryOffer } from "@/app/admin/store-extra-actions";
import type { AdminState } from "@/app/admin/actions";
import {
  MAX_DELIVERY_OFFER_PRODUCTS,
  type DeliveryOffer,
  type DeliveryOfferMode,
} from "@/lib/delivery-offer";
import { ProductMultiPicker, type ProductPickerOption } from "./ProductMultiPicker";

const MODES: { value: DeliveryOfferMode; label: string; hint: string }[] = [
  {
    value: "any",
    label: "Any one selected product",
    hint: "A cart with at least one qualifying product gets free delivery.",
  },
  {
    value: "two",
    label: "Any 2+ different selected products",
    hint: "The cart must include at least two different qualifying products.",
  },
];

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Save delivery offer"}
    </button>
  );
}

export function FreeDeliveryOfferForm({
  products,
  offer,
}: {
  products: ProductPickerOption[];
  offer: DeliveryOffer;
}) {
  const [state, formAction] = useActionState<AdminState, FormData>(
    saveDeliveryOffer,
    {},
  );
  const [enabled, setEnabled] = useState(offer.enabled);
  const [mode, setMode] = useState<DeliveryOfferMode>(offer.mode);
  const [productIds, setProductIds] = useState<string[]>(offer.productIds);

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {state.error}
        </div>
      )}

      <input
        type="hidden"
        name="delivery_offer"
        value={JSON.stringify({ enabled, mode, productIds })}
      />

      <label className="flex items-start gap-2.5 rounded-[6px] border border-line bg-raised px-3 py-2.5">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) => setEnabled(event.target.checked)}
          className="mt-0.5 h-4 w-4 accent-brand"
        />
        <span>
          <span className="block text-[12px] font-medium text-ink">
            Turn the product offer on
          </span>
          <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">
            When it is off, the selected products are kept but delivery is charged
            normally.
          </span>
        </span>
      </label>

      <fieldset>
        <legend className="label">When does delivery become free?</legend>
        <div className="mt-1 grid gap-2 sm:grid-cols-2">
          {MODES.map((option) => {
            const active = mode === option.value;
            return (
              <label
                key={option.value}
                className={`cursor-pointer rounded-[8px] border px-3 py-2.5 transition ${
                  active
                    ? "border-brand bg-brand-soft"
                    : "border-line-strong bg-surface hover:border-brand"
                }`}
              >
                <input
                  type="radio"
                  name="offer_mode"
                  value={option.value}
                  checked={active}
                  onChange={() => setMode(option.value)}
                  className="sr-only"
                />
                <span
                  className={`block text-[12px] font-medium ${
                    active ? "text-brand-ink" : "text-ink"
                  }`}
                >
                  {option.label}
                </span>
                <span
                  className={`mt-0.5 block text-[11px] leading-relaxed ${
                    active ? "text-brand-ink/80" : "text-muted"
                  }`}
                >
                  {option.hint}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <ProductMultiPicker
        products={products}
        value={productIds}
        onChange={setProductIds}
        max={MAX_DELIVERY_OFFER_PRODUCTS}
        label="Qualifying products"
        hint="A cart must contain one of these products (or two different ones in the 2+ rule) to unlock free delivery."
        emptyText="No qualifying products selected yet — the offer cannot apply until you add some."
        searchPlaceholder="Search active products…"
      />

      <p className="rounded-[6px] bg-raised px-3 py-2 text-[11px] leading-relaxed text-muted">
        This offer is separate from the spend-threshold rule above. Whichever rule
        matches gives free delivery, and an order over the threshold stays free even
        without a qualifying product.
      </p>

      <Submit />
    </form>
  );
}
