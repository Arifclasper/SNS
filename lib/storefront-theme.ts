/**
 * Curated customer-storefront themes. Every value is a plain CSS color so the
 * shop layout can override the design tokens scoped to the storefront only -
 * the admin console keeps its own look.
 */

export type StorefrontThemeMode = "light" | "dark";

export type StorefrontTheme = {
  id: string;
  name: string;
  mode: StorefrontThemeMode;
  /** Four representative colors for the admin preview. */
  swatches: [string, string, string, string];
  brand: string;
  brandHover: string;
  brandSoft: string;
  brandInk: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentInk: string;
  /** Text on a filled brand surface (button, badge). */
  onBrand: string;
  ink: string;
  inkSoft: string;
  muted: string;
  surface: string;
  raised: string;
  sunken: string;
  line: string;
  lineStrong: string;
  /** Dark/strong surface for the footer and dark buttons. */
  strong: string;
  onStrong: string;
};

export const DEFAULT_THEME_ID = "rose";

export const STOREFRONT_THEMES: StorefrontTheme[] = [
  {
    id: "rose",
    name: "Rose",
    mode: "light",
    swatches: ["#c22f68", "#fde7f0", "#3d6fd6", "#fffdfd"],
    brand: "#c22f68",
    brandHover: "#a82458",
    brandSoft: "#fde7f0",
    brandInk: "#4a1730",
    accent: "#3d6fd6",
    accentHover: "#2f5fc4",
    accentSoft: "#e8f0ff",
    accentInk: "#1d3f8f",
    onBrand: "#ffffff",
    ink: "#2b1622",
    inkSoft: "#5c3a4a",
    muted: "#7b5b6b",
    surface: "#fffdfd",
    raised: "#fff6fa",
    sunken: "#fbebf3",
    line: "#f3dce7",
    lineStrong: "#e7c3d5",
    strong: "#2b1622",
    onStrong: "#ffffff",
  },
  {
    id: "sky",
    name: "Sky",
    mode: "light",
    swatches: ["#2563eb", "#e6efff", "#e11d48", "#fbfdff"],
    brand: "#2563eb",
    brandHover: "#1d4ed8",
    brandSoft: "#e6efff",
    brandInk: "#12306e",
    accent: "#e11d48",
    accentHover: "#be123c",
    accentSoft: "#ffe7ed",
    accentInk: "#5c1024",
    onBrand: "#ffffff",
    ink: "#16233b",
    inkSoft: "#3d4f6e",
    muted: "#64748b",
    surface: "#fbfdff",
    raised: "#f2f7ff",
    sunken: "#e9f1fb",
    line: "#dbe6f5",
    lineStrong: "#c4d5ea",
    strong: "#10233f",
    onStrong: "#ffffff",
  },
  {
    id: "lavender",
    name: "Lavender",
    mode: "light",
    swatches: ["#7c3aed", "#f0e9ff", "#db2777", "#fdfcff"],
    brand: "#7c3aed",
    brandHover: "#6d28d9",
    brandSoft: "#f0e9ff",
    brandInk: "#35146b",
    accent: "#db2777",
    accentHover: "#be185d",
    accentSoft: "#fde7f1",
    accentInk: "#5b0f33",
    onBrand: "#ffffff",
    ink: "#271f36",
    inkSoft: "#4c4160",
    muted: "#6f6683",
    surface: "#fdfcff",
    raised: "#f8f4ff",
    sunken: "#f1ebfb",
    line: "#e7def5",
    lineStrong: "#d5c6ea",
    strong: "#241833",
    onStrong: "#ffffff",
  },
  {
    id: "peach",
    name: "Peach",
    mode: "light",
    swatches: ["#ea580c", "#ffeadf", "#e11d48", "#fffdfb"],
    brand: "#ea580c",
    brandHover: "#c2410c",
    brandSoft: "#ffeadf",
    brandInk: "#6b2207",
    accent: "#e11d48",
    accentHover: "#be123c",
    accentSoft: "#ffe5ea",
    accentInk: "#5c1021",
    onBrand: "#ffffff",
    ink: "#30201a",
    inkSoft: "#59453c",
    muted: "#7a6459",
    surface: "#fffdfb",
    raised: "#fff6f0",
    sunken: "#fdeee5",
    line: "#f5e0d3",
    lineStrong: "#eccab8",
    strong: "#2c1b14",
    onStrong: "#ffffff",
  },
  {
    id: "sage",
    name: "Sage",
    mode: "light",
    swatches: ["#15803d", "#e4f5e9", "#b45309", "#fbfdfb"],
    brand: "#15803d",
    brandHover: "#166534",
    brandSoft: "#e4f5e9",
    brandInk: "#0d3b1c",
    accent: "#b45309",
    accentHover: "#92400e",
    accentSoft: "#fff1d6",
    accentInk: "#5c3205",
    onBrand: "#ffffff",
    ink: "#1c2a20",
    inkSoft: "#405345",
    muted: "#647a6b",
    surface: "#fbfdfb",
    raised: "#f2faf4",
    sunken: "#e9f5ec",
    line: "#d9eadf",
    lineStrong: "#c0dcc9",
    strong: "#14261a",
    onStrong: "#ffffff",
  },
  {
    id: "ocean",
    name: "Ocean",
    mode: "light",
    swatches: ["#0f766e", "#e0f5f2", "#1d4ed8", "#fbfdfd"],
    brand: "#0f766e",
    brandHover: "#115e59",
    brandSoft: "#e0f5f2",
    brandInk: "#083f3b",
    accent: "#1d4ed8",
    accentHover: "#1e40af",
    accentSoft: "#e5edff",
    accentInk: "#172f6e",
    onBrand: "#ffffff",
    ink: "#172a2f",
    inkSoft: "#3d565c",
    muted: "#5f7a80",
    surface: "#fbfdfd",
    raised: "#f0fafa",
    sunken: "#e4f4f3",
    line: "#d5eaea",
    lineStrong: "#bcdcdb",
    strong: "#0e2427",
    onStrong: "#ffffff",
  },
  {
    id: "midnight",
    name: "Midnight",
    mode: "dark",
    swatches: ["#60a5fa", "#172b4d", "#f472b6", "#0b1220"],
    brand: "#60a5fa",
    brandHover: "#93c5fd",
    brandSoft: "#172b4d",
    brandInk: "#dbeafe",
    accent: "#f472b6",
    accentHover: "#f9a8d4",
    accentSoft: "#3a1830",
    accentInk: "#fce7f3",
    onBrand: "#08111f",
    ink: "#e5edf8",
    inkSoft: "#b9c7da",
    muted: "#8fa1b8",
    surface: "#0b1220",
    raised: "#111a2c",
    sunken: "#0f1728",
    line: "#233149",
    lineStrong: "#33445f",
    strong: "#050a12",
    onStrong: "#f8fafc",
  },
  {
    id: "velvet",
    name: "Velvet",
    mode: "dark",
    swatches: ["#f472b6", "#3b122b", "#c084fc", "#140a10"],
    brand: "#f472b6",
    brandHover: "#f9a8d4",
    brandSoft: "#3b122b",
    brandInk: "#fce7f3",
    accent: "#c084fc",
    accentHover: "#d8b4fe",
    accentSoft: "#2c1645",
    accentInk: "#f3e8ff",
    onBrand: "#1a0712",
    ink: "#f5eaf0",
    inkSoft: "#d6bccd",
    muted: "#a98b9d",
    surface: "#140a10",
    raised: "#1f1018",
    sunken: "#190c13",
    line: "#3a2030",
    lineStrong: "#513044",
    strong: "#0a0508",
    onStrong: "#ffffff",
  },
  {
    id: "ember",
    name: "Ember",
    mode: "dark",
    swatches: ["#fb7185", "#401423", "#fb923c", "#150d0d"],
    brand: "#fb7185",
    brandHover: "#fda4af",
    brandSoft: "#401423",
    brandInk: "#ffe4e6",
    accent: "#fb923c",
    accentHover: "#fdba74",
    accentSoft: "#3d210c",
    accentInk: "#ffedd5",
    onBrand: "#1c0808",
    ink: "#f7ece8",
    inkSoft: "#d8c1b8",
    muted: "#ad948a",
    surface: "#150d0d",
    raised: "#211414",
    sunken: "#1a1010",
    line: "#3d2525",
    lineStrong: "#563636",
    strong: "#0c0606",
    onStrong: "#ffffff",
  },
  {
    id: "forest-night",
    name: "Forest Night",
    mode: "dark",
    swatches: ["#34d399", "#0f3b2c", "#facc15", "#0a1410"],
    brand: "#34d399",
    brandHover: "#6ee7b7",
    brandSoft: "#0f3b2c",
    brandInk: "#d1fae5",
    accent: "#facc15",
    accentHover: "#fde047",
    accentSoft: "#3b330d",
    accentInk: "#fef9c3",
    onBrand: "#06110c",
    ink: "#e9f5ee",
    inkSoft: "#bdd6c8",
    muted: "#8fae9c",
    surface: "#0a1410",
    raised: "#101f19",
    sunken: "#0d1913",
    line: "#213a2f",
    lineStrong: "#315144",
    strong: "#050b08",
    onStrong: "#ffffff",
  },
];

