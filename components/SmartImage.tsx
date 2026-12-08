import { cloudinarySrcSet } from "@/lib/images";

type SmartImageProps = {
  src: string | null | undefined;
  alt: string;
  className?: string;
  /** Browser `sizes` hint, e.g. `(min-width: 1024px) 25vw, 50vw`. */
  sizes?: string;
  widths?: number[];
  priority?: boolean;
  loading?: "eager" | "lazy";
  decoding?: "async" | "sync" | "auto";
  fetchPriority?: "high" | "low" | "auto";
  /** Decorative images should be hidden from assistive technology. */
  decorative?: boolean;
  onError?: () => void;
};

/**
 * Plain `<img>` that lets Cloudinary do the resizing/format work. `src` stays
 * the original URL so browsers without `srcset`/AVIF support still work.
 */
export function SmartImage({
  src,
  alt,
  className,
  sizes,
  widths,
  priority = false,
  loading,
  decoding = "async",
  fetchPriority,
  decorative = false,
  onError,
}: SmartImageProps) {
  if (!src) return null;

  return (
    // eslint-disable-next-line @next/next/no-img-element -- Cloudinary already handles resizing
    <img
      src={src}
      srcSet={cloudinarySrcSet(src, widths)}
      sizes={sizes}
      alt={decorative ? "" : alt}
      aria-hidden={decorative ? "true" : undefined}
      className={className}
      loading={priority ? "eager" : (loading ?? "lazy")}
      decoding={decoding}
      fetchPriority={priority ? "high" : fetchPriority}
      onError={onError}
    />
  );
}
