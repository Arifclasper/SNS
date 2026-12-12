/**
 * Client-safe Meta Pixel helpers.
 *
 * This module is imported by client components, so it must never pull in
 * server-only code (tokens, `node:crypto`, the Graph API, etc.). The pixel ID
 * itself is public and is injected by `components/MetaPixel.tsx`.
 */

export type MetaTrackOptions = {
  /** Shared with the Conversions API event so Meta can deduplicate them. */
  eventID?: string;
};

export type MetaEventParams = Record<string, unknown>;

type QueuedMetaEvent = {
  event: string;
  params?: MetaEventParams;
  options?: MetaTrackOptions;
};

type MetaFbq = {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[];
  push?: unknown;
  loaded?: boolean;
  version?: string;
};

declare global {
  interface Window {
    fbq?: MetaFbq;
    _fbq?: MetaFbq;
    /**
     * Events tracked before the base snippet (or `fbevents.js`) is ready are
     * held here and flushed by `MetaPixel` once the pixel has loaded.
     */
    __snsMetaQueue?: QueuedMetaEvent[];
  }
}

const MAX_QUEUED_EVENTS = 50;

/** Calls `fbq` when it is available. Returns false when it is not. */
function sendMetaEvent(
  event: string,
  params?: MetaEventParams,
  options?: MetaTrackOptions,
): boolean {
  if (typeof window === "undefined") return false;

  const fbq = window.fbq;
  if (typeof fbq !== "function") return false;

  try {
    if (options?.eventID) {
      fbq("track", event, params ?? {}, { eventID: options.eventID });
    } else {
      fbq("track", event, params ?? {});
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Sends a standard Meta Pixel event. Safe to call before the pixel script has
 * loaded: the event is queued and sent as soon as the pixel is ready.
 */
export function trackMeta(
  event: string,
  params?: MetaEventParams,
  options?: MetaTrackOptions,
): void {
  if (typeof window === "undefined") return;
  if (sendMetaEvent(event, params, options)) return;

  const queue = (window.__snsMetaQueue ??= []);
  queue.push({ event, params, options });
  if (queue.length > MAX_QUEUED_EVENTS) queue.shift();
}

/** Flushes queued events, preserving their order. No-op before `fbq` exists. */
export function flushMetaQueue(): void {
  if (typeof window === "undefined" || typeof window.fbq !== "function") return;

  const queue = window.__snsMetaQueue;
  if (!queue || queue.length === 0) return;

  while (queue.length > 0 && typeof window.fbq === "function") {
    const entry = queue[0];
    if (!sendMetaEvent(entry.event, entry.params, entry.options)) break;
    queue.shift();
  }

  if (queue.length === 0) {
    window.__snsMetaQueue = [];
  }
}
