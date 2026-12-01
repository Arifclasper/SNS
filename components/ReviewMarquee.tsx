import { Stars } from "@/components/Stars";
import type { Review } from "@/lib/types";

function initials(name: string) {
  return name
    .replace(/[^a-zA-Z0-9 ]/g, "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

function ReviewCard({ review }: { review: Review }) {
  return (
    <article className="w-[300px] shrink-0 pr-5 sm:w-[340px]">
      <div className="relative h-full overflow-hidden rounded-[18px] border border-line bg-surface p-5 shadow-[0_20px_45px_-35px_rgba(92,58,74,0.55)]">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-1 -top-5 font-display text-[86px] leading-none text-brand-soft"
        >
          “
        </span>

        <div className="relative flex items-center gap-3">
          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border border-line bg-brand-soft">
            {review.image ? (
              <img
                src={review.image}
                alt=""
                className="h-full w-full object-cover"
                loading="lazy"
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-[12px] font-semibold text-brand">
                {initials(review.name)}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-ink">{review.name}</p>
            <Stars rating={review.rating} className="mt-0.5 text-[11px]" />
          </div>
        </div>

        <p className="relative mt-4 line-clamp-4 text-[13px] leading-relaxed text-ink-soft">
          {review.text}
        </p>
      </div>
    </article>
  );
}

export function ReviewMarquee({ reviews }: { reviews: Review[] }) {
  if (reviews.length === 0) return null;

  // Repeat the unique reviews enough to fill the viewport, then duplicate the
  // whole half so the CSS -50% translation loops without a visible gap.
  const repeat = Math.max(1, Math.ceil(4 / reviews.length));
  const base = Array.from({ length: repeat }, () => reviews).flat();

  return (
    <div className="review-marquee-wrap relative overflow-hidden py-2">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-raised to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-raised to-transparent" />

      <div className="review-marquee flex w-max">
        <div className="flex">
          {base.map((review, index) => (
            <ReviewCard key={`first-${review.id}-${index}`} review={review} />
          ))}
        </div>
        <div className="flex" aria-hidden="true">
          {base.map((review, index) => (
            <ReviewCard key={`second-${review.id}-${index}`} review={review} />
          ))}
        </div>
      </div>
    </div>
  );
}
