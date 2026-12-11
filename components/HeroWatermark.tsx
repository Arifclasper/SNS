"use client";

import { useEffect, useState } from "react";
import { resolveWatermarkMedia } from "@/lib/watermark";

/**
 * Decorative homepage watermark. The ambient float/zoom is pure CSS so it
 * never competes for the main thread while the page loads.
 *
 * Giphy GIFs are upgraded to their MP4 version, but the video is only mounted
 * after the visitor actually interacts with the page (and never when they
 * prefer reduced motion). Until then the lightweight static preview stands in.
 * This keeps the large MP4 out of the initial load and out of LCP.
 */
export function HeroWatermark({ image }: { image: string }) {
  const [revealed, setRevealed] = useState(false);
  const [allowVideo, setAllowVideo] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const media = resolveWatermarkMedia(image);
  const isVideo = media.kind === "video";
  const fallbackSrc = isVideo ? media.fallback : media.src;
  const soften =
    isVideo || (media.kind === "image" && /\.gif(\?|$)/i.test(media.src));
  const showVideo = isVideo && revealed && allowVideo && !videoFailed;

  useEffect(() => {
    setRevealed(false);
    setAllowVideo(false);
    setVideoFailed(false);

    let cancelled = false;
    const events = ["scroll", "pointerdown", "touchstart", "keydown"] as const;

    const reveal = () => {
      if (cancelled) return;
      cancelled = true;
      setRevealed(true);
      const reduceMotion =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setAllowVideo(!reduceMotion);
      for (const event of events) {
        window.removeEventListener(event, reveal);
      }
    };

    for (const event of events) {
      window.addEventListener(event, reveal, { passive: true });
    }

    return () => {
      cancelled = true;
      for (const event of events) {
        window.removeEventListener(event, reveal);
      }
    };
  }, [image]);

  if (!revealed) {
    return <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10" />;
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      <div className="hero-watermark-layer absolute inset-x-0 -inset-y-[5%] opacity-[0.38]">
        {showVideo ? (
          <video
            src={media.src}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            poster={fallbackSrc}
            onError={() => setVideoFailed(true)}
            style={soften ? { filter: "blur(0.6px)" } : undefined}
            className="h-full w-full object-cover"
          />
        ) : fallbackSrc ? (
          <img
            src={fallbackSrc}
            alt=""
            loading="eager"
            decoding="async"
            fetchPriority={isVideo ? "low" : undefined}
            style={soften ? { filter: "blur(0.6px)" } : undefined}
            className="h-full w-full object-cover mix-blend-multiply"
          />
        ) : null}
      </div>
      <div className="absolute inset-0 bg-gradient-to-r from-surface/75 via-surface/18 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-surface/50 to-transparent" />
    </div>
  );
}
