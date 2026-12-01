import {
  BOOKING_AMOUNT,
  BOOKING_PHONE,
  HOMEPAGE_HEADING,
  HOMEPAGE_KICKER,
  HOMEPAGE_SUBTITLE,
  STORE_ADDRESS,
  STORE_PHONE,
} from "./config";

/**
 * Store contact details resolved from the `settings` collection, with the
 * environment defaults in `lib/config.ts` as a fallback. One record drives
 * every phone number, social link and bKash ask on the site, so the owner only
 * has to change a value once in admin → Settings.
 */

export type StoreContact = {
  /** International digits, e.g. `8801618620992`. */
  phone: string;
  /** `tel:` href, e.g. `+8801618620992`. */
  phoneHref: string;
  /** Human readable, e.g. `+880 1618-620992`. */
  phoneDisplay: string;
  address: string;
  /** International digits used by `wa.me`. */
  whatsapp: string;
  whatsappUrl: string;
  /** bKash receiver, international digits. */
  bkash: string;
  bkashHref: string;
  bkashDisplay: string;
  bookingAmount: number;
  facebook: string;
  instagram: string;
  youtube: string;
};

/** Digits only, `00`-prefixed numbers are trimmed to the country code. */
export function phoneDigits(value: string | undefined): string {
  const digits = (value ?? "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.startsWith("00") ? digits.slice(2) : digits;
}

/**
 * Normalises a Bangladeshi number to international digits:
 * `01788171717` → `8801788171717`, `+880 1788-171717` → `8801788171717`.
 */
export function normalizePhone(value: string | undefined): string {
  const digits = phoneDigits(value);
  if (!digits) return "";
  if (digits.startsWith("880")) return digits;
  if (digits.startsWith("0")) return `88${digits}`;
  if (digits.length === 10) return `880${digits}`;
  return digits;
}

/** `8801618620992` → `+880 1618-620992`. */
export function formatPhone(value: string | undefined): string {
  const digits = normalizePhone(value);
  if (!digits) return "";
  if (digits.startsWith("880") && digits.length === 13) {
    return `+880 ${digits.slice(3, 7)}-${digits.slice(7)}`;
  }
  return `+${digits}`;
}

/** Only absolute http(s) URLs are accepted for the social links. */
export function httpUrl(value: string | undefined): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return "";
  return /^https?:\/\/[^\s]+$/i.test(trimmed) ? trimmed : "";
}

function pick(settings: Record<string, string | undefined>, key: string): string {
  return (settings[key] ?? "").trim();
}

export function storeContact(
  settings: Record<string, string | undefined>,
): StoreContact {
  const phone = normalizePhone(pick(settings, "store_phone") || STORE_PHONE);
  const bkash = normalizePhone(pick(settings, "bkash_number") || phone || BOOKING_PHONE);
  const whatsapp = normalizePhone(pick(settings, "whatsapp_number") || phone);
  const amount = Number(pick(settings, "booking_amount"));

  return {
    phone,
    phoneHref: `+${phone}`,
    phoneDisplay: formatPhone(phone),
    address: pick(settings, "store_address") || STORE_ADDRESS,
    whatsapp,
    whatsappUrl: whatsapp ? `https://wa.me/${whatsapp}` : "",
    bkash,
    bkashHref: `+${bkash}`,
    bkashDisplay: formatPhone(bkash),
    bookingAmount:
      Number.isFinite(amount) && amount > 0 ? Math.trunc(amount) : BOOKING_AMOUNT,
    facebook: httpUrl(pick(settings, "facebook_url")),
    instagram: httpUrl(pick(settings, "instagram_url")),
    youtube: httpUrl(pick(settings, "youtube_url")),
  };
}

/**
 * Welcome copy for the homepage hero. A *missing* key falls back to the copy
 * in `lib/config.ts`; a key that was saved as an empty string stays empty so
 * the owner can hide that line. Values are trimmed on read.
 */
export function homepageCopy(settings: Record<string, string>) {
  const read = (key: string, fallback: string) => {
    const value = settings[key] as string | undefined;
    return value === undefined ? fallback : value.trim();
  };

  return {
    kicker: read("homepage_kicker", HOMEPAGE_KICKER),
    heading: read("homepage_heading", HOMEPAGE_HEADING),
    subtitle: read("homepage_subtitle", HOMEPAGE_SUBTITLE),
  };
}
