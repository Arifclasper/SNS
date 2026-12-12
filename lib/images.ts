/**
 * Cloudinary delivery helpers.
 *
 * Uploads keep their original file in Cloudinary; the storefront asks
 * Cloudinary for a modern format (AVIF/WebP with JPEG fallback) and a width
 * that matches the slot. Non-Cloudinary URLs are returned untouched.
 */

export const IMAGE_WIDTHS = [320, 480, 640, 960, 1280];

export function isCloudinaryUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.hostname === "res.cloudinary.com" || url.hostname.endsWith(".cloudinary.com");
  } catch {
    return false;
  }
}

function withTransform(src: string, transform: string): string {
  const value = src.trim();
  if (!value) return value;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return value;
  }

  if (!(url.hostname === "res.cloudinary.com" || url.hostname.endsWith(".cloudinary.com"))) {
    return value;
  }

  const marker = "/image/upload/";
  const index = url.pathname.indexOf(marker);
  if (index === -1) return value;

  const prefix = url.pathname.slice(0, index + marker.length);
  const rest = url.pathname.slice(index + marker.length);

  // Only plain asset paths (`v123/folder/file`) are rewritten. URLs that
  // already carry a transformation segment are left alone so we never double
  // up or break an existing crop.
  if (!/^v\d+\//.test(rest)) return value;

  url.pathname = `${prefix}${transform}/${rest}`;
  return url.toString();
}

export type CloudinaryQuality = "eco" | "low";

/** Delivery URL at a specific width, with automatic format and quality. */
export function cloudinaryImage(
  src: string | null | undefined,
  width: number,
  quality: CloudinaryQuality = "eco",
): string {
  if (!src) return "";
  const safeWidth = Math.max(48, Math.round(width));
  const q = quality === "low" ? "q_auto:low" : "q_auto:eco";
  return withTransform(src, `f_auto,${q},w_${safeWidth},c_limit`);
}

/** `srcset` string with one candidate per width. */
export function cloudinarySrcSet(
  src: string | null | undefined,
  widths: number[] = IMAGE_WIDTHS,
  quality: CloudinaryQuality = "eco",
): string | undefined {
  if (!src || !isCloudinaryUrl(src)) return undefined;
  return widths
    .map((width) => `${cloudinaryImage(src, width, quality)} ${width}w`)
    .join(", ");
}

/** Shared hero-watermark renditions for the image and its preload hints. */
export function watermarkImageSources(src: string) {
  return {
    imageSrc: cloudinaryImage(src, 960, "low"),
    imageSrcSet: cloudinarySrcSet(src, [480, 640, 960, 1280, 1600], "low"),
    mobileSrcSet: cloudinarySrcSet(src, [480, 640], "low"),
  };
}
