"use client";

import { useRef, useState } from "react";
import { MAX_AUDIO_UPLOAD_MB } from "@/lib/config";
import { AUDIO_ACCEPT, uploadAudioFile } from "@/lib/upload-image";

function isCloudinaryHost(host: string): boolean {
  return host === "res.cloudinary.com" || host.endsWith(".cloudinary.com");
}

/** Site-relative paths and absolute http(s) links are both acceptable. */
function isAllowedAudioLink(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/")) return !trimmed.startsWith("//");
  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function isUploadedValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/api/media/")) return true;
  try {
    return isCloudinaryHost(new URL(trimmed).hostname.toLowerCase());
  } catch {
    return false;
  }
}

function filenameOf(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const url = new URL(trimmed);
    const last = url.pathname.split("/").filter(Boolean).pop();
    if (last) return decodeURIComponent(last);
  } catch {
    /* Not an absolute URL; fall back to the raw path below. */
  }
  const last = trimmed.split("/").filter(Boolean).pop();
  return last || trimmed;
}

export function AudioPicker({
  id,
  label = "Audio",
  value,
  onChange,
  hint,
  disabled = false,
}: {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const [linkDraft, setLinkDraft] = useState("");
  const [linkError, setLinkError] = useState("");

  const hasValue = value.trim().length > 0;
  const uploaded = isUploadedValue(value);
  const busy = uploading || disabled;

  async function upload(file: File) {
    setError("");
    setUploading(true);
    try {
      const result = await uploadAudioFile(file);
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

  function toggleLinkPanel() {
    if (!showLink) {
      setLinkDraft(value);
      setLinkError("");
    }
    setShowLink(!showLink);
  }

  function commitLink() {
    const next = linkDraft.trim();
    if (!isAllowedAudioLink(next)) {
      setLinkError("Paste a full https:// link or a site path that starts with /.");
      return;
    }
    setLinkError("");
    if (next !== value) onChange(next);
  }

  return (
    <div>
      <label htmlFor={id} className="label">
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
          className={`block w-full rounded-[10px] border-2 border-dashed px-3 py-3 text-left transition-colors ${
            hasValue ? "pr-10" : ""
          } ${
            dragActive
              ? "border-brand bg-brand-soft"
              : "border-line-strong bg-raised/60"
          } ${
            busy
              ? "cursor-not-allowed opacity-60"
              : "cursor-pointer hover:border-brand hover:bg-brand-soft/50"
          }`}
        >
          <span className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[20px] font-semibold text-brand"
            >
              ♪
            </span>

            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-semibold text-ink">
                {uploading
                  ? "Uploading…"
                  : hasValue
                    ? "Replace audio"
                    : "Upload audio from your device"}
              </span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">
                {hasValue
                  ? "Click or drop a new track to replace it."
                  : "Click to browse or drag and drop."}
              </span>
              <span className="mt-0.5 block text-[10px] leading-relaxed text-muted">
                MP3, M4A, OGG, WAV · up to {MAX_AUDIO_UPLOAD_MB} MB
              </span>
            </span>
          </span>
        </button>

        {hasValue && (
          <button
            type="button"
            onClick={() => {
              setError("");
              setLinkError("");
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
        accept={AUDIO_ACCEPT}
        className="hidden"
        disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
        }}
      />

      {hasValue && (
        <div className="mt-2 rounded-[8px] border border-line bg-raised/60 px-2.5 py-2">
          <audio
            controls
            preload="metadata"
            src={value}
            className="w-full"
            aria-label={`${label} preview`}
          />
          <p className="mt-1 truncate text-[11px] text-muted" title={filenameOf(value)}>
            {filenameOf(value)}
          </p>
        </div>
      )}

      {(hint || error || uploaded || uploading) && (
        <div className="mt-1 space-y-0.5" aria-live="polite">
          {error ? (
            <p role="alert" className="text-[11px] leading-relaxed text-danger">
              {error}
            </p>
          ) : uploading ? (
            <p className="text-[11px] leading-relaxed text-muted">Uploading your audio…</p>
          ) : uploaded ? (
            <p className="text-[11px] leading-relaxed text-muted">
              Uploaded audio · stored in the store database
            </p>
          ) : hint ? (
            <p className="text-[11px] leading-relaxed text-muted">{hint}</p>
          ) : null}
        </div>
      )}

      <div className="mt-2">
        <button
          type="button"
          onClick={toggleLinkPanel}
          aria-expanded={showLink}
          aria-controls={showLink ? `${id}-link-panel` : undefined}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-brand transition-colors hover:text-brand-hover hover:underline"
        >
          {showLink ? "Hide audio link" : "Or paste an audio link"}
          <span aria-hidden="true">{showLink ? "▴" : "▾"}</span>
        </button>

        {showLink && (
          <div id={`${id}-link-panel`} className="mt-1.5">
            <input
              id={`${id}-link`}
              value={linkDraft}
              onChange={(event) => {
                const next = event.target.value;
                setLinkDraft(next);
                setLinkError("");
                // Keep the form state current even if the owner taps Save
                // without blurring the input first (common on phones).
                onChange(next);
              }}
              onBlur={commitLink}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitLink();
                }
              }}
              className={`input ${linkError ? "border-danger" : ""}`}
              placeholder="https://example.com/track.mp3"
              disabled={disabled}
              aria-label={`${label} audio link`}
              aria-invalid={Boolean(linkError)}
              aria-describedby={linkError ? `${id}-link-error` : undefined}
            />
            {linkError ? (
              <p
                id={`${id}-link-error`}
                role="alert"
                className="mt-1 text-[10px] leading-relaxed text-danger"
              >
                {linkError}
              </p>
            ) : (
              <p className="mt-1 text-[10px] leading-relaxed text-muted">
                Paste a direct audio link (https://…) or a path on this site (/audio/track.mp3).
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