export const THEME_IDS = new Set(STOREFRONT_THEMES.map((theme) => theme.id));

export function isStorefrontThemeId(value: unknown): value is string {
  return typeof value === "string" && THEME_IDS.has(value);
}

export function storefrontTheme(id: string | null | undefined): StorefrontTheme {
  return (
    STOREFRONT_THEMES.find((theme) => theme.id === id) ??
    STOREFRONT_THEMES.find((theme) => theme.id === DEFAULT_THEME_ID)!
  );
}

/* ---------------------------- theme studio ----------------------------- */

export type ThemeFontChoice =
  | "theme"
  | "inter"
  | "fraunces"
  | "cormorant"
  | "script"
  | "system-sans"
  | "system-serif";

/** Great Vibes is heading-only - it is unreadable as body copy. */
export type ThemeBodyFontChoice = Exclude<ThemeFontChoice, "script">;

export type ThemeCornerStyle = "theme" | "soft" | "sharp";

export type ThemeCustom = {
  /** Empty string = use the selected preset value. */
  brand: string;
  accent: string;
  surface: string;
  ink: string;
  muted: string;
  headingFont: ThemeFontChoice;
  bodyFont: ThemeBodyFontChoice;
  corners: ThemeCornerStyle;
};

export const EMPTY_THEME_CUSTOM: ThemeCustom = {
  brand: "",
  accent: "",
  surface: "",
  ink: "",
  muted: "",
  headingFont: "theme",
  bodyFont: "theme",
  corners: "theme",
};

