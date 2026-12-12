import { PageHeader } from "@/components/admin/PageHeader";
import { PromotionsForm } from "@/components/admin/PromotionsForm";
import { SuggestionSettingsForm } from "@/components/admin/SuggestionSettingsForm";
import { HOMEPAGE_PRODUCT_PICKER_LIMIT } from "@/lib/config";
import { parsePromotions } from "@/lib/promotions";
import { getSettings, listProducts } from "@/lib/queries";
import { parseProductSuggestions } from "@/lib/suggestions";

export const metadata = { title: "Promotions" };

export default async function PromotionsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const sp = await searchParams;
  const settings = await getSettings();
  const promotions = parsePromotions(settings);
  const suggestions = parseProductSuggestions(settings);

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

  return (
    <>
      <PageHeader
        title="Promotions"
        description="Manage storefront badges, free delivery and pre-orders, and choose the suggestion products shown in the cart and on product pages."
      />

      {sp.saved && (
        <div className="mb-5 rounded-[6px] border border-success/25 bg-success-soft px-4 py-3 text-[13px] text-success">
          {sp.saved === "suggestions"
            ? "Product suggestions saved."
            : "Promotions saved."}
        </div>
      )}

      <section className="card p-5">
        <h2 className="text-[13px] font-semibold text-ink">Promotion manager</h2>
        <p className="mt-1 max-w-[70ch] text-[12px] leading-relaxed text-muted">
          Promotion badges appear on product cards across the storefront. Multiple
          badges stack on one product in a fixed order, and products always keep
          their arrange order.
        </p>

        <PromotionsForm promotions={promotions} products={products} />
      </section>

      <section className="card mt-5 p-5">
        <h2 className="text-[13px] font-semibold text-ink">
          Product suggestions
        </h2>
        <p className="mt-1 max-w-[70ch] text-[12px] leading-relaxed text-muted">
          Choose the products shown in the cart&apos;s &ldquo;Add more for you&rdquo;
          strip and on product pages under &ldquo;You may also like&rdquo;. They
          appear in the order picked. Leave the list empty to keep automatic
          suggestions.
        </p>

        <SuggestionSettingsForm
          products={products}
          enabled={suggestions.enabled}
          productIds={suggestions.productIds}
        />
      </section>
    </>
  );
}
