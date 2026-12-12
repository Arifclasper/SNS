/**
 * Curated admin-console themes. Presets keep the content area light for
 * readability while giving the sidebar, top bar and accents a distinct mood.
 * The custom GIF option paints only the sidebar and header.
 */

import {
  EMPTY_THEME_CUSTOM,
  hexWithAlpha,
  mixHex,
  resolveThemeTokens,
  themeCustomFromJson,
  themeFontStack,
  themeRadii,
  type ThemeCustom,
  type ThemeTokenBase,
} from "@/lib/storefront-theme";

export type AdminThemeSidebarMode = "light" | "dark";

export type AdminTheme = {
  id: string;
  name: string;
  tagline: string;
  sidebarMode: AdminThemeSidebarMode;
  swatches: [string, string, string, string];
  brand: string;
  brandHover: string;
  brandSoft: string;
  brandInk: string;
  /** Text on a filled brand surface (buttons). */
  onBrand: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentInk: string;
  pageBackground: string;
  sidebarBackground: string;
  topbarBackground: string;
};

export type AdminThemeGif = {
  url: string;
  /** 0-90 percent. */
  overlay: number;
  mode: "light" | "dark";
};

export type AdminThemeLook = {
  theme: AdminTheme;
  isCustomGif: boolean;
  sidebarInvert: boolean;
  topbarInvert: boolean;
  style: Record<string, string>;
};

export const DEFAULT_ADMIN_THEME_ID = "rose";
export const CUSTOM_GIF_THEME_ID = "custom-gif";

