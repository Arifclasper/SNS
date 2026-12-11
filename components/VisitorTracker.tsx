"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** `navigator.doNotTrack` is non-standard, and older IE used `msDoNotTrack`. */
function doNotTrackEnabled(): boolean {
  const nav = navigator as Navigator & { msDoNotTrack?: string | null };
  const win = window as Window & { doNotTrack?: string | null };
  return (
    nav.doNotTrack === "1" ||
    win.doNotTrack === "1" ||
    nav.msDoNotTrack === "1"
  );
}

/**
 * Sends one anonymous page view per storefront navigation. The API route owns
 * the visitor cookie, bot filter and Asia/Dhaka day key.
 */
export function VisitorTracker() {
  const pathname = usePathname();
  const lastTrackedPath = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname) return;
    if (pathname.startsWith("/admin") || pathname.startsWith("/api")) return;
    if (doNotTrackEnabled()) return;

    // React strict mode runs effects twice in development; the ref keeps the
    // second run from reporting the same pathname again.
    if (lastTrackedPath.current === pathname) return;
    lastTrackedPath.current = pathname;

    fetch("/api/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: pathname, referrer: document.referrer }),
      keepalive: true,
    }).catch(() => {});
  }, [pathname]);

  return null;
}
