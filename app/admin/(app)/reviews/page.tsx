import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { ReviewForm } from "@/components/admin/ReviewForm";
import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { SmartImage } from "@/components/SmartImage";
import { Stars } from "@/components/Stars";
import { listReviews } from "@/lib/queries";
import { deleteReview, moveReview, toggleReview } from "@/app/admin/actions";

export const metadata = { title: "Reviews" };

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

export default async function ReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; deleted?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const reviews = await listReviews();

  return (
    <>
      <PageHeader
        title="Reviews"
        description="Manually add customer reviews and control what appears on the homepage."
        action={
          <a href="#new-review" className="btn btn-primary btn-sm">
            + Add review
          </a>
        }
      />

      {sp.error && (
        <div className="mb-5 rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {sp.error}
        </div>
      )}
      {(sp.saved || sp.deleted) && (
        <div className="mb-5 rounded-[6px] border border-success/25 bg-success-soft px-4 py-3 text-[13px] text-success">
          {sp.deleted ? "Review deleted." : "Review saved."}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
            <h2 className="text-[13px] font-semibold text-ink">All reviews</h2>
            <span className="text-[11px] text-muted">
              {reviews.length} {reviews.length === 1 ? "review" : "reviews"}
            </span>
          </div>

          {reviews.length === 0 ? (
            <div className="px-5 py-14 text-center">
              <p className="font-display text-xl text-ink">No reviews yet</p>
              <p className="mt-1 text-[12px] text-muted">
                Add your first review and it will appear on the homepage.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {reviews.map((review, index) => (
                <li key={review.id} className="flex flex-wrap gap-3 px-4 py-4 sm:flex-nowrap">
                  <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border border-line bg-brand-soft">
                    {review.image ? (
                      <SmartImage
                        src={review.image}
                        alt=""
                        decorative
                        widths={[44, 88, 176]}
                        sizes="44px"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-[12px] font-semibold text-brand">
                        {initials(review.name)}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[13px] font-semibold text-ink">{review.name}</p>
                      {review.is_active === 0 && (
                        <span className="pill bg-sunken text-muted">Hidden</span>
                      )}
                    </div>
                    <Stars rating={review.rating} className="mt-0.5 text-[11px]" />
                    <p className="mt-1 line-clamp-3 text-[12px] leading-relaxed text-muted">
                      {review.text}
                    </p>
                    {review.images.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {review.images.slice(0, 3).map((photo) => (
                          <span
                            key={photo}
                            className="h-9 w-9 overflow-hidden rounded-[6px] border border-line bg-raised"
                          >
                            <SmartImage
                              src={photo}
                              alt=""
                              decorative
                              widths={[36, 72, 144]}
                              sizes="36px"
                              className="h-full w-full object-cover"
                            />
                          </span>
                        ))}
                        {review.images.length > 3 && (
                          <span className="text-[11px] text-muted">
                            +{review.images.length - 3}
                          </span>
                        )}
                        <span className="ml-0.5 text-[11px] text-muted">
                          {review.images.length}{" "}
                          {review.images.length === 1 ? "photo" : "photos"}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex w-full flex-wrap items-start gap-1.5 sm:w-auto sm:flex-col sm:items-stretch">
                    <Link
                      href={`/admin/reviews/${review.id}`}
                      className="btn btn-secondary btn-sm"
                    >
                      Edit
                    </Link>

                    <div className="flex gap-1.5">
                      <form action={moveReview}>
                        <input type="hidden" name="id" value={review.id} />
                        <input type="hidden" name="direction" value="up" />
                        <button
                          type="submit"
                          className="btn btn-secondary btn-sm px-2.5"
                          disabled={index === 0}
                          aria-label="Move up"
                        >
                          ↑
                        </button>
                      </form>
                      <form action={moveReview}>
                        <input type="hidden" name="id" value={review.id} />
                        <input type="hidden" name="direction" value="down" />
                        <button
                          type="submit"
                          className="btn btn-secondary btn-sm px-2.5"
                          disabled={index === reviews.length - 1}
                          aria-label="Move down"
                        >
                          ↓
                        </button>
                      </form>
                    </div>

                    <form action={toggleReview}>
                      <input type="hidden" name="id" value={review.id} />
                      <input type="hidden" name="next" value={review.is_active ? "0" : "1"} />
                      <button type="submit" className="btn btn-secondary btn-sm w-full">
                        {review.is_active ? "Hide" : "Show"}
                      </button>
                    </form>

                    <form action={deleteReview}>
                      <input type="hidden" name="id" value={review.id} />
                      <ConfirmButton
                        message={`Delete the review from “${review.name}”?`}
                        className="btn btn-sm w-full border border-danger/30 bg-white text-danger hover:bg-danger-soft"
                      >
                        Delete
                      </ConfirmButton>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section id="new-review" className="card h-fit p-5">
          <h2 className="text-[13px] font-semibold text-ink">Add review</h2>
          <p className="mt-1 mb-4 text-[12px] text-muted">
            These appear on the customer homepage in the order shown here.
          </p>
          <ReviewForm />
        </section>
      </div>
    </>
  );
}