export const ADMIN_THEMES: AdminTheme[] = [
  {
    id: "rose",
    name: "Rose",
    tagline: "Soft blush, the original console",
    sidebarMode: "light",
    swatches: ["#c22f68", "#fde7f0", "#3d6fd6", "#fff6fa"],
    brand: "#c22f68",
    brandHover: "#a82458",
    brandSoft: "#fde7f0",
    brandInk: "#4a1730",
    onBrand: "#ffffff",
    accent: "#3d6fd6",
    accentHover: "#2f5fc4",
    accentSoft: "#e8f0ff",
    accentInk: "#1d3f8f",
    pageBackground:
      "radial-gradient(60rem 34rem at 88% -10%, rgb(253 231 240 / 0.65), transparent 60%), radial-gradient(42rem 26rem at 4% 4%, rgb(255 246 250 / 0.9), transparent 62%), linear-gradient(160deg, #fffdfd 0%, #fff6fa 100%)",
    sidebarBackground:
      "radial-gradient(24rem 18rem at 12% 0%, rgb(253 231 240 / 0.9), transparent 68%), linear-gradient(180deg, #fffdfd 0%, #fff6fa 52%, #fde7f0 100%)",
    topbarBackground: "rgb(255 253 253 / 0.9)",
  },
  {
    id: "fire",
    name: "Fire",
    tagline: "Warm embers, rose flame and a golden glow",
    sidebarMode: "light",
    swatches: ["#e11d48", "#ffe4e6", "#f97316", "#fff5f1"],
    brand: "#e11d48",
    brandHover: "#be123c",
    brandSoft: "#ffe4e6",
    brandInk: "#5c1024",
    onBrand: "#ffffff",
    accent: "#f97316",
    accentHover: "#ea580c",
    accentSoft: "#ffedd5",
    accentInk: "#7c2d12",
    pageBackground:
      "radial-gradient(48rem 28rem at 88% -10%, rgb(255 122 60 / 0.22), transparent 62%), radial-gradient(40rem 24rem at 4% 6%, rgb(255 46 99 / 0.14), transparent 64%), linear-gradient(180deg, #fff5f1 0%, #ffecef 46%, #ffe1d3 100%)",
    sidebarBackground:
      "radial-gradient(24rem 18rem at 12% 0%, rgb(255 145 90 / 0.5), transparent 68%), linear-gradient(180deg, #fff2ed 0%, #ffe2e6 52%, #ffd7c5 100%)",
    topbarBackground: "rgb(255 246 240 / 0.92)",
  },
  {
    id: "boss-lady",
    name: "Boss Lady",
    tagline: "Espresso, champagne gold and rose",
    sidebarMode: "dark",
    swatches: ["#b8862f", "#d6336c", "#241a20", "#fffaf3"],
    brand: "#b8862f",
    brandHover: "#9a6f22",
    brandSoft: "#f6ecd2",
    brandInk: "#4a3612",
    onBrand: "#1a120a",
    accent: "#d6336c",
    accentHover: "#b02a58",
    accentSoft: "#fde7f0",
    accentInk: "#5c1024",
    pageBackground:
      "radial-gradient(60rem 34rem at 88% -10%, rgb(247 236 210 / 0.85), transparent 60%), radial-gradient(42rem 26rem at 4% 4%, rgb(253 231 240 / 0.9), transparent 62%), linear-gradient(165deg, #fffaf3 0%, #fbf0e2 60%, #f7e7dd 100%)",
    sidebarBackground:
      "radial-gradient(24rem 18rem at 12% 0%, rgb(230 181 102 / 0.2), transparent 68%), linear-gradient(180deg, #141014 0%, #241a20 55%, #3a1d2a 100%)",
    topbarBackground: "rgb(255 250 243 / 0.92)",
  },
  {
    id: "midnight",
    name: "Midnight",
    tagline: "Deep navy with electric blue",
    sidebarMode: "dark",
    swatches: ["#60a5fa", "#172b4d", "#f472b6", "#f5f7fb"],
    brand: "#3b82f6",
    brandHover: "#2563eb",
    brandSoft: "#dbeafe",
    brandInk: "#12306e",
    onBrand: "#ffffff",
    accent: "#db2777",
    accentHover: "#be185d",
    accentSoft: "#fce7f3",
    accentInk: "#5b0f33",
    pageBackground:
      "radial-gradient(60rem 34rem at 92% -10%, rgb(219 234 254 / 0.85), transparent 60%), radial-gradient(44rem 26rem at 0% 8%, rgb(252 231 243 / 0.65), transparent 62%), linear-gradient(165deg, #f7f9fd 0%, #eef3fb 100%)",
    sidebarBackground:
      "radial-gradient(24rem 18rem at 12% 0%, rgb(96 165 250 / 0.2), transparent 68%), linear-gradient(180deg, #080d18 0%, #0e1830 55%, #172849 100%)",
    topbarBackground: "rgb(247 249 253 / 0.92)",
  },
  {
    id: "ocean",
    name: "Ocean",
    tagline: "Teal depths and a sea-glass glow",
    sidebarMode: "dark",
    swatches: ["#0f766e", "#e0f5f2", "#1d4ed8", "#f7fdfc"],
    brand: "#0f766e",
    brandHover: "#115e59",
    brandSoft: "#e0f5f2",
    brandInk: "#083f3b",
    onBrand: "#ffffff",
    accent: "#1d4ed8",
    accentHover: "#1e40af",
    accentSoft: "#e5edff",
    accentInk: "#172f6e",
    pageBackground:
      "radial-gradient(58rem 32rem at 88% -10%, rgb(224 245 242 / 0.9), transparent 60%), radial-gradient(42rem 26rem at 2% 6%, rgb(229 237 255 / 0.8), transparent 62%), linear-gradient(165deg, #fbfdfd 0%, #edf7f6 100%)",
    sidebarBackground:
      "radial-gradient(24rem 18rem at 12% 0%, rgb(45 212 191 / 0.2), transparent 68%), linear-gradient(180deg, #062624 0%, #0a3f3c 55%, #0d5a55 100%)",
    topbarBackground: "rgb(251 253 253 / 0.92)",
  },
  {
    id: "lavender",
    name: "Lavender",
    tagline: "Violet dusk and rose light",
    sidebarMode: "dark",
    swatches: ["#7c3aed", "#f0e9ff", "#db2777", "#fdfcff"],
    brand: "#7c3aed",
    brandHover: "#6d28d9",
    brandSoft: "#f0e9ff",
    brandInk: "#35146b",
    onBrand: "#ffffff",
    accent: "#db2777",
    accentHover: "#be185d",
    accentSoft: "#fde7f1",
    accentInk: "#5b0f33",
    pageBackground:
      "radial-gradient(58rem 32rem at 88% -10%, rgb(240 233 255 / 0.9), transparent 60%), radial-gradient(42rem 26rem at 2% 6%, rgb(253 231 241 / 0.75), transparent 62%), linear-gradient(165deg, #fdfcff 0%, #f5f0ff 100%)",
    sidebarBackground:
      "radial-gradient(24rem 18rem at 12% 0%, rgb(192 132 252 / 0.22), transparent 68%), linear-gradient(180deg, #1a0e2e 0%, #2c1650 55%, #40206f 100%)",
    topbarBackground: "rgb(253 252 255 / 0.92)",
  },
  {
    id: "emerald",
    name: "Emerald",
    tagline: "Forest green and warm gold",
    sidebarMode: "dark",
    swatches: ["#15803d", "#e4f5e9", "#b45309", "#fbfdfb"],
    brand: "#15803d",
    brandHover: "#166534",
    brandSoft: "#e4f5e9",
    brandInk: "#0d3b1c",
    onBrand: "#ffffff",
    accent: "#b45309",
    accentHover: "#92400e",
    accentSoft: "#fff1d6",
    accentInk: "#5c3205",
    pageBackground:
      "radial-gradient(58rem 32rem at 88% -10%, rgb(228 245 233 / 0.9), transparent 60%), radial-gradient(42rem 26rem at 2% 6%, rgb(255 241 214 / 0.7), transparent 62%), linear-gradient(165deg, #fbfdfb 0%, #eff8f1 100%)",
    sidebarBackground:
      "radial-gradient(24rem 18rem at 12% 0%, rgb(52 211 153 / 0.18), transparent 68%), linear-gradient(180deg, #071a10 0%, #0d2c1b 55%, #14442a 100%)",
    topbarBackground: "rgb(251 253 251 / 0.92)",
  },
];

