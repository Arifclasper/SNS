"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { SmartImage } from "@/components/SmartImage";
import { Stars } from "@/components/Stars";
import type { Review } from "@/lib/types";

type ReviewFilter = "all" | "photos";

type LightboxState = {
  reviewId: string;
  index: number;
};

function initials(name: string) {
  return name
    .replace(/[^a-zA-Z0-9 ]/g, "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

function photosForReview(review: Review) {
  return (review.images ?? []).filter(Boolean);
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ReviewCarousel({ reviews }: { reviews: Review[] }) {
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [activeReviewId, setActiveReviewId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const [scrollState, setScrollState] = useState({
    atStart: true,
    atEnd: true,
    overflow: false,
  });
  const [reducedMotion, setReducedMotion] = useState(false);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [focusPaused, setFocusPaused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);

  const modalTitleId = useId();
  const trackRef = useRef<HTMLDivElement>(null);
  const modalPanelRef = useRef<HTMLDivElement>(null);
  const modalCloseRef = useRef<HTMLButtonElement>(null);
  const modalTriggerRef = useRef<HTMLElement | null>(null);
  const lightboxPanelRef = useRef<HTMLDivElement>(null);
  const lightboxCloseRef = useRef<HTMLButtonElement>(null);
  const lightboxTriggerRef = useRef<HTMLElement | null>(null);

  const hasPhotos = reviews.some((review) => photosForReview(review).length > 0);
  const filteredReviews = useMemo(
    () =>
      filter === "photos"
        ? reviews.filter((review) => photosForReview(review).length > 0)
        : reviews,
    [filter, reviews],
  );

  const average = useMemo(() => {
    if (reviews.length === 0) return 0;
    const total = reviews.reduce((sum, review) => sum + (Number(review.rating) || 0), 0);
    return total / reviews.length;
  }, [reviews]);

  const activeReview = useMemo(
    () => (activeReviewId ? reviews.find((review) => review.id === activeReviewId) ?? null : null),
    [activeReviewId, reviews],
  );
  const activePhotos = activeReview ? photosForReview(activeReview) : [];

  const lightboxReview = useMemo(
    () =>
      lightbox ? reviews.find((review) => review.id === lightbox.reviewId) ?? null : null,
    [lightbox, reviews],
  );
  const lightboxPhotos = lightboxReview ? photosForReview(lightboxReview) : [];
  const lightboxIndex =
    lightboxPhotos.length > 0
      ? Math.min(Math.max(lightbox?.index ?? 0, 0), lightboxPhotos.length - 1)
      : 0;
  const currentLightboxPhoto = lightboxPhotos[lightboxIndex] ?? null;

  const isReviewOpen = activeReview !== null;
  const isLightboxOpen = lightboxReview !== null && currentLightboxPhoto !== null;
  const isOverlayOpen = isReviewOpen || isLightboxOpen;
  const canAutoplay = !reducedMotion && filteredReviews.length > 3;
  const autoplayPaused = userPaused || hoverPaused || focusPaused || isOverlayOpen;

  const updateScrollState = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;

    const maxScroll = track.scrollWidth - track.clientWidth;
    const next = {
      atStart: track.scrollLeft <= 4,
      atEnd: maxScroll <= 8 || track.scrollLeft >= maxScroll - 4,
      overflow: maxScroll > 8,
    };

    setScrollState((current) =>
      current.atStart === next.atStart &&
      current.atEnd === next.atEnd &&
      current.overflow === next.overflow
        ? current
        : next,
    );
  }, []);

  const cardStep = useCallback(() => {
    const track = trackRef.current;
    if (!track) return 0;

    const card = track.querySelector<HTMLElement>("[data-review-card]");
    const gap = Number.parseFloat(getComputedStyle(track).columnGap || "") || 20;
    return (card?.offsetWidth ?? track.clientWidth * 0.85) + gap;
  }, []);

  const scrollCards = useCallback(
    (direction: -1 | 1) => {
      const track = trackRef.current;
      if (!track) return;

      setUserPaused(true);
      track.scrollBy({
        left: direction * cardStep(),
        behavior: reducedMotion ? "auto" : "smooth",
      });
    },
    [cardStep, reducedMotion],
  );

  const closeLightbox = useCallback(() => setLightbox(null), []);

  const closeReview = useCallback(() => {
    setLightbox(null);
    setActiveReviewId(null);
  }, []);

  const stepLightbox = useCallback(
    (direction: number) => {
      setLightbox((current) => {
        if (!current) return current;

        const review = reviews.find((item) => item.id === current.reviewId);
        const count = review ? photosForReview(review).length : 0;
        if (count === 0) return null;

        return {
          ...current,
          index: (current.index + direction + count) % count,
        };
      });
    },
    [reviews],
  );

  const openReview = useCallback((review: Review, trigger: HTMLElement | null) => {
    const focusTarget =
      trigger?.querySelector<HTMLElement>("[data-review-open]") ??
      trigger ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null);

    modalTriggerRef.current = focusTarget;
    setActiveReviewId(review.id);
  }, []);

  const openLightbox = useCallback(
    (review: Review, index: number, trigger: HTMLElement | null) => {
      lightboxTriggerRef.current =
        trigger ??
        (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      setLightbox({ reviewId: review.id, index });
    },
    [],
  );

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setReducedMotion(media.matches);

    updatePreference();
    media.addEventListener("change", updatePreference);
    return () => media.removeEventListener("change", updatePreference);
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    let frame = 0;
    const scheduleUpdate = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(updateScrollState);
    };

    scheduleUpdate();
    track.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(scheduleUpdate);
    observer?.observe(track);

    return () => {
      window.cancelAnimationFrame(frame);
      track.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      observer?.disconnect();
    };
  }, [filteredReviews.length, updateScrollState]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    track.scrollTo({ left: 0, behavior: "instant" });
    updateScrollState();
  }, [filter, filteredReviews.length, updateScrollState]);

  useEffect(() => {
    if (!canAutoplay || autoplayPaused) return;

    const timer = window.setInterval(() => {
      if (document.hidden) return;

      const track = trackRef.current;
      if (!track || track.scrollWidth - track.clientWidth <= 8) return;

      const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 8;
      track.scrollTo({
        left: atEnd ? 0 : track.scrollLeft + cardStep(),
        behavior: reducedMotion ? "auto" : "smooth",
      });
    }, 6500);

    return () => window.clearInterval(timer);
  }, [autoplayPaused, canAutoplay, cardStep, reducedMotion]);

  useEffect(() => {
    if (!isOverlayOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOverlayOpen]);

  useEffect(() => {
    if (!isReviewOpen) return;

    const trigger = modalTriggerRef.current;
    modalCloseRef.current?.focus();

    return () => {
      trigger?.focus();
    };
  }, [isReviewOpen]);

  useEffect(() => {
    if (!isLightboxOpen) return;

    const trigger = lightboxTriggerRef.current;
    lightboxCloseRef.current?.focus();

    return () => {
      trigger?.focus();
    };
  }, [isLightboxOpen]);

  useEffect(() => {
    if (!isOverlayOpen) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (isLightboxOpen) {
          closeLightbox();
        } else {
          closeReview();
        }
        return;
      }

      if (isLightboxOpen && (event.key === "ArrowRight" || event.key === "ArrowLeft")) {
        event.preventDefault();
        stepLightbox(event.key === "ArrowRight" ? 1 : -1);
        return;
      }

      if (event.key !== "Tab") return;

      const panel = isLightboxOpen ? lightboxPanelRef.current : modalPanelRef.current;
      if (!panel) return;

      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      );

      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const activeElement = document.activeElement;

      if (event.shiftKey) {
        if (activeElement === first || !panel.contains(activeElement)) {
          event.preventDefault();
          last.focus();
        }
      } else if (activeElement === last || !panel.contains(activeElement)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [closeLightbox, closeReview, isLightboxOpen, isOverlayOpen, stepLightbox]);

  if (reviews.length === 0) return null;

  const reviewCountLabel = `${reviews.length} ${reviews.length === 1 ? "review" : "reviews"}`;
  const alignment =
    filteredReviews.length === 1
      ? "justify-center"
      : filteredReviews.length === 2
        ? "sm:justify-center"
        : filteredReviews.length === 3
          ? "lg:justify-center"
          : "";

  return (
    <div role="group" aria-roledescription="carousel" aria-label="Customer reviews">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="font-display text-[42px] font-semibold leading-none text-ink">
            {average.toFixed(1)}
          </span>
          <div>
            <Stars rating={average} className="text-[13px]" />
            <p className="mt-1 text-[12px] text-muted">Based on {reviewCountLabel}</p>
          </div>
        </div>

        {hasPhotos && (
          <div role="group" aria-label="Filter reviews" className="flex flex-wrap gap-2">
            {(
              [
                { value: "all", label: "All reviews" },
                { value: "photos", label: "With photos" },
              ] as const
            ).map((option) => {
              const isActive = filter === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setFilter(option.value)}
                  className={`rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition-colors ${
                    isActive
                      ? "border-brand bg-brand text-on-brand shadow-sm"
                      : "border-line-strong bg-surface text-ink-soft hover:border-brand hover:text-brand"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-6 flex items-center justify-between gap-3">
        <p className="sr-only" aria-live="polite">
          {filteredReviews.length} of {reviews.length} reviews shown.
        </p>
        {scrollState.overflow && (
          <p className="hidden text-[11px] font-semibold uppercase tracking-[0.14em] text-muted sm:block">
            Swipe or use the arrows
          </p>
        )}

        <div className="ml-auto flex items-center gap-2">
          {canAutoplay && (
            <button
              type="button"
              onClick={() => setUserPaused((paused) => !paused)}
              aria-label={userPaused ? "Resume review autoplay" : "Pause review autoplay"}
              className="flex h-9 items-center justify-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 text-[11px] font-semibold text-muted transition-colors hover:border-brand hover:text-brand"
            >
              <span aria-hidden="true">{userPaused ? "▶" : "❚❚"}</span>
              {userPaused ? "Resume" : "Pause"}
            </button>
          )}

          <button
            type="button"
            onClick={() => scrollCards(-1)}
            disabled={!scrollState.overflow || scrollState.atStart}
            aria-label="Previous reviews"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-line-strong bg-surface pb-0.5 text-[22px] leading-none text-ink-soft transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-line-strong disabled:hover:text-ink-soft"
          >
            <span aria-hidden="true">‹</span>
          </button>
          <button
            type="button"
            onClick={() => scrollCards(1)}
            disabled={!scrollState.overflow || scrollState.atEnd}
            aria-label="Next reviews"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-line-strong bg-surface pb-0.5 text-[22px] leading-none text-ink-soft transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-line-strong disabled:hover:text-ink-soft"
          >
            <span aria-hidden="true">›</span>
          </button>
        </div>
      </div>

      <div
        ref={trackRef}
        role="region"
        tabIndex={0}
        aria-label="Review cards, scroll horizontally"
        onMouseEnter={() => setHoverPaused(true)}
        onMouseLeave={() => setHoverPaused(false)}
        onFocusCapture={() => setFocusPaused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setFocusPaused(false);
          }
        }}
        onPointerDown={() => setUserPaused(true)}
        onTouchStart={() => setUserPaused(true)}
        onWheel={() => setUserPaused(true)}
        className={`review-carousel-track mt-4 flex gap-5 overflow-x-auto px-1 pb-3 pt-2 ${alignment}`}
      >
        {filteredReviews.map((review) => {
          const photos = photosForReview(review);

          return (
            <article
              key={review.id}
              data-review-card
              onClick={(event) => openReview(review, event.currentTarget)}
              className="group relative flex w-[86%] shrink-0 cursor-pointer snap-start flex-col overflow-hidden rounded-[20px] border border-line bg-surface p-5 shadow-[0_22px_45px_-38px_rgba(92,58,74,0.65)] transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[0_26px_50px_-34px_rgba(92,58,74,0.5)] sm:w-[calc(50%-0.625rem)] lg:w-[calc((100%-2.5rem)/3)]"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-1 -top-5 font-display text-[86px] leading-none text-brand-soft"
              >
                “
              </span>

              <div className="relative flex items-center gap-3">
                <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border border-line bg-brand-soft">
                  {review.image ? (
                    <SmartImage
                      src={review.image}
                      alt=""
                      widths={[44, 88]}
                      sizes="44px"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-[12px] font-semibold text-brand">
                      {initials(review.name)}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-ink">{review.name}</p>
                  <Stars rating={review.rating} className="mt-0.5 text-[11px]" />
                </div>
              </div>

              <p className="relative mt-4 line-clamp-5 whitespace-pre-line break-words text-[13px] leading-relaxed text-ink-soft">
                {review.text}
              </p>

              {photos.length > 0 && (
                <div className="relative mt-4 flex gap-2">
                  {photos.slice(0, 3).map((src, index) => (
                    <button
                      key={`${review.id}-${src}-${index}`}
                      type="button"
                      aria-label={`View photo ${index + 1} from ${review.name}`}
                      aria-haspopup="dialog"
                      onClick={(event) => {
                        event.stopPropagation();
                        openLightbox(review, index, event.currentTarget);
                      }}
                      className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[10px] border border-line bg-brand-soft transition-colors hover:border-brand sm:h-16 sm:w-16"
                    >
                      <SmartImage
                        src={src}
                        alt={`Photo ${index + 1} from ${review.name}`}
                        widths={[56, 112, 168]}
                        sizes="64px"
                        className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105"
                      />
                      {index === 2 && photos.length > 3 && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 flex items-center justify-center bg-strong/55 text-[11px] font-semibold text-on-strong"
                        >
                          +{photos.length - 3}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                data-review-open
                aria-haspopup="dialog"
                aria-label={`Read full review from ${review.name}`}
                onClick={(event) => {
                  event.stopPropagation();
                  openReview(review, event.currentTarget);
                }}
                className="relative mt-auto inline-flex items-center gap-1.5 self-start pt-4 text-[12px] font-semibold text-brand underline decoration-brand/40 decoration-1 underline-offset-4 transition-colors hover:text-brand-hover hover:decoration-brand"
              >
                Read full review <span aria-hidden="true">→</span>
              </button>
            </article>
          );
        })}
      </div>

      {activeReview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-hidden={isLightboxOpen || undefined}
          aria-labelledby={modalTitleId}
          onClick={closeReview}
          className="fixed inset-0 z-50 flex items-end justify-center bg-strong/70 p-0 backdrop-blur-sm sm:items-center sm:p-6"
        >
          <div
            ref={modalPanelRef}
            onClick={(event) => event.stopPropagation()}
            className="animate-in relative max-h-[92dvh] w-full max-w-[720px] overflow-y-auto overscroll-contain rounded-t-[26px] border border-line bg-surface p-5 shadow-2xl sm:rounded-[26px] sm:p-8"
          >
            <button
              ref={modalCloseRef}
              type="button"
              onClick={closeReview}
              aria-label="Close review"
              className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-raised text-[22px] leading-none text-ink-soft transition-colors hover:bg-brand-soft hover:text-brand sm:right-5 sm:top-5"
            >
              <span aria-hidden="true">×</span>
            </button>

            <div className="flex items-start gap-4 pr-12">
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-line bg-brand-soft">
                {activeReview.image ? (
                  <SmartImage
                    src={activeReview.image}
                    alt=""
                    widths={[48, 96]}
                    sizes="48px"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-[13px] font-semibold text-brand">
                    {initials(activeReview.name)}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <h3
                  id={modalTitleId}
                  className="truncate font-display text-[22px] font-semibold text-ink"
                >
                  {activeReview.name}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Stars rating={activeReview.rating} className="text-[12px]" />
                  <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
                    {activeReview.rating} / 5
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-5 border-t border-line pt-5">
              <p className="whitespace-pre-line break-words text-[14px] leading-relaxed text-ink-soft">
                {activeReview.text}
              </p>
            </div>

            {activePhotos.length > 0 && (
              <div className="mt-6 border-t border-line pt-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                  Photos from {activeReview.name}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {activePhotos.map((src, index) => (
                    <button
                      key={`${activeReview.id}-${src}-${index}`}
                      type="button"
                      aria-label={`Open photo ${index + 1} from ${activeReview.name}`}
                      aria-haspopup="dialog"
                      onClick={(event) => openLightbox(activeReview, index, event.currentTarget)}
                      className="group relative aspect-square overflow-hidden rounded-[14px] border border-line bg-brand-soft transition-colors hover:border-brand"
                    >
                      <SmartImage
                        src={src}
                        alt={`Photo ${index + 1} from ${activeReview.name}`}
                        sizes="(min-width:640px) 25vw, 50vw"
                        className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out motion-safe:group-hover:scale-105"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {isLightboxOpen && lightboxReview && currentLightboxPhoto && (
        <div
          ref={lightboxPanelRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Photo ${lightboxIndex + 1} of ${lightboxPhotos.length} from ${lightboxReview.name}`}
          onClick={closeLightbox}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-strong/90 p-4 backdrop-blur-md"
        >
          <button
            ref={lightboxCloseRef}
            type="button"
            onClick={closeLightbox}
            aria-label="Close photo viewer"
            className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-[22px] leading-none text-white transition-colors hover:bg-white/20 sm:right-5 sm:top-5"
          >
            <span aria-hidden="true">×</span>
          </button>

          {lightboxPhotos.length > 1 && (
            <button
              type="button"
              aria-label="Previous photo"
              onClick={(event) => {
                event.stopPropagation();
                stepLightbox(-1);
              }}
              className="absolute left-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 pb-0.5 text-[24px] leading-none text-white transition-colors hover:bg-white/20 sm:left-5"
            >
              <span aria-hidden="true">‹</span>
            </button>
          )}

          <figure
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-full w-full max-w-[900px] flex-col items-center"
          >
            <SmartImage
              src={currentLightboxPhoto}
              alt={`Photo ${lightboxIndex + 1} from ${lightboxReview.name}`}
              sizes="(min-width:900px) 900px, 100vw"
              widths={[640, 900, 1280]}
              loading="eager"
              className="max-h-[72vh] w-auto max-w-full rounded-[16px] border border-white/20 object-contain shadow-2xl"
            />
            <figcaption className="mt-4 max-w-[620px] text-center text-[13px] font-medium text-white/90">
              <span>{lightboxReview.name}</span>
              <span className="ml-2 inline-flex align-middle">
                <Stars rating={lightboxReview.rating} className="text-[11px]" />
              </span>
              {lightboxPhotos.length > 1 && (
                <span className="ml-2 text-white/50">
                  {lightboxIndex + 1} / {lightboxPhotos.length}
                </span>
              )}
            </figcaption>
          </figure>

          {lightboxPhotos.length > 1 && (
            <button
              type="button"
              aria-label="Next photo"
              onClick={(event) => {
                event.stopPropagation();
                stepLightbox(1);
              }}
              className="absolute right-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 pb-0.5 text-[24px] leading-none text-white transition-colors hover:bg-white/20 sm:right-5"
            >
              <span aria-hidden="true">›</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
