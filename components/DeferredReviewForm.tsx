"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

const ProductReviewForm = dynamic(
  () => import("./ProductReviewForm").then((m) => m.ProductReviewForm),
  {
    ssr: false,
    loading: () => <FormSkeleton />,
  },
);

/** Quiet skeleton that roughly matches the form's height to avoid CLS. */
function FormSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <div className="space-y-1.5">
        <div className="h-3 w-16 animate-pulse rounded bg-sunken" />
        <div className="h-10 w-full animate-pulse rounded-[8px] bg-sunken" />
      </div>
      <div className="space-y-1.5">
        <div className="h-3 w-12 animate-pulse rounded bg-sunken" />
        <div className="h-9 w-48 animate-pulse rounded bg-sunken" />
      </div>
      <div className="space-y-1.5">
        <div className="h-3 w-20 animate-pulse rounded bg-sunken" />
        <div className="h-24 w-full animate-pulse rounded-[8px] bg-sunken" />
      </div>
      <div className="h-10 w-full animate-pulse rounded-full bg-sunken" />
    </div>
  );
}

export function DeferredReviewForm({ productId }: { productId: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (visible) return;

    const node = containerRef.current;
    if (!node) return;

    // No observer support: render the form right away after hydration.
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
      { rootMargin: "300px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div ref={containerRef} className="min-h-[360px]">
      {visible ? (
        <ProductReviewForm key={productId} productId={productId} />
      ) : (
        <FormSkeleton />
      )}
    </div>
  );
}
