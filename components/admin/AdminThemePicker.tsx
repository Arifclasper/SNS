"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  saveAdminThemeWithCustom,
  type ThemeActionState,
} from "@/app/admin/theme-actions";
import { ImagePicker } from "@/components/admin/ImagePicker";
import { ThemeCustomFields } from "@/components/admin/ThemeCustomFields";
import {
  CUSTOM_GIF_THEME_ID,
  DEFAULT_ADMIN_THEME_ID,
  adminPreviewTokens,
  type AdminTheme,
  type AdminThemeGif,
} from "@/lib/admin-theme";
import type { ThemeCustom } from "@/lib/storefront-theme";

type GifMode = AdminThemeGif["mode"];

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Save admin theme"}
    </button>
  );
}

function CheckIcon() {
  return (
    <svg
      width="11"
      height="11"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m5 12 5 5L20 7" />
    </svg>
  );
}

function SelectedBadge() {
  return (
    <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-brand text-on-brand shadow-sm">
      <CheckIcon />
    </span>
  );
}

function SidebarLines({ color }: { color: string }) {
  return (
    <span className="mt-1 flex flex-col gap-1" aria-hidden="true">
      <span
        className="block h-0.5 w-full rounded-full"
        style={{ backgroundColor: color, opacity: 0.9 }}
      />
      <span
        className="block h-0.5 w-4/5 rounded-full"
        style={{ backgroundColor: color, opacity: 0.6 }}
      />
      <span
        className="block h-0.5 w-3/5 rounded-full"
        style={{ backgroundColor: color, opacity: 0.45 }}
      />
    </span>
  );
}

