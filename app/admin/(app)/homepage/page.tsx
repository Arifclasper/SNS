import Link from "next/link";
import { HomepageSettingsForm } from "@/components/admin/HomepageSettingsForm";
import { PageHeader } from "@/components/admin/PageHeader";
import { parseHeroSettings } from "@/lib/hero";
import { parseHomepageContent } from "@/lib/homepage-content";
import { getSettings, listProducts } from "@/lib/queries";
import { watermarkOpacity } from "@/lib/watermark";
import {
  CURRENCY_SYMBOL,
  HOMEPAGE_PRODUCT_PICKER_LIMIT,
  WELCOME_AUDIO_TEXT,
} from "@/lib/config";
import { deliveryFees } from "@/lib/delivery";

export const metadata = { title: "Homepage" };

export default async function HomepagePage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const sp = await searchParams;
  const settings = await getSettings();
  const hero = parseHeroSettings(settings);
  const content = parseHomepageContent(settings);
  const homepageWatermarkOpacity = watermarkOpacity(settings);
  const fees = deliveryFees(settings);
  const welcomeAudioText = settings.welcome_audio_text?.trim() || WELCOME_AUDIO_TEXT;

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
  }));

  return (
    <>
      <PageHeader
        title="Homepage content"
        description="Edit the landing-page text, buttons, info rows, promise cards, section headings and top announcement bar. You can also change the logo, background watermark, and choose a spoken welcome or uploaded background music."
        action={
          <Link href="/" target="_blank" className="btn btn-secondary btn-sm">
            Preview storefront ↗
          </Link>
        }
      />

      {sp.saved && (
        <div className="mb-5 rounded-[6px] border border-success/25 bg-success-soft px-4 py-3 text-[13px] text-success">
          Homepage content saved.
        </div>
      )}

      <section className="card p-5">
        <h2 className="text-[13px] font-semibold text-ink">Homepage content</h2>
        <p className="mt-1 text-[12px] text-muted">
          Write the welcome text, buttons, info rows and promise cards, rename the section
          headings, manage the top announcement bar, then choose the logo, watermark and
          landing audio. Pictures in the three boxes can be uploaded from your computer or
          pasted as image links.
        </p>
        <HomepageSettingsForm
          hero={hero}
          products={products}
          logo={settings.store_logo ?? ""}
          watermark={settings.homepage_watermark ?? ""}
          content={content}
          feesDhaka={fees.dhaka}
          feesOutside={fees.outside}
          currencySymbol={CURRENCY_SYMBOL}
          welcomeAudioText={welcomeAudioText}
          watermarkOpacity={homepageWatermarkOpacity}
        />
      </section>
    </>
  );
}
