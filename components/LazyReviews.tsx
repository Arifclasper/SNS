"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { Review } from "@/lib/types";
import type { ReviewPhoto } from "@/components/ReviewGallery";

const ReviewCarousel = dynamic(
  () => import("@/components/ReviewCarousel").then((module) => module.ReviewCarousel),
  { ssr: false },
);

const ReviewGallery = dynamic(
  () => import("@/components/ReviewGallery").then((module) => module.ReviewGallery),
  { ssr: false },
);

/**
 * Splits the heavy review client components out of the homepage's initial JS.
 * They only download/execute once the section is within 400px of the viewport,
 * and the reserved height keeps the page from shifting when they mount.
 */
export function LazyReviews({
  reviews,
  photos,
}: {
  reviews: Review[];
  photos: ReviewPhoto[];
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (visible) return;

    const node = wrapperRef.current;
    if (!node) return;

    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "400px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div ref={wrapperRef} className="min-h-[320px]">
      {visible ? (
        <>
          <div className="mt-8">
            <ReviewCarousel reviews={reviews} />
          </div>

          {photos.length > 0 && (
            <div className="mt-10">
              <p className="text-center text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">
                Customer photos
              </p>
              <div className="mt-4">
                <ReviewGallery photos={photos} />
              </div>
            </div>
          )}
        </>
      ) : (
        <div
          aria-hidden="true"
          className="mt-8 h-[320px] rounded-[20px] border border-line bg-raised/60"
        />
      )}
    </div>
  );
}
