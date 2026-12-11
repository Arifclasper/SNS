import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { PageView } from "@/lib/models";
import { ready } from "@/lib/mongoose";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * First-party visitor counter. The browser tracker posts one path per
 * navigation; the visitor cookie, bot filter, device and host-only referrer
 * are all derived here so no IP address or personal data is stored.
 */

const VISITOR_COOKIE = "sns_vid";
const VISITOR_MAX_AGE = 60 * 60 * 24 * 365;
const MAX_PATH_LENGTH = 300;
const BOT_RE = /bot|crawl|spider|slurp|preview|headless|curl|wget|python|monitor|uptime/i;
const MOBILE_RE = /mobi|android|iphone|ipod|opera mini/i;
const TABLET_RE = /ipad|tablet|playbook|silk/i;

function noContent(): NextResponse {
  return new NextResponse(null, { status: 204 });
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;

  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() !== name) continue;
    const value = part.slice(separator + 1).trim();
    return value || null;
  }
  return null;
}

function cleanPath(value: unknown): string | null {
  if (typeof value !== "string") return null;

  // Store only the route, never query strings or hash fragments.
  const path = value.split(/[?#]/, 1)[0];
  if (!path.startsWith("/")) return null;
  if (path.startsWith("/admin") || path.startsWith("/api")) return null;
  if (path.length > MAX_PATH_LENGTH) return null;
  return path;
}

function deviceOf(userAgent: string): "mobile" | "tablet" | "desktop" {
  // Tablets are checked first because Android tablets also match "android".
  if (TABLET_RE.test(userAgent)) return "tablet";
  if (MOBILE_RE.test(userAgent)) return "mobile";
  return "desktop";
}

function requestHostname(request: Request): string {
  const header = request.headers.get("host")?.trim();
  if (header) {
    // Drop the port; the host header may also be an IPv6 literal in brackets.
    return header.replace(/:\d+$/, "").toLowerCase().replace(/\.$/, "");
  }

  try {
    return new URL(request.url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function referrerHost(value: unknown, requestHost: string): string | null {
  if (typeof value !== "string" || !value.trim()) return null;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return null;

  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host || host === requestHost) return null;
  return host.replace(/^www\./, "") || null;
}

function dhakaDay(): string {
  // en-CA formats as YYYY-MM-DD, matching the PageView `day` key.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export async function POST(request: Request) {
  const userAgent = request.headers.get("user-agent") ?? "";
  if (BOT_RE.test(userAgent)) return noContent();

  const body: unknown = await request.json().catch(() => null);
  const fields =
    typeof body === "object" && body !== null
      ? (body as { path?: unknown; referrer?: unknown })
      : {};

  const path = cleanPath(fields.path);
  if (!path) return noContent();

  const existingId = readCookie(request, VISITOR_COOKIE);
  const visitorId =
    existingId && existingId.length <= 128 ? existingId : randomUUID();

  try {
    await ready();
    await PageView.create({
      visitor_id: visitorId,
      path,
      referrer_host: referrerHost(fields.referrer, requestHostname(request)),
      device: deviceOf(userAgent),
      day: dhakaDay(),
      created_at: new Date(),
    });
  } catch (error) {
    // Tracking must never break a customer's page load.
    console.error("Could not record page view", error);
  }

  const response = noContent();
  if (visitorId !== existingId) {
    response.cookies.set(VISITOR_COOKIE, visitorId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: VISITOR_MAX_AGE,
    });
  }
  return response;
}

export function GET() {
  return new NextResponse(null, {
    status: 405,
    headers: { Allow: "POST" },
  });
}
