import {
  BOOKING_AMOUNT,
  BOOKING_PHONE,
  COURIERS,
  STORE_ADDRESS,
  STORE_PHONE,
} from "./config";

/**
 * Store contact details resolved from the `settings` collection, with the
 * environment defaults in `lib/config.ts` as a fallback. One record drives
 * every phone number, social link and bKash ask on the site, so the owner only
 * has to change a value once in admin → Settings.
 */

export type StoreBookingWarning = {
  /** Red box header label. Blank hides the header bar. */
  heading: string;
  /** Main red box paragraph; blank hides the whole box. */
  text: string;
  /** Secondary red box line; blank hides it. */
  note: string;
  /** Small cart line under the checkout button; blank hides it. */
  cartFootnote: string;
  /** Soft notice on checkout and the customer order page. */
  paymentNotice: string;
  /** Intro line under the checkout heading (online payments only). */
  checkoutHint: string;
};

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
  /** Nagad receiver, international digits. Empty hides the Nagad option. */
  nagad: string;
  nagadHref: string;
  nagadDisplay: string;
  /** Owner master switch for bKash/Nagad payments. */
  onlinePaymentEnabled: boolean;
  bookingAmount: number;
  /** Owner-editable booking-money warning copy. */
  bookingWarning: StoreBookingWarning;
  facebook: string;
  instagram: string;
  youtube: string;
};

export type FooterContent = {
  helpLines: string[];
  orderingHeading: string;
  orderingText: string;
  orderingButtonLabel: string;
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

export const BOOKING_WARNING_DEFAULTS: StoreBookingWarning = {
  heading: "Booking money",
  text: "Please send {amount} to bKash on {number} to confirm your order.",
  note: "Send from your own bKash number and keep the transaction ID.",
  cartFootnote: "Cash on delivery · bKash booking money before dispatch",
  paymentNotice:
    "After placing your order, send the booking money {amount} to {methods}{order} to confirm. Or pay the full amount from your order page.",
  checkoutHint:
    "Cash on delivery. After placing your order you can pay booking money or the full amount by bKash or Nagad.",
};

const BOOKING_WARNING_KEYS: Record<keyof StoreBookingWarning, string> = {
  heading: "booking_warning_heading",
  text: "booking_warning_text",
  note: "booking_warning_note",
  cartFootnote: "booking_warning_cart_footnote",
  paymentNotice: "payment_notice_text",
  checkoutHint: "checkout_payment_hint",
};

function warningValue(
  settings: Record<string, string | undefined>,
  key: keyof StoreBookingWarning,
): string {
  const raw = settings[BOOKING_WARNING_KEYS[key]];
  // Missing setting → default. Saved blank → blank (owner hides that piece).
  return raw === undefined ? BOOKING_WARNING_DEFAULTS[key] : raw.trim();
}

export function bookingWarning(
  settings: Record<string, string | undefined>,
): StoreBookingWarning {
  return {
    heading: warningValue(settings, "heading"),
    text: warningValue(settings, "text"),
    note: warningValue(settings, "note"),
    cartFootnote: warningValue(settings, "cartFootnote"),
    paymentNotice: warningValue(settings, "paymentNotice"),
    checkoutHint: warningValue(settings, "checkoutHint"),
  };
}

export const COURIER_COMPANIES_KEY = "courier_companies";
export const MAX_COURIER_COMPANIES = 30;
export const MAX_COURIER_NAME_LENGTH = 40;

/** Managed courier list; falls back to the environment/default list. */
export function parseCourierCompanies(
  settings: Record<string, string | undefined>,
): string[] {
  const raw = settings[COURIER_COMPANIES_KEY];
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const rows: string[] = [];
        for (const entry of parsed) {
          const name = String(entry ?? "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, MAX_COURIER_NAME_LENGTH);
          if (!name || name.toLowerCase() === "other" || rows.includes(name)) continue;
          rows.push(name);
          if (rows.length >= MAX_COURIER_COMPANIES) break;
        }
        if (rows.length > 0) return rows;
      }
    } catch {
      /* malformed JSON falls back to the default list */
    }
  }

  return COURIERS.map((name) => name.trim())
    .filter((name) => name && name.toLowerCase() !== "other")
    .slice(0, MAX_COURIER_COMPANIES);
}

export function storeContact(
  settings: Record<string, string | undefined>,
): StoreContact {
  const phone = normalizePhone(pick(settings, "store_phone") || STORE_PHONE);
  const bkash = normalizePhone(pick(settings, "bkash_number") || phone || BOOKING_PHONE);
  const nagad = normalizePhone(pick(settings, "nagad_number"));
  const whatsapp = normalizePhone(pick(settings, "whatsapp_number") || phone);
  const amount = Number(pick(settings, "booking_amount"));
  const paymentSetting = settings.online_payment_enabled;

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
    nagad,
    nagadHref: nagad ? `+${nagad}` : "",
    nagadDisplay: formatPhone(nagad),
    onlinePaymentEnabled:
      paymentSetting === undefined ? true : paymentSetting.trim() !== "0",
    bookingAmount:
      Number.isFinite(amount) && amount > 0 ? Math.trunc(amount) : BOOKING_AMOUNT,
    bookingWarning: bookingWarning(settings),
    facebook: httpUrl(pick(settings, "facebook_url")),
    instagram: httpUrl(pick(settings, "instagram_url")),
    youtube: httpUrl(pick(settings, "youtube_url")),
  };
}

const FOOTER_DEFAULTS = {
  footer_help_1: "Cash on delivery",
  footer_help_2: "Delivery in 2–4 days",
  footer_help_3: "7-day exchange",
  footer_help_4: "",
  footer_ordering_heading: "Ordering",
  footer_ordering_text:
    "Place your order online and we will call to confirm before dispatch. Pay the courier when it arrives.",
  footer_ordering_cta: "Start shopping",
} as const;

/**
 * Footer copy resolved from settings. A missing key falls back to its default;
 * an existing blank value stays blank so the owner can hide that piece.
 */
function footerValue(
  settings: Record<string, string | undefined>,
  key: keyof typeof FOOTER_DEFAULTS,
): string {
  const value = settings[key];
  return value === undefined ? FOOTER_DEFAULTS[key] : value.trim();
}

export function footerContent(
  settings: Record<string, string | undefined>,
): FooterContent {
  return {
    helpLines: [
      footerValue(settings, "footer_help_1"),
      footerValue(settings, "footer_help_2"),
      footerValue(settings, "footer_help_3"),
      footerValue(settings, "footer_help_4"),
    ],
    orderingHeading: footerValue(settings, "footer_ordering_heading"),
    orderingText: footerValue(settings, "footer_ordering_text"),
    orderingButtonLabel: footerValue(settings, "footer_ordering_cta"),
  };
}

/** How many products the cart's "Add more for you" strip may show (1-4). */
export function cartSuggestionCount(
  settings: Record<string, string | undefined>,
): number {
  const value = Number(settings.cart_suggestions_count);
  if (!Number.isFinite(value)) return 1;
  return Math.min(4, Math.max(1, Math.trunc(value)));
}

