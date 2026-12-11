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

/** CSS variables applied to the storefront wrapper only. */
export function themeStyleVariables(theme: StorefrontTheme): Record<string, string> {
  return {
    "--color-brand": theme.brand,
    "--color-brand-hover": theme.brandHover,
    "--color-brand-soft": theme.brandSoft,
    "--color-brand-ink": theme.brandInk,
    "--color-accent": theme.accent,
    "--color-accent-hover": theme.accentHover,
    "--color-accent-soft": theme.accentSoft,
    "--color-accent-ink": theme.accentInk,
    "--color-on-brand": theme.onBrand,
    "--color-ink": theme.ink,
    "--color-ink-soft": theme.inkSoft,
    "--color-muted": theme.muted,
    "--color-surface": theme.surface,
    "--color-raised": theme.raised,
    "--color-sunken": theme.sunken,
    "--color-line": theme.line,
    "--color-line-strong": theme.lineStrong,
    "--color-strong": theme.strong,
    "--color-on-strong": theme.onStrong,
    colorScheme: theme.mode,
  };
}
