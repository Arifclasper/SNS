"use client";

import { useState } from "react";
import {
  EMPTY_THEME_CUSTOM,
  THEME_BODY_FONTS,
  THEME_CORNERS,
  THEME_CUSTOM_FIELDS,
  THEME_FONT_STACKS,
  THEME_HEADING_FONTS,
  contrastRatio,
  isThemeHex,
  normalizeThemeHex,
  readableInk,
  resolveThemeTokens,
  themeFontStack,
  themeRadii,
  type ThemeCustom,
  type ThemeTokenBase,
} from "@/lib/storefront-theme";

type ColorKey = "brand" | "accent" | "surface" | "ink" | "muted";

const COLOR_ROWS: { key: ColorKey; label: string }[] = [
  { key: "brand", label: "Brand colour" },
  { key: "accent", label: "Accent colour" },
  { key: "surface", label: "Background" },
  { key: "ink", label: "Main text" },
  { key: "muted", label: "Muted text" },
];

function hasOverrides(custom: ThemeCustom): boolean {
  return (
    custom.brand !== "" ||
    custom.accent !== "" ||
    custom.surface !== "" ||
    custom.ink !== "" ||
    custom.muted !== "" ||
    custom.headingFont !== "theme" ||
    custom.bodyFont !== "theme" ||
    custom.corners !== "theme"
  );
}

function fontFamily(choice: ThemeCustom["headingFont"]): string | undefined {
  return choice === "theme" ? undefined : THEME_FONT_STACKS[choice];
}