/** Tiny admin console mock: sidebar, top bar, content panel and accent dots. */
function ThemePreview({ theme }: { theme: AdminTheme }) {
  const sidebarInk =
    theme.sidebarMode === "dark" ? "rgba(255,255,255,0.85)" : theme.brandInk;

  return (
    <span className="block overflow-hidden rounded-[7px] border border-black/10">
      <span className="flex h-[58px]">
        <span
          className="flex w-7 shrink-0 flex-col border-r border-black/10 p-1.5"
          style={{
            backgroundImage: theme.sidebarBackground,
            backgroundColor: theme.swatches[3],
          }}
        >
          <span
            className="block h-2 w-2 rounded-full ring-1 ring-white/60"
            style={{ backgroundColor: theme.brand }}
          />
          <SidebarLines color={sidebarInk} />
        </span>

        <span className="flex min-w-0 flex-1 flex-col bg-[#fffdfd]">
          <span
            className="flex h-3.5 shrink-0 items-center justify-between border-b border-black/10 px-1.5"
            style={{ backgroundColor: theme.topbarBackground }}
          >
            <span
              className="block h-0.5 w-7 rounded-full"
              style={{ backgroundColor: theme.brandInk, opacity: 0.5 }}
            />
            <span className="flex items-center gap-1" aria-hidden="true">
              <span
                className="block h-1.5 w-1.5 rounded-full ring-1 ring-black/10"
                style={{ backgroundColor: theme.brand }}
              />
              <span
                className="block h-1.5 w-1.5 rounded-full ring-1 ring-black/10"
                style={{ backgroundColor: theme.accent }}
              />
            </span>
          </span>

          <span className="flex min-h-0 flex-1 flex-col p-1.5">
            <span className="block rounded-[3px] border border-black/[0.06] bg-white px-1.5 py-1">
              <span
                className="block h-1 w-3/5 rounded-full"
                style={{ backgroundColor: theme.brandInk, opacity: 0.7 }}
              />
              <span
                className="mt-1 block h-0.5 w-4/5 rounded-full"
                style={{ backgroundColor: theme.brandInk, opacity: 0.25 }}
              />
            </span>

            <span className="mt-auto flex items-center gap-0.5 pt-1" aria-hidden="true">
              {theme.swatches.map((swatch, index) => (
                <span
                  key={index}
                  className="block h-1.5 flex-1 rounded-full ring-1 ring-black/5"
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </span>
          </span>
        </span>
      </span>
    </span>
  );
}

function CustomGifPreview({
  gifUrl,
  overlay,
  mode,
}: {
  gifUrl: string;
  overlay: number;
  mode: GifMode;
}) {
  const safeUrl = gifUrl.trim().replace(/"/g, "%22");
  const overlayFill =
    mode === "dark"
      ? `rgba(8, 6, 10, ${overlay / 100})`
      : `rgba(255, 250, 244, ${overlay / 100})`;
  const ink =
    mode === "dark" ? "rgba(255,255,255,0.88)" : "rgba(43,22,34,0.72)";

  return (
    <span
      className="relative block overflow-hidden rounded-[7px] border border-black/10"
      style={{ backgroundColor: mode === "dark" ? "#241a20" : "#fbf4ec" }}
    >
      {safeUrl && (
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url("${safeUrl}")` }}
        />
      )}
      <span
        aria-hidden="true"
        className="absolute inset-0"
        style={{ backgroundColor: overlayFill }}
      />

      <span className="relative flex h-[58px]">
        <span className="flex w-7 shrink-0 flex-col border-r border-black/10 p-1.5">
          <span
            className="block h-2 w-2 rounded-full ring-1 ring-white/60"
            style={{ backgroundColor: ink }}
          />
          <SidebarLines color={ink} />
        </span>

        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex h-3.5 shrink-0 items-center justify-between border-b border-black/10 px-1.5">
            <span
              className="block h-0.5 w-7 rounded-full"
              style={{ backgroundColor: ink, opacity: 0.7 }}
            />
            <span
              className="block h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: ink, opacity: 0.8 }}
            />
          </span>

          <span className="flex min-h-0 flex-1 flex-col bg-[#fffdfd] p-1.5">
            <span className="block rounded-[3px] border border-black/[0.06] bg-white px-1.5 py-1">
              <span
                className="block h-1 w-3/5 rounded-full"
                style={{ backgroundColor: "#4a1730", opacity: 0.7 }}
              />
              <span
                className="mt-1 block h-0.5 w-4/5 rounded-full"
                style={{ backgroundColor: "#4a1730", opacity: 0.22 }}
              />
            </span>
          </span>
        </span>
      </span>
    </span>
  );
}

const CARD_BASE =
  "group relative w-full rounded-[10px] border p-2 text-left transition-[border-color,box-shadow,background-color] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40";

function cardClass(selected: boolean) {
  return `${CARD_BASE} ${
    selected
      ? "border-brand bg-brand-soft/40 ring-2 ring-brand/20"
      : "border-line bg-surface hover:border-line-strong hover:bg-raised"
  }`;
}

function CardFooter({ name, tagline }: { name: string; tagline: string }) {
  return (
    <span className="mt-2 block">
      <span className="block truncate text-[12px] font-semibold text-ink">
        {name}
      </span>
      <span className="mt-0.5 line-clamp-2 block text-[11px] leading-snug text-muted">
        {tagline}
      </span>
    </span>
  );
}

function ThemeCard({
  theme,
  selected,
  onSelect,
}: {
  theme: AdminTheme;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cardClass(selected)}
    >
      <ThemePreview theme={theme} />
      <CardFooter name={theme.name} tagline={theme.tagline} />
      {selected && <SelectedBadge />}
    </button>
  );
}

function CustomGifCard({
  selected,
  gifUrl,
  overlay,
  mode,
  onSelect,
}: {
  selected: boolean;
  gifUrl: string;
  overlay: number;
  mode: GifMode;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cardClass(selected)}
    >
      <CustomGifPreview gifUrl={gifUrl} overlay={overlay} mode={mode} />
      <CardFooter
        name="Custom GIF"
        tagline="Your own animated sidebar and top header"
      />
      {selected && <SelectedBadge />}
    </button>
  );
}

export function AdminThemePicker({
  themes,
  current,
  gif,
  custom,
}: {
  themes: AdminTheme[];
  current: string;
  gif: AdminThemeGif | null;
  custom: ThemeCustom;
}) {
  const [state, formAction] = useActionState<ThemeActionState, FormData>(
    saveAdminThemeWithCustom,
    {},
  );

  const [selected, setSelected] = useState(() => {
    if (current === CUSTOM_GIF_THEME_ID) return CUSTOM_GIF_THEME_ID;
    if (themes.some((theme) => theme.id === current)) return current;
    return (
      themes.find((theme) => theme.id === DEFAULT_ADMIN_THEME_ID)?.id ??
      themes[0]?.id ??
      DEFAULT_ADMIN_THEME_ID
    );
  });
  const [gifUrl, setGifUrl] = useState(gif?.url ?? "");
  const [overlay, setOverlay] = useState(gif?.overlay ?? 70);
  const [gifMode, setGifMode] = useState<GifMode>(gif?.mode ?? "light");
  const [customTheme, setCustomTheme] = useState<ThemeCustom>(custom);

  const selectedTheme =
    selected === CUSTOM_GIF_THEME_ID
      ? undefined
      : themes.find((theme) => theme.id === selected);
  const previewTheme =
    selectedTheme ??
    themes.find((theme) => theme.id === DEFAULT_ADMIN_THEME_ID) ??
    themes[0];
  if (!previewTheme) return null;
  const selectedName =
    selected === CUSTOM_GIF_THEME_ID
      ? "Custom GIF"
      : (selectedTheme?.name ?? "None");

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {state.error}
        </div>
      )}

      <input type="hidden" name="admin_theme" value={selected} />
      <input type="hidden" name="admin_theme_gif" value={gifUrl} />
      <input
        type="hidden"
        name="admin_theme_gif_overlay"
        value={String(overlay)}
      />
      <input type="hidden" name="admin_theme_gif_mode" value={gifMode} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {themes.map((theme) => (
          <ThemeCard
            key={theme.id}
            theme={theme}
            selected={theme.id === selected}
            onSelect={() => setSelected(theme.id)}
          />
        ))}
        <CustomGifCard
          selected={selected === CUSTOM_GIF_THEME_ID}
          gifUrl={gifUrl}
          overlay={overlay}
          mode={gifMode}
          onSelect={() => setSelected(CUSTOM_GIF_THEME_ID)}
        />
      </div>

      {selected === CUSTOM_GIF_THEME_ID && (
        <div className="space-y-4 rounded-[10px] border border-line bg-raised/60 p-3 sm:p-4">
          <ImagePicker
            id="admin-theme-gif"
            label="Sidebar + header GIF"
            value={gifUrl}
            onChange={setGifUrl}
            hint="Upload an animated GIF or paste a direct GIF URL. It appears only behind the sidebar and top header."
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="admin-theme-gif-overlay" className="label">
                Overlay strength · {overlay}%
              </label>
              <input
                id="admin-theme-gif-overlay"
                type="range"
                min={0}
                max={90}
                step={1}
                value={overlay}
                onChange={(event) => setOverlay(Number(event.target.value))}
                className="w-full accent-brand"
              />
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                Higher values keep the sidebar and header text easier to read.
              </p>
            </div>

            <div>
              <label htmlFor="admin-theme-gif-mode" className="label">
                Base mode
              </label>
              <select
                id="admin-theme-gif-mode"
                value={gifMode}
                onChange={(event) =>
                  setGifMode(event.target.value === "dark" ? "dark" : "light")
                }
                className="input text-[13px]"
              >
                <option value="light">Light — dark text</option>
                <option value="dark">Dark — light text</option>
              </select>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                Sets the sidebar and header text colour and the overlay tint.
              </p>
            </div>
          </div>

          <p className="rounded-[6px] bg-surface px-3 py-2 text-[11px] leading-relaxed text-muted">
            The content area stays clean and readable.
          </p>
        </div>
      )}

      <ThemeCustomFields
        idPrefix="admin-theme"
        base={adminPreviewTokens(previewTheme)}
        presetName={
          selected === CUSTOM_GIF_THEME_ID ? "GIF" : previewTheme.name
        }
        custom={customTheme}
        onChange={setCustomTheme}
        surfaceLabel="Card surface"
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-[12px] text-muted">
          Selected:{" "}
          <span className="font-semibold text-ink">{selectedName}</span>
        </p>
        <SubmitButton />
      </div>
    </form>
  );
}