/** Form field names shared by the appearance page and the save action. */
export const THEME_CUSTOM_FIELDS = {
  brand: "custom_brand",
  accent: "custom_accent",
  surface: "custom_surface",
  ink: "custom_ink",
  muted: "custom_muted",
  headingFont: "custom_heading_font",
  bodyFont: "custom_body_font",
  corners: "custom_corners",
} as const;

/** Every stack maps to a family that is already loaded (or a system stack). */
export const THEME_FONT_STACKS: Record<
  Exclude<ThemeFontChoice, "theme">,
  string
> = {
  inter: 'var(--font-inter), ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
  fraunces: 'var(--font-fraunces), "Iowan Old Style", Georgia, serif',
  cormorant: 'var(--font-cormorant), "Iowan Old Style", Georgia, serif',
  script: 'var(--font-great-vibes), "Segoe Script", cursive',
  "system-sans":
    'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  "system-serif": 'ui-serif, Georgia, Cambria, "Times New Roman", serif',
};

export const THEME_HEADING_FONTS: { value: ThemeFontChoice; label: string }[] = [
  { value: "theme", label: "Theme default" },
  { value: "inter", label: "Inter" },
  { value: "fraunces", label: "Fraunces" },
  { value: "cormorant", label: "Cormorant Garamond" },
  { value: "script", label: "Great Vibes (script)" },
  { value: "system-sans", label: "System sans" },
  { value: "system-serif", label: "System serif" },
];

export const THEME_BODY_FONTS: { value: ThemeBodyFontChoice; label: string }[] = [
  { value: "theme", label: "Theme default" },
  { value: "inter", label: "Inter" },
  { value: "fraunces", label: "Fraunces" },
  { value: "cormorant", label: "Cormorant Garamond" },
  { value: "system-sans", label: "System sans" },
  { value: "system-serif", label: "System serif" },
];

export const THEME_CORNERS: { value: ThemeCornerStyle; label: string; hint: string }[] = [
  { value: "theme", label: "Use theme", hint: "Keep the preset shape" },
  { value: "soft", label: "Soft", hint: "10 / 16 / 22 px" },
  { value: "sharp", label: "Sharp", hint: "3 / 6 / 9 px" },
];

const THEME_RADII: Record<ThemeCornerStyle, { sm: string; md: string; lg: string }> = {
  theme: { sm: "8px", md: "14px", lg: "20px" },
  soft: { sm: "10px", md: "16px", lg: "22px" },
  sharp: { sm: "3px", md: "6px", lg: "9px" },
};

