import type { ReactNode } from "react";
import { money } from "@/lib/utils";
import type { StoreContact } from "@/lib/settings";

/**
 * Static payment reminder shown before and after checkout. It deliberately
 * stays calm and theme-aware — a soft splash card instead of a loud banner.
 *
 * The copy is owner-editable in Admin → Settings. `{amount}` renders bold,
 * `{number}` is a tappable bKash link, `{methods}` lists bKash/Nagad and
 * `{order}` adds the order number when one exists. A blank notice (or no
 * payment method) hides the whole card.
 */
export function PaymentNotice({
  contact,
  orderCode,
  className,
}: {
  contact: StoreContact;
  orderCode?: string | null;
  className?: string;
}) {
  if (!contact.onlinePaymentEnabled) return null;

  const code = orderCode?.trim();
  const methods = [
    contact.bkashDisplay ? `bKash ${contact.bkashDisplay}` : "",
    contact.nagadDisplay ? `Nagad ${contact.nagadDisplay}` : "",
  ].filter(Boolean);

  if (methods.length === 0) return null;

  const notice = contact.bookingWarning.paymentNotice.trim();
  if (!notice) return null;

  const parts: ReactNode[] = notice
    .split(/(\{amount\}|\{number\}|\{methods\}|\{order\})/g)
    .map((part, index) => {
      if (part === "{amount}") {
        return (
          <strong key={index} className="font-semibold text-brand-ink">
            {money(contact.bookingAmount)}
          </strong>
        );
      }
      if (part === "{number}") {
        return (
          <a
            key={index}
            href={`tel:${contact.bkashHref}`}
            className="font-semibold tabular-nums text-brand-ink underline decoration-brand/40 underline-offset-2"
          >
            {contact.bkashDisplay}
          </a>
        );
      }
      if (part === "{methods}") {
        return <span key={index}>{methods.join(" or ")}</span>;
      }
      if (part === "{order}") {
        if (!code) return null;
        return (
          <span key={index}>
            {" "}
            with your order number{" "}
            <code className="font-mono font-semibold text-brand-ink">{code}</code>
          </span>
        );
      }
      return part;
    });

  return (
    <section
      className={`payment-splash relative overflow-hidden rounded-[14px] px-5 py-4 text-[13.5px] font-medium leading-relaxed text-ink ${className ?? ""}`}
    >
      <p>{parts}</p>
    </section>
  );
}