const ADMIN_THEME_IDS = new Set(ADMIN_THEMES.map((theme) => theme.id));

export function getAdminTheme(id: string | null | undefined): AdminTheme {
  return (
    ADMIN_THEMES.find((theme) => theme.id === id) ??
    ADMIN_THEMES.find((theme) => theme.id === DEFAULT_ADMIN_THEME_ID)!
  );
}

export function isAdminThemeId(value: unknown): value is string {
  return typeof value === "string" && ADMIN_THEME_IDS.has(value);
}

/** Accepts https URLs, Cloudinary URLs and site-relative media paths. */
export function cleanAdminGifUrl(value: unknown): string {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw.slice(0, 500);
  try {
    const url = new URL(raw);
    if (url.protocol === "http:" || url.protocol === "https:") return raw.slice(0, 600);
  } catch {
    /* invalid */
  }
  return "";
}

export function parseAdminThemeGif(
  settings: Record<string, string | undefined>,
): AdminThemeGif | null {
  const url = cleanAdminGifUrl(settings.admin_theme_gif);
  if (!url) return null;

  const rawOverlay = Number(settings.admin_theme_gif_overlay);
  const overlay = Number.isFinite(rawOverlay)
    ? Math.min(90, Math.max(0, Math.trunc(rawOverlay)))
    : 70;

  return {
    url,
    overlay,
    mode: settings.admin_theme_gif_mode === "dark" ? "dark" : "light",
  };
}

export function parseAdminThemeCustom(
  settings: Record<string, string | undefined>,
): ThemeCustom {
  return themeCustomFromJson(settings.admin_theme_custom);
}

/** Light content-area base used for the live preview and custom merging. */
export function adminPreviewTokens(theme: AdminTheme): ThemeTokenBase {
  return {
    brand: theme.brand,
    brandHover: theme.brandHover,
    brandSoft: theme.brandSoft,
    brandInk: theme.brandInk,
    accent: theme.accent,
    accentHover: theme.accentHover,
    accentSoft: theme.accentSoft,
    accentInk: theme.accentInk,
    onBrand: theme.onBrand,
    ink: "#2b1622",
    inkSoft: "#5c3a4a",
    muted: "#7b5b6b",
    surface: "#fffdfd",
    raised: "#fff6fa",
    sunken: "#fbebf3",
    line: "#f3dce7",
    lineStrong: "#e7c3d5",
  };
}