export function ThemeCustomFields({
  idPrefix,
  base,
  presetName,
  custom,
  onChange,
  surfaceLabel,
}: {
  idPrefix: string;
  base: ThemeTokenBase;
  presetName: string;
  custom: ThemeCustom;
  onChange: (next: ThemeCustom) => void;
  surfaceLabel: string;
}) {
  const [open, setOpen] = useState(() => hasOverrides(custom));
  const tokens = resolveThemeTokens(base, custom);
  const radii = themeRadii(custom.corners);
  const headingFamily =
    themeFontStack(custom.headingFont) ?? THEME_FONT_STACKS.fraunces;
  const bodyFamily =
    themeFontStack(custom.bodyFont) ?? THEME_FONT_STACKS.inter;
  const inkContrast = contrastRatio(tokens.ink, tokens.surface);
  const mutedContrast = contrastRatio(tokens.muted, tokens.surface);
  const headingLabel =
    THEME_HEADING_FONTS.find((font) => font.value === custom.headingFont)?.label ??
    "Theme default";

  const setColor = (key: ColorKey, value: string) =>
    onChange({ ...custom, [key]: value });

  return (
    <div className="rounded-[10px] border border-line bg-raised/50">
      {Object.entries(THEME_CUSTOM_FIELDS).map(([key, name]) => (
        <input
          key={name}
          type="hidden"
          name={name}
          value={custom[key as keyof ThemeCustom]}
        />
      ))}

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={`${idPrefix}-custom-panel`}
        className="flex w-full items-center justify-between gap-3 rounded-[10px] px-3 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
      >
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold text-ink">
            Customise colours &amp; fonts
          </span>
          <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">
            Optional. Empty fields and “Use theme” keep the {presetName} preset.
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="pill bg-surface text-ink-soft">
            {hasOverrides(custom) ? "Custom overrides on" : "Preset only"}
          </span>
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className={`text-muted transition-transform ${open ? "rotate-180" : ""}`}
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </button>

      {open && (
        <div
          id={`${idPrefix}-custom-panel`}
          className="space-y-5 border-t border-line px-3 py-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="max-w-[52ch] text-[11px] leading-relaxed text-muted">
              Leave a colour blank to use the preset. Buttons pick their own
              readable text colour; low contrast shows a warning only.
            </p>
            <button
              type="button"
              onClick={() => onChange({ ...EMPTY_THEME_CUSTOM })}
              className="btn btn-secondary btn-sm"
            >
              Clear custom overrides
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {COLOR_ROWS.map((row) => {
              const value = custom[row.key];
              const effective =
                value && isThemeHex(value)
                  ? normalizeThemeHex(value)
                  : base[row.key];
              const label = row.key === "surface" ? surfaceLabel : row.label;
              return (
                <div key={row.key}>
                  <label
                    htmlFor={`${idPrefix}-${row.key}`}
                    className="label"
                  >
                    {label}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id={`${idPrefix}-${row.key}`}
                      type="color"
                      value={effective}
                      onChange={(event) =>
                        setColor(row.key, normalizeThemeHex(event.target.value))
                      }
                      className="h-10 w-11 shrink-0 cursor-pointer rounded-[8px] border border-line-strong bg-surface p-1"
                      aria-label={`${label} picker`}
                    />
                    <input
                      type="text"
                      value={value}
                      onChange={(event) =>
                        setColor(row.key, event.target.value)
                      }
                      maxLength={7}
                      spellCheck={false}
                      autoComplete="off"
                      placeholder={base[row.key]}
                      className="input font-mono text-[12px]"
                      aria-label={`${label} hex value`}
                    />
                    <button
                      type="button"
                      onClick={() => setColor(row.key, "")}
                      className="btn btn-secondary btn-sm shrink-0"
                      aria-label={`Use preset ${label.toLowerCase()}`}
                    >
                      Preset
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`${idPrefix}-heading-font`} className="label">
                Heading font
              </label>
              <select
                id={`${idPrefix}-heading-font`}
                value={custom.headingFont}
                onChange={(event) =>
                  onChange({
                    ...custom,
                    headingFont: event.target
                      .value as ThemeCustom["headingFont"],
                  })
                }
                className="input text-[13px]"
              >
                {THEME_HEADING_FONTS.map((font) => (
                  <option
                    key={font.value}
                    value={font.value}
                    style={{ fontFamily: fontFamily(font.value) }}
                  >
                    {font.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${idPrefix}-body-font`} className="label">
                Body font
              </label>
              <select
                id={`${idPrefix}-body-font`}
                value={custom.bodyFont}
                onChange={(event) =>
                  onChange({
                    ...custom,
                    bodyFont: event.target.value as ThemeCustom["bodyFont"],
                  })
                }
                className="input text-[13px]"
              >
                {THEME_BODY_FONTS.map((font) => (
                  <option
                    key={font.value}
                    value={font.value}
                    style={{ fontFamily: fontFamily(font.value) }}
                  >
                    {font.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <fieldset>
            <legend className="label">Corner style</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {THEME_CORNERS.map((corner) => (
                <label
                  key={corner.value}
                  className={`flex cursor-pointer items-start gap-2 rounded-[8px] border px-2.5 py-2 transition-colors ${
                    custom.corners === corner.value
                      ? "border-brand bg-brand-soft/60"
                      : "border-line bg-surface hover:border-line-strong"
                  }`}
                >
                  <input
                    type="radio"
                    value={corner.value}
                    checked={custom.corners === corner.value}
                    onChange={() =>
                      onChange({ ...custom, corners: corner.value })
                    }
                    className="mt-0.5 accent-brand"
                    aria-label={corner.label}
                  />
                  <span className="min-w-0">
                    <span className="block text-[12px] font-semibold text-ink">
                      {corner.label}
                    </span>
                    <span className="block text-[10px] text-muted">
                      {corner.hint}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Live preview
            </p>
            <div
              className="rounded-[10px] border p-3.5"
              style={{
                backgroundColor: tokens.surface,
                borderColor: tokens.line,
                borderRadius: radii.md,
                color: tokens.ink,
                fontFamily: bodyFamily,
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="text-[10px] font-semibold uppercase tracking-[0.16em]"
                  style={{ color: tokens.brand }}
                >
                  {presetName} preview
                </span>
                <span
                  className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: tokens.accentSoft,
                    color: tokens.accentInk,
                  }}
                >
                  New arrival
                </span>
              </div>
              <p
                className="mt-2 text-[22px] font-semibold leading-tight"
                style={{ color: tokens.ink, fontFamily: headingFamily }}
              >
                Heading in {headingLabel}
              </p>
              <p className="mt-1 text-[13px]" style={{ color: tokens.inkSoft }}>
                Body copy uses the selected body font across the page.
              </p>
              <p className="mt-0.5 text-[11px]" style={{ color: tokens.muted }}>
                Muted text for captions and helper notes.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex h-8 items-center px-3 text-[12px] font-semibold"
                  style={{
                    backgroundColor: tokens.brand,
                    color: tokens.onBrand,
                    borderRadius: radii.sm,
                  }}
                >
                  Shop now
                </span>
                <span
                  className="inline-flex h-8 items-center px-3 text-[12px] font-semibold"
                  style={{
                    backgroundColor: tokens.accent,
                    color: readableInk(tokens.accent),
                    borderRadius: radii.sm,
                  }}
                >
                  Accent
                </span>
                <span
                  className="inline-flex h-8 items-center px-3 text-[12px]"
                  style={{
                    backgroundColor: tokens.raised,
                    border: `1px solid ${tokens.lineStrong}`,
                    borderRadius: radii.sm,
                    color: tokens.inkSoft,
                  }}
                >
                  Input / card
                </span>
              </div>
            </div>
          </div>

          {(inkContrast < 4.5 || mutedContrast < 4.5) && (
            <p
              role="status"
              className="rounded-[6px] border border-warning/25 bg-warning-soft px-3 py-2 text-[11px] leading-relaxed text-warning"
            >
              Contrast warning:{" "}
              {inkContrast < 4.5 &&
                `main text on background is ${inkContrast.toFixed(1)}:1`}
              {inkContrast < 4.5 && mutedContrast < 4.5 && "; "}
              {mutedContrast < 4.5 &&
                `muted text on background is ${mutedContrast.toFixed(1)}:1`}
              . Aim for at least 4.5:1. This is only a warning — you can still
              save.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
