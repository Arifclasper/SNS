import { money } from "@/lib/utils";
import type { StoreContact } from "@/lib/settings";

/**
 * Static payment reminder shown before and after checkout. It deliberately
 * stays calm and theme-aware — a soft splash card instead of a loud banner.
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

  return (
    <section
      className={`payment-splash relative overflow-hidden rounded-[14px] px-5 py-4 text-[13.5px] font-medium leading-relaxed text-ink ${className ?? ""}`}
    >
      <p>
        After placing your order, send the booking money{" "}
        <strong className="font-semibold text-brand-ink">
          {money(contact.bookingAmount)}
        </strong>{" "}
        to {methods.join(" or ")}
        {code ? (
          <>
            {" "}
            with your order number{" "}
            <strong className="font-semibold text-brand-ink">{code}</strong>
          </>
        ) : null}{" "}
        to confirm. Or pay the full amount from your order page.
      </p>
    </section>
  );
}
