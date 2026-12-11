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

/** Delivery URL at a specific width, with automatic format and quality. */
export function cloudinaryImage(
  src: string | null | undefined,
  width: number,
): string {
  if (!src) return "";
  const safeWidth = Math.max(48, Math.round(width));
  return withTransform(src, `f_auto,q_auto:eco,w_${safeWidth},c_limit`);
}

/** `srcset` string with one candidate per width. */
export function cloudinarySrcSet(
  src: string | null | undefined,
  widths: number[] = IMAGE_WIDTHS,
): string | undefined {
  if (!src || !isCloudinaryUrl(src)) return undefined;
  return widths
    .map((width) => `${cloudinaryImage(src, width)} ${width}w`)
    .join(", ");
}