export function adminThemeLook(
  themeId: string | null | undefined,
  gif: AdminThemeGif | null,
  custom: ThemeCustom = EMPTY_THEME_CUSTOM,
): AdminThemeLook {
  const wantsGif = themeId === CUSTOM_GIF_THEME_ID;
  const activeGif = wantsGif ? gif : null;
  const theme = getAdminTheme(wantsGif ? DEFAULT_ADMIN_THEME_ID : themeId);
  const isCustomGif = wantsGif && Boolean(activeGif);
  const sidebarInvert = isCustomGif
    ? activeGif!.mode === "dark"
    : theme.sidebarMode === "dark";
  const topbarInvert = isCustomGif && activeGif!.mode === "dark";
  const tokens = resolveThemeTokens(adminPreviewTokens(theme), custom);
  const sidebarBrand = sidebarInvert
    ? `color-mix(in srgb, ${tokens.brand} 55%, white)`
    : tokens.brand;
  const sidebarBrandHover = sidebarInvert
    ? `color-mix(in srgb, ${tokens.brandHover} 50%, white)`
    : tokens.brandHover;
  const overlay = activeGif
    ? activeGif.mode === "dark"
      ? `rgba(8, 6, 10, ${activeGif.overlay / 100})`
      : `rgba(255, 250, 244, ${activeGif.overlay / 100})`
    : "transparent";
  const gifLayer = activeGif
    ? `url("${activeGif.url.replace(/"/g, "%22")}")`
    : "none";
  const hasSurface = Boolean(custom.surface);
  const headingStack = themeFontStack(custom.headingFont);
  const bodyStack = themeFontStack(custom.bodyFont);
  const radii = themeRadii(custom.corners);

  const pageBackground = hasSurface
    ? [
        `radial-gradient(60rem 34rem at 88% -10%, ${hexWithAlpha(tokens.brand, 0.14)}, transparent 60%)`,
        `radial-gradient(42rem 26rem at 4% 4%, ${hexWithAlpha(tokens.accent, 0.1)}, transparent 62%)`,
        `linear-gradient(160deg, ${tokens.surface} 0%, ${mixHex(tokens.surface, tokens.brand, tokens.dark ? 0.08 : 0.045)} 100%)`,
      ].join(", ")
    : theme.pageBackground;
  const cardBackground = hasSurface
    ? `linear-gradient(155deg, ${tokens.surface} 0%, ${mixHex(tokens.surface, tokens.brand, tokens.dark ? 0.08 : 0.03)} 100%)`
    : "linear-gradient(155deg, #fffdfd 0%, #fff8fb 100%)";
  const tableHeadBackground = hasSurface
    ? `linear-gradient(90deg, ${tokens.raised}, ${tokens.brandSoft})`
    : "linear-gradient(90deg, #fff6fa, #fde7f0)";
  const rowStripe = hasSurface ? tokens.raised : "#fffbfd";
  const inputBackground = hasSurface ? tokens.surface : "#fffdfd";

  const style: Record<string, string> = {
    "--color-brand": tokens.brand,
    "--color-brand-hover": tokens.brandHover,
    "--color-brand-soft": tokens.brandSoft,
    "--color-brand-ink": tokens.brandInk,
    "--color-on-brand": tokens.onBrand,
    "--color-accent": tokens.accent,
    "--color-accent-hover": tokens.accentHover,
    "--color-accent-soft": tokens.accentSoft,
    "--color-accent-ink": tokens.accentInk,
    "--admin-sidebar-brand": sidebarBrand,
    "--admin-sidebar-brand-hover": sidebarBrandHover,
    "--admin-page-bg": pageBackground,
    "--admin-sidebar-bg": theme.sidebarBackground,
    "--admin-topbar-bg": theme.topbarBackground,
    "--admin-card-bg": cardBackground,
    "--admin-table-head-bg": tableHeadBackground,
    "--admin-row-stripe": rowStripe,
    "--admin-input-bg": inputBackground,
    "--admin-header-gif": gifLayer,
    "--admin-gif-overlay": overlay,
  };

  if (custom.ink) {
    style["--color-ink"] = tokens.ink;
    style["--color-ink-soft"] = tokens.inkSoft;
  }
  if (custom.muted) style["--color-muted"] = tokens.muted;
  if (hasSurface) {
    style["--color-surface"] = tokens.surface;
    style["--color-raised"] = tokens.raised;
    style["--color-sunken"] = tokens.sunken;
    style["--color-line"] = tokens.line;
    style["--color-line-strong"] = tokens.lineStrong;
  }
  if (headingStack) {
    style["--font-display"] = headingStack;
    style["--font-brand-serif"] = headingStack;
  }
  if (bodyStack) {
    style["--font-sans"] = bodyStack;
    style.fontFamily = "var(--font-sans)";
  }
  if (custom.corners !== "theme") {
    style["--radius-sm"] = radii.sm;
    style["--radius-md"] = radii.md;
    style["--radius-lg"] = radii.lg;
  }

  return {
    theme,
    isCustomGif,
    sidebarInvert,
    topbarInvert,
    style,
  };
}
