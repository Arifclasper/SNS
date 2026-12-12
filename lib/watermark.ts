/**
 * Resolves the admin-entered homepage watermark into the media the storefront
 * should render. Giphy GIFs are upgraded to their MP4 version because video
 * playback is hardware-accelerated and much smoother than decoding a large GIF.
 *
 * The fallback is Giphy's lightweight static preview (~58KB) rather than the
 * original animated GIF, so first paint never downloads a huge animation.
 */

export const WATERMARK_OPACITY_KEY = "homepage_watermark_opacity";
export const DEFAULT_WATERMARK_OPACITY = 38;

export type WatermarkMedia =
  | { kind: "video"; src: string; fallback?: string }
  | { kind: "image"; src: string };

/** 0–100, matching the admin slider. */
export function watermarkOpacity(
  settings: Record<string, string | undefined>,
): number {
  const raw = Number(settings[WATERMARK_OPACITY_KEY]);
  if (!Number.isFinite(raw)) return DEFAULT_WATERMARK_OPACITY;
  return Math.min(100, Math.max(0, Math.round(raw)));
}

const GIPHY_MEDIA_RE = /^https?:\/\/(?:media|i)\.giphy\.com\/media\/([^/]+)\//i;
const VIDEO_EXTENSION_RE = /\.(mp4|webm|ogg|ogv)$/i;

function giphySources(value: string): { src: string; fallback: string } | null {
  const match = value.match(GIPHY_MEDIA_RE);
  if (!match) return null;
  const id = match[1];
  return {
    src: `https://media.giphy.com/media/${id}/giphy.mp4`,
    fallback: `https://media.giphy.com/media/${id}/giphy_s.gif`,
  };
}

function isVideoFile(value: string): boolean {
  try {
    const url = new URL(value, "https://sns.local");
    return VIDEO_EXTENSION_RE.test(url.pathname);
  } catch {
    return false;
  }
}

export function resolveWatermarkMedia(value: string): WatermarkMedia {
  const trimmed = value.trim();
  const giphy = giphySources(trimmed);
  if (giphy) {
    return { kind: "video", src: giphy.src, fallback: giphy.fallback };
  }
  if (isVideoFile(trimmed)) {
    return { kind: "video", src: trimmed };
  }
  return { kind: "image", src: trimmed };
}
