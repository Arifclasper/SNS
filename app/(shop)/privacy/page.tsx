import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/lib/queries";
import { privacyText } from "@/lib/privacy";

export const metadata: Metadata = { title: "Privacy" };

export default async function PrivacyPage() {
  const settings = await getSettings();
  const text = privacyText(settings);
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return (
    <div className="mx-auto max-w-[820px] px-5 py-14">
      <div className="text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
          Your information
        </p>
        <h1 className="mt-2 font-display text-[36px] font-semibold text-ink">Privacy policy</h1>
        <p className="mx-auto mt-3 max-w-[54ch] text-[14px] leading-relaxed text-muted">
          How we collect, use and protect the information you share with our shop.
        </p>
      </div>

      <div className="card mt-8 space-y-4 p-6 sm:p-8">
        {paragraphs.map((paragraph, index) => (
          <p
            key={index}
            className="whitespace-pre-line text-[14px] leading-relaxed text-ink-soft"
          >
            {paragraph}
          </p>
        ))}
      </div>

      <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Link href="/" className="btn btn-secondary">
          Back to the shop
        </Link>
        <Link
          href="/contact"
          className="text-[13px] font-medium text-brand transition-colors hover:text-brand-hover"
        >
          Contact us
        </Link>
      </div>
    </div>
  );
}
