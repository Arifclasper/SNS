"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useCart } from "./CartProvider";
import { ProductArt } from "./ProductArt";
import { QuantityStepper } from "./QuantityStepper";
import { stockLabel } from "@/lib/utils";
import { MAX_QTY_PER_LINE } from "@/lib/config";

export type ColorChoice = {
  id: string;
  name: string;
  image: string | null;
  stock: number;
};

/** One size × colour row. Variant stock is the authoritative per-pair count. */
export type VariantChoice = {
  id: string;
  color_id: string | null;
  color_name: string | null;
  size: string | null;
  stock: number;
  position: number;
};

type ColorOption = {
  color: ColorChoice;
  /** null when the colour has no variant row for the chosen size. */
  stock: number | null;
  disabled: boolean;
  note: string | null;
};

type StatusTone = "muted" | "success" | "warning" | "danger";

type WarningMessage = {
  text: string;
  danger: boolean;
};

type Props = {
  product: {
    id: string;
    name: string;
    slug: string;
    sku: string;
    price: number;
    image: string | null;
    stock: number;
    low_stock_threshold: number;
    sizes: string[];
  };
  colors?: ColorChoice[];
  variants?: VariantChoice[];
  selectedColorId?: string | null;
  onColorChange?: (id: string | null) => void;
  onAvailableColorsChange?: (ids: string[]) => void;
  videoCount?: number;
  activeVideo?: number | null;
  onVideoSelect?: (index: number) => void;
  /** Global pre-order switch from settings. */
  preorderEnabled?: boolean;
};

