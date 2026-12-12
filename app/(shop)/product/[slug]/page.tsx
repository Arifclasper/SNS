import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MetaProductView } from "@/components/MetaProductView";
import { ProductCard } from "@/components/ProductCard";
import { ProductDetail } from "@/components/ProductDetail";
import { ProductReviews } from "@/components/ProductReviews";
import { SetWhatsAppProduct } from "@/components/whatsapp/FloatingWhatsApp";
import {
  getProductBySlug,
  getProductColors,
  getProductVariants,
  getSettings,
  listProductReviews,
  listProductSlugs,
} from "@/lib/queries";
import { preorderEnabled, promotionBadgesForProducts } from "@/lib/promotions";
import { listSuggestedRelatedProducts } from "@/lib/suggestion-queries";
import { parseSizes } from "@/lib/utils";

export const revalidate = 300;

export async function generateStaticParams() {
  const slugs = await listProductSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  return {
    title: product?.name ?? "Product",
    description: product?.description?.slice(0, 150),
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product || product.status !== "active") notFound();

  const settings = await getSettings();
  const [related, colors, variants, reviews] = await Promise.all([
    listSuggestedRelatedProducts(settings, product.id, product.category_id, 4),
    getProductColors(product.id),
    getProductVariants(product.id),
    listProductReviews(product.id),
  ]);
  const badgeMap = promotionBadgesForProducts(settings, [product, ...related]);

  return (
    <>
      <MetaProductView
        productId={product.id}
        name={product.name}
        price={product.price}
        category={product.category_name}
      />

      <SetWhatsAppProduct
        product={{
          name: product.name,
          sku: product.sku,
          price: product.price,
          slug: product.slug,
        }}
      />

      <div className="border-b border-line">
        <div className="mx-auto max-w-[1280px] px-5 py-4">
          <nav className="flex flex-wrap items-center gap-2 text-[12px] text-muted" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-ink">
              Home
            </Link>
            <span className="text-line-strong">/</span>
            {product.parent_slug && (
              <>
                <Link href={`/category/${product.parent_slug}`} className="hover:text-ink">
                  {product.parent_name}
                </Link>
                <span className="text-line-strong">/</span>
              </>
            )}
            <Link href={`/category/${product.category_slug}`} className="hover:text-ink">
              {product.category_name}
            </Link>
            <span className="text-line-strong">/</span>
            <span className="text-ink">{product.name}</span>
          </nav>
        </div>
      </div>

      <div className="mx-auto max-w-[1280px] px-5 py-10">
        <ProductDetail
          product={{
            id: product.id,
            name: product.name,
            slug: product.slug,
            sku: product.sku,
            description: product.description,
            notice: product.notice,
            notice_enabled: product.notice_enabled,
            price: product.price,
            compare_at_price: product.compare_at_price,
            image: product.image,
            video_urls: product.video_urls,
            stock: product.stock,
            low_stock_threshold: product.low_stock_threshold,
          }}
          categoryLabel={`${product.parent_name ? `${product.parent_name} · ` : ""}${product.category_name}`}
          sizes={parseSizes(product.sizes)}
          colors={colors.map((color) => ({
            id: color.id,
            name: color.name,
            image: color.image,
            stock: color.stock,
          }))}
          variants={variants}
          preorderEnabled={preorderEnabled(settings)}
          badges={badgeMap[product.id] ?? []}
        />

        <ProductReviews productId={product.id} reviews={reviews} />

        {related.length > 0 && (
          <section className="cv-auto mt-20 border-t border-line pt-12">
            <div className="flex items-end justify-between gap-4">
              <h2 className="font-display text-[28px] font-semibold text-ink">
                You may also like
              </h2>
              <Link
                href={`/category/${product.category_slug}`}
                className="text-[13px] text-muted link-underline hover:text-ink"
              >
                More in {product.category_name}
              </Link>
            </div>
            <div className="mt-8 grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-4">
              {related.map((item) => (
                <ProductCard
                  key={item.id}
                  product={item}
                  badges={badgeMap[item.id] ?? []}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
