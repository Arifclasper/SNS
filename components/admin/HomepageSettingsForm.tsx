"use client";

import { useEffect, useRef, useState } from "react";
import { saveHomepageSettings } from "@/app/admin/actions";
import { ImagePicker } from "@/components/admin/ImagePicker";
import { ProductArt } from "@/components/ProductArt";
import {
  HOMEPAGE_HEADING_MAX,
  HOMEPAGE_KICKER_MAX,
  HOMEPAGE_SUBTITLE_MAX,
  STORE_LOGO,
  WELCOME_AUDIO_TEXT,
} from "@/lib/config";
import { resolveWatermarkMedia } from "@/lib/watermark";
import type { HeroContent, HeroOffer, HeroSlide } from "@/lib/types";

type ProductOption = { id: string; name: string; image: string | null; slug: string };

function slideFromProduct(product: ProductOption): HeroSlide {
  return {
    productId: product.id,
    image: product.image ?? "",
    title: product.name,
    href: `/product/${product.slug}`,
  };
}

function Field({
  id,
  label,
  value,
  onChange,
  placeholder,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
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
      />
      {hint && <p className="mt-1 text-[11px] leading-relaxed text-muted">{hint}</p>}
    </div>
  );
}

export function HomepageSettingsForm({
  hero,
  products,
  logo: initialLogo,
  watermark: initialWatermark,
  copy,
  welcomeAudioEnabled,
  welcomeAudioText,
}: {
  hero: HeroContent;
  products: ProductOption[];
  logo: string;
  watermark: string;
  copy: { kicker: string; heading: string; subtitle: string };
  welcomeAudioEnabled: boolean;
  welcomeAudioText: string;
}) {
  const [offer, setOffer] = useState<HeroOffer>(hero.offer);
  const [upcoming, setUpcoming] = useState<HeroSlide>(hero.upcoming);
  const [slides, setSlides] = useState<HeroSlide[]>(hero.carousel);
  const [logo, setLogo] = useState(initialLogo);
  const [watermark, setWatermark] = useState(initialWatermark);
  const [pick, setPick] = useState("");
  const [speechSupported, setSpeechSupported] = useState(false);
  const welcomeTextRef = useRef<HTMLInputElement>(null);

  const watermarkMedia = resolveWatermarkMedia(watermark);

  const picked = products.find((product) => product.id === pick) ?? null;

  useEffect(() => {
    setSpeechSupported(
      "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined",
    );
    return () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  function previewVoice() {
    const value = welcomeTextRef.current?.value.trim();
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
    setSlides((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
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
              defaultValue={copy.kicker}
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
              defaultValue={copy.heading}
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
              defaultValue={copy.subtitle}
              maxLength={HOMEPAGE_SUBTITLE_MAX}
              className="input text-[13px]"
            />
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Sentence under the heading. Leave blank to hide.
            </p>
          </div>
        </div>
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
            Slides advance automatically every 1.5 seconds. Visitors can still flip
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
                    className="h-full w-full object-cover opacity-70"
                  />
                ) : (
                  <img
                    src={watermarkMedia.src}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-cover opacity-70"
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
        </div>
      </section>

      {/* --------------------------- welcome audio -------------------------- */}
      <section className="mt-5 rounded-[6px] border border-line p-4">
        <h3 className="text-[12px] font-semibold text-ink">Welcome audio</h3>
        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
          A short spoken welcome that plays after the customer&apos;s first tap or click.
          Customers can mute it with the sound button in the corner of the storefront.
        </p>

        <div className="mt-3 space-y-3">
          <label className="flex items-center gap-2 text-[13px] text-ink">
            <input
              type="checkbox"
              name="welcome_audio_enabled"
              value="on"
              defaultChecked={welcomeAudioEnabled}
              className="h-4 w-4 accent-brand"
            />
            Play welcome message after the customer&apos;s first tap
          </label>

          <div>
            <label htmlFor="welcome-audio-text" className="label">
              Welcome message
            </label>
            <input
              ref={welcomeTextRef}
              id="welcome-audio-text"
              name="welcome_audio_text"
              type="text"
              maxLength={300}
              defaultValue={welcomeAudioText}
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
        </div>

        <p className="mt-3 rounded-[6px] bg-raised px-3 py-2 text-[11px] leading-relaxed text-muted">
          Browsers cannot autoplay sound before a tap or click. The message plays once
          per browser session, and customers can mute it. Leave the message blank to use
          the default welcome text.
        </p>
      </section>

      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <button type="submit" className="btn btn-primary">
          Save homepage
        </button>
        <p className="text-[11px] leading-relaxed text-muted">
          Uploaded pictures are stored with the store data. Empty picture slots fall back to
          the newest products, an empty logo falls back to the default logo, and an empty
          watermark is hidden.
        </p>
      </div>
    </form>
  );
}
