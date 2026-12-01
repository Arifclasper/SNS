/**
 * Product videos are stored as public links on the product document — never as
 * uploaded files. This module turns the link the owner pastes into the URL the
 * storefront embeds, and rejects links it cannot play safely.
 */

export type VideoSourceKind = "youtube" | "drive" | "vimeo" | "facebook" | "file";

export type VideoSource = {
  kind: VideoSourceKind;
  /** URL handed to the player (the stored link, or the provider's embed URL). */
  src: string;
  /** Provider video id, used by the custom YouTube/Vimeo players. */
  id?: string;
};

const DIRECT_VIDEO_EXTENSIONS = [
  ".mp4",
  ".webm",
  ".ogg",
  ".ogv",
  ".mov",
  ".m4v",
];

const FACEBOOK_KEEP_PARAMS = new Set(["v", "id"]);
const FACEBOOK_RESOLVE_TIMEOUT_MS = 8000;

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{6,20}$/;
const DRIVE_ID_RE = /^[A-Za-z0-9_-]+$/;
const VIMEO_ID_RE = /^\d+$/;

/** Accepts `example.com/x` as well as full URLs, and never throws. */
function parseUrl(value: string): URL | null {
  if (!value) return null;

  const candidate = value.startsWith("//")
    ? `https:${value}`
    : /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)
      ? value
      : `https://${value}`;

  try {
    return new URL(candidate);
  } catch {
    return null;
  }
}

function normaliseHost(url: URL) {
  return url.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
}

function youtubeId(url: URL): string | null {
  const host = normaliseHost(url);

  if (host === "youtu.be") {
    const id = url.pathname.split("/").filter(Boolean)[0];
    return id && YOUTUBE_ID_RE.test(id) ? id : null;
  }

  const isYouTube =
    host === "youtube.com" ||
    host.endsWith(".youtube.com") ||
    host === "youtube-nocookie.com" ||
    host.endsWith(".youtube-nocookie.com");
  if (!isYouTube) return null;

  if (url.pathname === "/watch" || url.pathname === "/watch/") {
    const id = url.searchParams.get("v");
    return id && YOUTUBE_ID_RE.test(id) ? id : null;
  }

  const [first, second] = url.pathname.split("/").filter(Boolean);
  if (first && ["shorts", "embed", "live", "v"].includes(first) && second) {
    return YOUTUBE_ID_RE.test(second) ? second : null;
  }

  return null;
}

function driveId(url: URL): string | null {
  if (normaliseHost(url) !== "drive.google.com") return null;

  const fileMatch = url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/);
  if (fileMatch) return fileMatch[1];

  const id = url.searchParams.get("id");
  return id && DRIVE_ID_RE.test(id) ? id : null;
}

function vimeoId(url: URL): string | null {
  const host = normaliseHost(url);
  if (host !== "vimeo.com" && host !== "player.vimeo.com") return null;

  const parts = url.pathname.split("/").filter(Boolean);
  const id = [...parts].reverse().find((part) => VIMEO_ID_RE.test(part));
  return id ?? null;
}

/* ------------------------------- facebook -------------------------------- */

function isFacebookHost(host: string): boolean {
  return (
    host === "fb.watch" ||
    host === "fb.com" ||
    host.endsWith(".fb.com") ||
    host === "facebook.com" ||
    host.endsWith(".facebook.com")
  );
}

/** Strips share/tracking parameters Facebook appends to copied links. */
function cleanFacebookUrl(url: URL): string {
  const clean = new URL(url.href);
  clean.hash = "";
  const host = clean.hostname.toLowerCase();
  if (host.endsWith("facebook.com") && host !== "www.facebook.com") {
    clean.hostname = "www.facebook.com";
  }
  for (const key of [...clean.searchParams.keys()]) {
    if (!FACEBOOK_KEEP_PARAMS.has(key)) clean.searchParams.delete(key);
  }
  return clean.href;
}

function facebookVideoId(url: URL): string | null {
  const parts = url.pathname.split("/").filter(Boolean);

  // /reel/{id}
  if (parts[0] === "reel" && parts[1] && /^[A-Za-z0-9]+$/.test(parts[1])) {
    return parts[1];
  }

  const queryId = url.searchParams.get("v");
  if (queryId && /^\d+$/.test(queryId)) return queryId;

  // /{page}/videos/{id}
  const videosIndex = parts.indexOf("videos");
  if (videosIndex > 0 && parts[videosIndex + 1] && /^\d+$/.test(parts[videosIndex + 1])) {
    return parts[videosIndex + 1];
  }

  return null;
}

/** `/share/r/…`, `/share/v/…` and `fb.watch/…` only work after a redirect. */
function isFacebookShortLink(url: URL): boolean {
  if (normaliseHost(url) === "fb.watch") return true;
  const parts = url.pathname.split("/").filter(Boolean);
  return parts[0] === "share" && (parts[1] === "r" || parts[1] === "v");
}

