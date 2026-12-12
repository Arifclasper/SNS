"use client";

import dynamic from "next/dynamic";
import { useRef, useState, type TouchEvent } from "react";
import { AddToCart, type ColorChoice, type VariantChoice } from "./AddToCart";
import { ProductArt } from "./ProductArt";
import { PromotionBadges } from "./PromotionBadges";
import type { PromotionBadge } from "@/lib/promotions";
import { resolveVideoSource } from "@/lib/video";
import { discountPercent, money } from "@/lib/utils";

const ProductVideoPlayer = dynamic(
  () => import("./ProductVideoPlayer").then((m) => m.ProductVideoPlayer),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-strong text-[12px] text-on-strong">
        Loading video…
      </div>
    ),
  },
);

type DetailProduct = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  description: string;
  notice: string;
  notice_enabled: boolean;
  price: number;
  compare_at_price: number | null;
  image: string | null;
  video_urls: string[];
  stock: number;
  low_stock_threshold: number;
};

export function ProductDetail({
  product,
  categoryLabel,
  sizes,
  colors,
  variants,
  preorderEnabled = false,
  badges = [],
}: {
  product: DetailProduct;
  categoryLabel: string;
  sizes: string[];
  colors: ColorChoice[];
  variants: VariantChoice[];
  preorderEnabled?: boolean;
  badges?: PromotionBadge[];
}) {
  const [selectedColorId, setSelectedColorId] = useState<string | null>(
    colors.length === 1 ? colors[0].id : null,
  );
  const [showVideo, setShowVideo] = useState(false);
  const [activeVideo, setActiveVideo] = useState<number | null>(null);
  const [availableColorIds, setAvailableColorIds] = useState<string[]>(() =>
    colors.filter((color) => color.stock > 0).map((color) => color.id),
  );
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const selectedColor = colors.find((color) => color.id === selectedColorId) ?? null;
  const displayImage = selectedColor?.image || product.image;
  // Only colours with their own photo make a visible difference when swiped.
  const swipeColorIds = availableColorIds.filter((id) => {
    const color = colors.find((entry) => entry.id === id);
    return Boolean(color?.image);
  });
  // Variant stock is authoritative once a product has been migrated; legacy
  // products fall back to the product total.
  const totalStock =
    variants.length > 0
      ? variants.reduce((sum, variant) => sum + Math.max(0, variant.stock), 0)
      : product.stock;
  const off = discountPercent(product.price, product.compare_at_price);
  const videoSources = product.video_urls
    .map((url) => resolveVideoSource(url))
    .filter((source): source is NonNullable<ReturnType<typeof resolveVideoSource>> =>
      Boolean(source),
    );
  const activeSource =
    activeVideo !== null ? (videoSources[activeVideo] ?? null) : null;

  function selectColor(id: string | null) {
    setShowVideo(false);
    setActiveVideo(null);
    setSelectedColorId(id);
  }

  function selectVideo(index: number) {
    setActiveVideo(index);
    setShowVideo(true);
  }

  function changeColour(direction: 1 | -1) {
    if (swipeColorIds.length < 2) return;

    const currentIndex = selectedColorId
      ? swipeColorIds.indexOf(selectedColorId)
      : -1;
    const nextIndex =
      currentIndex === -1
        ? direction > 0
          ? 0
          : swipeColorIds.length - 1
        : (currentIndex + direction + swipeColorIds.length) % swipeColorIds.length;

    selectColor(swipeColorIds[nextIndex]);
  }

  function handleImageTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (showVideo) return;
    const touch = event.touches[0];
    touchStart.current = { x: touch.clientX, y: touch.clientY };
  }

  function handleImageTouchEnd(event: TouchEvent<HTMLDivElement>) {
    if (showVideo) {
      touchStart.current = null;
      return;
    }

    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;

    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    // Ignore taps, vertical scrolling and short jitters.
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    changeColour(dx < 0 ? 1 : -1);
  }

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-16">
      <div
        className="relative aspect-[4/5] min-w-0 touch-pan-y overflow-hidden rounded-[20px] border border-line bg-raised shadow-[0_30px_70px_-46px_rgba(92,58,74,0.6)]"
        onTouchStart={handleImageTouchStart}
        onTouchEnd={handleImageTouchEnd}
        onTouchCancel={() => {
          touchStart.current = null;
        }}
      >
        {showVideo && activeSource ? (
          <ProductVideoPlayer
            key={`${activeVideo}-${activeSource.src}`}
            source={activeSource}
            title={`${product.name} video`}
            poster={displayImage}
            onClose={() => {
              setShowVideo(false);
              setActiveVideo(null);
            }}
            onEnded={() => {
              setShowVideo(false);
              setActiveVideo(null);
            }}
          />
        ) : (
          <>
            <ProductArt
              name={product.name}
              image={displayImage}
              sizes="(min-width:1024px) 45vw, 100vw"
              priority
            />
            {off !== null && (
              <span className="absolute left-4 top-4 rounded-full bg-brand px-3 py-1.5 text-[12px] font-semibold text-on-brand shadow-sm">
                −{off}% today
              </span>
            )}
            {totalStock <= 0 && (
              <div className="absolute inset-0 flex items-center justify-center bg-white/70 backdrop-blur-[2px]">
                <span className="rounded-full border border-strong bg-white px-4 py-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-strong">
                  {preorderEnabled ? "Available for pre-order" : "Sold out"}
                </span>
              </div>
            )}
          </>
        )}
        {!showVideo && swipeColorIds.length > 1 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center sm:hidden">
            <span className="rounded-full bg-white/85 px-3 py-1 text-[10px] font-medium text-strong shadow-sm backdrop-blur">
              ‹ Swipe for colours ›
            </span>
          </div>
        )}
      </div>

      <div className="min-w-0 lg:pt-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
          {categoryLabel}
        </p>

        <h1 className="mt-3 font-display text-[38px] font-semibold leading-[1.05] tracking-tight text-ink">
          {product.name}
        </h1>

        {badges.length > 0 && (
          <PromotionBadges badges={badges} className="mt-3 items-start" />
        )}

        <div className="mt-5 flex flex-wrap items-baseline gap-3">
          <span className="font-display text-[30px] font-semibold text-ink">
            {money(product.price)}
          </span>
          {product.compare_at_price && product.compare_at_price > product.price && (
            <>
              <span className="text-[15px] text-muted line-through">
                {money(product.compare_at_price)}
              </span>
              <span className="pill bg-brand-soft text-brand-ink">
                Save {money(product.compare_at_price - product.price)}
              </span>
            </>
          )}
        </div>

        {product.notice_enabled && product.notice.trim() && (
          <div className="mt-4 flex items-start gap-2 rounded-[6px] border border-brand/20 bg-brand-soft px-3 py-2 text-[13px] font-medium leading-relaxed text-brand-ink">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
            <span className="whitespace-pre-line">{product.notice}</span>
          </div>
        )}

        <p className="mt-6 max-w-[52ch] text-[14px] leading-relaxed text-ink-soft">
          {product.description}
        </p>

        <div className="mt-8 border-t border-line pt-6">
          <AddToCart
            product={{
              id: product.id,
              name: product.name,
              slug: product.slug,
              sku: product.sku,
              price: product.price,
              image: displayImage,
              stock: totalStock,
              low_stock_threshold: product.low_stock_threshold,
              sizes,
            }}
            colors={colors}
            variants={variants}
            selectedColorId={selectedColorId}
            onColorChange={selectColor}
            onAvailableColorsChange={setAvailableColorIds}
            videoCount={videoSources.length}
            activeVideo={activeVideo}
            onVideoSelect={(index) => selectVideo(index)}
            preorderEnabled={preorderEnabled}
          />
        </div>

        <dl className="mt-8 grid gap-4 border-t border-line pt-6 text-[13px] sm:grid-cols-2">
          <div>
            <dt className="text-[11px] uppercase tracking-[0.1em] text-muted">SKU</dt>
            <dd className="mt-0.5 font-medium">{product.sku}</dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-[0.1em] text-muted">Delivery</dt>
            <dd className="mt-0.5 font-medium">2–4 working days</dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-[0.1em] text-muted">Payment</dt>
            <dd className="mt-0.5 font-medium">Cash on delivery</dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-[0.1em] text-muted">Exchange</dt>
            <dd className="mt-0.5 font-medium">7 days</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
