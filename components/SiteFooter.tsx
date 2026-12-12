import Link from "next/link";
import {
  STORE_DESCRIPTION,
  STORE_LOGO,
  STORE_NAME,
  STORE_SHORT_NAME,
} from "@/lib/config";
import type { FooterContent, StoreContact } from "@/lib/settings";
import { SmartImage } from "./SmartImage";
import { SocialLinks } from "./SocialLinks";

export function SiteFooter({
  categories,
  logo,
  storeName = STORE_NAME,
  storeShortName = STORE_SHORT_NAME,
  contact,
  footer,
}: {
  categories: { name: string; slug: string }[];
  logo?: string;
  storeName?: string;
  storeShortName?: string;
  contact: StoreContact;
  footer: FooterContent;
}) {
  return (
    <footer className="splash-bg splash-bg-dark mt-24 border-t border-line bg-strong text-on-strong/75">
      <div className="mx-auto grid max-w-[1280px] gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="flex items-center gap-3">
            <SmartImage
              src={logo || STORE_LOGO}
              alt={storeName}
              widths={[96, 128, 192]}
              sizes="64px"
              className="h-16 w-16 rounded-full object-cover ring-1 ring-white/20"
            />
            <div className="flex flex-col leading-none">
              <span className="font-script text-[38px] leading-[0.8] text-on-strong">{storeShortName}</span>
              <span className="font-brand-serif -mt-1 text-[19px] font-medium italic leading-tight text-on-strong/65">
                collection
              </span>
            </div>
          </div>
          <p className="mt-4 max-w-[28ch] text-[13px] leading-relaxed text-on-strong/60">
            {STORE_DESCRIPTION}
          </p>
          <SocialLinks
            className="mt-5"
            circle={44}
            size={24}
            facebook={contact.facebook}
            instagram={contact.instagram}
            whatsapp={contact.whatsappUrl}
            youtube={contact.youtube}
          />
        </div>

        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-on-strong/50">
            Shop
          </h3>
          <ul className="mt-4 space-y-2.5 text-[13px]">
            <li>
              <Link href="/products" className="transition-colors hover:text-on-strong">
                All products
              </Link>
            </li>
            {categories.slice(0, 4).map((cat) => (
              <li key={cat.slug}>
                <Link href={`/category/${cat.slug}`} className="transition-colors hover:text-on-strong">
                  {cat.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-on-strong/50">
            Help
          </h3>
          <ul className="mt-4 space-y-2.5 text-[13px]">
            <li>
              <Link href="/track" className="transition-colors hover:text-on-strong">
                Track your order
              </Link>
            </li>
            <li>
              <Link href="/contact" className="transition-colors hover:text-on-strong">
                Contact us
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="transition-colors hover:text-on-strong">
                Privacy
              </Link>
            </li>
            {footer.helpLines
              .filter((line) => line.trim())
              .map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            <li>
              <a
                href={`tel:${contact.phoneHref}`}
                className="tabular-nums transition-colors hover:text-on-strong"
              >
                {contact.phoneDisplay}
              </a>
            </li>
            <li className="max-w-[26ch] leading-relaxed text-on-strong/60">{contact.address}</li>
            {contact.whatsappUrl && (
              <li>
                <a
                  href={contact.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-colors hover:text-on-strong"
                >
                  Chat on WhatsApp
                </a>
              </li>
            )}
          </ul>
        </div>

        <div>
          {footer.orderingHeading && (
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-on-strong/50">
              {footer.orderingHeading}
            </h3>
          )}
          {footer.orderingText && (
            <p className="mt-4 text-[13px] leading-relaxed text-on-strong/60">
              {footer.orderingText}
            </p>
          )}
          {footer.orderingButtonLabel && (
            <Link href="/products" className="btn btn-primary btn-sm mt-5">
              {footer.orderingButtonLabel}
            </Link>
          )}
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-2 px-5 py-5 text-[12px] text-on-strong/40 sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} {storeName}. All rights reserved.</span>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
            <span>
              Developed by{" "}
              <a
                href="https://kazi-azizul-haque.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-on-strong/55 underline decoration-white/20 underline-offset-2 transition-colors hover:text-on-strong/80"
              >
                Kazi Azizul Haque
              </a>
            </span>
            <Link href="/admin" className="transition-colors hover:text-on-strong/70">
              Owner login
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
