import {
  CURRENCY_SYMBOL,
  HOMEPAGE_HEADING,
  HOMEPAGE_HEADING_MAX,
  HOMEPAGE_KICKER,
  HOMEPAGE_KICKER_MAX,
  HOMEPAGE_SUBTITLE,
  HOMEPAGE_SUBTITLE_MAX,
} from "./config";
import { deliveryFees } from "./delivery";
import { cleanHeroUrl } from "./hero";

/**
 * Owner-editable copy for the customer landing page.
 *
 * Every value is read from the `settings` key/value collection. A *missing*
 * key falls back to the defaults below; a key saved as an empty string stays
 * empty so the owner can hide that line or card. Arrays are stored as JSON
 * strings, mirroring the existing `hero_*` settings.
 */

export const HOMEPAGE_CTA_LABEL_MAX = 40;
export const HOMEPAGE_HIGHLIGHT_LABEL_MAX = 40;
export const HOMEPAGE_HIGHLIGHT_VALUE_MAX = 80;
export const HOMEPAGE_PROMISE_TITLE_MAX = 60;
export const HOMEPAGE_PROMISE_BODY_MAX = 240;
export const HOMEPAGE_SECTION_TEXT_MAX = 80;
export const HOMEPAGE_ANNOUNCEMENT_MAX = 120;
export const HOMEPAGE_ARRAY_MAX = 6;

export type HomepageCta = {
  label: string;
  href: string;
  enabled: boolean;
};

export type HomepageHighlight = {
  label: string;
  value: string;
  enabled: boolean;
};

export type HomepagePromise = {
  title: string;
  body: string;
  enabled: boolean;
};

export type HomepageSectionCopy = {
  eyebrow: string;
  heading: string;
  linkLabel: string;
};

/** The reviews block has a subtitle instead of a "view all" link. */
export type HomepageReviewSection = {
  eyebrow: string;
  heading: string;
  subtitle: string;
};

export type HomepageSections = {
  categories: HomepageSectionCopy;
  arrivals: HomepageSectionCopy;
  reviews: HomepageReviewSection;
};

export type AnnouncementItem = {
  text: string;
  enabled: boolean;
};

export type HomepageAnnouncement = {
  enabled: boolean;
  items: AnnouncementItem[];
};

export type HomepageAudioMode = "off" | "voice" | "music";

export type HomepageAudio = {
  mode: HomepageAudioMode;
  musicUrl: string;
  /** 0–100. */
  volume: number;
  loop: boolean;
};

export type HomepageContent = {
  kicker: string;
  heading: string;
  subtitle: string;
  primary: HomepageCta;
  secondary: HomepageCta;
  highlights: HomepageHighlight[];
  promises: HomepagePromise[];
  sections: HomepageSections;
  announcement: HomepageAnnouncement;
  audio: HomepageAudio;
  trackButtonEnabled: boolean;
};

/* -------------------------------- defaults -------------------------------- */

const DEFAULT_PRIMARY: HomepageCta = {
  label: "Shop the collection",
  href: "/products",
  enabled: true,
};

const DEFAULT_SECONDARY: HomepageCta = {
  label: "See new arrivals",
  href: "/products",
  enabled: false,
};

const DEFAULT_HIGHLIGHTS: HomepageHighlight[] = [
  { label: "Delivery", value: "2–4 days nationwide", enabled: true },
  { label: "Payment", value: "Cash on delivery", enabled: true },
  { label: "Exchange", value: "7 days, no questions", enabled: true },
];

const DEFAULT_PROMISES: HomepagePromise[] = [
  {
    title: "Order, then we call",
    body: "Place the order online and we ring you to confirm the address and timing before anything ships.",
    enabled: true,
  },
  {
    title: "Pay when it arrives",
    body: "Cash on delivery everywhere in Bangladesh. No card details, no accounts, no fuss.",
    enabled: true,
  },
  {
    title: "Seven-day exchange",
    body: "If it is not right, send it back within a week. We will swap it or refund you.",
    enabled: true,
  },
];

const DEFAULT_SECTIONS: HomepageSections = {
  categories: {
    eyebrow: "Browse",
    // The owner asked to hide this heading on the storefront. It stays
    // editable in Admin → Homepage, so it can be added back at any time.
    heading: "",
    linkLabel: "See everything",
  },
  arrivals: {
    eyebrow: "Just added",
    heading: "New arrivals",
    linkLabel: "View all",
  },
  reviews: {
    eyebrow: "Reviews",
    heading: "Loved by customers",
    subtitle: "Little moments, happy feet and a few kind words from our customers.",
  },
};

