import { AdminThemePicker } from "@/components/admin/AdminThemePicker";
import { PageHeader } from "@/components/admin/PageHeader";
import { ThemePicker } from "@/components/admin/ThemePicker";
import {
  ADMIN_THEMES,
  DEFAULT_ADMIN_THEME_ID,
  parseAdminThemeCustom,
  parseAdminThemeGif,
} from "@/lib/admin-theme";
import { getSettings } from "@/lib/queries";
import {
  DEFAULT_THEME_ID,
  STOREFRONT_THEMES,
  isStorefrontThemeId,
  parseStorefrontThemeCustom,
} from "@/lib/storefront-theme";

export const metadata = { title: "Appearance" };

export default async function AppearancePage({
  searchParams,
}: {
  searchParams: Promise<{
    saved?: string;
    adminSaved?: string;
    customised?: string;
  }>;
}) {
  const sp = await searchParams;
  const settings = await getSettings();
  const current = isStorefrontThemeId(settings.storefront_theme)
    ? settings.storefront_theme
    : DEFAULT_THEME_ID;

  return (
    <>
      <PageHeader
        title="Appearance"
        description="Choose how the customer storefront and your owner console look."
      />

      {sp.saved && (
        <div className="mb-5 rounded-[6px] border border-success/25 bg-success-soft px-4 py-3 text-[13px] text-success">
          Storefront theme saved.
          {sp.customised ? " Custom colours and fonts saved." : ""}
        </div>
      )}

      {sp.adminSaved && (
        <div className="mb-5 rounded-[6px] border border-success/25 bg-success-soft px-4 py-3 text-[13px] text-success">
          Admin theme saved.
          {sp.customised ? " Custom colours and fonts saved." : ""}
        </div>
      )}

      <section className="card p-5">
        <ThemePicker
          themes={STOREFRONT_THEMES}
          current={current}
          custom={parseStorefrontThemeCustom(settings)}
        />

        <p className="mt-5 border-t border-line pt-4 text-[12px] leading-relaxed text-muted">
          Dark presets switch the whole customer site to dark surfaces; images are
          unchanged. Custom colours and fonts apply to customer pages only and use
          fonts that are already loaded.
        </p>
      </section>

      <section className="card mt-5 p-5">
        <h2 className="text-[13px] font-semibold text-ink">Admin console theme</h2>
        <p className="mt-1 max-w-[70ch] text-[12px] leading-relaxed text-muted">
          Choose how your owner console looks. This never changes the customer
          storefront. Custom colours and fonts here apply to the console only.
        </p>

        <div className="mt-4">
          <AdminThemePicker
            themes={ADMIN_THEMES}
            current={settings.admin_theme ?? DEFAULT_ADMIN_THEME_ID}
            gif={parseAdminThemeGif(settings)}
            custom={parseAdminThemeCustom(settings)}
          />
        </div>
      </section>
    </>
  );
}
