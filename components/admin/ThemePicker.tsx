"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  saveStorefrontThemeWithCustom,
  type ThemeActionState,
} from "@/app/admin/theme-actions";
import { ThemeCustomFields } from "@/components/admin/ThemeCustomFields";
import {
  EMPTY_THEME_CUSTOM,
  type StorefrontTheme,
  type StorefrontThemeMode,
  type ThemeCustom,
} from "@/lib/storefront-theme";

const GROUPS: { mode: StorefrontThemeMode; title: string }[] = [
  { mode: "light", title: "Light themes" },
  { mode: "dark", title: "Dark themes" },
];

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Save theme"}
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

function ThemeCard({
  theme,
  selected,
  onSelect,
}: {
  theme: StorefrontTheme;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`group relative rounded-[10px] border p-2.5 text-left transition-[border-color,box-shadow,background-color] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
        selected
          ? "border-brand bg-brand-soft/40 ring-2 ring-brand/20"
          : "border-line bg-surface hover:border-line-strong hover:bg-raised"
      }`}
    >
      <span
        className="block overflow-hidden rounded-[7px] border"
        style={{ backgroundColor: theme.surface, borderColor: theme.line }}
      >
        <span
          className="flex h-5 items-center justify-between px-2"
          style={{ backgroundColor: theme.brand }}
        >
          <span
            className="text-[7px] font-bold uppercase tracking-[0.18em]"
            style={{ color: theme.onBrand }}
          >
            {theme.name}
          </span>
          <span className="flex items-center gap-1" aria-hidden="true">
            <span
              className="h-1 w-3 rounded-full"
              style={{ backgroundColor: theme.onBrand, opacity: 0.55 }}
            />
            <span
              className="h-1 w-1 rounded-full"
              style={{ backgroundColor: theme.onBrand, opacity: 0.75 }}
            />
          </span>
        </span>

        <span className="block p-2">
          <span
            className="block rounded-[4px] border px-1.5 py-1.5"
            style={{ backgroundColor: theme.raised, borderColor: theme.line }}
          >
            <span
              className="block h-1 w-10 rounded-full"
              style={{ backgroundColor: theme.ink, opacity: 0.75 }}
            />
            <span
              className="mt-1 block h-1 w-14 rounded-full"
              style={{ backgroundColor: theme.muted, opacity: 0.55 }}
            />
          </span>
          <span className="mt-1.5 flex items-center justify-between">
            <span
              className="inline-flex h-4 items-center rounded-[3px] px-2 text-[7px] font-bold uppercase tracking-[0.08em]"
              style={{ backgroundColor: theme.brand, color: theme.onBrand }}
            >
              Shop
            </span>
            <span className="flex items-center gap-1" aria-hidden="true">
              <span
                className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10"
                style={{ backgroundColor: theme.brand }}
              />
              <span
                className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10"
                style={{ backgroundColor: theme.accent }}
              />
            </span>
          </span>
        </span>
      </span>

      <span className="mt-2 flex items-center justify-between gap-2">
        <span className="truncate text-[12px] font-semibold text-ink">
          {theme.name}
        </span>
        <span
          className={`pill shrink-0 ${
            theme.mode === "dark"
              ? "bg-strong text-on-strong"
              : "bg-sunken text-ink-soft"
          }`}
        >
          {theme.mode === "dark" ? "Dark" : "Light"}
        </span>
      </span>

      {selected && (
        <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-brand text-on-brand shadow-sm">
          <CheckIcon />
        </span>
      )}
    </button>
  );
}

export function ThemePicker({
  themes,
  current,
  custom,
}: {
  themes: StorefrontTheme[];
  current: string;
  custom: ThemeCustom;
}) {
  const [state, formAction] = useActionState<ThemeActionState, FormData>(
    saveStorefrontThemeWithCustom,
    {},
  );
  const [selected, setSelected] = useState(current);
  const [customTheme, setCustomTheme] = useState<ThemeCustom>(
    custom ?? EMPTY_THEME_CUSTOM,
  );
  const selectedTheme =
    themes.find((theme) => theme.id === selected) ?? themes[0];
  if (!selectedTheme) return null;

  return (
    <form action={formAction} className="space-y-6">
      {state.error && (
        <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {state.error}
        </div>
      )}

      <input type="hidden" name="theme" value={selected} />

      {GROUPS.map((group) => {
        const groupThemes = themes.filter((theme) => theme.mode === group.mode);
        if (groupThemes.length === 0) return null;

        return (
          <fieldset key={group.mode}>
            <legend className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              {group.title}
            </legend>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {groupThemes.map((theme) => (
                <ThemeCard
                  key={theme.id}
                  theme={theme}
                  selected={theme.id === selected}
                  onSelect={() => setSelected(theme.id)}
                />
              ))}
            </div>
          </fieldset>
        );
      })}

      <ThemeCustomFields
        idPrefix="storefront-theme"
        base={selectedTheme}
        presetName={selectedTheme.name}
        custom={customTheme}
        onChange={setCustomTheme}
        surfaceLabel="Page background"
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-[12px] text-muted">
          Selected:{" "}
          <span className="font-semibold text-ink">
            {selectedTheme?.name ?? "None"}
          </span>
        </p>
        <SubmitButton />
      </div>
    </form>
  );
}
