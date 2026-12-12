import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { ManualReceiptForm } from "@/components/admin/ManualReceiptForm";
import { getProductStockOptions, getSettings } from "@/lib/queries";
import { deliveryFees } from "@/lib/delivery";
import { storeDayKey } from "@/lib/order-code";
import { parseCourierCompanies } from "@/lib/settings";

export const metadata = { title: "Create receipt" };

export default async function NewReceiptPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const sp = await searchParams;
  const [products, settings] = await Promise.all([
    getProductStockOptions(),
    getSettings(),
  ]);
  const fees = deliveryFees(settings);
  const couriers = parseCourierCompanies(settings);
  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <Link href="/admin/receipts" className="text-[12px] text-muted hover:text-ink">
          ← Receipts
        </Link>
        <span className="text-[12px] text-line-strong">/</span>
        <span className="text-[12px] text-muted">Create</span>
      </div>

      <PageHeader
        title="Create receipt"
        description="Make a customer receipt for a walk-in or offline sale. Customer name and phone are optional."
        action={
          <Link href="/admin/receipts" className="btn btn-secondary btn-sm">
            All receipts
          </Link>
        }
      />

      <section className="card max-w-[920px] p-5">
        {sp.error && (
          <div className="mb-4 rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
            {sp.error}
          </div>
        )}
        <ManualReceiptForm
          today={storeDayKey()}
          products={products}
          fees={fees}
          couriers={couriers}
        />
      </section>
    </>
  );
}
