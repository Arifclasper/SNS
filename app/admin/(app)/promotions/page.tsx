import { PageHeader } from "@/components/admin/PageHeader";
import { StockClearanceForm } from "@/components/admin/StockClearanceForm";
import { HOMEPAGE_PRODUCT_PICKER_LIMIT } from "@/lib/config";
import { parseStockClearance } from "@/lib/promotions";
import { getSettings, listProducts } from "@/lib/queries";

export const metadata = { title: "Promotions" };

export default async function PromotionsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const sp = await searchParams;
  const settings = await getSettings();
  const promotion = parseStockClearance(settings);

  const active = await listProducts({
    status: "active",
    perPage: HOMEPAGE_PRODUCT_PICKER_LIMIT,
    sort: "name-asc",
  });
  const products = active.rows.map((product) => ({
    id: product.id,
    name: product.name,
    image: product.image,
    slug: product.slug,
    price: product.price,
  }));
  const selected: [string, string] = [
    promotion.productIds[0] ?? "",
    promotion.productIds[1] ?? "",
  ];

  return (
    <>
      <PageHeader
        title="Stock clearance"
        description="Pick two active products to clear. When stock clearance mode is on, they replace the two small hero boxes, lead New Arrivals with a HOT OFFER badge, and the admin console switches to its fire theme."
      />

      {sp.saved && (
        <div className="mb-5 rounded-[6px] border border-success/25 bg-success-soft px-4 py-3 text-[13px] text-success">
          Stock clearance promotion saved.
        </div>
      )}

      {promotion.enabled && (
        <div className="admin-fire-badge mb-5 rounded-[6px] px-4 py-3 text-[13px] font-semibold shadow-sm">
          🔥 Fire mode is on — customers are seeing your hot offers.
        </div>
      )}

      <section className="card p-5">
        <h2 className="text-[13px] font-semibold text-ink">
          Stock clearance promotion
        </h2>
        <p className="mt-1 max-w-[70ch] text-[12px] leading-relaxed text-muted">
          Choose two active products. They are shown in the order picked: the first replaces
          the top-right hero box, the second replaces the slider box, and both appear first
          in New Arrivals. Turn the mode off to restore your regular homepage.
        </p>

        <StockClearanceForm
          products={products}
          enabled={promotion.enabled}
          selected={selected}
        />
      </section>
    </>
  );
}