function facebookEmbedSrc(canonicalUrl: string): string {
  return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
    canonicalUrl,
  )}&show_text=false&mute=0&width=560`;
}

/**
 * Turns a Facebook video URL into the canonical watch/reel URL that the embed
 * plugin accepts. Share links are followed once so the redirect target is
 * stored instead of the short code.
 */
export async function resolveFacebookVideoUrl(input: unknown): Promise<string | null> {
  const raw = String(input ?? "").trim();
  if (!raw) return null;

  const url = parseUrl(raw);
  if (!url || !isFacebookHost(normaliseHost(url))) return null;

  if (!isFacebookShortLink(url)) {
    return facebookVideoId(url) ? cleanFacebookUrl(url) : null;
  }

  try {
    let current = url.href;

    for (let hop = 0; hop < 3; hop++) {
      const response = await fetch(current, {
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(FACEBOOK_RESOLVE_TIMEOUT_MS),
        headers: {
          "user-agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
          accept:
            "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
          "accept-language": "en-US,en;q=0.9",
          "sec-fetch-mode": "navigate",
          "sec-fetch-dest": "document",
          "sec-fetch-site": "none",
          "sec-fetch-user": "?1",
          "upgrade-insecure-requests": "1",
          connection: "close",
        },
      });

      const location = response.headers.get("location");
      if (!location) return null;

      current = new URL(location, current).href;
      const finalUrl = parseUrl(current);
      if (finalUrl && isFacebookHost(normaliseHost(finalUrl)) && facebookVideoId(finalUrl)) {
        return cleanFacebookUrl(finalUrl);
      }
    }

    return null;
  } catch {
    return null;
  }
}

/** True for `/share/r/…` style links, which only work after a redirect. */
export function needsFacebookResolve(input: unknown): boolean {
  const url = parseUrl(String(input ?? "").trim());
  return Boolean(url && isFacebookHost(normaliseHost(url)) && isFacebookShortLink(url));
}

function isDirectVideo(url: URL) {
  const path = url.pathname.toLowerCase();
  return DIRECT_VIDEO_EXTENSIONS.some((extension) => path.endsWith(extension));
}

/**
 * Returns the embeddable source for a stored product video link, or null when
 * the link is empty or not a supported provider.
 */
export function resolveVideoSource(input: unknown): VideoSource | null {
  const raw = String(input ?? "").trim();
  if (!raw) return null;

  const url = parseUrl(raw);
  if (!url || (url.protocol !== "http:" && url.protocol !== "https:")) return null;

  const youtube = youtubeId(url);
  if (youtube) {
    return {
      kind: "youtube",
      id: youtube,
      src: `https://www.youtube-nocookie.com/embed/${youtube}`,
    };
  }

  const drive = driveId(url);
  if (drive) {
    return {
      kind: "drive",
      id: drive,
      src: `https://drive.google.com/file/d/${drive}/preview`,
    };
  }

  const vimeo = vimeoId(url);
  if (vimeo) {
    return {
      kind: "vimeo",
      id: vimeo,
      src: `https://player.vimeo.com/video/${vimeo}`,
    };
  }

  if (isFacebookHost(normaliseHost(url))) {
    const id = facebookVideoId(url);
    if (!id) return null;
    return {
      kind: "facebook",
      id,
      src: facebookEmbedSrc(cleanFacebookUrl(url)),
    };
  }

  if (isDirectVideo(url)) {
    return { kind: "file", src: url.href };
  }

  return null;
}

/**
 * Validates what the owner pasted into the product form and returns the value
 * to store. An empty input is allowed and clears the product video.
 */
export async function normalizeVideoUrl(
  input: unknown,
): Promise<{ url: string; error?: string }> {
  const raw = String(input ?? "").trim();
  if (!raw) return { url: "" };

  if (raw.length > 2000) {
    return { url: "", error: "That video link is too long." };
  }

  const url = parseUrl(raw);
  if (!url) {
    return { url: "", error: "Paste the full video link, starting with https://." };
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { url: "", error: "Video links must start with http:// or https://." };
  }

  if (isFacebookHost(normaliseHost(url))) {
    const canonical = await resolveFacebookVideoUrl(raw);
    if (!canonical) {
      return {
        url: "",
        error:
          "That Facebook link could not be opened. Use a public video link such as facebook.com/reel/… or facebook.com/watch/?v=…",
      };
    }
    return { url: canonical };
  }

  if (!resolveVideoSource(raw)) {
    return {
      url: "",
      error:
        "Use a YouTube, Facebook, Google Drive, Vimeo or direct .mp4/.webm video link.",
    };
  }

  return { url: raw };
}
