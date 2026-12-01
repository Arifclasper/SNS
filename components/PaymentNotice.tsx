import { STORE_NUMBER_LOCALE } from "@/lib/config";
import type { StoreContact } from "@/lib/settings";

const copyClass =
  "payment-notice-copy text-[16px] font-extrabold leading-tight tracking-[-0.01em] sm:text-[18px] lg:text-[19px]";

/**
 * Full-width bKash payment marquee shown before and after checkout. The
 * sentence is duplicated visually for a seamless loop; both moving copies are
 * hidden from assistive technology and a single static copy is exposed instead.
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
  const code = orderCode?.trim();
  const amount = contact.bookingAmount.toLocaleString(STORE_NUMBER_LOCALE);
  const sentence = `After placing order please send money to ${contact.bkashDisplay} ${amount} TK with ${
    code ? `order number ${code}` : "your order number"
  } for confirming the order.`;

  return (
    <section
      className={`payment-notice relative min-w-0 max-w-full overflow-hidden rounded-[10px] border-2 border-red-800 bg-gradient-to-r from-red-700 via-red-600 to-red-700 text-white shadow-[0_18px_36px_-24px_rgba(153,27,27,0.85)] ${className ?? ""}`}
    >
      <p className="sr-only">{sentence}</p>

      <div
        className="payment-notice-wrap min-w-0 flex items-center gap-2.5 py-3 pl-3 sm:gap-3 sm:py-3.5 sm:pl-4"
        tabIndex={0}
        role="group"
        aria-label="Payment instructions"
      >
        <span
          aria-hidden="true"
          className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-red-700 shadow-sm sm:px-3 sm:text-[11px]"
        >
          bKash
        </span>

        <div className="payment-notice-marquee" aria-hidden="true">
          <span className={copyClass}>{sentence}</span>
          <span
            aria-hidden="true"
            data-payment-copy="duplicate"
            className={copyClass}
          >
            {sentence}
          </span>
        </div>
      </div>
    </section>
  );
}
