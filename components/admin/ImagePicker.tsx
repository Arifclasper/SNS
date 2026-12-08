"use client";

import { useRef, useState } from "react";
import { DIRECT_IMAGE_MAX_MB } from "@/lib/config";
import { cloudinaryImage } from "@/lib/images";
import { IMAGE_ACCEPT, uploadImageFile } from "@/lib/upload-image";

const SOCIAL_CDN_HOSTS = ["fbcdn.net", "facebook.com", "instagram.com", "cdninstagram.com"];

/** Returns the hostname of an absolute, protocol-relative or bare URL. */
function hostOf(value: string): string | null {
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return null;
  }

  let candidate = trimmed;
  if (candidate.startsWith("//")) candidate = `https:${candidate}`;
  else if (!/^https?:\/\//i.test(candidate)) candidate = `https://${candidate}`;

  try {
    return new URL(candidate).hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return null;
  }
}

function isCloudinaryHost(host: string): boolean {
  return host === "cloudinary.com" || host.endsWith(".cloudinary.com");
}

/** A pasted external picture that is not one of our Cloudinary uploads. */
function isExternalLink(value: string): boolean {
  const trimmed = value.trim();
  if (!/^(https?:)?\/\//i.test(trimmed)) return false;
  const host = hostOf(trimmed);
  return Boolean(host && !isCloudinaryHost(host));
}

function isSocialCdnLink(value: string): boolean {
  const host = hostOf(value);
  if (!host) return false;
  const hostname = host;
  return SOCIAL_CDN_HOSTS.some(
    (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
  );
}

function isUploadedValue(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.startsWith("/api/media/")) return true;
  const host = hostOf(trimmed);
  return Boolean(host && isCloudinaryHost(host));
}

export function ImagePicker({
  id,
  label = "Picture",
  value,
  onChange,
  hint,
  compact = false,
  disabled = false,
}: {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  compact?: boolean;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [brokenPreview, setBrokenPreview] = useState("");
  const [linkOverride, setLinkOverride] = useState<boolean | null>(null);

  const hasValue = value.trim().length > 0;
  const isUploaded = isUploadedValue(value);
  const isSocialLink = isSocialCdnLink(value);
  const previewAvailable = hasValue && brokenPreview !== value;
  const showLink = linkOverride ?? isExternalLink(value);
  const busy = uploading || disabled;

  async function upload(file: File) {
    setError("");
    setUploading(true);
    try {
      const result = await uploadImageFile(file);
      onChange(result.url);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function openFilePicker() {
    if (busy) return;
    inputRef.current?.click();
  }

  return (
    <div>
      <label htmlFor={id} className={compact ? "sr-only" : "label"}>
        {label}
      </label>

      <div
        className="relative"
        onDragEnter={(event) => {
          event.preventDefault();
          if (busy) return;
          dragDepth.current += 1;
          setDragActive(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          if (busy) return;
          event.dataTransfer.dropEffect = "copy";
          setDragActive(true);
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (dragDepth.current === 0) setDragActive(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          dragDepth.current = 0;
          setDragActive(false);
          if (busy) return;
          const file = event.dataTransfer.files?.[0];
          if (file) void upload(file);
        }}
      >
        <button
          id={id}
          type="button"
          onClick={openFilePicker}
          aria-disabled={busy}
          aria-busy={uploading}
          className={`block w-full rounded-[10px] border-2 border-dashed text-left transition-colors ${
            compact ? "px-2.5 py-2.5" : "px-3 py-3"
          } ${hasValue ? "pr-10" : ""} ${
            dragActive
              ? "border-brand bg-brand-soft"
              : "border-line-strong bg-raised/60"
          } ${
            busy
              ? "cursor-not-allowed opacity-60"
              : "cursor-pointer hover:border-brand hover:bg-brand-soft/50"
          }`}
        >
          <span className={`flex items-center ${compact ? "gap-2" : "gap-3"}`}>
            {hasValue ? (
              <span
                className={`shrink-0 overflow-hidden rounded-[6px] border border-line bg-white ${
                  compact ? "h-12 w-12" : "h-16 w-16"
                }`}
              >
                {previewAvailable ? (
                  // Admin media values can be Cloudinary URLs, local routes or pasted links.
                  // Cloudinary's f_auto transform renders HEIC originals as JPEG/WebP.
                  <img
                    src={cloudinaryImage(value, 200)}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-cover"
                    onError={() => setBrokenPreview(value)}
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center px-1 text-center text-[10px] leading-tight text-muted">
                    No preview
                  </span>
                )}
              </span>
            ) : (
              <span
                aria-hidden="true"
                className={`flex shrink-0 items-center justify-center rounded-full bg-brand-soft font-semibold text-brand ${
                  compact ? "h-9 w-9 text-[16px]" : "h-11 w-11 text-[20px]"
                }`}
              >
                ↑
              </span>
            )}

            <span className="min-w-0 flex-1">
              <span className="block text-[12px] font-semibold text-ink">
                {uploading
                  ? "Uploading…"
                  : hasValue
                    ? "Replace photo"
                    : "Upload a photo from your device"}
              </span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">
                {hasValue
                  ? "Click or drop a new photo to replace it."
                  : "Click to browse or drag and drop."}
              </span>
              <span className="mt-0.5 block text-[10px] leading-relaxed text-muted">
                JPG, PNG, WebP, GIF, AVIF or HEIC · up to {DIRECT_IMAGE_MAX_MB} MB
              </span>
            </span>
          </span>
        </button>

        {hasValue && (
          <button
            type="button"
            onClick={() => {
              setError("");
              onChange("");
            }}
            disabled={busy}
            className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full border border-line-strong bg-white text-[15px] leading-none text-danger transition-colors hover:bg-danger-soft disabled:opacity-50"
            aria-label={`Remove ${label.toLowerCase()}`}
          >
            ×
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        className="hidden"
        disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
        }}
      />

      {(hint || error || isUploaded || uploading) && (
        <div className="mt-1 space-y-0.5" aria-live="polite">
          {error ? (
            <p role="alert" className="text-[11px] leading-relaxed text-danger">
              {error}
            </p>
          ) : uploading ? (
            <p className="text-[11px] leading-relaxed text-muted">Uploading your picture…</p>
          ) : isUploaded ? (
            <p className="text-[11px] leading-relaxed text-muted">
              Uploaded picture · stored in the store database
            </p>
          ) : hint ? (
            <p className="text-[11px] leading-relaxed text-muted">{hint}</p>
          ) : null}
        </div>
      )}

      <div className="mt-2">
        <button
          type="button"
          onClick={() => setLinkOverride(!showLink)}
          aria-expanded={showLink}
          aria-controls={showLink ? `${id}-link-panel` : undefined}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-brand transition-colors hover:text-brand-hover hover:underline"
        >
          {showLink ? "Hide image link" : "Or paste an image link"}
          <span aria-hidden="true">{showLink ? "▴" : "▾"}</span>
        </button>

        {showLink && (
          <div id={`${id}-link-panel`} className="mt-1.5">
            <input
              id={`${id}-link`}
              value={value}
              onChange={(event) => onChange(event.target.value)}
              className={`input ${compact ? "text-[12px]" : "text-[13px]"}`}
              placeholder="https://example.com/photo.jpg"
              disabled={disabled}
              aria-label={`${label} image link`}
            />
            <p className="mt-1 text-[10px] leading-relaxed text-muted">
              Paste a direct image link. Uploading from your device is more reliable.
            </p>
          </div>
        )}

        {isSocialLink && (
          <div className="mt-1.5 flex gap-2 rounded-[6px] border border-warning/25 bg-warning-soft px-3 py-2 text-[11px] leading-relaxed text-warning">
            <span aria-hidden="true">⚠</span>
            <p>
              Facebook and Instagram image links stop working after a few days. Upload the photo
              instead.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
