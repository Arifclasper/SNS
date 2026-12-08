"use client";

import { useEffect, useState, type ReactNode } from "react";
import { SmartImage } from "@/components/SmartImage";

export function AdminImage({
  src,
  fallbackSrc,
  alt,
  className,
  sizes = "64px",
  fallback,
}: {
  src?: string | null;
  fallbackSrc?: string | null;
  alt: string;
  className?: string;
  /** Browser `sizes` hint for the image slot (defaults to the largest admin avatar). */
  sizes?: string;
  fallback: ReactNode;
}) {
  const primary = src?.trim() || "";
  const secondary = fallbackSrc?.trim() || "";
  const [stage, setStage] = useState(0);

  useEffect(() => {
    setStage(0);
  }, [primary, secondary]);

  const sources = [primary, secondary].filter(
    (value, index, all) => Boolean(value) && all.indexOf(value) === index,
  );
  const current = sources[stage] ?? "";

  if (!current) return <>{fallback}</>;

  return (
    // `display: contents` keeps the wrapper out of layout; React's synthetic
    // error event still bubbles from the nested image to advance the fallback.
    <span className="contents" onError={() => setStage((value) => value + 1)}>
      <SmartImage
        src={current}
        alt={alt}
        className={className}
        widths={[32, 64, 96, 128, 192]}
        sizes={sizes}
      />
    </span>
  );
}
