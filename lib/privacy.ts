/** Editable privacy page copy. Missing or blank values fall back to this text. */

export const PRIVACY_TEXT_KEY = "privacy_text";
export const PRIVACY_TEXT_MAX = 8000;

export const DEFAULT_PRIVACY_TEXT = `We collect the information you give us when you place an order: your name, phone number, delivery address, city and any order note. We use it only to confirm, pack and deliver your order, and to contact you about it.

We keep a record of orders, payments and receipts so we can provide customer support and keep our accounts accurate. We do not sell your personal information.

Our website uses cookies and similar technologies to remember your cart, keep the owner console secure, and understand how the shop is used. We also use the Meta Pixel and, when configured, the Meta Conversions API to measure visits, add-to-cart actions and purchases from our Facebook and Instagram ads. Meta may receive information such as the pages you visit, the products you view and the order value, together with cookie identifiers. This helps us measure and improve our advertising.

You can ask us to correct or delete your personal information by contacting us using the phone number or WhatsApp link in the footer. We may keep order records where we are required to for accounting or legal reasons.`;

export function privacyText(settings: Record<string, string | undefined>): string {
  const raw = settings[PRIVACY_TEXT_KEY];
  const value = String(raw ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/^\n+|\n+$/g, "")
    .slice(0, PRIVACY_TEXT_MAX)
    .trim();
  return value || DEFAULT_PRIVACY_TEXT;
}
