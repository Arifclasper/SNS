import type { Metadata } from "next";
import { Catalog } from "@/components/Catalog";
import { promotionBadgesForProducts } from "@/lib/promotions";
import { getCategoryTree, getSettings, listProducts } from "@/lib/queries";
import { STOREFRONT_PAGE_SIZE } from "@/lib/config";

export const metadata: Metadata = { title: "All products" };

const STOREFRONT_SORTS = new Set(["manual", "newest", "name-asc", "price-asc", "price-desc"]);

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const sortParam = typeof sp.sort === "string" ? sp.sort : "";
  const sort = STOREFRONT_SORTS.has(sortParam) ? sortParam : "manual";
  const page = Math.max(1, Number(sp.page) || 1);
  const [tree, result, settings] = await Promise.all([
    getCategoryTree(),
    listProducts({
      sort,
      page,
      perPage: STOREFRONT_PAGE_SIZE,
      status: "active",
    }),
    getSettings(),
  ]);
  const badges = promotionBadgesForProducts(settings, result.rows);

  return (
    <Catalog
      title="All products"
      description="Everything currently in the collection, in our featured order."
      crumbs={[{ label: "Home", href: "/" }, { label: "All products" }]}
      tree={tree}
      products={result.rows}
      badges={badges}
      total={result.total}
      basePath="/products"
      page={result.page}
      pages={result.pages}
      querySuffix={`sort=${sort}`}
    />
  );
}
