import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/PageHeader";
import { OrderEditForm } from "@/components/admin/OrderEditForm";
import { getOrderById, getOrderItems, getProductStockOptions, getSettings } from "@/lib/queries";
import { deliveryFees } from "@/lib/delivery";
import { parseDeliveryOffer } from "@/lib/delivery-offer";

export const metadata = { title: "Edit order" };

export default async function EditOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;

  const order = await getOrderById(id);
  if (!order) notFound();

  const detailHref = `/admin/orders/${order.id}`;

  if (order.status === "cancelled") {
    return (
      <>
        <div className="mb-4 flex items-center gap-3">
          <Link href="/admin/orders" className="text-[12px] text-muted hover:text-ink">
            ← Orders
          </Link>
          <span className="text-[12px] text-line-strong">/</span>
          <Link
            href={detailHref}
            className="font-mono text-[12px] text-muted hover:text-ink"
          >
            {order.code}
          </Link>
          <span className="text-[12px] text-line-strong">/</span>
          <span className="text-[12px] text-muted">Edit</span>
        </div>

        <PageHeader
          title={`Edit order ${order.code}`}
          description="Cancelled orders cannot be edited."
          action={
            <Link href={detailHref} className="btn btn-secondary btn-sm">
              Back to order
            </Link>
          }
        />

        <section className="card max-w-[640px] p-5">
          <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
            This order is cancelled. Reactivate it from the order page before editing
            its items or delivery details.
          </div>
          <Link href={detailHref} className="btn btn-primary btn-sm mt-4">
            Go to order {order.code}
          </Link>
        </section>
      </>
    );
  }

  const items = await getOrderItems(order.id);
  const [products, settings] = await Promise.all([
    getProductStockOptions(),
    getSettings(),
  ]);
  const fees = deliveryFees(settings);
  const deliveryOffer = parseDeliveryOffer(settings);

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <Link href="/admin/orders" className="text-[12px] text-muted hover:text-ink">
          ← Orders
        </Link>
        <span className="text-[12px] text-line-strong">/</span>
        <Link
          href={detailHref}
          className="font-mono text-[12px] text-muted hover:text-ink"
        >
          {order.code}
        </Link>
        <span className="text-[12px] text-line-strong">/</span>
        <span className="text-[12px] text-muted">Edit</span>
      </div>

      <PageHeader
        title={`Edit order ${order.code}`}
        description="Update the customer details, delivery area and item lines. Stock is adjusted when the changes are saved."
        action={
          <Link href={detailHref} className="btn btn-secondary btn-sm">
            Back to order
          </Link>
        }
      />

      {(order.has_preorder || items.some((item) => item.preorder)) && (
        <div className="mb-5 max-w-[920px] rounded-[6px] border border-warning/25 bg-warning-soft px-4 py-3 text-[12px] font-medium leading-relaxed text-warning">
          Some lines were pre-orders and never reserved stock. Saving changes
          re-checks every replacement line; sold-out products stay pre-orders while
          the global Pre-order switch is on.
        </div>
      )}

      <section className="card max-w-[920px] p-5">
        <OrderEditForm
          initial={{ ...order, items }}
          products={products}
          fees={fees}
          deliveryOffer={deliveryOffer}
          returnTo={detailHref}
          error={sp.error}
        />
      </section>
    </>
  );
}
