import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/PageHeader";
import { ReviewForm } from "@/components/admin/ReviewForm";
import { getAdminReviewById } from "@/lib/queries";
import { approveReview } from "@/app/admin/actions";

export const metadata = { title: "Edit review" };

export default async function EditReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const review = await getAdminReviewById(id);
  if (!review) notFound();

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <Link href="/admin/reviews" className="text-[12px] text-muted hover:text-ink">
          ← Reviews
        </Link>
        <span className="text-[12px] text-line-strong">/</span>
        <span className="text-[12px] text-muted">{review.name}</span>
      </div>

      {review.product_name && (
        <p className="mb-4 text-[12px] text-muted">
          Product:{" "}
          {review.product_slug ? (
            <Link
              href={`/product/${review.product_slug}`}
              className="font-medium text-brand hover:underline"
            >
              {review.product_name}
            </Link>
          ) : (
            <span className="font-medium text-ink">{review.product_name}</span>
          )}
        </p>
      )}

      <PageHeader
        title="Edit review"
        description="Update the customer name, rating, text or photo."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {review.status === "pending" && (
              <span className="pill bg-warning-soft text-warning">Pending approval</span>
            )}
            <Link href="/admin/reviews" className="btn btn-secondary btn-sm">
              All reviews
            </Link>
            {review.status === "pending" && (
              <form action={approveReview}>
                <input type="hidden" name="id" value={review.id} />
                <button type="submit" className="btn btn-primary btn-sm">
                  Post review
                </button>
              </form>
            )}
          </div>
        }
      />

      <section className="card max-w-[820px] p-5">
        <ReviewForm review={review} />
      </section>
    </>
  );
}