export const DEFAULT_ANNOUNCEMENT_ITEMS: AnnouncementItem[] = [
  { text: "Delivery {currency}{dhaka_fee} inside Dhaka", enabled: true },
  { text: "{currency}{outside_fee} outside Dhaka", enabled: true },
  { text: "Cash on delivery", enabled: true },
];

const DEFAULT_AUDIO: HomepageAudio = {
  mode: "voice",
  musicUrl: "",
  volume: 60,
  loop: true,
};

/* --------------------------------- helpers -------------------------------- */

function asObject(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return {};
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function asArray(value: unknown): unknown[] {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return Array.isArray(value) ? value : [];
}

function cleanText(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function cleanMultiline(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .join("\n")
    .replace(/^\n+|\n+$/g, "")
    .slice(0, max);
}

function asBool(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["1", "true", "on", "yes"].includes(normalized)) return true;
    if (["0", "false", "off", "no"].includes(normalized)) return false;
  }
  return fallback;
}

/** Reads a one-line setting: missing means default, saved-empty means hidden. */
function readText(
  settings: Record<string, string | undefined>,
  key: string,
  fallback: string,
  max: number,
): string {
  const raw = settings[key];
  return raw === undefined ? cleanText(fallback, max) : cleanText(raw, max);
}

/** Same as readText but keeps the owner's line breaks. */
function readMultiline(
  settings: Record<string, string | undefined>,
  key: string,
  fallback: string,
  max: number,
): string {
  const raw = settings[key];
  return raw === undefined ? cleanMultiline(fallback, max) : cleanMultiline(raw, max);
}

function parseCta(value: unknown, fallback: HomepageCta): HomepageCta {
  const raw = asObject(value);
  const label = raw.label === undefined ? fallback.label : cleanText(raw.label, HOMEPAGE_CTA_LABEL_MAX);
  const href = raw.href === undefined ? fallback.href : cleanHeroUrl(raw.href) || fallback.href;
  return {
    label,
    href,
    enabled: asBool(raw.enabled, fallback.enabled),
  };
}

function parseHighlights(value: unknown): HomepageHighlight[] {
  if (value === undefined) return DEFAULT_HIGHLIGHTS.map((item) => ({ ...item }));
  return asArray(value)
    .map((entry) => {
      const raw = asObject(entry);
      return {
        label: cleanText(raw.label, HOMEPAGE_HIGHLIGHT_LABEL_MAX),
        value: cleanText(raw.value, HOMEPAGE_HIGHLIGHT_VALUE_MAX),
        enabled: asBool(raw.enabled, true),
      };
    })
    .filter((item) => item.label || item.value)
    .slice(0, HOMEPAGE_ARRAY_MAX);
}

function parsePromises(value: unknown): HomepagePromise[] {
  if (value === undefined) return DEFAULT_PROMISES.map((item) => ({ ...item }));
  return asArray(value)
    .map((entry) => {
      const raw = asObject(entry);
      return {
        title: cleanText(raw.title, HOMEPAGE_PROMISE_TITLE_MAX),
        body: cleanText(raw.body, HOMEPAGE_PROMISE_BODY_MAX),
        enabled: asBool(raw.enabled, true),
      };
    })
    .filter((item) => item.title || item.body)
    .slice(0, HOMEPAGE_ARRAY_MAX);
}

function parseSection(value: unknown, fallback: HomepageSectionCopy): HomepageSectionCopy {
  const raw = asObject(value);
  return {
    eyebrow:
      raw.eyebrow === undefined
        ? fallback.eyebrow
        : cleanText(raw.eyebrow, HOMEPAGE_SECTION_TEXT_MAX),
    heading:
      raw.heading === undefined
        ? fallback.heading
        : cleanText(raw.heading, HOMEPAGE_SECTION_TEXT_MAX),
    linkLabel:
      raw.linkLabel === undefined
        ? fallback.linkLabel
        : cleanText(raw.linkLabel, HOMEPAGE_SECTION_TEXT_MAX),
  };
}

