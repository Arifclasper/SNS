import type { Metadata } from "next";
import Link from "next/link";
import { ContactForm } from "./ContactForm";
import { messagesEnabled } from "@/lib/messages";
import { getSettings } from "@/lib/queries";
import { storeContact } from "@/lib/settings";

export const metadata: Metadata = { title: "Contact us" };

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; sent?: string }>;
}) {
  const [sp, settings, acceptingMessages] = await Promise.all([
    searchParams,
    getSettings(),
    messagesEnabled(),
  ]);
  const contact = storeContact(settings);
  const defaultOrder =
    typeof sp.order === "string" ? sp.order.trim().slice(0, 40) : "";
  const initialSent = sp.sent === "1";

  return (
    <div className="mx-auto max-w-[980px] px-5 py-14">
      <div className="text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
          We are here to help
        </p>
        <h1 className="mt-2 font-display text-[36px] font-semibold text-ink">Contact us</h1>
        <p className="mx-auto mt-3 max-w-[52ch] text-[14px] leading-relaxed text-muted">
          Questions about a size, an order, or a delivery? Send us a message and we will get
          back to you on WhatsApp or by phone during shop hours.
        </p>
        {defaultOrder && (
          <p className="mt-3 inline-flex rounded-full bg-brand-soft px-3 py-1 text-[11px] font-medium text-brand-ink">
            Asking about order {defaultOrder}
          </p>
        )}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {acceptingMessages ? (
          <ContactForm defaultOrder={defaultOrder} initialSent={initialSent} />
        ) : (
          <div className="card p-6 sm:p-8">
            <h2 className="font-display text-[26px] font-semibold text-ink">
              Messages are paused
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              The message form is taking a short break. Please reach us on WhatsApp or
              call the shop and we will help you right away.
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              {contact.whatsappUrl && (
                <a
                  href={contact.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary btn-sm"
                >
                  Chat on WhatsApp
                </a>
              )}
              <a href={`tel:${contact.phoneHref}`} className="btn btn-secondary btn-sm">
                Call {contact.phoneDisplay}
              </a>
            </div>
          </div>
        )}

        <aside className="space-y-4">
          <div className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">Talk to a person</h2>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">
              Prefer a quick chat? Message us on WhatsApp or give us a call.
            </p>

            {contact.whatsappUrl && (
              <a
                href={contact.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm mt-4 w-full"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.08-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.44-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.87 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.7.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.42-.07-.12-.27-.2-.57-.34M12.05 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26C2.16 6.46 6.6 2.02 12.05 2.02c2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.89 6.99c0 5.45-4.43 9.89-9.88 9.89m8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.69 1.45h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.16-3.48-8.4" />
                </svg>
                Prefer WhatsApp? Chat now
              </a>
            )}

            <a
              href={`tel:${contact.phoneHref}`}
              className="mt-3 flex items-center gap-3 rounded-[8px] border border-line px-3 py-2.5 transition-colors hover:border-brand hover:bg-raised"
            >
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.08 4.18 2 2 0 0 1 4.06 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z" />
                </svg>
              </span>
              <span className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  Call us
                </span>
                <span className="block truncate text-[13px] font-semibold tabular-nums text-ink">
                  {contact.phoneDisplay}
                </span>
              </span>
            </a>

            <div className="mt-4 border-t border-line pt-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                Shop address
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">
                {contact.address}
              </p>
            </div>
          </div>

          <div className="rounded-[6px] bg-raised px-4 py-3 text-[12px] leading-relaxed text-muted">
            <p className="font-medium text-ink">Already ordered?</p>
            <p className="mt-1">
              Add your order number to the message, or{" "}
              <Link
                href="/track"
                className="font-medium text-brand transition-colors hover:text-brand-hover"
              >
                track your order here
              </Link>
              .
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
