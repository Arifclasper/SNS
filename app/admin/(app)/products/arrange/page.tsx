import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { ProductArrangeList } from "@/components/admin/ProductArrangeList";
import { listProductsForArrange } from "@/lib/queries";

export const metadata = { title: "Arrange products" };

export default async function ArrangeProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const products = await listProductsForArrange();

  return (
    <>
      <div className="mb-4">
        <Link href="/admin/products" className="text-[12px] text-muted hover:text-ink">
          ← Products
        </Link>
      </div>

      <PageHeader
        title="Arrange products"
        description="This order controls All products, category pages and the homepage New Arrivals. The homepage grid is exactly the first 8 active products in this order; promotions only add badges and never move products. Drag rows or use the arrows, then save."
        action={
          <Link href="/admin/products" className="btn btn-secondary btn-sm">
            Back to products
          </Link>
        }
      />

      {sp.saved && (
        <div className="mb-5 rounded-[6px] border border-success/25 bg-success-soft px-4 py-3 text-[13px] text-success">
          Product order saved.
        </div>
      )}
      {sp.error && (
        <div className="mb-5 rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {sp.error}
        </div>
      )}

      <ProductArrangeList
        products={products.map((product) => ({
          id: product.id,
          name: product.name,
          sku: product.sku,
          image: product.image,
          stock: product.stock,
          status: product.status,
        }))}
      />
    </>
  );
}
