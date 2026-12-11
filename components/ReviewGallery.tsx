"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SmartImage } from "@/components/SmartImage";
import { Stars } from "@/components/Stars";

export type ReviewPhoto = {
  src: string;
  name: string;
  text?: string;
  rating?: number;
};

export function ReviewGallery({ photos }: { photos: ReviewPhoto[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastFocused = useRef<HTMLElement | null>(null);
  const isOpen = openIndex !== null;

  const close = useCallback(() => setOpenIndex(null), []);

  const step = useCallback(
    (direction: number) => {
      setOpenIndex((current) => {
        if (current === null || photos.length === 0) return current;
        return (current + direction + photos.length) % photos.length;
      });
    },
    [photos.length],
  );

  useEffect(() => {
    if (!isOpen) return;

    lastFocused.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        step(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        step(-1);
      }
    }

    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      lastFocused.current?.focus();
    };
  }, [isOpen, close, step]);

  if (photos.length === 0) return null;

  const active = openIndex === null ? null : photos[openIndex];

  return (
    <>
      <div className="flex flex-wrap justify-center gap-3 sm:gap-4">
        {photos.map((photo, index) => (
          <button
            key={`${photo.src}-${index}`}
            type="button"
            onClick={() => setOpenIndex(index)}
            aria-label={`View photo ${index + 1} from ${photo.name}`}
            aria-haspopup="dialog"
            className="group relative aspect-square w-[calc(50%-0.375rem)] overflow-hidden rounded-[14px] border border-line bg-brand-soft shadow-[0_18px_35px_-30px_rgba(92,58,74,0.6)] transition-shadow hover:shadow-[0_22px_45px_-28px_rgba(92,58,74,0.55)] sm:w-[calc(33.333%-0.667rem)] lg:w-[calc(16.666%-0.834rem)]"
          >
            <SmartImage
              src={photo.src}
              alt={`Photo ${index + 1} from ${photo.name}`}
              sizes="(min-width:1024px) 17vw, (min-width:640px) 33vw, 50vw"
              className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out motion-safe:group-hover:scale-105"
            />
            <span
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-strong/45 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            />
            <span className="absolute inset-x-2 bottom-2 truncate text-left text-[11px] font-semibold text-white opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">
              {photo.name}
            </span>
          </button>
        ))}
      </div>

      {active && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Photo ${(openIndex ?? 0) + 1} of ${photos.length} from ${active.name}`}
          onClick={close}
          className="fixed inset-0 z-50 flex items-center justify-center bg-strong/85 p-4 backdrop-blur-md"
        >
          <button
            ref={closeRef}
            type="button"
            onClick={close}
            aria-label="Close photo viewer"
            className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-[22px] leading-none text-white transition-colors hover:bg-white/20 sm:right-5 sm:top-5"
          >
            ×
          </button>

          {photos.length > 1 && (
            <button
              type="button"
              aria-label="Previous photo"
              onClick={(event) => {
                event.stopPropagation();
                step(-1);
              }}
              className="absolute left-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 pb-0.5 text-[24px] leading-none text-white transition-colors hover:bg-white/20 sm:left-5"
            >
              ‹
            </button>
          )}

          <figure
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-full w-full max-w-[900px] flex-col items-center"
          >
            <SmartImage
              src={active.src}
              alt={`Photo ${(openIndex ?? 0) + 1} of ${photos.length} from ${active.name}`}
              sizes="(min-width:900px) 900px, 100vw"
              widths={[640, 900, 1280]}
              loading="eager"
              className="max-h-[72vh] w-auto max-w-full rounded-[16px] border border-white/20 object-contain shadow-2xl"
            />
            <figcaption className="mt-4 max-w-[620px] text-center text-[13px] font-medium text-white/90">
              <span>{active.name}</span>
              {typeof active.rating === "number" && (
                <span className="ml-2 inline-flex align-middle">
                  <Stars rating={active.rating} className="text-[11px]" />
                </span>
              )}
              {photos.length > 1 && (
                <span className="ml-2 text-white/50">
                  {(openIndex ?? 0) + 1} / {photos.length}
                </span>
              )}
              {active.text && (
                <span className="mt-2 line-clamp-2 break-words text-[12px] font-normal leading-relaxed text-white/65">
                  {active.text}
                </span>
              )}
            </figcaption>
          </figure>

          {photos.length > 1 && (
            <button
              type="button"
              aria-label="Next photo"
              onClick={(event) => {
                event.stopPropagation();
                step(1);
              }}
              className="absolute right-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 pb-0.5 text-[24px] leading-none text-white transition-colors hover:bg-white/20 sm:right-5"
            >
              ›
            </button>
          )}
        </div>
      )}
    </>
  );
}
