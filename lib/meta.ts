/**
 * Server-only Meta Pixel + Conversions API helpers.
 *
 * Never import this module from a client component: it reads the CAPI access
 * token and uses `node:crypto`. The browser-side counterpart is
 * `lib/meta-client.ts`.
 *
 * The pixel itself, and every browser event, is sent through `components/MetaPixel.tsx`
 * and the small Meta event components. Purchases are additionally sent from the
 * server after checkout so they still count when a customer closes the tab early.
 */

import { createHash } from "node:crypto";
import { SITE_URL } from "./config";
import { normalizePhone } from "./settings";

export const META_PIXEL_ENABLED_KEY = "meta_pixel_enabled";
export const META_PIXEL_ID_KEY = "meta_pixel_id";
export const META_DOMAIN_VERIFICATION_KEY = "meta_domain_verification";
export const META_CAPI_TOKEN_KEY = "meta_capi_token";
export const META_TEST_EVENT_CODE_KEY = "meta_test_event_code";

/** Graph API version used for the Conversions API calls. */
const DEFAULT_GRAPH_VERSION = "v23.0";

/** Meta Pixel IDs are 15 or 16 digits. */
export function isValidPixelId(value: string): boolean {
  return /^\d{15,16}$/.test(value.trim());
}

export type MetaSettings = {
  enabled: boolean;
  pixelId: string;
  domainVerification: string;
  capiToken: string;
  testEventCode: string;
};

function rawSetting(
  settings: Record<string, string | undefined>,
  key: string,
): string {
  return String(settings[key] ?? "").trim();
}

/** Reads every Meta-related value from the `settings` collection. */
export function parseMetaSettings(
  settings: Record<string, string | undefined>,
): MetaSettings {
  return {
    enabled: rawSetting(settings, META_PIXEL_ENABLED_KEY) === "1",
    pixelId: rawSetting(settings, META_PIXEL_ID_KEY),
    domainVerification: rawSetting(settings, META_DOMAIN_VERIFICATION_KEY),
    capiToken: rawSetting(settings, META_CAPI_TOKEN_KEY),
    testEventCode: rawSetting(settings, META_TEST_EVENT_CODE_KEY),
  };
}

function graphVersion(): string {
  const configured = process.env.META_GRAPH_VERSION?.trim();
  return configured || DEFAULT_GRAPH_VERSION;
}

/** Meta expects normalised, lower-cased values hashed with SHA-256. */
function hashMetaValue(value: string | null | undefined): string | null {
  const normalised = String(value ?? "").trim().toLowerCase();
  if (!normalised) return null;
  return createHash("sha256").update(normalised).digest("hex");
}

export type MetaPurchaseDetails = {
  /** Order code, used as `event_id` to deduplicate the browser Purchase. */
  orderCode: string;
  /** Internal order id, sent as `external_id`. */
  orderId: string;
  /** Public order token, used to build `/order/<token>`. */
  orderToken: string;
  orderTotal: number;
  productIds: string[];
  numItems: number;
  customerName?: string;
  phone?: string;
  city?: string;
  clientIp?: string;
  userAgent?: string;
  fbp?: string;
  fbc?: string;
};

type GraphErrorBody = { error?: { message?: string } };

async function postEvents(
  pixelId: string,
  payload: Record<string, unknown>,
  label: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const endpoint = `https://graph.facebook.com/${graphVersion()}/${pixelId}/events`;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });

    const text = await response.text();
    let body: GraphErrorBody | null = null;
    try {
      body = text ? (JSON.parse(text) as GraphErrorBody) : null;
    } catch {
      body = null;
    }

    const message = body?.error?.message?.trim();
    if (!response.ok || message) {
      const error = message || `Meta Graph API returned HTTP ${response.status}.`;
      console.error(`Meta Conversions API ${label} failed: ${error}`);
      return { ok: false, error };
    }

    return { ok: true };
  } catch (error) {
    console.error(`Meta Conversions API ${label} failed`, error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "The Meta request failed.",
    };
  }
}

