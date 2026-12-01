"use client";

import { useEffect, useState, type ReactNode } from "react";

export function AdminImage({
  src,
  fallbackSrc,
  alt,
  className,
  fallback,
}: {
  src?: string | null;
  fallbackSrc?: string | null;
  alt: string;
  className?: string;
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
    <img
      src={current}
      alt={alt}
      className={className}
      onError={() => setStage((value) => value + 1)}
    />
  );
}
