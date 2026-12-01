import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/PageHeader";
import { ReviewForm } from "@/components/admin/ReviewForm";
import { getReviewById } from "@/lib/queries";

export const metadata = { title: "Edit review" };

export default async function EditReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const review = await getReviewById(id);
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

      <PageHeader
        title="Edit review"
        description="Update the customer name, rating, text or photo."
        action={
          <Link href="/admin/reviews" className="btn btn-secondary btn-sm">
            All reviews
          </Link>
        }
      />

      <section className="card max-w-[820px] p-5">
        <ReviewForm review={review} />
      </section>
    </>
  );
}