function purchaseUserData(details: MetaPurchaseDetails): Record<string, unknown> {
  const userData: Record<string, unknown> = {};
  const hashedCountry = hashMetaValue("bd");
  if (hashedCountry) userData.country = hashedCountry;

  const phone = normalizePhone(details.phone).replace(/\D/g, "");
  const hashedPhone = hashMetaValue(phone);
  if (hashedPhone) userData.ph = hashedPhone;

  const nameParts = String(details.customerName ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const hashedFirstName = hashMetaValue(nameParts[0]);
  const hashedLastName = hashMetaValue(nameParts.slice(1).join(" "));
  if (hashedFirstName) userData.fn = hashedFirstName;
  if (hashedLastName) userData.ln = hashedLastName;

  const hashedCity = hashMetaValue(details.city);
  if (hashedCity) userData.ct = hashedCity;

  const hashedExternalId = hashMetaValue(details.orderId);
  if (hashedExternalId) userData.external_id = hashedExternalId;
  if (details.clientIp) userData.client_ip_address = details.clientIp;
  if (details.userAgent) userData.client_user_agent = details.userAgent;
  if (details.fbp) userData.fbp = details.fbp;
  if (details.fbc) userData.fbc = details.fbc;

  return userData;
}

/**
 * Sends a server-side Purchase event. This is best-effort: an order must never
 * fail because Meta is unreachable or the settings are incomplete.
 */
export async function sendMetaPurchaseEvent(
  settings: Record<string, string | undefined>,
  details: MetaPurchaseDetails,
): Promise<void> {
  const meta = parseMetaSettings(settings);
  if (!meta.enabled || !isValidPixelId(meta.pixelId) || !meta.capiToken) return;
  if (!details.orderCode || !details.orderId || !details.orderToken) return;

  const value = Number(details.orderTotal);
  const productIds = Array.isArray(details.productIds)
    ? details.productIds.filter(Boolean)
    : [];

  const payload: Record<string, unknown> = {
    data: [
      {
        event_name: "Purchase",
        event_time: Math.floor(Date.now() / 1000),
        event_id: details.orderCode,
        action_source: "website",
        event_source_url: `${SITE_URL}/order/${encodeURIComponent(details.orderToken)}`,
        user_data: purchaseUserData(details),
        custom_data: {
          value: Number.isFinite(value) ? Math.round(value * 100) / 100 : 0,
          currency: "BDT",
          content_ids: productIds,
          content_type: "product",
          num_items: Math.max(1, Math.trunc(Number(details.numItems) || 0)),
          order_id: details.orderCode,
        },
      },
    ],
    access_token: meta.capiToken,
  };

  if (meta.testEventCode) payload.test_event_code = meta.testEventCode;

  await postEvents(meta.pixelId, payload, "Purchase");
}

/**
 * Sends a sample Purchase to Meta so the owner can confirm the token and test
 * event code from the admin page. Uses `test_event_code` when it is configured.
 */
export async function sendMetaTestEvent(
  settings: Record<string, string | undefined>,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const meta = parseMetaSettings(settings);

  if (!isValidPixelId(meta.pixelId)) {
    return { ok: false, error: "Save a valid 15–16 digit Pixel ID first." };
  }
  if (!meta.capiToken) {
    return { ok: false, error: "Save a Conversions API access token first." };
  }

  const now = Math.floor(Date.now() / 1000);
  const payload: Record<string, unknown> = {
    data: [
      {
        event_name: "Purchase",
        event_time: now,
        event_id: `sns-test-${now}`,
        action_source: "website",
        event_source_url: `${SITE_URL}/`,
        user_data: { country: hashMetaValue("bd") },
        custom_data: {
          value: 100,
          currency: "BDT",
          content_ids: ["test-product"],
          content_type: "product",
          num_items: 1,
          order_id: `TEST-${now}`,
        },
      },
    ],
    access_token: meta.capiToken,
  };

  if (meta.testEventCode) payload.test_event_code = meta.testEventCode;

  return postEvents(meta.pixelId, payload, "test event");
}
