"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Setting } from "@/lib/models";
import { ready } from "@/lib/mongoose";
import { isAuthed } from "@/lib/auth";
import {
  THEME_CUSTOM_FIELDS,
  isStorefrontThemeId,
  serializeThemeCustom,
  validateThemeCustom,
  type ThemeCustom,
} from "@/lib/storefront-theme";
import {
  CUSTOM_GIF_THEME_ID,
  cleanAdminGifUrl,
  isAdminThemeId,
} from "@/lib/admin-theme";

export type ThemeActionState = { error?: string };

const MAX_THEME_CUSTOM_JSON = 2000;

async function requireAdmin() {
  if (!(await isAuthed())) redirect("/admin/login");
}

function readCustom(
  formData: FormData,
): { ok: true; custom: ThemeCustom } | { ok: false; error: string } {
  return validateThemeCustom({
    brand: formData.get(THEME_CUSTOM_FIELDS.brand),
    accent: formData.get(THEME_CUSTOM_FIELDS.accent),
    surface: formData.get(THEME_CUSTOM_FIELDS.surface),
    ink: formData.get(THEME_CUSTOM_FIELDS.ink),
    muted: formData.get(THEME_CUSTOM_FIELDS.muted),
    headingFont: formData.get(THEME_CUSTOM_FIELDS.headingFont),
    bodyFont: formData.get(THEME_CUSTOM_FIELDS.bodyFont),
    corners: formData.get(THEME_CUSTOM_FIELDS.corners),
  });
}

function customJson(custom: ThemeCustom): string | null {
  const json = serializeThemeCustom(custom);
  return json.length > MAX_THEME_CUSTOM_JSON ? null : json;
}

export async function saveStorefrontThemeWithCustom(
  _prev: ThemeActionState,
  formData: FormData,
): Promise<ThemeActionState> {
  await requireAdmin();
  await ready();

  const theme = String(formData.get("theme") ?? "").trim();
  if (!isStorefrontThemeId(theme)) {
    return { error: "Choose a theme first." };
  }

  const parsed = readCustom(formData);
  if (!parsed.ok) return { error: parsed.error };
  const json = customJson(parsed.custom);
  if (!json) return { error: "The custom theme is too large to save." };

  await Setting.updateOne(
    { _id: "storefront_theme" },
    { $set: { value: theme } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "storefront_theme_custom" },
    { $set: { value: json } },
    { upsert: true },
  );

  revalidatePath("/", "layout");
  revalidatePath("/admin/appearance");
  redirect("/admin/appearance?saved=1&customised=1");
}

export async function saveAdminThemeWithCustom(
  _prev: ThemeActionState,
  formData: FormData,
): Promise<ThemeActionState> {
  await requireAdmin();
  await ready();

  const rawTheme = String(formData.get("admin_theme") ?? "").trim();
  const themeId =
    rawTheme === CUSTOM_GIF_THEME_ID
      ? CUSTOM_GIF_THEME_ID
      : isAdminThemeId(rawTheme)
        ? rawTheme
        : "";

  if (!themeId) return { error: "Choose an admin theme." };

  const gifUrl = cleanAdminGifUrl(formData.get("admin_theme_gif"));
  const rawOverlay = Number(formData.get("admin_theme_gif_overlay") || 70);
  const overlay = Number.isFinite(rawOverlay)
    ? Math.min(90, Math.max(0, Math.trunc(rawOverlay)))
    : 70;
  const mode = formData.get("admin_theme_gif_mode") === "dark" ? "dark" : "light";

  if (themeId === CUSTOM_GIF_THEME_ID && !gifUrl) {
    return { error: "Upload or paste a GIF for the custom theme." };
  }

  const parsed = readCustom(formData);
  if (!parsed.ok) return { error: parsed.error };
  const json = customJson(parsed.custom);
  if (!json) return { error: "The custom theme is too large to save." };

  const entries: [string, string][] = [
    ["admin_theme", themeId],
    ["admin_theme_gif", gifUrl],
    ["admin_theme_gif_overlay", String(overlay)],
    ["admin_theme_gif_mode", mode],
    ["admin_theme_custom", json],
  ];

  for (const [key, value] of entries) {
    await Setting.updateOne({ _id: key }, { $set: { value } }, { upsert: true });
  }

  revalidatePath("/admin", "layout");
  revalidatePath("/admin/appearance");
  redirect("/admin/appearance?adminSaved=1&customised=1");
}
