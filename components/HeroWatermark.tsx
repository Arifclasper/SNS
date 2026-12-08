"use client";

import { useEffect, useRef, useState } from "react";
import { resolveWatermarkMedia } from "@/lib/watermark";

/**
 * Decorative homepage watermark. It drifts, slowly zooms and fades as the
 * visitor scrolls, and keeps a very gentle float while idle.
 *
 * Giphy GIFs are played as their MP4 version for smooth, hardware-accelerated
 * motion. Normal image links still render as plain images.
 */
export function HeroWatermark({ image }: { image: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const [useImageFallback, setUseImageFallback] = useState(false);

  const media = resolveWatermarkMedia(image);
  const showVideo = media.kind === "video" && !useImageFallback;
  const isAnimatedImage =
    media.kind === "image" && /\.gif(\?|$)/i.test(media.src);
  // Soften upscaled GIF/video compression noise without blurring static images.
  const soften = media.kind === "video" || isAnimatedImage;

  useEffect(() => {
    setUseImageFallback(false);
  }, [image]);

  useEffect(() => {
    const container = containerRef.current;
    const layer = layerRef.current;
    if (!container || !layer) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduceMotion) {
      layer.style.transform = "scale(1.02)";
      layer.style.opacity = "0.36";
      return;
    }

    let frame = 0;
    let running = false;
    // The drift is slow, so repainting at ~30fps is visually identical while
    // cutting layout reads and style writes on 60/120Hz phones.
    const minFrameMs = 1000 / 30;
    let lastPaint = 0;

    const render = (time: number) => {
      if (!running) return;

      frame = window.requestAnimationFrame(render);
      if (time - lastPaint < minFrameMs) return;
      lastPaint = time;

      const rect = container.getBoundingClientRect();
      const height = rect.height || 1;
      const progress = Math.min(1, Math.max(0, -rect.top / height));

      // Slow, continuous float so the picture keeps breathing while idle.
      const ambientX = Math.cos(time / 5400) * 4;
      const ambientY = Math.sin(time / 4200) * 6;

      const drift = progress * 40;
      const scale = 1.02 + progress * 0.04;
      const opacity = Math.max(0.16, 0.38 - progress * 0.22);

      layer.style.transform = `translate3d(${ambientX}px, ${drift + ambientY}px, 0) scale(${scale})`;
      layer.style.opacity = opacity.toFixed(3);
    };

    const start = () => {
      if (running) return;
      running = true;
      frame = window.requestAnimationFrame(render);
    };

    const stop = () => {
      running = false;
      if (frame) window.cancelAnimationFrame(frame);
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) start();
        else stop();
      },
      { rootMargin: "120px" },
    );

    observer.observe(container);
    start();

    return () => {
      observer.disconnect();
      stop();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      <div
        ref={layerRef}
        className="absolute inset-x-0 -inset-y-[5%] opacity-[0.38] [will-change:transform]"
      >
        {showVideo ? (
          <video
            src={media.src}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            onError={() => {
              if (media.fallback) setUseImageFallback(true);
            }}
            style={soften ? { filter: "blur(0.6px)" } : undefined}
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            src={media.kind === "video" ? (media.fallback ?? media.src) : media.src}
            alt=""
            loading="eager"
            decoding="async"
            style={soften ? { filter: "blur(0.6px)" } : undefined}
            className="h-full w-full object-cover mix-blend-multiply"
          />
        )}
      </div>
      <div className="absolute inset-0 bg-gradient-to-r from-surface/75 via-surface/18 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-surface/50 to-transparent" />
    </div>
  );
}
