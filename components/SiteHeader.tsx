"use client";

import Link from "next/link";
import { useState } from "react";
import { STORE_LOGO, STORE_NAME, STORE_SHORT_NAME } from "@/lib/config";
import { SmartImage } from "./SmartImage";
import { useCart } from "./CartProvider";
import { SocialLinks } from "./SocialLinks";

type NavCategory = {
  id: string;
  name: string;
  slug: string;
  children: { id: string; name: string; slug: string }[];
};

export function SiteHeader({
  categories,
  logo,
  storeName = STORE_NAME,
  storeShortName = STORE_SHORT_NAME,
  announcement = [],
  facebookUrl,
  instagramUrl,
  whatsappUrl,
  youtubeUrl,
  trackButtonEnabled = true,
}: {
  categories: NavCategory[];
  logo?: string;
  storeName?: string;
  storeShortName?: string;
  /** Owner-editable top bar lines, already resolved from settings. */
  announcement?: string[];
  facebookUrl?: string;
  instagramUrl?: string;
  whatsappUrl?: string;
  youtubeUrl?: string;
  /** When false, the header Track order button is hidden. */
  trackButtonEnabled?: boolean;
}) {
  const { count, ready } = useCart();
  const [open, setOpen] = useState(false);
  const hasSocial = Boolean(facebookUrl || instagramUrl || whatsappUrl || youtubeUrl);
  const announcementItems = announcement.filter((item) => item.trim());

  return (
    <header className="sticky top-0 z-40">
      {announcementItems.length > 0 && (
        <div className="announcement-bar">
          <div className="mx-auto flex min-h-9 max-w-[1280px] flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 px-4 py-1.5 text-center text-[10px] font-medium leading-snug tracking-[0.08em] uppercase sm:gap-x-2 sm:text-[11px] sm:tracking-[0.12em]">
            {announcementItems.map((item, index) => (
              <span key={`${item}-${index}`} className="whitespace-nowrap">
                {index > 0 && <span className="hidden sm:inline">· </span>}
                {item}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-[72px] max-w-[1280px] items-center justify-between gap-3 px-4 sm:gap-6 sm:px-5">
          <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label={`${storeName} home`}>
            <SmartImage
              src={logo || STORE_LOGO}
              alt=""
              decorative
              widths={[96, 128, 192]}
              sizes="64px"
              className="h-12 w-12 rounded-full object-cover ring-1 ring-line sm:h-16 sm:w-16"
            />
            <span className="flex flex-col leading-none">
              <span className="font-script text-[36px] leading-[0.8] text-brand">{storeShortName}</span>
              <span className="font-brand-serif -mt-1 text-[16px] font-medium italic leading-tight text-muted">
                collection
              </span>
            </span>
          </Link>

          <nav className="hidden items-center gap-6 lg:flex" aria-label="Main">
            <Link
              href="/products"
              className="text-[13px] font-medium text-ink-soft transition-colors hover:text-brand"
            >
              All products
            </Link>

            {categories.map((cat) => (
              <div key={cat.id} className="group relative">
                <Link
                  href={`/category/${cat.slug}`}
                  className="flex h-[72px] items-center text-[13px] font-medium text-ink-soft transition-colors hover:text-brand"
                >
                  {cat.name}
                </Link>
                {cat.children.length > 0 && (
                  <div className="invisible absolute left-1/2 top-full w-56 -translate-x-1/2 border border-line bg-surface p-2 opacity-0 shadow-[0_12px_40px_-12px_rgba(14,17,22,0.25)] transition-all duration-150 group-hover:visible group-hover:opacity-100">
                    {cat.children.map((child) => (
                      <Link
                        key={child.id}
                        href={`/category/${child.slug}`}
                        className="block rounded-[6px] px-3 py-2 text-[13px] text-ink-soft transition-colors hover:bg-raised hover:text-ink"
                      >
                        {child.name}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}

            <Link
              href="/contact"
              className="hidden text-[13px] font-medium text-ink-soft transition-colors hover:text-brand xl:inline-block"
            >
              Contact
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            {trackButtonEnabled && (
              <>
                <Link
                  href="/track"
                  aria-label="Track order"
                  title="Track order"
                  className="flex h-10 w-10 items-center justify-center rounded-[6px] text-ink-soft transition-colors hover:bg-raised hover:text-brand lg:hidden"
                >
                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="shrink-0"
                  >
                    <path d="M12 21s7-5.1 7-11a7 7 0 1 0-14 0c0 5.9 7 11 7 11Z" />
                    <circle cx="12" cy="10" r="2.4" />
                  </svg>
                </Link>

                <Link
                  href="/track"
                  aria-label="Track order"
                  title="Track order"
                  className="btn btn-primary h-10 gap-1.5 px-3 text-[12px] sm:px-4 hidden lg:inline-flex"
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="shrink-0"
                  >
                    <path d="M12 21s7-5.1 7-11a7 7 0 1 0-14 0c0 5.9 7 11 7 11Z" />
                    <circle cx="12" cy="10" r="2.4" />
                  </svg>
                  <span className="hidden xl:inline">Track order</span>
                </Link>
              </>
            )}

            {hasSocial && (
              <div className="hidden sm:block">
                <SocialLinks
                  facebook={facebookUrl}
                  instagram={instagramUrl}
                  whatsapp={whatsappUrl}
                  youtube={youtubeUrl}
                  circle={36}
                  size={20}
                />
              </div>
            )}

            <Link
              href="/cart"
              className="relative flex h-10 items-center gap-2 rounded-[6px] px-3 text-[13px] font-medium text-ink transition-colors hover:bg-raised"
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="shrink-0"
              >
                <path d="M3 4h2l2.3 10.2a1.7 1.7 0 0 0 1.66 1.3h7.9a1.7 1.7 0 0 0 1.66-1.3L20 7H6" />
                <circle cx="9.5" cy="19.5" r="1.2" />
                <circle cx="18" cy="19.5" r="1.2" />
              </svg>
              <span className="hidden min-[360px]:inline">Cart</span>
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-[11px] font-semibold text-white">
                {ready ? count : 0}
              </span>
            </Link>

            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="flex h-10 w-10 items-center justify-center rounded-[6px] text-ink hover:bg-raised lg:hidden"
              aria-expanded={open}
              aria-label="Toggle menu"
            >
              <span className="flex w-5 flex-col gap-[5px]">
                <span className="h-[1.5px] w-full bg-current" />
                <span className="h-[1.5px] w-full bg-current" />
                <span className="h-[1.5px] w-full bg-current" />
              </span>
            </button>
          </div>
        </div>

        {open && (
          <div className="border-t border-line bg-surface px-5 py-4 lg:hidden">
            <Link
              href="/products"
              onClick={() => setOpen(false)}
              className="block py-2 text-sm font-medium text-ink"
            >
              All products
            </Link>
            <Link
              href="/track"
              onClick={() => setOpen(false)}
              className="block py-2 text-sm font-medium text-ink"
            >
              Track order
            </Link>
            <Link
              href="/contact"
              onClick={() => setOpen(false)}
              className="block py-2 text-sm font-medium text-ink"
            >
              Contact
            </Link>
            {categories.map((cat) => (
              <div key={cat.id} className="py-1">
                <Link
                  href={`/category/${cat.slug}`}
                  onClick={() => setOpen(false)}
                  className="block py-1.5 text-sm font-medium text-ink"
                >
                  {cat.name}
                </Link>
                {cat.children.map((child) => (
                  <Link
                    key={child.id}
                    href={`/category/${child.slug}`}
                    onClick={() => setOpen(false)}
                    className="block py-1.5 pl-4 text-[13px] text-muted"
                  >
                    {child.name}
                  </Link>
                ))}
              </div>
            ))}

            {hasSocial && (
              <div className="mt-3 flex items-center gap-3 border-t border-line pt-3">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  Follow us
                </span>
                <SocialLinks
                  facebook={facebookUrl}
                  instagram={instagramUrl}
                  whatsapp={whatsappUrl}
                  youtube={youtubeUrl}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
