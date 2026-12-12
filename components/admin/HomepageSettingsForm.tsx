"use client";

import { useEffect, useState } from "react";
import { saveHomepageSettings } from "@/app/admin/actions";
import { AudioPicker } from "@/components/admin/AudioPicker";
import { ImagePicker } from "@/components/admin/ImagePicker";
import { ProductArt } from "@/components/ProductArt";
import {
  HOMEPAGE_HEADING_MAX,
  HOMEPAGE_KICKER_MAX,
  HOMEPAGE_SUBTITLE_MAX,
  STORE_LOGO,
  WELCOME_AUDIO_TEXT,
} from "@/lib/config";
import {
  HOMEPAGE_ANNOUNCEMENT_MAX,
  HOMEPAGE_ARRAY_MAX,
  HOMEPAGE_CTA_LABEL_MAX,
  HOMEPAGE_HIGHLIGHT_LABEL_MAX,
  HOMEPAGE_HIGHLIGHT_VALUE_MAX,
  HOMEPAGE_PROMISE_BODY_MAX,
  HOMEPAGE_PROMISE_TITLE_MAX,
  HOMEPAGE_SECTION_TEXT_MAX,
  type AnnouncementItem,
  type HomepageAudioMode,
  type HomepageContent,
  type HomepageCta,
  type HomepageHighlight,
  type HomepagePromise,
  type HomepageReviewSection,
  type HomepageSectionCopy,
} from "@/lib/homepage-content";
import { resolveWatermarkMedia, WATERMARK_OPACITY_KEY } from "@/lib/watermark";
import type { HeroContent, HeroOffer, HeroSlide } from "@/lib/types";

type ProductOption = { id: string; name: string; image: string | null; slug: string };

type SectionsState = {
  categories: HomepageSectionCopy;
  arrivals: HomepageSectionCopy;
  reviews: HomepageReviewSection;
};

function slideFromProduct(product: ProductOption): HeroSlide {
  return {
    productId: product.id,
    image: product.image ?? "",
    title: product.name,
    href: `/product/${product.slug}`,
  };
}

function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

function Field({
  id,
  label,
  value,
  onChange,
  placeholder,
  hint,
  maxLength,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  maxLength?: number;
}) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="input text-[13px]"
        placeholder={placeholder}
        maxLength={maxLength}
      />
      {hint && <p className="mt-1 text-[11px] leading-relaxed text-muted">{hint}</p>}
    </div>
  );
}

function Checkbox({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-[13px] text-ink">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 accent-brand"
      />
      {label}
    </label>
  );
}

function RowControls({
  index,
  length,
  label,
  onMove,
  onRemove,
}: {
  index: number;
  length: number;
  label: string;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <button
        type="button"
        onClick={() => onMove(-1)}
        disabled={index === 0}
        className="btn btn-ghost btn-sm h-7 px-2"
        aria-label={`Move ${label} ${index + 1} up`}
      >
        ↑
      </button>
      <button
        type="button"
        onClick={() => onMove(1)}
        disabled={index === length - 1}
        className="btn btn-ghost btn-sm h-7 px-2"
        aria-label={`Move ${label} ${index + 1} down`}
      >
        ↓
      </button>
      <button
        type="button"
        onClick={onRemove}
        className="btn btn-ghost btn-sm h-7 px-2 text-danger"
        aria-label={`Remove ${label} ${index + 1}`}
      >
        ×
      </button>
    </div>
  );
}

function CtaFields({
  idPrefix,
  title,
  value,
  onChange,
}: {
  idPrefix: string;
  title: string;
  value: HomepageCta;
  onChange: (patch: Partial<HomepageCta>) => void;
}) {
  return (
    <div className="rounded-[6px] border border-line p-3">
      <h4 className="text-[12px] font-semibold text-ink">{title}</h4>
      <div className="mt-2 space-y-2">
        <Field
          id={`${idPrefix}-label`}
          label="Label"
          value={value.label}
          onChange={(label) => onChange({ label })}
          placeholder="Shop the collection"
          maxLength={HOMEPAGE_CTA_LABEL_MAX}
        />
        <Field
          id={`${idPrefix}-href`}
          label="Link"
          value={value.href}
          onChange={(href) => onChange({ href })}
          placeholder="/products or https://…"
        />
        <Checkbox
          id={`${idPrefix}-enabled`}
          label="Show this button"
          checked={value.enabled}
          onChange={(enabled) => onChange({ enabled })}
        />
      </div>
    </div>
  );
}

