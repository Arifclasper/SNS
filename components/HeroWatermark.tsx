"use client";

import { useEffect, useState } from "react";
import { watermarkImageSources } from "@/lib/images";
import { resolveWatermarkMedia } from "@/lib/watermark";

/**
 * Decorative homepage watermark. The ambient float/zoom is pure CSS so it
 * never competes for the main thread while the page loads.
 *
 * Pictures render immediately (and may be the LCP), while Giphy GIFs are
 * upgraded to their MP4 version only after the visitor actually interacts with
 * the page. Until then the lightweight static preview stands in, which keeps
 * the large MP4 out of the initial load. Reduced-motion visitors keep the
 * picture as the video is never mounted for them.
 */
export function HeroWatermark({
  image,
  opacity,
}: {
  image: string;
  /** 0–100, matching the admin slider. */
  opacity: number;
}) {
  const [allowVideo, setAllowVideo] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const media = resolveWatermarkMedia(image);
  const isVideo = media.kind === "video";
  const fallbackSrc = isVideo ? media.fallback : media.src;
  const soften =
    isVideo || (media.kind === "image" && /\.gif(\?|$)/i.test(media.src));
  const showVideo = isVideo && allowVideo && !videoFailed;

  useEffect(() => {
    setAllowVideo(false);
    setVideoFailed(false);

    let cancelled = false;
    const events = ["scroll", "pointerdown", "touchstart", "keydown"] as const;

    const enableVideo = () => {
      if (cancelled) return;
      cancelled = true;
      const reduceMotion =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setAllowVideo(!reduceMotion);
      for (const event of events) {
        window.removeEventListener(event, enableVideo);
      }
    };

    for (const event of events) {
      window.addEventListener(event, enableVideo, { passive: true });
    }

    return () => {
      cancelled = true;
      for (const event of events) {
        window.removeEventListener(event, enableVideo);
      }
    };
  }, [image]);

  const opacityPercent = Number.isFinite(opacity)
    ? Math.min(100, Math.max(0, Math.round(opacity)))
    : 38;

  // Nothing to download or paint when the owner sets the watermark to 0%.
  if (opacityPercent <= 0) return null;

  // The watermark is a decorative backdrop: low quality + a small mobile
  // rendition keeps the LCP image from dominating the mobile budget.
  const { imageSrc, imageSrcSet, mobileSrcSet } = fallbackSrc
    ? watermarkImageSources(fallbackSrc)
    : { imageSrc: "", imageSrcSet: undefined, mobileSrcSet: undefined };

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      <div
        className="hero-watermark-layer absolute inset-x-0 -inset-y-[5%]"
        style={{ opacity: opacityPercent / 100 }}
      >
        {showVideo ? (
          <video
            src={media.src}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            poster={imageSrc}
            onError={() => setVideoFailed(true)}
            style={soften ? { filter: "blur(0.6px)" } : undefined}
            className="h-full w-full object-cover"
          />
        ) : imageSrc ? (
          <picture className="contents">
            {mobileSrcSet && (
              <source media="(max-width: 640px)" srcSet={mobileSrcSet} sizes="100vw" />
            )}
            <img
              src={imageSrc}
              srcSet={imageSrcSet}
              sizes="100vw"
              alt=""
              loading="eager"
              decoding="async"
              fetchPriority={isVideo ? "low" : "high"}
              style={soften ? { filter: "blur(0.6px)" } : undefined}
              className="hero-watermark-image h-full w-full object-cover mix-blend-multiply"
            />
          </picture>
        ) : null}
      </div>
      <div className="absolute inset-0 bg-gradient-to-r from-surface/75 via-surface/18 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-surface/50 to-transparent" />
    </div>
  );
}