const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const HEADING_FONT_VALUES = new Set<ThemeFontChoice>(
  THEME_HEADING_FONTS.map((font) => font.value),
);
const BODY_FONT_VALUES = new Set<ThemeBodyFontChoice>(
  THEME_BODY_FONTS.map((font) => font.value),
);
const CORNER_VALUES = new Set<ThemeCornerStyle>(
  THEME_CORNERS.map((corner) => corner.value),
);

/** Strict: only #rgb or #rrggbb, with a leading hash. */
export function isThemeHex(value: string): boolean {
  return HEX_COLOR.test(value.trim());
}

/** Returns "" for blank/invalid input and expands #rgb to #rrggbb. */
export function normalizeThemeHex(value: unknown): string {
  const raw = String(value ?? "").trim();
  if (!HEX_COLOR.test(raw)) return "";
  if (raw.length === 4) {
    return `#${raw
      .slice(1)
      .split("")
      .map((char) => `${char}${char}`)
      .join("")}`.toLowerCase();
  }
  return raw.toLowerCase();
}

export function themeRadii(corners: ThemeCornerStyle) {
  return THEME_RADII[corners] ?? THEME_RADII.theme;
}

type Rgb = { r: number; g: number; b: number };

function hexToRgb(hex: string): Rgb | null {
  const raw = hex.trim();
  if (!HEX_COLOR.test(raw)) return null;
  const value =
    raw.length === 4
      ? raw
          .slice(1)
          .split("")
          .map((char) => `${char}${char}`)
          .join("")
      : raw.slice(1);
  return {
    r: Number.parseInt(value.slice(0, 2), 16),
    g: Number.parseInt(value.slice(2, 4), 16),
    b: Number.parseInt(value.slice(4, 6), 16),
  };
}

function channelHex(value: number): string {
  return Math.round(Math.min(255, Math.max(0, value)))
    .toString(16)
    .padStart(2, "0");
}

function rgbToHex(rgb: Rgb): string {
  return `#${channelHex(rgb.r)}${channelHex(rgb.g)}${channelHex(rgb.b)}`;
}

/** Deterministic sRGB channel mix. weight is the share of `target`. */
export function mixHex(source: string, target: string, weight: number): string {
  const from = hexToRgb(source);
  const to = hexToRgb(target);
  if (!from || !to) return source;
  const amount = Math.min(1, Math.max(0, weight));
  return rgbToHex({
    r: from.r + (to.r - from.r) * amount,
    g: from.g + (to.g - from.g) * amount,
    b: from.b + (to.b - from.b) * amount,
  });
}

export function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 1;
  const lin = (channel: number) => {
    const value = channel / 255;
    return value <= 0.03928
      ? value / 12.92
      : ((value + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b)
  );
}

/** WCAG contrast ratio (1-21). */
export function contrastRatio(first: string, second: string): number {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);
  const light = Math.max(a, b);
  const dark = Math.min(a, b);
  return (light + 0.05) / (dark + 0.05);
}

/** Auto button text: whichever of black/white contrasts more with the fill. */
export function readableInk(background: string): "#000000" | "#ffffff" {
  const luminance = relativeLuminance(background);
  const white = 1.05 / (luminance + 0.05);
  const black = (luminance + 0.05) / 0.05;
  return white >= black ? "#ffffff" : "#000000";
}

/** Safe rgb() with alpha, for generated admin page gradients. */
export function hexWithAlpha(hex: string, alpha: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return "transparent";
  const amount = Math.min(1, Math.max(0, alpha));
  return `rgb(${rgb.r} ${rgb.g} ${rgb.b} / ${amount})`;
}

export type ThemeTokenBase = {
  brand: string;
  brandHover: string;
  brandSoft: string;
  brandInk: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentInk: string;
  onBrand: string;
  ink: string;
  inkSoft: string;
  muted: string;
  surface: string;
  raised: string;
  sunken: string;
  line: string;
  lineStrong: string;
};

export type ThemeResolvedTokens = ThemeTokenBase & { dark: boolean };

/**
 * Merge custom hexes over a preset and derive every dependent token in plain
 * JS. With an empty custom object the result is identical to the preset.
 */