function SectionGroup({
  idPrefix,
  title,
  eyebrow,
  heading,
  third,
  thirdLabel,
  thirdPlaceholder,
  thirdMultiline = false,
  onChange,
}: {
  idPrefix: string;
  title: string;
  eyebrow: string;
  heading: string;
  third: string;
  thirdLabel: string;
  thirdPlaceholder?: string;
  thirdMultiline?: boolean;
  onChange: (field: "eyebrow" | "heading" | "third", value: string) => void;
}) {
  return (
    <div className="rounded-[6px] border border-line p-3">
      <h4 className="text-[12px] font-semibold text-ink">{title}</h4>
      <div className="mt-2 space-y-2">
        <Field
          id={`${idPrefix}-eyebrow`}
          label="Eyebrow"
          value={eyebrow}
          onChange={(value) => onChange("eyebrow", value)}
          placeholder="Browse"
          maxLength={HOMEPAGE_SECTION_TEXT_MAX}
          hint="Small line above the heading. Leave blank to hide."
        />
        <Field
          id={`${idPrefix}-heading`}
          label="Heading"
          value={heading}
          onChange={(value) => onChange("heading", value)}
          placeholder="Optional heading, e.g. Shop by category"
          maxLength={HOMEPAGE_SECTION_TEXT_MAX}
          hint="Leave blank to hide."
        />
        {thirdMultiline ? (
          <div>
            <label htmlFor={`${idPrefix}-third`} className="label">
              {thirdLabel}
            </label>
            <textarea
              id={`${idPrefix}-third`}
              rows={2}
              value={third}
              onChange={(event) => onChange("third", event.target.value)}
              maxLength={
                thirdMultiline ? HOMEPAGE_PROMISE_BODY_MAX : HOMEPAGE_SECTION_TEXT_MAX
              }
              className="input text-[13px]"
              placeholder={thirdPlaceholder}
            />
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Leave blank to hide.
            </p>
          </div>
        ) : (
          <Field
            id={`${idPrefix}-third`}
            label={thirdLabel}
            value={third}
            onChange={(value) => onChange("third", value)}
            placeholder={thirdPlaceholder}
            maxLength={HOMEPAGE_SECTION_TEXT_MAX}
            hint="Leave blank to hide."
          />
        )}
      </div>
    </div>
  );
}