function parseReviewSection(
  value: unknown,
  fallback: HomepageReviewSection,
): HomepageReviewSection {
  const raw = asObject(value);
  const subtitleRaw = raw.subtitle ?? raw.linkLabel;
  return {
    eyebrow:
      raw.eyebrow === undefined
        ? fallback.eyebrow
        : cleanText(raw.eyebrow, HOMEPAGE_SECTION_TEXT_MAX),
    heading:
      raw.heading === undefined
        ? fallback.heading
        : cleanText(raw.heading, HOMEPAGE_SECTION_TEXT_MAX),
    subtitle:
      subtitleRaw === undefined
        ? fallback.subtitle
        : cleanText(subtitleRaw, HOMEPAGE_PROMISE_BODY_MAX),
  };
}

function parseAnnouncement(value: unknown): HomepageAnnouncement {
  if (value === undefined) {
    return {
      enabled: true,
      items: DEFAULT_ANNOUNCEMENT_ITEMS.map((item) => ({ ...item })),
    };
  }
  const raw = asObject(value);
  return {
    enabled: asBool(raw.enabled, true),
    items: asArray(raw.items)
      .map((entry) => {
        const item = asObject(entry);
        return {
          text: cleanText(item.text, HOMEPAGE_ANNOUNCEMENT_MAX),
          enabled: asBool(item.enabled, true),
        };
      })
      .filter((item) => item.text)
      .slice(0, HOMEPAGE_ARRAY_MAX),
  };
}

function parseAudio(
  settings: Record<string, string | undefined>,
): HomepageAudio {
  const legacyMode: HomepageAudioMode =
    settings.welcome_audio_enabled === "0" ? "off" : "voice";
  const raw = asObject(settings.homepage_audio);
  const mode: HomepageAudioMode =
    raw.mode === "music" || raw.mode === "voice" || raw.mode === "off"
      ? raw.mode
      : legacyMode;
  const volumeNumber = Number(raw.volume);
  const volume = Number.isFinite(volumeNumber)
    ? Math.max(0, Math.min(100, Math.round(volumeNumber)))
    : DEFAULT_AUDIO.volume;

  return {
    mode,
    musicUrl: cleanHeroUrl(raw.musicUrl),
    volume,
    loop: asBool(raw.loop, DEFAULT_AUDIO.loop),
  };
}

/* ---------------------------------- read ---------------------------------- */

export function parseHomepageContent(
  settings: Record<string, string | undefined>,
): HomepageContent {
  const rawSections = asObject(settings.homepage_sections);

  return {
    kicker: readText(settings, "homepage_kicker", HOMEPAGE_KICKER, HOMEPAGE_KICKER_MAX),
    heading: readMultiline(
      settings,
      "homepage_heading",
      HOMEPAGE_HEADING,
      HOMEPAGE_HEADING_MAX,
    ),
    subtitle: readText(
      settings,
      "homepage_subtitle",
      HOMEPAGE_SUBTITLE,
      HOMEPAGE_SUBTITLE_MAX,
    ),
    primary: parseCta(settings.homepage_cta_primary, DEFAULT_PRIMARY),
    secondary: parseCta(settings.homepage_cta_secondary, DEFAULT_SECONDARY),
    highlights: parseHighlights(settings.homepage_highlights),
    promises: parsePromises(settings.homepage_promises),
    sections: {
      categories: parseSection(rawSections.categories, DEFAULT_SECTIONS.categories),
      arrivals: parseSection(rawSections.arrivals, DEFAULT_SECTIONS.arrivals),
      reviews: parseReviewSection(rawSections.reviews, DEFAULT_SECTIONS.reviews),
    },
    announcement: parseAnnouncement(settings.homepage_announcement),
    audio: parseAudio(settings),
    trackButtonEnabled: asBool(settings.homepage_track_button_enabled, true),
  };
}

/** Defaults without any saved settings, useful for admin placeholders. */
export function defaultHomepageContent(): HomepageContent {
  return parseHomepageContent({});
}

/**
 * Resolves the top-bar tokens against the live Settings → Delivery values.
 * `{currency}`, `{dhaka_fee}` and `{outside_fee}` are supported so the bar can
 * stay in sync when the owner changes delivery charges.
 */
export function announcementLines(
  content: HomepageContent,
  settings: Record<string, string | undefined>,
): string[] {
  if (!content.announcement.enabled) return [];
  const fees = deliveryFees(settings);

  return content.announcement.items
    .filter((item) => item.enabled && item.text.trim())
    .map((item) =>
      item.text
        .replace(/\{currency\}/g, CURRENCY_SYMBOL)
        .replace(/\{dhaka_fee\}/g, String(fees.dhaka))
        .replace(/\{outside_fee\}/g, String(fees.outside)),
    );
}