export function resolveThemeTokens(
  base: ThemeTokenBase,
  custom: ThemeCustom = EMPTY_THEME_CUSTOM,
): ThemeResolvedTokens {
  const surface = custom.surface || base.surface;
  const dark = relativeLuminance(surface) < 0.42;
  const ink = custom.ink || base.ink;
  const brand = custom.brand || base.brand;
  const accent = custom.accent || base.accent;

  const brandChanged = Boolean(custom.brand) || Boolean(custom.surface);
  const accentChanged = Boolean(custom.accent) || Boolean(custom.surface);
  const inkChanged = Boolean(custom.ink) || Boolean(custom.surface);
  const surfaceChanged = Boolean(custom.surface);

  const towardContrast = dark ? "#ffffff" : "#000000";
  const hoverWeight = dark ? 0.24 : 0.14;
  const softWeight = dark ? 0.76 : 0.88;
  const inkWeight = dark ? 0.72 : 0.62;

  const brandSoft = brandChanged
    ? mixHex(brand, surface, softWeight)
    : base.brandSoft;
  const accentSoft = accentChanged
    ? mixHex(accent, surface, softWeight)
    : base.accentSoft;
  const brandInk = brandChanged
    ? readableTintedInk(brand, brandSoft, dark, inkWeight)
    : base.brandInk;
  const accentInk = accentChanged
    ? readableTintedInk(accent, accentSoft, dark, inkWeight)
    : base.accentInk;

  return {
    dark,
    brand,
    brandHover: brandChanged
      ? mixHex(brand, towardContrast, hoverWeight)
      : base.brandHover,
    brandSoft,
    brandInk,
    accent,
    accentHover: accentChanged
      ? mixHex(accent, towardContrast, hoverWeight)
      : base.accentHover,
    accentSoft,
    accentInk,
    onBrand: custom.brand ? readableInk(brand) : base.onBrand,
    ink,
    inkSoft: inkChanged ? mixHex(ink, surface, 0.3) : base.inkSoft,
    muted: custom.muted || base.muted,
    surface,
    raised: surfaceChanged
      ? mixHex(surface, brand, dark ? 0.08 : 0.035)
      : base.raised,
    sunken: surfaceChanged
      ? mixHex(surface, dark ? "#000000" : ink, dark ? 0.2 : 0.045)
      : base.sunken,
    line: surfaceChanged
      ? mixHex(surface, ink, dark ? 0.2 : 0.09)
      : base.line,
    lineStrong: surfaceChanged
      ? mixHex(surface, ink, dark ? 0.32 : 0.17)
      : base.lineStrong,
  };
}

/** Tinted ink for soft chips, with a black/white fallback if it fails 4.5:1. */
function readableTintedInk(
  brand: string,
  soft: string,
  dark: boolean,
  weight: number,
): string {
  const tinted = mixHex(brand, dark ? "#ffffff" : "#000000", weight);
  return contrastRatio(tinted, soft) >= 4.5 ? tinted : readableInk(soft);
}

export function themeFontStack(choice: ThemeFontChoice): string | null {
  return choice === "theme" ? null : (THEME_FONT_STACKS[choice] ?? null);
}

/** CSS variables applied to the storefront wrapper only. */
export function themeStyleVariables(
  theme: StorefrontTheme,
  custom: ThemeCustom = EMPTY_THEME_CUSTOM,
): Record<string, string> {
  const tokens = resolveThemeTokens(theme, custom);
  const headingStack = themeFontStack(custom.headingFont);
  const bodyStack = themeFontStack(custom.bodyFont);
  const radii = themeRadii(custom.corners);

  const vars: Record<string, string> = {
    "--color-brand": tokens.brand,
    "--color-brand-hover": tokens.brandHover,
    "--color-brand-soft": tokens.brandSoft,
    "--color-brand-ink": tokens.brandInk,
    "--color-accent": tokens.accent,
    "--color-accent-hover": tokens.accentHover,
    "--color-accent-soft": tokens.accentSoft,
    "--color-accent-ink": tokens.accentInk,
    "--color-on-brand": tokens.onBrand,
    "--color-ink": tokens.ink,
    "--color-ink-soft": tokens.inkSoft,
    "--color-muted": tokens.muted,
    "--color-surface": tokens.surface,
    "--color-raised": tokens.raised,
    "--color-sunken": tokens.sunken,
    "--color-line": tokens.line,
    "--color-line-strong": tokens.lineStrong,
    "--color-strong": theme.strong,
    "--color-on-strong": theme.onStrong,
    colorScheme: tokens.dark ? "dark" : "light",
  };

  if (headingStack) {
    vars["--font-display"] = headingStack;
    vars["--font-brand-serif"] = headingStack;
  }
  if (bodyStack) {
    vars["--font-sans"] = bodyStack;
    // The body rule resolves --font-sans on <body>, so the wrapper needs the
    // inherited family too; it is still a validated token reference.
    vars.fontFamily = "var(--font-sans)";
  }
  if (custom.corners !== "theme") {
    vars["--radius-sm"] = radii.sm;
    vars["--radius-md"] = radii.md;
    vars["--radius-lg"] = radii.lg;
  }

  return vars;
}

