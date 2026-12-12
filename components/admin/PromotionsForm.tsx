"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  savePromotions,
  type PromotionState,
} from "@/app/admin/promotion-actions";
import {
  ProductMultiPicker,
  type ProductPickerOption,
} from "@/components/admin/ProductMultiPicker";
import { PromotionBadges } from "@/components/PromotionBadges";
import {
  MAX_CUSTOM_PROMOTIONS,
  MAX_PROMOTION_PRODUCTS,
  PROMOTION_TONES,
  type CustomPromotion,
  type FreeDeliveryPromotion,
  type PreorderPromotion,
  type Promotion,
  type PromotionBadge,
  type PromotionSettings,
  type PromotionTone,
} from "@/lib/promotions";

const TONE_LABELS: Record<PromotionTone, string> = {
  pink: "Pink",
  red: "Red",
  green: "Green",
  amber: "Amber",
  dark: "Dark",
};

type BadgeShape = {
  label: string;
  emoji: string;
  tone: PromotionTone;
};

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Save promotions"}
    </button>
  );
}

function Toggle({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-[12px] font-medium text-ink">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 accent-brand"
      />
      {label}
    </label>
  );
}

function Card({
  title,
  description,
  enabled,
  onEnabled,
  children,
}: {
  title: string;
  description: string;
  enabled: boolean;
  onEnabled: (enabled: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-[6px] border border-line p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[12px] font-semibold text-ink">{title}</h3>
          <p className="mt-0.5 max-w-[70ch] text-[11px] leading-relaxed text-muted">
            {description}
          </p>
        </div>
        <Toggle
          id={`promotion-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-enabled`}
          label="On"
          checked={enabled}
          onChange={onEnabled}
        />
      </div>
      {children}
    </div>
  );
}

function BadgeFields({
  idPrefix,
  value,
  onChange,
}: {
  idPrefix: string;
  value: BadgeShape;
  onChange: (patch: Partial<BadgeShape>) => void;
}) {
  const preview: PromotionBadge = {
    key: "preview",
    label: value.label,
    emoji: value.emoji,
    tone: value.tone,
  };

  return (
    <div className="mt-3 space-y-3">
      <div className="grid gap-3 sm:grid-cols-[110px_minmax(0,1fr)_150px]">
        <div>
          <label htmlFor={`${idPrefix}-emoji`} className="label">
            Emoji / icon
          </label>
          <input
            id={`${idPrefix}-emoji`}
            value={value.emoji}
            onChange={(event) => onChange({ emoji: event.target.value })}
            maxLength={8}
            className="input text-[13px]"
            placeholder="🔥"
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-label`} className="label">
            Label
          </label>
          <input
            id={`${idPrefix}-label`}
            value={value.label}
            onChange={(event) => onChange({ label: event.target.value })}
            maxLength={40}
            className="input text-[13px]"
            placeholder="HOT OFFER"
          />
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            Leave blank for an emoji-only badge.
          </p>
        </div>
        <div>
          <label htmlFor={`${idPrefix}-tone`} className="label">
            Colour
          </label>
          <select
            id={`${idPrefix}-tone`}
            value={value.tone}
            onChange={(event) =>
              onChange({ tone: event.target.value as PromotionTone })
            }
            className="input text-[13px]"
          >
            {PROMOTION_TONES.map((tone) => (
              <option key={tone} value={tone}>
                {TONE_LABELS[tone]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {(value.emoji || value.label) && (
        <div className="flex justify-end rounded-[6px] bg-raised px-3 py-2">
          <PromotionBadges badges={[preview]} />
        </div>
      )}
    </div>
  );
}

function ProductFields({
  products,
  value,
  onChange,
  emptyText,
}: {
  products: ProductPickerOption[];
  value: string[];
  onChange: (ids: string[]) => void;
  emptyText: string;
}) {
  return (
    <div className="mt-3">
      <ProductMultiPicker
        products={products}
        value={value}
        onChange={onChange}
        max={MAX_PROMOTION_PRODUCTS}
        label="Products"
        hint="Badges appear on these products in the promotion order. Products are never moved."
        emptyText={emptyText}
        searchPlaceholder="Search products for this badge…"
      />
    </div>
  );
}

function CustomPromotionCard({
  index,
  length,
  value,
  products,
  onChange,
  onMove,
  onRemove,
}: {
  index: number;
  length: number;
  value: CustomPromotion;
  products: ProductPickerOption[];
  onChange: (patch: Partial<CustomPromotion>) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}) {
  return (
    <div className="rounded-[6px] border border-line p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-[12px] font-semibold text-ink">
            Custom badge {index + 1}
          </h4>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
            Stacks after Free Delivery, in this order.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <Toggle
            id={`custom-${value.id}-enabled`}
            label="On"
            checked={value.enabled}
            onChange={(enabled) => onChange({ enabled })}
          />
          <button
            type="button"
            onClick={() => onMove(-1)}
            disabled={index === 0}
            className="btn btn-ghost btn-sm h-7 px-2"
            aria-label={`Move custom badge ${index + 1} up`}
          >
            ↑
          </button>
          <button
            type="button"
            onClick={() => onMove(1)}
            disabled={index === length - 1}
            className="btn btn-ghost btn-sm h-7 px-2"
            aria-label={`Move custom badge ${index + 1} down`}
          >
            ↓
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="btn btn-ghost btn-sm h-7 px-2 text-danger"
            aria-label={`Remove custom badge ${index + 1}`}
          >
            ×
          </button>
        </div>
      </div>

      <BadgeFields
        idPrefix={`custom-${value.id}`}
        value={value}
        onChange={onChange}
      />

      <ProductFields
        products={products}
        value={value.productIds}
        onChange={(productIds) => onChange({ productIds })}
        emptyText="No products selected — this badge stays hidden on the storefront."
      />
    </div>
  );
}

export function PromotionsForm({
  promotions,
  products,
}: {
  promotions: PromotionSettings;
  products: ProductPickerOption[];
}) {
  const [state, formAction] = useActionState<PromotionState, FormData>(
    savePromotions,
    {},
  );
  const [newArrival, setNewArrival] = useState<Promotion>(promotions.newArrival);
  const [hotOffer, setHotOffer] = useState<Promotion>(promotions.hotOffer);
  const [freeDelivery, setFreeDelivery] = useState<FreeDeliveryPromotion>(
    promotions.freeDelivery,
  );
  const [preorder, setPreorder] = useState<PreorderPromotion>(promotions.preorder);
  const [custom, setCustom] = useState<CustomPromotion[]>(promotions.custom);

  function patchCustom(id: string, patch: Partial<CustomPromotion>) {
    setCustom((current) =>
      current.map((promotion) =>
        promotion.id === id ? { ...promotion, ...patch } : promotion,
      ),
    );
  }

  function moveCustom(index: number, direction: -1 | 1) {
    setCustom((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function addCustom() {
    if (custom.length >= MAX_CUSTOM_PROMOTIONS) return;
    setCustom((current) => [
      ...current,
      {
        id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        enabled: true,
        label: "",
        emoji: "✨",
        tone: "dark",
        productIds: [],
      },
    ]);
  }

  const payload = JSON.stringify({
    newArrival,
    hotOffer,
    freeDelivery,
    preorder,
    custom,
  });

  return (
    <form action={formAction} className="mt-4 space-y-4">
      {state.error && (
        <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {state.error}
        </div>
      )}

      <p className="rounded-[6px] bg-raised px-3 py-2 text-[11px] leading-relaxed text-muted">
        Badges are layered on product cards in this order: New Arrival, Hot Offer,
        Free Delivery, custom badges, then Pre-order. Promotions never change the
        order products appear in.
      </p>

      <Card
        title="New Arrival"
        description="Marks freshly added pieces on the homepage, product lists, categories and related products."
        enabled={newArrival.enabled}
        onEnabled={(enabled) => setNewArrival((current) => ({ ...current, enabled }))}
      >
        <BadgeFields
          idPrefix="new-arrival"
          value={newArrival}
          onChange={(patch) => setNewArrival((current) => ({ ...current, ...patch }))}
        />
        <ProductFields
          products={products}
          value={newArrival.productIds}
          onChange={(productIds) =>
            setNewArrival((current) => ({ ...current, productIds }))
          }
          emptyText="No products selected — the New Arrival badge is hidden."
        />
      </Card>

      <Card
        title="Hot Offer"
        description="Highlights selected products with a hot-offer badge. This replaces the old Stock Clearance mode."
        enabled={hotOffer.enabled}
        onEnabled={(enabled) => setHotOffer((current) => ({ ...current, enabled }))}
      >
        <BadgeFields
          idPrefix="hot-offer"
          value={hotOffer}
          onChange={(patch) => setHotOffer((current) => ({ ...current, ...patch }))}
        />
        <ProductFields
          products={products}
          value={hotOffer.productIds}
          onChange={(productIds) =>
            setHotOffer((current) => ({ ...current, productIds }))
          }
          emptyText="No products selected — the Hot Offer badge is hidden."
        />
      </Card>

      <Card
        title="Free Delivery"
        description="Shows a free-delivery badge and makes shipping free for carts that qualify under the mode below."
        enabled={freeDelivery.enabled}
        onEnabled={(enabled) =>
          setFreeDelivery((current) => ({ ...current, enabled }))
        }
      >
        <BadgeFields
          idPrefix="free-delivery"
          value={freeDelivery}
          onChange={(patch) =>
            setFreeDelivery((current) => ({ ...current, ...patch }))
          }
        />
        <ProductFields
          products={products}
          value={freeDelivery.productIds}
          onChange={(productIds) =>
            setFreeDelivery((current) => ({ ...current, productIds }))
          }
          emptyText="No products selected — free delivery stays off."
        />

        <fieldset className="mt-3">
          <legend className="label mb-0">Free shipping applies when</legend>
          <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1.5">
            <label className="flex items-center gap-2 text-[12px] text-ink">
              <input
                type="radio"
                checked={freeDelivery.mode === "any"}
                onChange={() =>
                  setFreeDelivery((current) => ({ ...current, mode: "any" }))
                }
                className="h-4 w-4 accent-brand"
              />
              Any one selected product is in the cart
            </label>
            <label className="flex items-center gap-2 text-[12px] text-ink">
              <input
                type="radio"
                checked={freeDelivery.mode === "two"}
                onChange={() =>
                  setFreeDelivery((current) => ({ ...current, mode: "two" }))
                }
                className="h-4 w-4 accent-brand"
              />
              Two different selected products are in the cart
            </label>
          </div>
        </fieldset>
      </Card>

      <Card
        title="Pre-order"
        description="Automatically badges every sold-out product while this switch is on. It does not need a product list."
        enabled={preorder.enabled}
        onEnabled={(enabled) => setPreorder((current) => ({ ...current, enabled }))}
      >
        <BadgeFields
          idPrefix="preorder"
          value={preorder}
          onChange={(patch) => setPreorder((current) => ({ ...current, ...patch }))}
        />
        <p className="mt-3 rounded-[6px] bg-raised px-3 py-2 text-[11px] leading-relaxed text-muted">
          When a sold-out product has this badge, its card shows the pre-order badge
          instead of “Sold out”.
        </p>
      </Card>

      <section className="rounded-[6px] border border-line p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-[12px] font-semibold text-ink">Custom badges</h3>
            <p className="mt-0.5 max-w-[70ch] text-[11px] leading-relaxed text-muted">
              Add your own emoji, label, colour and product list. They stack in the
              order shown and can be switched off individually.
            </p>
          </div>
          <span className="text-[11px] tabular-nums text-muted">
            {custom.length}/{MAX_CUSTOM_PROMOTIONS}
          </span>
        </div>

        <div className="mt-3 space-y-2">
          {custom.length === 0 && (
            <p className="rounded-[6px] bg-raised px-3 py-2 text-[11px] leading-relaxed text-muted">
              No custom badges yet. Add one below when you need another label.
            </p>
          )}

          {custom.map((promotion, index) => (
            <CustomPromotionCard
              key={promotion.id}
              index={index}
              length={custom.length}
              value={promotion}
              products={products}
              onChange={(patch) => patchCustom(promotion.id, patch)}
              onMove={(direction) => moveCustom(index, direction)}
              onRemove={() =>
                setCustom((current) =>
                  current.filter((row) => row.id !== promotion.id),
                )
              }
            />
          ))}
        </div>

        <button
          type="button"
          onClick={addCustom}
          disabled={custom.length >= MAX_CUSTOM_PROMOTIONS}
          className="btn btn-secondary btn-sm mt-3"
        >
          + Add custom badge
        </button>
      </section>

      <input type="hidden" name="promotions" value={payload} />

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <Submit />
        <p className="text-[11px] leading-relaxed text-muted">
          Saving stores one promotions setting and refreshes the storefront,
          product lists, cart and checkout.
        </p>
      </div>
    </form>
  );
}
