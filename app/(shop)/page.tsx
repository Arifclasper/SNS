import Link from "next/link";
import { HeroCollage } from "@/components/HeroCollage";
import { HeroWatermark } from "@/components/HeroWatermark";
import { watermarkImageSources } from "@/lib/images";
import { LazyReviews } from "@/components/LazyReviews";
import { ProductCard } from "@/components/ProductCard";
import { SmartImage } from "@/components/SmartImage";
import { parseHeroSettings, resolveHero } from "@/lib/hero";
import { parseHomepageContent } from "@/lib/homepage-content";
import { promotionBadgesForProducts } from "@/lib/promotions";
import { watermarkOpacity } from "@/lib/watermark";
import {
  getCategoryTree,
  getNewArrivals,
  getProductsByIds,
  getSettings,
  listActiveReviews,
} from "@/lib/queries";
import { gradientFor } from "@/lib/utils";
import { NEW_ARRIVALS_LIMIT } from "@/lib/config";

export const revalidate = 300;

export default async function HomePage() {
  const [tree, arrivals, settings, reviews] = await Promise.all([
    getCategoryTree(),
    getNewArrivals(NEW_ARRIVALS_LIMIT),
    getSettings(),
    listActiveReviews(12),
  ]);

  const hero = parseHeroSettings(settings);
  const content = parseHomepageContent(settings);
  const watermark = settings.homepage_watermark?.trim() ?? "";
  const watermarkOpacityValue = watermarkOpacity(settings);
  const showWatermark = Boolean(watermark) && watermarkOpacityValue > 0;
  const watermarkSources = showWatermark ? watermarkImageSources(watermark) : null;
  const highlights = content.highlights.filter(
    (item) => item.enabled && (item.label || item.value),
  );
  const promises = content.promises.filter((item) => item.enabled);
  const categoriesSection = content.sections.categories;
  const arrivalsSection = content.sections.arrivals;
  const reviewsSection = content.sections.reviews;
  const heroIds = [
    ...(hero.upcoming.productId ? [hero.upcoming.productId] : []),
    ...hero.carousel
      .map((slide) => slide.productId)
      .filter((id): id is string => id !== null),
  ];
  const heroProducts = await getProductsByIds(heroIds);
  const resolvedHero = resolveHero(
    hero,
    new Map(heroProducts.map((product) => [product.id, product])),
    arrivals,
  );

  // Homepage order is exactly the owner's arrange order: promotions only add
  // badges, they never pin or reorder products.
  const arrivalProducts = arrivals.slice(0, NEW_ARRIVALS_LIMIT);
  const badges = promotionBadgesForProducts(settings, arrivalProducts);

  const reviewPhotos = reviews.flatMap((review) =>
    (review.images ?? []).map((src) => ({
      src,
      name: review.name,
      text: review.text,
      rating: review.rating,
    })),
  );

  return (
    <>
      {watermarkSources && (
        <>
          <link
            rel="preload"
            as="image"
            href={watermarkSources.imageSrc}
            imageSrcSet={watermarkSources.mobileSrcSet ?? watermarkSources.imageSrcSet}
            imageSizes="100vw"
            media="(max-width: 640px)"
            fetchPriority="high"
          />
          <link
            rel="preload"
            as="image"
            href={watermarkSources.imageSrc}
            imageSrcSet={watermarkSources.imageSrcSet}
            imageSizes="100vw"
            media="(min-width: 641px)"
            fetchPriority="high"
          />
        </>
      )}

      {/* Hero */}
      <section
        className={`watercolor-band relative isolate overflow-hidden border-b border-line ${
          showWatermark ? "hero-watermark-band" : "splash-bg"
        }`}
      >
        {showWatermark && (
          <HeroWatermark image={watermark} opacity={watermarkOpacityValue} />
        )}
        <div className="relative mx-auto grid max-w-[1280px] items-center gap-12 px-5 py-16 lg:grid-cols-2 lg:py-24">
          <div>
            {content.kicker && (
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand">
                {content.kicker}
              </p>
            )}
            {content.heading && (
              <h1
                className={`${
                  content.kicker ? "mt-5 " : ""
                }whitespace-pre-line font-display text-[52px] font-semibold leading-[0.98] tracking-[-0.03em] text-ink sm:text-[64px]`}
              >
                {content.heading}
              </h1>
            )}
            {content.subtitle && (
              <p
                className={`${
                  content.heading ? "mt-6" : content.kicker ? "mt-5" : ""
                } max-w-[42ch] text-[15px] leading-relaxed text-ink-soft`}
              >
                {content.subtitle}
              </p>
            )}
            {(content.primary.enabled && content.primary.label) ||
            (content.secondary.enabled && content.secondary.label) ? (
              <div className="mt-9 flex flex-wrap gap-3">
                {content.primary.enabled && content.primary.label && (
                  <Link href={content.primary.href} className="btn btn-primary btn-lg">
                    {content.primary.label}
                  </Link>
                )}
                {content.secondary.enabled && content.secondary.label && (
                  <Link href={content.secondary.href} className="btn btn-secondary btn-lg">
                    {content.secondary.label}
                  </Link>
                )}
              </div>
            ) : null}

            {highlights.length > 0 && (
              <dl className="mt-12 flex flex-wrap gap-x-10 gap-y-4 border-t border-line pt-6">
                {highlights.map((item, index) => (
                  <div key={`${item.label}-${index}`}>
                    {item.label && (
                      <dt className="text-[11px] uppercase tracking-[0.12em] text-muted">
                        {item.label}
                      </dt>
                    )}
                    {item.value && (
                      <dd className="mt-0.5 text-[13px] text-ink-soft">{item.value}</dd>
                    )}
                  </div>
                ))}
              </dl>
            )}
          </div>

          <HeroCollage
            offer={resolvedHero.offer}
            upcoming={resolvedHero.upcoming}
            slides={resolvedHero.slides}
          />
        </div>
      </section>

      {/* Categories */}
      <section className="cv-auto mx-auto max-w-[1280px] px-5 py-16">
        <div className="flex items-end justify-between gap-4">
          <div>
            {categoriesSection.eyebrow && (
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">
                {categoriesSection.eyebrow}
              </p>
            )}
            {categoriesSection.heading && (
              <h2 className="mt-2 font-display text-[32px] font-semibold text-ink">
                {categoriesSection.heading}
              </h2>
            )}
          </div>
          {categoriesSection.linkLabel && (
            <Link href="/products" className="text-[13px] text-muted link-underline hover:text-brand">
              {categoriesSection.linkLabel}
            </Link>
          )}
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-3">
          {tree.map((cat) => {
            const [from, to] = gradientFor(cat.name);
            return (
              <Link
                key={cat.id}
                href={`/category/${cat.slug}`}
                className="group relative aspect-[4/3] overflow-hidden rounded-[18px] border border-white/70 shadow-[0_24px_50px_-34px_rgba(92,58,74,0.55)] transition-transform duration-300 hover:-translate-y-1"
                style={{ background: `linear-gradient(150deg, ${from}, ${to})` }}
              >
                {cat.image ? (
                  <>
                    <SmartImage
                      src={cat.image}
                      alt=""
                      decorative
                      sizes="(min-width:768px) 33vw, 100vw"
                      loading="lazy"
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-ink/55 via-ink/5 to-transparent" />
                  </>
                ) : (
                  <div className="absolute inset-0 opacity-45" style={{ background: "radial-gradient(circle at 25% 20%, rgba(255,255,255,.7), transparent 52%)" }} />
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/70 via-ink/25 to-transparent p-5 pt-14">
                  <h3 className="font-display text-2xl font-semibold text-white">{cat.name}</h3>
                  <p className="mt-0.5 text-[12px] text-white/80">
                    {cat.totalCount} {cat.totalCount === 1 ? "product" : "products"}
                  </p>
                </div>
                <span className="absolute right-5 top-5 flex h-8 w-8 items-center justify-center rounded-full bg-white/75 text-ink opacity-0 backdrop-blur transition-opacity group-hover:opacity-100">
                  →
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* New arrivals */}
      <section className="cv-auto border-t border-line bg-raised">
        <div className="mx-auto max-w-[1280px] px-5 py-16">
          <div className="flex items-end justify-between gap-4">
            <div>
              {arrivalsSection.eyebrow && (
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">
                  {arrivalsSection.eyebrow}
                </p>
              )}
              {arrivalsSection.heading && (
                <h2 className="mt-2 font-display text-[32px] font-semibold text-ink">
                  {arrivalsSection.heading}
                </h2>
              )}
            </div>
            {arrivalsSection.linkLabel && (
              <Link href="/products" className="text-[13px] text-muted link-underline hover:text-brand">
                {arrivalsSection.linkLabel}
              </Link>
            )}
          </div>

          <div className="mt-8 grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-3 xl:grid-cols-4">
            {arrivalProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                badges={badges[product.id] ?? []}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Promise */}
      {promises.length > 0 && (
        <section className="cv-auto mx-auto max-w-[1280px] px-5 py-16">
          <div className="grid gap-8 sm:grid-cols-3">
            {promises.map((item, index) => (
              <div key={`${item.title}-${index}`} className="border-t-2 border-brand pt-5">
                {item.title && (
                  <h3 className="text-[15px] font-semibold text-ink">{item.title}</h3>
                )}
                {item.body && (
                  <p className="mt-2 text-[13px] leading-relaxed text-muted">{item.body}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {reviews.length > 0 && (
        <section className="cv-auto border-t border-line bg-raised">
          <div className="mx-auto max-w-[1280px] px-5 py-16">
            <div className="mx-auto max-w-[620px] text-center">
              {reviewsSection.eyebrow && (
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">
                  {reviewsSection.eyebrow}
                </p>
              )}
              {reviewsSection.heading && (
                <h2 className="mt-2 font-display text-[32px] font-semibold text-ink">
                  {reviewsSection.heading}
                </h2>
              )}
              {reviewsSection.subtitle && (
                <p className="mt-2 text-[13px] leading-relaxed text-muted">
                  {reviewsSection.subtitle}
                </p>
              )}
            </div>

            <LazyReviews reviews={reviews} photos={reviewPhotos} />
          </div>
        </section>
      )}
    </>
  );
}
