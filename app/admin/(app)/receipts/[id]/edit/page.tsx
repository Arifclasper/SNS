import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/PageHeader";
import { ManualReceiptForm } from "@/components/admin/ManualReceiptForm";
import {
  getManualReceiptById,
  getProductStockOptions,
  getSettings,
} from "@/lib/queries";
import { deliveryFees } from "@/lib/delivery";
import { storeDayKey } from "@/lib/order-code";
import { parseCourierCompanies } from "@/lib/settings";

export const metadata = { title: "Edit receipt" };

export default async function EditReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;

  const [receipt, products, settings] = await Promise.all([
    getManualReceiptById(id),
    getProductStockOptions(),
    getSettings(),
  ]);

  if (!receipt) notFound();

  const fees = deliveryFees(settings);
  const couriers = parseCourierCompanies(settings);
  const detailHref = `/admin/receipts/${receipt.id}`;

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <Link href="/admin/receipts" className="text-[12px] text-muted hover:text-ink">
          ← Receipts
        </Link>
        <span className="text-[12px] text-line-strong">/</span>
        <Link
          href={detailHref}
          className="font-mono text-[12px] text-muted hover:text-ink"
        >
          {receipt.receipt_no}
        </Link>
        <span className="text-[12px] text-line-strong">/</span>
        <span className="text-[12px] text-muted">Edit</span>
      </div>

      <PageHeader
        title={`Edit receipt ${receipt.receipt_no}`}
        description="Update the receipt header and item lines. The receipt number and created date stay unchanged."
        action={
          <Link href={detailHref} className="btn btn-secondary btn-sm">
            View receipt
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
          mode="edit"
          today={storeDayKey()}
          products={products}
          fees={fees}
          couriers={couriers}
          initial={{
            id: receipt.id,
            customer_name: receipt.customer_name,
            phone: receipt.phone,
            tracking_no: receipt.tracking_no,
            courier: receipt.courier,
            entry_date: receipt.entry_date,
            delivery_zone: receipt.delivery_zone,
            delivery_address: receipt.delivery_address,
            items: receipt.items.map((item) => ({
              product_id: item.product_id,
              size: item.size,
              color_id: item.color_id,
              qty: item.qty,
            })),
          }}
          returnTo={detailHref}
        />
      </section>
    </>
  );
}
