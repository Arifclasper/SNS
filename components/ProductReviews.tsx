import { ProductReviewForm } from "@/components/ProductReviewForm";
import { Stars } from "@/components/Stars";
import type { Review } from "@/lib/types";
import { formatDate } from "@/lib/utils";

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

export function ProductReviews({
  productId,
  reviews,
}: {
  productId: string;
  reviews: Review[];
}) {
  const average =
    reviews.length > 0
      ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length
      : 0;

  return (
    <section className="cv-auto mt-16 border-t border-line pt-12">
      <h2 className="font-display text-[28px] font-semibold text-ink">
        Customer reviews
      </h2>

      {reviews.length > 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-muted">
          <Stars rating={average} className="text-[13px]" />
          <span>
            {average.toFixed(1)} · {reviews.length}{" "}
            {reviews.length === 1 ? "review" : "reviews"}
          </span>
        </div>
      ) : (
        <p className="mt-2 text-[13px] text-muted">
          Be the first to tell other customers how it fits.
        </p>
      )}

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {reviews.length === 0 ? (
            <div className="rounded-[12px] border border-dashed border-line bg-raised/50 px-5 py-10 text-center">
              <p className="font-display text-xl text-ink">No reviews yet</p>
              <p className="mt-1 text-[13px] text-muted">
                Share your thoughts and help the next customer choose.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {reviews.map((review) => (
                <li key={review.id} className="py-5 first:pt-0 last:pb-0">
                  <article className="flex gap-3">
                    <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-line bg-brand-soft">
                      <span className="flex h-full w-full items-center justify-center text-[12px] font-semibold text-brand">
                        {initials(review.name) || "?"}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="text-[13px] font-semibold text-ink">
                          {review.name}
                        </p>
                        <Stars rating={review.rating} className="text-[11px]" />
                        <span aria-hidden="true" className="text-[11px] text-muted">
                          ·
                        </span>
                        <time
                          dateTime={review.created_at}
                          className="text-[11px] text-muted"
                        >
                          {formatDate(review.created_at)}
                        </time>
                      </div>
                      <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-ink-soft">
                        {review.text}
                      </p>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card h-fit p-5">
          <h3 className="text-[13px] font-semibold text-ink">Write a review</h3>
          <p className="mt-1 mb-4 text-[12px] leading-relaxed text-muted">
            Bought this piece? Tell others about the fit, fabric and colour.
          </p>
          <ProductReviewForm key={productId} productId={productId} />
        </div>
      </div>
    </section>
  );
}
