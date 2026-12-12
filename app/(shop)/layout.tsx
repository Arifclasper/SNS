import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { CartProvider } from "@/components/CartProvider";
import { MetaPixel } from "@/components/MetaPixel";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { DeferredWelcomeAudio } from "@/components/DeferredWelcomeAudio";
import { VisitorTracker } from "@/components/VisitorTracker";
import {
  FloatingWhatsApp,
  WhatsAppProvider,
} from "@/components/whatsapp/FloatingWhatsApp";
import { getCategoryTree, getSettings } from "@/lib/queries";
import {
  STORE_LOGO,
  STORE_NAME,
  STORE_SHORT_NAME,
  WELCOME_AUDIO_TEXT,
} from "@/lib/config";
import { announcementLines, parseHomepageContent } from "@/lib/homepage-content";
import { parseMetaSettings } from "@/lib/meta";
import { footerContent, storeContact } from "@/lib/settings";
import { storefrontTheme, themeStyleVariables, parseStorefrontThemeCustom } from "@/lib/storefront-theme";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  try {
    const settings = await getSettings();
    const storeName = settings.store_name?.trim() || STORE_NAME;
    const meta = parseMetaSettings(settings);
    return {
      title: { default: storeName, template: `%s · ${storeName}` },
      ...(meta.domainVerification
        ? { other: { "facebook-domain-verification": meta.domainVerification } }
        : {}),
    };
  } catch {
    return {
      title: { default: STORE_NAME, template: `%s · ${STORE_NAME}` },
    };
  }
}

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const [tree, settings] = await Promise.all([getCategoryTree(), getSettings()]);
  const logo = settings.store_logo?.trim() || STORE_LOGO;
  const storeName = settings.store_name?.trim() || STORE_NAME;
  const storeShortName = storeName.split(/\s+/)[0]?.trim() || STORE_SHORT_NAME;
  const contact = storeContact(settings);
  const footer = footerContent(settings);
  const theme = storefrontTheme(settings.storefront_theme);
  const themeVars = themeStyleVariables(
    theme,
    parseStorefrontThemeCustom(settings),
  ) as CSSProperties;
  const home = parseHomepageContent(settings);
  const announcement = announcementLines(home, settings);
  const meta = parseMetaSettings(settings);
  const welcomeAudioText = settings.welcome_audio_text?.trim() || WELCOME_AUDIO_TEXT;
  const nav = tree.map((cat) => ({
    id: cat.id,
    name: cat.name,
    slug: cat.slug,
    children: cat.children.map((child) => ({
      id: child.id,
      name: child.name,
      slug: child.slug,
    })),
  }));

  return (
    <CartProvider>
      <WhatsAppProvider number={contact.whatsapp}>
        <div
          className="flex min-h-screen flex-col bg-surface text-ink"
          style={themeVars}
          data-storefront-theme={theme.id}
          data-mode={theme.mode}
        >
          <SiteHeader
            categories={nav}
            logo={logo}
            storeName={storeName}
            storeShortName={storeShortName}
            announcement={announcement}
            trackButtonEnabled={home.trackButtonEnabled}
            facebookUrl={contact.facebook}
            instagramUrl={contact.instagram}
            whatsappUrl={contact.whatsappUrl}
            youtubeUrl={contact.youtube}
          />
          <main className="flex-1">{children}</main>
          <SiteFooter
            categories={tree.map((c) => ({ name: c.name, slug: c.slug }))}
            logo={logo}
            storeName={storeName}
            storeShortName={storeShortName}
            contact={contact}
            footer={footer}
          />
          <DeferredWelcomeAudio
            mode={home.audio.mode}
            text={welcomeAudioText}
            musicUrl={home.audio.musicUrl}
            volume={home.audio.volume}
            loop={home.audio.loop}
          />
          <FloatingWhatsApp />
          <VisitorTracker />
          <MetaPixel pixelId={meta.pixelId} enabled={meta.enabled} />
        </div>
      </WhatsAppProvider>
    </CartProvider>
  );
}
