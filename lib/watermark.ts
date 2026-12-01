/**
 * Resolves the admin-entered homepage watermark into the media the storefront
 * should render. Giphy GIFs are upgraded to their MP4 version because video
 * playback is hardware-accelerated and much smoother than decoding a large GIF.
 */

export type WatermarkMedia =
  | { kind: "video"; src: string; fallback?: string }
  | { kind: "image"; src: string };

const GIPHY_MEDIA_RE = /^https?:\/\/(?:media|i)\.giphy\.com\/media\/([^/]+)\//i;
const VIDEO_EXTENSION_RE = /\.(mp4|webm|ogg|ogv)$/i;

function giphyMp4(value: string): string | null {
  const match = value.match(GIPHY_MEDIA_RE);
  if (!match) return null;
  return `https://media.giphy.com/media/${match[1]}/giphy.mp4`;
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
  const mp4 = giphyMp4(trimmed);
  if (mp4) {
    return { kind: "video", src: mp4, fallback: trimmed };
  }
  if (isVideoFile(trimmed)) {
    return { kind: "video", src: trimmed };
  }
  return { kind: "image", src: trimmed };
}