export function AddToCart({
  product,
  colors = [],
  variants = [],
  selectedColorId = null,
  onColorChange,
  onAvailableColorsChange,
  videoCount = 0,
  activeVideo = null,
  onVideoSelect,
  preorderEnabled = false,
}: Props) {
  const { add } = useCart();
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [size, setSize] = useState<string | null>(
    product.sizes.length === 1 ? product.sizes[0] : null,
  );
  const colorRailRef = useRef<HTMLDivElement>(null);
  const addedTimerRef = useRef<number | null>(null);
  const warningId = useId();
  const onColorChangeRef = useRef(onColorChange);
  const onAvailableColorsChangeRef = useRef(onAvailableColorsChange);

  // A changed pair should never keep showing the previous "Added" confirmation.
  useEffect(() => {
    setAdded(false);
  }, [size, selectedColorId]);

  useEffect(
    () => () => {
      if (addedTimerRef.current !== null) window.clearTimeout(addedTimerRef.current);
    },
    [],
  );

  // Keep the latest callbacks without making the guarded selection effects
  // re-run every time the parent passes new function identities.
  useEffect(() => {
    onColorChangeRef.current = onColorChange;
    onAvailableColorsChangeRef.current = onAvailableColorsChange;
  }, [onColorChange, onAvailableColorsChange]);

  const hasVariants = variants.length > 0;
  const needsSize = product.sizes.length > 0;

  // Every colour, including variant-only colours whose ProductColor row was
  // removed. Their stock is summed from the variant rows.
  const variantColorStock = new Map<string, { name: string | null; stock: number }>();
  for (const variant of variants) {
    if (!variant.color_id) continue;
    const current = variantColorStock.get(variant.color_id);
    variantColorStock.set(variant.color_id, {
      name: current?.name ?? variant.color_name ?? null,
      stock: (current?.stock ?? 0) + Math.max(0, variant.stock),
    });
  }

  const allColors: ColorChoice[] = colors.map((color) => ({
    ...color,
    stock: Math.max(0, color.stock),
  }));
  const knownColorIds = new Set(allColors.map((color) => color.id));
  for (const [id, info] of variantColorStock) {
    if (knownColorIds.has(id)) continue;
    knownColorIds.add(id);
    allColors.push({
      id,
      name: info.name ?? "Colour",
      image: null,
      stock: info.stock,
    });
  }

  const needsColor = allColors.length > 0;
  const selectedColor = selectedColorId
    ? allColors.find((color) => color.id === selectedColorId) ?? null
    : null;
  const selectedSize = needsSize ? size : null;

  const productTotal = hasVariants
    ? variants.reduce((sum, variant) => sum + Math.max(0, variant.stock), 0)
    : Math.max(0, product.stock);

  /** Total stock for a colour across every size (used before a size is picked). */
  function colorAggregateStock(colorId: string) {
    if (!hasVariants) {
      return Math.max(0, allColors.find((color) => color.id === colorId)?.stock ?? 0);
    }
    return variantColorStock.get(colorId)?.stock ?? 0;
  }

  const productSoldOut = hasVariants
    ? productTotal <= 0
    : needsColor
      ? allColors.every((color) => colorAggregateStock(color.id) <= 0)
      : productTotal <= 0;
  /** Sold-out products can be ordered as pre-orders while the owner allows it. */
  const preorderMode = preorderEnabled && productSoldOut;

  function hasVariantRow(sizeValue: string | null, colorId: string) {
    return variants.some(
      (variant) =>
        (variant.size ?? null) === sizeValue &&
        (variant.color_id ?? null) === colorId,
    );
  }

  function pairStock(sizeValue: string | null, colorId: string | null) {
    return variants.reduce(
      (sum, variant) =>
        (variant.size ?? null) === sizeValue &&
        (variant.color_id ?? null) === colorId
          ? sum + Math.max(0, variant.stock)
          : sum,
      0,
    );
  }

  const sizeRows =
    hasVariants && needsSize && size
      ? variants.filter((variant) => (variant.size ?? null) === size)
      : [];
  const sizeStock = sizeRows.reduce(
    (sum, variant) => sum + Math.max(0, variant.stock),
    0,
  );

  // A size is sold out when none of its variant rows can actually be bought,
  // including colourless rows when the product has no colour picker.
  const sizeSoldOut =
    !preorderMode &&
    hasVariants &&
    needsSize &&
    Boolean(size) &&
    !sizeRows.some(
      (variant) =>
        Math.max(0, variant.stock) > 0 &&
        (!needsColor || Boolean(variant.color_id)),
    );

  const availableColorsForSize =
    hasVariants && needsColor && needsSize && size
      ? allColors.filter((color) =>
          variants.some(
            (variant) =>
              (variant.size ?? null) === selectedSize &&
              (variant.color_id ?? null) === color.id &&
              (preorderMode || Math.max(0, variant.stock) > 0),
          ),
        )
      : [];

  const onlyAvailableColor =
    hasVariants && needsSize && size && availableColorsForSize.length === 1
      ? availableColorsForSize[0]
      : null;

  let colorOptions: ColorOption[];
  if (!needsColor) {
    colorOptions = [];
  } else if (preorderMode) {
    // Pre-order: existing size × colour combinations stay selectable even when
    // their stock is zero. Combinations that never existed stay disabled.
    colorOptions = allColors.map((color) => {
      if (!hasVariants) {
        return { color, stock: 0, disabled: false, note: "Pre-order" };
      }
      if (needsSize && size) {
        if (!hasVariantRow(selectedSize, color.id)) {
          return { color, stock: null, disabled: true, note: "Not in this size" };
        }
        return { color, stock: 0, disabled: false, note: "Pre-order" };
      }
      const exists = variants.some(
        (variant) => (variant.color_id ?? null) === color.id,
      );
      return exists
        ? { color, stock: 0, disabled: false, note: "Pre-order" }
        : { color, stock: null, disabled: true, note: "Not available" };
    });
  } else if (!hasVariants) {
    // Legacy products: ProductColor.stock is authoritative and independent of
    // the chosen size.
    colorOptions = allColors.map((color) => {
      const stock = colorAggregateStock(color.id);
      return {
        color,
        stock,
        disabled: stock <= 0,
        note: stock <= 0 ? "Sold out" : null,
      };
    });
  } else if (needsSize && !size) {
    // Before a size is picked every colour with any stock can be selected.
    colorOptions = allColors.map((color) => {
      const stock = colorAggregateStock(color.id);
      return {
        color,
        stock,
        disabled: stock <= 0,
        note: stock <= 0 ? "Sold out" : null,
      };
    });
  } else {
    // After a size is picked only pairs with a stocked variant row are enabled.
    colorOptions = allColors.map((color) => {
      if (!hasVariantRow(selectedSize, color.id)) {
        return { color, stock: null, disabled: true, note: "Not in this size" };
      }
      const stock = pairStock(selectedSize, color.id);
      return {
        color,
        stock,
        disabled: stock <= 0,
        note: stock <= 0 ? "Sold out" : null,
      };
    });
  }

  const availableColorKey = colorOptions
    .filter((option) => !option.disabled)
    .map((option) => option.color.id)
    .join("|");

  // Tell the parent which colours the main photo may swipe through. The key
  // keeps this effect from firing on every render from a fresh array.
  useEffect(() => {
    const ids = availableColorKey ? availableColorKey.split("|") : [];
    onAvailableColorsChangeRef.current?.(ids);
  }, [availableColorKey]);

  const selectedColorAggregate = selectedColor
    ? colorAggregateStock(selectedColor.id)
    : 0;

  let effectiveStock: number;
  if (preorderMode) {
    effectiveStock = MAX_QTY_PER_LINE;
  } else if (!hasVariants) {
    effectiveStock = selectedColor
      ? selectedColorAggregate
      : productTotal;
  } else if (needsSize && !size) {
    // Selection is incomplete; use an aggregate only to clamp the stepper and
    // never report the product as sold out yet.
    effectiveStock = selectedColor ? selectedColorAggregate : productTotal;
  } else if (needsColor && !selectedColor) {
    effectiveStock = needsSize ? sizeStock : productTotal;
  } else if (needsColor && selectedColor) {
    effectiveStock = pairStock(selectedSize, selectedColor.id);
  } else {
    effectiveStock = needsSize ? sizeStock : productTotal;
  }

  const completeSelection =
    (!needsSize || Boolean(size)) && (!needsColor || Boolean(selectedColor));
  const out = !preorderMode && completeSelection && effectiveStock <= 0;
  const canAdd =
    completeSelection &&
    (preorderMode ? true : !out && !sizeSoldOut && !productSoldOut);
  const max = preorderMode
    ? MAX_QTY_PER_LINE
    : Math.max(1, Math.min(effectiveStock, MAX_QTY_PER_LINE));

  const missingSize = needsSize && !size;
  const missingColor = needsColor && !selectedColor;

  // A single-colour product always selects that colour.
  const singleColorId = allColors.length === 1 ? allColors[0].id : null;

  useEffect(() => {
    if (!singleColorId) return;
    if (selectedColorId !== singleColorId) onColorChangeRef.current?.(singleColorId);
  }, [singleColorId, selectedColorId]);

  // Keep the colour in step with the chosen size. Multi-colour products keep no
  // colour selected until the customer (or the single available option) picks one.
  useEffect(() => {
    if (!hasVariants || !needsColor) return;
    if (!needsSize || !size) return;
    if (allColors.length <= 1) return;

    if (availableColorsForSize.length === 1) {
      const onlyId = availableColorsForSize[0].id;
      if (selectedColorId !== onlyId) onColorChangeRef.current?.(onlyId);
      return;
    }

    if (
      selectedColorId &&
      !availableColorsForSize.some((color) => color.id === selectedColorId)
    ) {
      onColorChangeRef.current?.(null);
    }
  }, [
    hasVariants,
    needsColor,
    needsSize,
    size,
    selectedColorId,
    allColors.length,
    availableColorsForSize.length,
    variants,
    colors,
  ]);

  // Keep the stepper inside the newly selected pair's available quantity.
  useEffect(() => {
    setQty((current) => Math.min(current, max));
  }, [max]);

  // When the photo swipe changes the colour, bring its card into view in the
  // horizontal rail without scrolling the page.
  useEffect(() => {
    if (!selectedColorId) return;
    const rail = colorRailRef.current;
    if (!rail) return;

    const card = rail.querySelector<HTMLElement>(
      `[data-color-id="${selectedColorId}"]`,
    );
    if (!card) return;

    const railRect = rail.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const cardLeft = cardRect.left - railRect.left + rail.scrollLeft;
    const cardRight = cardLeft + cardRect.width;

    if (cardLeft < rail.scrollLeft) {
      rail.scrollTo({ left: cardLeft, behavior: "smooth" });
    } else if (cardRight > rail.scrollLeft + rail.clientWidth) {
      rail.scrollTo({
        left: cardRight - rail.clientWidth,
        behavior: "smooth",
      });
    }
  }, [selectedColorId]);

  let statusText: string;
  let statusTone: StatusTone;
  if (preorderMode) {
    statusText = "Available for pre-order";
    statusTone = "success";
  } else if (productSoldOut) {
    statusText = "Out of stock";
    statusTone = "danger";
  } else if (sizeSoldOut) {
    statusText = "Sold out in this size";
    statusTone = "danger";
  } else if (missingSize && missingColor) {
    statusText = "Choose a size and colour to see stock";
    statusTone = "muted";
  } else if (missingSize) {
    statusText = "Choose a size to see stock";
    statusTone = "muted";
  } else if (missingColor) {
    statusText = "Choose a colour to see stock";
    statusTone = "muted";
  } else if (out) {
    statusText = needsColor
      ? "Sold out in this colour"
      : needsSize
        ? "Sold out in this size"
        : "Out of stock";
    statusTone = "danger";
  } else {
    statusText = stockLabel(effectiveStock, product.low_stock_threshold);
    statusTone =
      effectiveStock <= product.low_stock_threshold ? "warning" : "success";
  }

  let warning: WarningMessage | null = null;
  if (preorderMode) {
    // Pre-orders are expected to ship when stock arrives; no sold-out warning.
  } else if (productSoldOut) {
    warning = {
      text: "This item is sold out. Please check back soon.",
      danger: true,
    };
  } else if (sizeSoldOut) {
    warning = {
      text: "This size is sold out. Please choose another size.",
      danger: true,
    };
  } else if (missingSize && missingColor) {
    warning = {
      text: "Please select a size and colour to add this item to your cart.",
      danger: false,
    };
  } else if (missingSize) {
    warning = {
      text: "Please select a size to add this item to your cart.",
      danger: false,
    };
  } else if (missingColor) {
    warning = {
      text: "Please select a colour to add this item to your cart.",
      danger: false,
    };
  } else if (out) {
    if (needsColor && needsSize && size) {
      warning = {
        text: `This colour is sold out in size ${size}. Please choose another colour or size.`,
        danger: true,
      };
    } else if (needsColor) {
      warning = {
        text: "This colour is sold out. Please choose another colour.",
        danger: true,
      };
    } else if (needsSize) {
      warning = {
        text: "This size is sold out. Please choose another size.",
        danger: true,
      };
    } else {
      warning = {
        text: "This item is sold out. Please check back soon.",
        danger: true,
      };
    }
  }

  let buttonLabel: string;
  if (missingSize && missingColor) {
    buttonLabel = "Select size & colour";
  } else if (missingSize) {
    buttonLabel = "Select a size";
  } else if (missingColor) {
    buttonLabel = "Select a colour";
  } else if (preorderMode) {
    buttonLabel = added ? "Pre-order added ✓" : "Pre-order";
  } else if (productSoldOut) {
    buttonLabel = "Out of stock";
  } else if (sizeSoldOut) {
    buttonLabel = "Sold out in this size";
  } else if (out) {
    buttonLabel = needsColor
      ? "Sold out in this colour"
      : needsSize
        ? "Sold out in this size"
        : "Out of stock";
  } else if (added) {
    buttonLabel = "Added to cart ✓";
  } else {
    buttonLabel = "Add to cart";
  }

  const hasVideo = videoCount > 0;

  function scrollColorRail(direction: -1 | 1) {
    colorRailRef.current?.scrollBy({
      left: direction * 240,
      behavior: "smooth",
    });
  }

  const videoOptions = hasVideo
    ? Array.from({ length: videoCount }, (_, index) => {
        const active = activeVideo === index;
        return (
          <button
            key={index}
            type="button"
            onClick={() => onVideoSelect?.(index)}
            aria-pressed={active}
            aria-label={`Play product video ${index + 1}`}
            title={`Video ${index + 1}`}
            className={`flex items-center gap-2 rounded-[8px] border px-2 py-1.5 text-left transition ${
              active ? "border-brand bg-brand-soft" : "border-line-strong bg-surface hover:border-brand"
            }`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[5px] bg-strong text-on-strong">
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M8 5.5v13a1 1 0 0 0 1.53.85l10-6.5a1 1 0 0 0 0-1.7l-10-6.5A1 1 0 0 0 8 5.5Z" />
              </svg>
            </span>
            <span className="flex flex-col">
              <span
                className={`text-[12px] font-medium ${active ? "text-brand-ink" : "text-ink"}`}
              >
                {videoCount > 1 ? `Video ${index + 1}` : "Video"}
              </span>
              <span className="text-[10px] text-muted">{active ? "Playing" : "Watch"}</span>
            </span>
          </button>
        );
      })
    : null;

  function handleAdd() {
    if (!canAdd) return;
    add(
      {
        productId: product.id,
        name: product.name,
        slug: product.slug,
        sku: product.sku,
        price: product.price,
        image: selectedColor?.image || product.image,
        size: size ?? null,
        colorId: selectedColor?.id ?? null,
        color: selectedColor?.name ?? null,
        preorder: preorderMode || undefined,
      },
      qty,
    );
    setAdded(true);
    if (addedTimerRef.current !== null) window.clearTimeout(addedTimerRef.current);
    addedTimerRef.current = window.setTimeout(() => setAdded(false), 2200);
  }

  const colorPicker = needsColor ? (
    <div className="mb-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-2">
          <p className="text-[12px] font-semibold text-ink">Colour</p>
          {selectedColor && (
            <span className="truncate text-[11px] text-muted">{selectedColor.name}</span>
          )}
        </div>
        {allColors.length > 1 && (
          <div className="hidden shrink-0 items-center gap-1 sm:flex">
            <button
              type="button"
              onClick={() => scrollColorRail(-1)}
              aria-label="Scroll colour options left"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-line-strong bg-surface text-ink-soft transition hover:border-brand hover:text-brand-ink"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => scrollColorRail(1)}
              aria-label="Scroll colour options right"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-line-strong bg-surface text-ink-soft transition hover:border-brand hover:text-brand-ink"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m9 6 6 6-6 6" />
              </svg>
            </button>
          </div>
        )}
      </div>
      <div
        ref={colorRailRef}
        role="group"
        aria-label="Colour options"
        className="no-scrollbar mt-2 flex snap-x snap-mandatory flex-nowrap gap-2 overflow-x-auto py-1"
      >
        {colorOptions.map(({ color, stock, disabled, note }) => {
          const pressed = selectedColor?.id === color.id;
          const active = pressed && !disabled;
          const detail = disabled
            ? note ?? "Sold out"
            : note ?? (stock !== null ? `${stock} left` : "Available");
          return (
            <button
              key={color.id}
              data-color-id={color.id}
              type="button"
              onClick={() => {
                if (!disabled) onColorChange?.(color.id);
              }}
              disabled={disabled}
              aria-pressed={pressed}
              className={`flex shrink-0 snap-start items-center gap-2 rounded-[8px] border px-2 py-1.5 text-left transition ${
                active
                  ? "border-brand bg-brand-soft"
                  : disabled
                    ? "border-line-strong bg-surface opacity-50"
                    : "border-line-strong bg-surface hover:border-brand"
              }`}
            >
              <span className="h-9 w-9 shrink-0 overflow-hidden rounded-[5px] border border-line bg-raised">
                <ProductArt name={color.name} image={color.image} />
              </span>
              <span className="flex min-w-0 flex-col">
                <span
                  className={`whitespace-nowrap text-[12px] font-medium ${
                    active ? "text-brand-ink" : disabled ? "text-muted" : "text-ink"
                  }`}
                >
                  {color.name}
                </span>
                <span className="whitespace-nowrap text-[10px] text-muted">{detail}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  const sizePicker = needsSize ? (
    <div className="mb-5">
      <div className="flex items-baseline justify-between">
        <p className="text-[12px] font-semibold text-ink">Size</p>
        {!size && !productSoldOut && (
          <span className="text-[11px] text-muted">Choose one to continue</span>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {product.sizes.map((option) => {
          const active = size === option;
          return (
            <button
              key={option}
              type="button"
              onClick={() => setSize(option)}
              aria-pressed={active}
              className={`btn btn-sm min-w-[48px] ${
                active
                  ? "border-brand bg-brand text-on-brand"
                  : "border border-line-strong bg-surface text-ink hover:border-brand hover:text-brand-ink"
              }`}
            >
              {option}
            </button>
          );
        })}
      </div>
      {onlyAvailableColor && size && allColors.length > 1 && (
        <p className="mt-2 text-[11px] text-muted">
          Only {onlyAvailableColor.name} is available in size {size}.
        </p>
      )}
    </div>
  ) : null;

  const videoBlock = hasVideo ? (
    <div className="mb-5">
      <p className="text-[12px] font-semibold text-ink">
        {videoCount > 1 ? "Videos" : "Video"}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">{videoOptions}</div>
    </div>
  ) : null;

  return (
    <div>
      <p
        className={`mb-3 flex items-center gap-2 text-[13px] font-medium ${
          statusTone === "danger"
            ? "text-danger"
            : statusTone === "warning"
              ? "text-warning"
              : statusTone === "success"
                ? "text-success"
                : "text-muted"
        }`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
        {statusText}
      </p>

      {colorPicker}
      {sizePicker}
      {videoBlock}

      <div className="flex flex-wrap items-stretch gap-3">
        <QuantityStepper value={qty} onChange={setQty} max={max} />
        <button
          type="button"
          onClick={handleAdd}
          disabled={!canAdd}
          aria-describedby={warning ? warningId : undefined}
          className="btn btn-primary h-10 flex-1 px-6"
        >
          {buttonLabel}
        </button>
      </div>

      {warning && (
        <div
          id={warningId}
          role={warning.danger ? "alert" : "status"}
          aria-live={warning.danger ? "assertive" : "polite"}
          className={`mt-3 rounded-[6px] border px-3 py-2 text-[12px] font-medium ${
            warning.danger
              ? "border-danger/30 bg-danger-soft text-danger"
              : "border-warning/30 bg-warning-soft text-warning"
          }`}
        >
          {warning.text}
        </div>
      )}

      <p className="mt-3 text-[12px] text-muted">
        Cash on delivery · we call to confirm before dispatch
      </p>
    </div>
  );
}