export function HomepageSettingsForm({
  hero,
  products,
  logo: initialLogo,
  watermark: initialWatermark,
  content,
  feesDhaka,
  feesOutside,
  currencySymbol,
  welcomeAudioText,
  watermarkOpacity: initialWatermarkOpacity,
}: {
  hero: HeroContent;
  products: ProductOption[];
  logo: string;
  watermark: string;
  content: HomepageContent;
  feesDhaka: number;
  feesOutside: number;
  currencySymbol: string;
  welcomeAudioText: string;
  watermarkOpacity: number;
}) {
  const [offer, setOffer] = useState<HeroOffer>(hero.offer);
  const [upcoming, setUpcoming] = useState<HeroSlide>(hero.upcoming);
  const [slides, setSlides] = useState<HeroSlide[]>(hero.carousel);
  const [logo, setLogo] = useState(initialLogo);
  const [watermark, setWatermark] = useState(initialWatermark);
  const [watermarkOpacity, setWatermarkOpacity] = useState(initialWatermarkOpacity);
  const [pick, setPick] = useState("");
  const [speechSupported, setSpeechSupported] = useState(false);

  const [primary, setPrimary] = useState<HomepageCta>(content.primary);
  const [secondary, setSecondary] = useState<HomepageCta>(content.secondary);
  const [highlights, setHighlights] = useState<HomepageHighlight[]>(content.highlights);
  const [promises, setPromises] = useState<HomepagePromise[]>(content.promises);
  const [sections, setSections] = useState<SectionsState>(() => ({
    categories: content.sections.categories,
    arrivals: content.sections.arrivals,
    reviews: content.sections.reviews,
  }));
  const [announcementEnabled, setAnnouncementEnabled] = useState(
    content.announcement.enabled,
  );
  const [announcementItems, setAnnouncementItems] = useState<AnnouncementItem[]>(
    content.announcement.items,
  );
  const [audioMode, setAudioMode] = useState<HomepageAudioMode>(content.audio.mode);
  const [musicUrl, setMusicUrl] = useState(content.audio.musicUrl);
  const [volume, setVolume] = useState(content.audio.volume);
  const [loop, setLoop] = useState(content.audio.loop);
  const [trackButtonEnabled, setTrackButtonEnabled] = useState(
    content.trackButtonEnabled ?? true,
  );
  const [welcomeText, setWelcomeText] = useState(welcomeAudioText);

  const watermarkMedia = resolveWatermarkMedia(watermark);

  const picked = products.find((product) => product.id === pick) ?? null;

  const sectionsJson = JSON.stringify({
    categories: sections.categories,
    arrivals: sections.arrivals,
    reviews: {
      eyebrow: sections.reviews.eyebrow,
      heading: sections.reviews.heading,
      subtitle: sections.reviews.subtitle,
    },
  });
  const announcementJson = JSON.stringify({
    enabled: announcementEnabled,
    items: announcementItems,
  });
  const audioJson = JSON.stringify({
    mode: audioMode,
    musicUrl,
    volume,
    loop,
  });

  useEffect(() => {
    setSpeechSupported(
      "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined",
    );
    return () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  function previewVoice() {
    const value = welcomeText.trim();
    if (
      !value ||
      !("speechSynthesis" in window) ||
      typeof SpeechSynthesisUtterance === "undefined"
    ) {
      return;
    }

    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(value);
    utterance.lang = "en-US";
    utterance.rate = 0.95;
    utterance.pitch = 1.05;

    const voices = synth.getVoices();
    const voice =
      voices.find((item) => /^en[-_]us$/i.test(item.lang ?? "")) ??
      voices.find((item) => /^en([-_]|$)/i.test(item.lang ?? ""));
    if (voice) utterance.voice = voice;

    synth.speak(utterance);
  }

  function patchSection(
    key: "categories" | "arrivals",
    patch: Partial<HomepageSectionCopy>,
  ) {
    setSections((current) =>
      key === "categories"
        ? { ...current, categories: { ...current.categories, ...patch } }
        : { ...current, arrivals: { ...current.arrivals, ...patch } },
    );
  }

  function patchReviews(patch: Partial<HomepageReviewSection>) {
    setSections((current) => ({
      ...current,
      reviews: { ...current.reviews, ...patch },
    }));
  }

  function fillAnnouncementFromFees() {
    setAnnouncementItems([
      { text: `Delivery ${currencySymbol}${feesDhaka} inside Dhaka`, enabled: true },
      { text: `${currencySymbol}${feesOutside} outside Dhaka`, enabled: true },
      { text: "Cash on delivery", enabled: true },
    ]);
  }

  function patchOffer(patch: Partial<HeroOffer>) {
    setOffer((current) => ({ ...current, ...patch }));
  }

  function patchUpcoming(patch: Partial<HeroSlide>) {
    setUpcoming((current) => ({ ...current, ...patch }));
  }

  function chooseUpcoming(value: string) {
    const product = products.find((item) => item.id === value);
    if (!product) {
      patchUpcoming({ productId: null });
      return;
    }
    setUpcoming(slideFromProduct(product));
  }

  function addPicked() {
    if (!picked) return;
    if (slides.some((slide) => slide.productId === picked.id)) {
      setPick("");
      return;
    }
    setSlides((current) => [...current, slideFromProduct(picked)]);
    setPick("");
  }

  function addCustom() {
    setSlides((current) => [
      ...current,
      { productId: null, image: "", title: "", href: "" },
    ]);
  }

  function patchSlide(index: number, patch: Partial<HeroSlide>) {
    setSlides((current) =>
      current.map((slide, i) => (i === index ? { ...slide, ...patch } : slide)),
    );
  }

  function moveSlide(index: number, direction: -1 | 1) {
    setSlides((current) => moveItem(current, index, direction));
  }

  function removeSlide(index: number) {
    setSlides((current) => current.filter((_, i) => i !== index));
  }

  return (
    <form action={saveHomepageSettings} className="mt-4">
      <input type="hidden" name="hero_offer" value={JSON.stringify(offer)} />
      <input type="hidden" name="hero_upcoming" value={JSON.stringify(upcoming)} />
      <input type="hidden" name="hero_carousel" value={JSON.stringify(slides)} />
      <input type="hidden" name="store_logo" value={logo} />
      <input type="hidden" name="homepage_watermark" value={watermark} />
      <input
        type="hidden"
        name={WATERMARK_OPACITY_KEY}
        value={String(watermarkOpacity)}
      />
      <input type="hidden" name="homepage_cta_primary" value={JSON.stringify(primary)} />
      <input
        type="hidden"
        name="homepage_cta_secondary"
        value={JSON.stringify(secondary)}
      />
      <input type="hidden" name="homepage_highlights" value={JSON.stringify(highlights)} />
      <input type="hidden" name="homepage_promises" value={JSON.stringify(promises)} />
      <input type="hidden" name="homepage_sections" value={sectionsJson} />
      <input type="hidden" name="homepage_announcement" value={announcementJson} />
      <input type="hidden" name="homepage_audio" value={audioJson} />
      <input
        type="hidden"
        name="homepage_track_button_enabled"
        value={trackButtonEnabled ? "1" : "0"}
      />
      <input
        type="hidden"
        name="welcome_audio_enabled"
        value={audioMode === "off" ? "0" : "on"}
      />
      {audioMode !== "voice" && (
        <input type="hidden" name="welcome_audio_text" value={welcomeText} />
      )}

      {/* --------------------------- welcome text --------------------------- */}
      <section className="rounded-[6px] border border-line p-4">
        <h3 className="text-[12px] font-semibold text-ink">Welcome text</h3>
        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
          The first words visitors read at the top of the homepage, above the buttons. Leave
          a field blank to hide that line.
        </p>

        <div className="mt-3 space-y-3">
          <div>
            <label htmlFor="homepage-kicker" className="label">
              Small line above the heading
            </label>
            <input
              id="homepage-kicker"
              name="homepage_kicker"
              defaultValue={content.kicker}
              maxLength={HOMEPAGE_KICKER_MAX}
              className="input text-[13px]"
              placeholder="New season · Ballet & little wonders"
            />
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Small line above the big heading. Leave blank to hide.
            </p>
          </div>

          <div>
            <label htmlFor="homepage-heading" className="label">
              Big heading
            </label>
            <textarea
              id="homepage-heading"
              name="homepage_heading"
              rows={2}
              defaultValue={content.heading}
              maxLength={HOMEPAGE_HEADING_MAX}
              className="input text-[13px]"
            />
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Use a new line where the heading should break.
            </p>
          </div>

          <div>
            <label htmlFor="homepage-subtitle" className="label">
              Sentence under the heading
            </label>
            <textarea
              id="homepage-subtitle"
              name="homepage_subtitle"
              rows={3}
              defaultValue={content.subtitle}
              maxLength={HOMEPAGE_SUBTITLE_MAX}
              className="input text-[13px]"
            />
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Sentence under the heading. Leave blank to hide.
            </p>
          </div>
        </div>
      </section>

      {/* ---------------------------- header options ------------------------ */}
      <section className="mt-5 rounded-[6px] border border-line p-4">
        <h3 className="text-[12px] font-semibold text-ink">Header options</h3>
        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
          Control what appears in the store header.
        </p>

        <div className="mt-3">
          <Checkbox
            id="homepage-track-button-enabled"
            label="Show Track order button"
            checked={trackButtonEnabled}
            onChange={setTrackButtonEnabled}
          />
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            Shows the location-pin button in the header on phones and computers. The Track
            order links in the mobile menu and footer stay available.
          </p>
        </div>
      </section>

      {/* ------------------------------- buttons ---------------------------- */}
      <section className="mt-5 rounded-[6px] border border-line p-4">
        <h3 className="text-[12px] font-semibold text-ink">Buttons</h3>
        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
          The two large buttons under the welcome text. Untick a button or clear its label
          to hide it.
        </p>

        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <CtaFields
            idPrefix="homepage-primary"
            title="Primary button"
            value={primary}
            onChange={(patch) => setPrimary((current) => ({ ...current, ...patch }))}
          />
          <CtaFields
            idPrefix="homepage-secondary"
            title="Secondary button"
            value={secondary}
            onChange={(patch) => setSecondary((current) => ({ ...current, ...patch }))}
          />
        </div>
      </section>

      {/* ------------------------------ info rows --------------------------- */}
      <section className="mt-5 rounded-[6px] border border-line p-4">
        <h3 className="text-[12px] font-semibold text-ink">Info rows</h3>
        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
          The small label and value pairs under the hero buttons, such as delivery and
          payment. Add up to {HOMEPAGE_ARRAY_MAX} rows.
        </p>

        <div className="mt-3 space-y-2">
          {highlights.map((item, index) => (
            <div
              key={`highlight-${index}`}
              className="rounded-[6px] border border-line p-2.5"
            >
              <div className="flex items-start gap-2">
                <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                  <input
                    value={item.label}
                    onChange={(event) =>
                      setHighlights((current) =>
                        current.map((row, i) =>
                          i === index ? { ...row, label: event.target.value } : row,
                        ),
                      )
                    }
                    maxLength={HOMEPAGE_HIGHLIGHT_LABEL_MAX}
                    className="input text-[12px]"
                    placeholder="Delivery"
                    aria-label={`Info row ${index + 1} label`}
                  />
                  <input
                    value={item.value}
                    onChange={(event) =>
                      setHighlights((current) =>
                        current.map((row, i) =>
                          i === index ? { ...row, value: event.target.value } : row,
                        ),
                      )
                    }
                    maxLength={HOMEPAGE_HIGHLIGHT_VALUE_MAX}
                    className="input text-[12px]"
                    placeholder="2–4 days nationwide"
                    aria-label={`Info row ${index + 1} value`}
                  />
                </div>
                <RowControls
                  index={index}
                  length={highlights.length}
                  label="info row"
                  onMove={(direction) =>
                    setHighlights((current) => moveItem(current, index, direction))
                  }
                  onRemove={() =>
                    setHighlights((current) => current.filter((_, i) => i !== index))
                  }
                />
              </div>
              <div className="mt-2">
                <Checkbox
                  id={`highlight-enabled-${index}`}
                  label="Show this row"
                  checked={item.enabled}
                  onChange={(enabled) =>
                    setHighlights((current) =>
                      current.map((row, i) =>
                        i === index ? { ...row, enabled } : row,
                      ),
                    )
                  }
                />
              </div>
            </div>
          ))}

          {highlights.length === 0 && (
            <p className="rounded-[6px] bg-raised px-3 py-2 text-[11px] leading-relaxed text-muted">
              No info rows yet — the storefront hides this strip until you add one.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() =>
            setHighlights((current) => [
              ...current,
              { label: "", value: "", enabled: true },
            ])
          }
          disabled={highlights.length >= HOMEPAGE_ARRAY_MAX}
          className="btn btn-secondary btn-sm mt-3"
        >
          + Add info row
        </button>
      </section>

      {/* ---------------------------- promise cards ------------------------- */}
      <section className="mt-5 rounded-[6px] border border-line p-4">
        <h3 className="text-[12px] font-semibold text-ink">Promise cards</h3>
        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
          The short reassurance cards near the bottom of the homepage. Add up to{" "}
          {HOMEPAGE_ARRAY_MAX} cards.
        </p>

        <div className="mt-3 space-y-2">
          {promises.map((item, index) => (
            <div
              key={`promise-${index}`}
              className="rounded-[6px] border border-line p-2.5"
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1 space-y-2">
                  <input
                    value={item.title}
                    onChange={(event) =>
                      setPromises((current) =>
                        current.map((row, i) =>
                          i === index ? { ...row, title: event.target.value } : row,
                        ),
                      )
                    }
                    maxLength={HOMEPAGE_PROMISE_TITLE_MAX}
                    className="input text-[12px]"
                    placeholder="Order, then we call"
                    aria-label={`Promise card ${index + 1} title`}
                  />
                  <textarea
                    value={item.body}
                    onChange={(event) =>
                      setPromises((current) =>
                        current.map((row, i) =>
                          i === index ? { ...row, body: event.target.value } : row,
                        ),
                      )
                    }
                    rows={2}
                    maxLength={HOMEPAGE_PROMISE_BODY_MAX}
                    className="input text-[12px]"
                    placeholder="Place the order online and we ring you to confirm…"
                    aria-label={`Promise card ${index + 1} body`}
                  />
                </div>
                <RowControls
                  index={index}
                  length={promises.length}
                  label="promise card"
                  onMove={(direction) =>
                    setPromises((current) => moveItem(current, index, direction))
                  }
                  onRemove={() =>
                    setPromises((current) => current.filter((_, i) => i !== index))
                  }
                />
              </div>
              <div className="mt-2">
                <Checkbox
                  id={`promise-enabled-${index}`}
                  label="Show this card"
                  checked={item.enabled}
                  onChange={(enabled) =>
                    setPromises((current) =>
                      current.map((row, i) =>
                        i === index ? { ...row, enabled } : row,
                      ),
                    )
                  }
                />
              </div>
            </div>
          ))}

          {promises.length === 0 && (
            <p className="rounded-[6px] bg-raised px-3 py-2 text-[11px] leading-relaxed text-muted">
              No promise cards yet — the storefront hides this section until you add one.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() =>
            setPromises((current) => [
              ...current,
              { title: "", body: "", enabled: true },
            ])
          }
          disabled={promises.length >= HOMEPAGE_ARRAY_MAX}
          className="btn btn-secondary btn-sm mt-3"
        >
          + Add promise card
        </button>
      </section>

      {/* --------------------------- section headings ----------------------- */}
      <section className="mt-5 rounded-[6px] border border-line p-4">
        <h3 className="text-[12px] font-semibold text-ink">Section headings</h3>
        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
          The eyebrows, headings and links above the category, new-arrival and review
          sections. Leave any field blank to hide it.
        </p>

        <div className="mt-3 grid gap-3 lg:grid-cols-3">
          <SectionGroup
            idPrefix="categories-section"
            title="Categories"
            eyebrow={sections.categories.eyebrow}
            heading={sections.categories.heading}
            third={sections.categories.linkLabel}
            thirdLabel="Link label"
            thirdPlaceholder="See everything"
            onChange={(field, value) => {
              if (field === "eyebrow") patchSection("categories", { eyebrow: value });
              else if (field === "heading") patchSection("categories", { heading: value });
              else patchSection("categories", { linkLabel: value });
            }}
          />
          <SectionGroup
            idPrefix="arrivals-section"
            title="New arrivals"
            eyebrow={sections.arrivals.eyebrow}
            heading={sections.arrivals.heading}
            third={sections.arrivals.linkLabel}
            thirdLabel="Link label"
            thirdPlaceholder="View all"
            onChange={(field, value) => {
              if (field === "eyebrow") patchSection("arrivals", { eyebrow: value });
              else if (field === "heading") patchSection("arrivals", { heading: value });
              else patchSection("arrivals", { linkLabel: value });
            }}
          />
          <SectionGroup
            idPrefix="reviews-section"
            title="Reviews"
            eyebrow={sections.reviews.eyebrow}
            heading={sections.reviews.heading}
            third={sections.reviews.subtitle}
            thirdLabel="Subtitle"
            thirdPlaceholder="Little moments, happy feet and a few kind words from our customers."
            thirdMultiline
            onChange={(field, value) => {
              if (field === "eyebrow") patchReviews({ eyebrow: value });
              else if (field === "heading") patchReviews({ heading: value });
              else patchReviews({ subtitle: value });
            }}
          />
        </div>
      </section>

      {/* -------------------------- announcement bar ------------------------ */}
      <section className="mt-5 rounded-[6px] border border-line p-4">
        <h3 className="text-[12px] font-semibold text-ink">Top announcement bar</h3>
        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
          The slim strip above the header. Add up to {HOMEPAGE_ARRAY_MAX} short messages;
          they wrap to fit the screen and can each be switched off.
        </p>

        <div className="mt-3">
          <Checkbox
            id="announcement-enabled"
            label="Show the announcement bar"
            checked={announcementEnabled}
            onChange={setAnnouncementEnabled}
          />
        </div>

        <div className="mt-3 space-y-2">
          {announcementItems.map((item, index) => (
            <div
              key={`announcement-${index}`}
              className="rounded-[6px] border border-line p-2.5"
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <input
                    value={item.text}
                    onChange={(event) =>
                      setAnnouncementItems((current) =>
                        current.map((row, i) =>
                          i === index ? { ...row, text: event.target.value } : row,
                        ),
                      )
                    }
                    maxLength={HOMEPAGE_ANNOUNCEMENT_MAX}
                    className="input text-[12px]"
                    placeholder="Delivery {currency}{dhaka_fee} inside Dhaka"
                    aria-label={`Announcement ${index + 1} text`}
                  />
                </div>
                <RowControls
                  index={index}
                  length={announcementItems.length}
                  label="announcement"
                  onMove={(direction) =>
                    setAnnouncementItems((current) =>
                      moveItem(current, index, direction),
                    )
                  }
                  onRemove={() =>
                    setAnnouncementItems((current) =>
                      current.filter((_, i) => i !== index),
                    )
                  }
                />
              </div>
              <div className="mt-2">
                <Checkbox
                  id={`announcement-enabled-${index}`}
                  label="Show this message"
                  checked={item.enabled}
                  onChange={(enabled) =>
                    setAnnouncementItems((current) =>
                      current.map((row, i) =>
                        i === index ? { ...row, enabled } : row,
                      ),
                    )
                  }
                />
              </div>
            </div>
          ))}

          {announcementItems.length === 0 && (
            <p className="rounded-[6px] bg-raised px-3 py-2 text-[11px] leading-relaxed text-muted">
              No announcement messages yet — add one below or keep the bar disabled.
            </p>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fillAnnouncementFromFees}
            className="btn btn-secondary btn-sm"
          >
            Fill from current delivery fees
          </button>
          <button
            type="button"
            onClick={() =>
              setAnnouncementItems((current) => [
                ...current,
                { text: "", enabled: true },
              ])
            }
            disabled={announcementItems.length >= HOMEPAGE_ARRAY_MAX}
            className="btn btn-ghost btn-sm"
          >
            + Add message
          </button>
        </div>

        <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
          You can use {"{currency}"}, {"{dhaka_fee}"} and {"{outside_fee}"} in a message;
          they fill in from Settings → Delivery. Checkout fees still come from
          Settings → Delivery.
        </p>
      </section>

      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
        {/* ------------------------------ offer ------------------------------ */}
        <section className="min-w-0 rounded-[6px] border border-line p-4">
          <h3 className="text-[12px] font-semibold text-ink">1 · Large offer box</h3>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
            The big box on the left. Upload a picture, or paste an image link.
          </p>

          <div className="mt-3 aspect-[4/3] overflow-hidden bg-raised">
            <ProductArt name={offer.title || "Offer"} image={offer.image || null} />
          </div>

          <div className="mt-3 space-y-3">
            <Field
              id="offer-badge"
              label="Badge"
              value={offer.badge}
              onChange={(badge) => patchOffer({ badge })}
              placeholder="Offer · Coming soon"
              hint="Small label above the title. Leave blank to hide."
            />
            <Field
              id="offer-title"
              label="Title"
              value={offer.title}
              onChange={(title) => patchOffer({ title })}
              placeholder="Tiny steps, big twirls"
            />
            <ImagePicker
              id="offer-image"
              label="Picture"
              value={offer.image}
              onChange={(image) => patchOffer({ image })}
              hint="Upload a picture from your computer, or paste a direct image link. Leave blank for the gradient tile."
            />
            <Field
              id="offer-link"
              label="Link"
              value={offer.href}
              onChange={(href) => patchOffer({ href })}
              placeholder="/products or https://…"
            />
          </div>
        </section>

        {/* ---------------------------- upcoming ----------------------------- */}
        <section className="min-w-0 rounded-[6px] border border-line p-4">
          <h3 className="text-[12px] font-semibold text-ink">2 · Upcoming product</h3>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
            The top-right box. Pick a catalogue product, or upload a custom teaser picture.
          </p>

          <div className="mt-3 aspect-[4/3] overflow-hidden bg-raised">
            <ProductArt
              name={upcoming.title || "Upcoming"}
              image={upcoming.image || null}
            />
          </div>

          <div className="mt-3 space-y-3">
            <div>
              <label htmlFor="upcoming-product" className="label">
                Product
              </label>
              <select
                id="upcoming-product"
                value={upcoming.productId ? String(upcoming.productId) : ""}
                onChange={(event) => chooseUpcoming(event.target.value)}
                className="input text-[13px]"
              >
                <option value="">Custom picture / no product</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                Choosing a product fills the picture and link below.
              </p>
            </div>

            {upcoming.productId ? (
              <p className="rounded-[6px] bg-raised px-3 py-2 text-[11px] leading-relaxed text-muted">
                Picture, title and link come from the selected product and update
                automatically. Choose “Custom picture / no product” to write your own teaser.
              </p>
            ) : (
              <>
                <ImagePicker
                  id="upcoming-image"
                  label="Picture"
                  value={upcoming.image}
                  onChange={(image) => patchUpcoming({ image })}
                  hint="Upload a picture, or paste a direct image link."
                />
                <Field
                  id="upcoming-title"
                  label="Title"
                  value={upcoming.title}
                  onChange={(title) => patchUpcoming({ title })}
                  placeholder="e.g. Aurora Chronograph"
                />
                <Field
                  id="upcoming-link"
                  label="Link"
                  value={upcoming.href}
                  onChange={(href) => patchUpcoming({ href })}
                  placeholder="/product/… or https://…"
                />
              </>
            )}
          </div>
        </section>

        {/* ---------------------------- carousel ----------------------------- */}
        <section className="min-w-0 rounded-[6px] border border-line p-4">
          <h3 className="text-[12px] font-semibold text-ink">3 · Slider box</h3>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
            Slides advance automatically every 2 seconds. Visitors can still flip
            through them with the arrows. Add catalogue products or your own uploaded
            pictures.
          </p>

          <div className="mt-3 flex gap-2">
            <select
              value={pick}
              onChange={(event) => setPick(event.target.value)}
              className="input min-w-0 flex-1 text-[13px]"
              aria-label="Product to add to the carousel"
            >
              <option value="">Choose a product…</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={addPicked}
              disabled={!picked}
              className="btn btn-secondary btn-sm shrink-0"
            >
              Add
            </button>
          </div>

          <button
            type="button"
            onClick={addCustom}
            className="btn btn-ghost btn-sm mt-2"
          >
            + Custom picture slide
          </button>

          <div className="mt-3 space-y-2">
            {slides.length === 0 && (
              <p className="rounded-[6px] bg-raised px-3 py-2 text-[11px] leading-relaxed text-muted">
                No slides yet — the storefront shows the newest products until you add some.
              </p>
            )}

            {slides.map((slide, index) => (
              <div
                key={`${slide.productId ?? "custom"}-${index}`}
                className="rounded-[6px] border border-line p-2.5"
              >
                <div className="flex items-start gap-2">
                  <div className="h-11 w-11 shrink-0 overflow-hidden bg-raised">
                    <ProductArt
                      name={slide.title || "Slide"}
                      image={slide.image || null}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-medium text-ink">
                      {slide.title || "Untitled slide"}
                    </p>
                    <p className="truncate text-[11px] text-muted">
                      {slide.productId ? "From catalogue" : "Custom picture"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => moveSlide(index, -1)}
                      disabled={index === 0}
                      className="btn btn-ghost btn-sm h-7 px-2"
                      aria-label={`Move slide ${index + 1} up`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSlide(index, 1)}
                      disabled={index === slides.length - 1}
                      className="btn btn-ghost btn-sm h-7 px-2"
                      aria-label={`Move slide ${index + 1} down`}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSlide(index)}
                      className="btn btn-ghost btn-sm h-7 px-2 text-danger"
                      aria-label={`Remove slide ${index + 1}`}
                    >
                      ×
                    </button>
                  </div>
                </div>

                {slide.productId === null && (
                  <div className="mt-2 space-y-2">
                    <ImagePicker
                      id={`slide-image-${index}`}
                      label={`Slide ${index + 1} picture`}
                      value={slide.image}
                      onChange={(image) => patchSlide(index, { image })}
                      compact
                    />
                    <input
                      value={slide.title}
                      onChange={(event) => patchSlide(index, { title: event.target.value })}
                      className="input text-[12px]"
                      placeholder="Title"
                      aria-label={`Slide ${index + 1} title`}
                    />
                    <input
                      value={slide.href}
                      onChange={(event) => patchSlide(index, { href: event.target.value })}
                      className="input text-[12px]"
                      placeholder="/link or https://…"
                      aria-label={`Slide ${index + 1} link`}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* ------------------------------- logo ------------------------------- */}
      <section className="mt-5 rounded-[6px] border border-line p-4">
        <h3 className="text-[12px] font-semibold text-ink">Store logo</h3>
        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
          The picture shown next to your store name in the header and footer. Leave blank to
          use the default logo.
        </p>

        <div className="mt-3 flex flex-wrap items-start gap-4">
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full bg-raised ring-1 ring-line">
            <img
              src={logo || STORE_LOGO}
              alt=""
              aria-hidden="true"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0 w-full flex-1 sm:min-w-[220px]">
            <ImagePicker
              id="store-logo"
              label="Logo picture"
              value={logo}
              onChange={setLogo}
              hint="Square pictures work best — the storefront crops the logo into a circle."
            />
          </div>
        </div>

        <div className="mt-4 border-t border-line pt-4">
          <h3 className="text-[12px] font-semibold text-ink">
            Homepage background watermark
          </h3>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
            Shown behind the homepage hero with a slow scroll animation. Use a splash or
            watercolor picture. Leave blank to hide it.
          </p>

          <div className="mt-3 flex flex-wrap items-start gap-4">
            <div className="relative h-20 w-32 shrink-0 overflow-hidden rounded-[6px] border border-line bg-raised">
              {watermark ? (
                watermarkMedia.kind === "video" ? (
                  <video
                    src={watermarkMedia.src}
                    muted
                    autoPlay
                    loop
                    playsInline
                    style={{ opacity: watermarkOpacity / 100 }}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <img
                    src={watermarkMedia.src}
                    alt=""
                    aria-hidden="true"
                    style={{ opacity: watermarkOpacity / 100 }}
                    className="h-full w-full object-cover"
                  />
                )
              ) : (
                <span className="flex h-full w-full items-center justify-center text-[10px] text-muted">
                  No watermark
                </span>
              )}
            </div>
            <div className="min-w-0 w-full flex-1 sm:min-w-[220px]">
              <ImagePicker
                id="homepage-watermark"
                label="Watermark picture / video"
                value={watermark}
                onChange={setWatermark}
                hint="Upload a picture, or paste an image, GIF, MP4 or WebM URL. Giphy GIFs automatically play as smooth video."
              />
            </div>
          </div>

          <div className="mt-4">
            <label htmlFor="homepage-watermark-opacity" className="label">
              Watermark opacity · {watermarkOpacity}%
            </label>
            <input
              id="homepage-watermark-opacity"
              type="range"
              min={0}
              max={100}
              step={1}
              value={watermarkOpacity}
              onChange={(event) => setWatermarkOpacity(Number(event.target.value))}
              className="w-full accent-brand"
            />
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Lower values keep the hero text easy to read. At 0% the watermark is hidden
              completely and is not downloaded by visitors.
            </p>
          </div>
        </div>
      </section>

      {/* --------------------------- landing audio -------------------------- */}
      <section className="mt-5 rounded-[6px] border border-line p-4">
        <h3 className="text-[12px] font-semibold text-ink">Landing audio</h3>
        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
          Choose what plays after the customer&apos;s first tap or click: a spoken welcome,
          an uploaded music track, or nothing. Customers can mute it with the sound button
          in the corner of the storefront.
        </p>

        <div className="mt-3 space-y-3">
          <div>
            <label htmlFor="landing-audio-mode" className="label">
              Audio
            </label>
            <select
              id="landing-audio-mode"
              value={audioMode}
              onChange={(event) =>
                setAudioMode(event.target.value as HomepageAudioMode)
              }
              className="input text-[13px]"
            >
              <option value="off">Off — no sound</option>
              <option value="voice">Spoken welcome (browser voice)</option>
              <option value="music">Uploaded music track</option>
            </select>
          </div>

          {audioMode === "voice" && (
            <div>
              <label htmlFor="welcome-audio-text" className="label">
                Welcome message
              </label>
              <input
                id="welcome-audio-text"
                name="welcome_audio_text"
                type="text"
                maxLength={300}
                value={welcomeText}
                onChange={(event) => setWelcomeText(event.target.value)}
                placeholder={WELCOME_AUDIO_TEXT}
                className="input text-[13px]"
              />
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                Spoken by the browser&apos;s built-in voice. Leave blank to use the default
                message.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={previewVoice}
                  disabled={!speechSupported}
                  className="btn btn-secondary btn-sm"
                >
                  Preview voice
                </button>
                <span className="text-[11px] leading-relaxed text-muted">
                  {speechSupported
                    ? "Uses the browser voice on this device."
                    : "Speech preview is not available in this browser."}
                </span>
              </div>
            </div>
          )}

          {audioMode === "music" && (
            <div className="space-y-3">
              <AudioPicker
                id="homepage-audio-music"
                label="Music track"
                value={musicUrl}
                onChange={setMusicUrl}
                hint="Upload an MP3, WAV or OGG track. If no track is chosen, the spoken welcome is used when a message is available."
              />
              <div>
                <label htmlFor="homepage-audio-volume" className="label">
                  Volume · {volume}%
                </label>
                <input
                  id="homepage-audio-volume"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={volume}
                  onChange={(event) => setVolume(Number(event.target.value))}
                  className="w-full accent-brand"
                />
              </div>
              <Checkbox
                id="homepage-audio-loop"
                label="Loop the music"
                checked={loop}
                onChange={setLoop}
              />
            </div>
          )}
        </div>

        <p className="mt-3 rounded-[6px] bg-raised px-3 py-2 text-[11px] leading-relaxed text-muted">
          Browsers cannot autoplay sound before a tap or click. Audio plays once per browser
          session, and customers can mute or resume it with the sound button.
        </p>
      </section>

      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <button type="submit" className="btn btn-primary">
          Save homepage
        </button>
        <p className="text-[11px] leading-relaxed text-muted">
          Uploaded pictures and music are stored with the store data. Empty picture slots
          fall back to the newest products, an empty logo falls back to the default logo,
          and an empty watermark is hidden.
        </p>
      </div>
    </form>
  );
}