/* -------------------------- parsing / validation ------------------------- */

function themeCustomRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Lenient parser: invalid saved fields fall back to the preset. */
export function sanitizeThemeCustom(value: unknown): ThemeCustom {
  const input = themeCustomRecord(value);
  const heading = String(input.headingFont ?? "theme").trim() as ThemeFontChoice;
  const body = String(input.bodyFont ?? "theme").trim() as ThemeBodyFontChoice;
  const corners = String(input.corners ?? "theme").trim() as ThemeCornerStyle;

  return {
    brand: normalizeThemeHex(input.brand),
    accent: normalizeThemeHex(input.accent),
    surface: normalizeThemeHex(input.surface),
    ink: normalizeThemeHex(input.ink),
    muted: normalizeThemeHex(input.muted),
    headingFont: HEADING_FONT_VALUES.has(heading) ? heading : "theme",
    bodyFont: BODY_FONT_VALUES.has(body) ? body : "theme",
    corners: CORNER_VALUES.has(corners) ? corners : "theme",
  };
}

export function themeCustomFromJson(raw: string | null | undefined): ThemeCustom {
  if (!raw || raw.length > 4000) return EMPTY_THEME_CUSTOM;
  try {
    return sanitizeThemeCustom(JSON.parse(raw));
  } catch {
    return EMPTY_THEME_CUSTOM;
  }
}

export function serializeThemeCustom(custom: ThemeCustom): string {
  return JSON.stringify(custom);
}

export function parseStorefrontThemeCustom(
  settings: Record<string, string | undefined>,
): ThemeCustom {
  return themeCustomFromJson(settings.storefront_theme_custom);
}

export type ThemeCustomFormValues = {
  brand?: unknown;
  accent?: unknown;
  surface?: unknown;
  ink?: unknown;
  muted?: unknown;
  headingFont?: unknown;
  bodyFont?: unknown;
  corners?: unknown;
};

export type ThemeCustomValidation =
  | { ok: true; custom: ThemeCustom }
  | { ok: false; error: string };

const COLOR_FIELDS: { key: keyof ThemeCustomFormValues; label: string }[] = [
  { key: "brand", label: "Brand colour" },
  { key: "accent", label: "Accent colour" },
  { key: "surface", label: "Background colour" },
  { key: "ink", label: "Main text colour" },
  { key: "muted", label: "Muted text colour" },
];

/** Strict action validator: blank is allowed, malformed hex is rejected. */
export function validateThemeCustom(
  values: ThemeCustomFormValues,
): ThemeCustomValidation {
  const custom: ThemeCustom = { ...EMPTY_THEME_CUSTOM };

  for (const field of COLOR_FIELDS) {
    const raw = String(values[field.key] ?? "").trim();
    if (raw && !isThemeHex(raw)) {
      return {
        ok: false,
        error: `${field.label} must be a hex colour like #c22f68 or #c22.`,
      };
    }
    custom[field.key as "brand" | "accent" | "surface" | "ink" | "muted"] =
      raw ? normalizeThemeHex(raw) : "";
  }

  const heading = String(values.headingFont ?? "theme").trim();
  if (!HEADING_FONT_VALUES.has(heading as ThemeFontChoice)) {
    return { ok: false, error: "Choose a valid heading font." };
  }
  custom.headingFont = heading as ThemeFontChoice;

  const body = String(values.bodyFont ?? "theme").trim();
  if (!BODY_FONT_VALUES.has(body as ThemeBodyFontChoice)) {
    return { ok: false, error: "Choose a valid body font." };
  }
  custom.bodyFont = body as ThemeBodyFontChoice;

  const corners = String(values.corners ?? "theme").trim();
  if (!CORNER_VALUES.has(corners as ThemeCornerStyle)) {
    return { ok: false, error: "Choose a valid corner style." };
  }
  custom.corners = corners as ThemeCornerStyle;

  return { ok: true, custom };
}
