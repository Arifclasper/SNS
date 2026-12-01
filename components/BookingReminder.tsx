import type { StoreContact } from "@/lib/settings";
import { money } from "@/lib/utils";

/**
 * bKash booking-money note. Shown in the cart and in the checkout order
 * summary. The customer can still place the order without paying — the
 * wording simply does not advertise that.
 */
export function BookingReminder({
  compact = false,
  contact,
}: {
  compact?: boolean;
  contact: StoreContact;
}) {
  return (
    <div
      className={`overflow-hidden rounded-[8px] border border-red-300 bg-red-50 ${
        compact ? "" : "shadow-[0_16px_32px_-28px_rgba(153,27,27,0.65)]"
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 bg-red-600 px-3 py-1.5 text-white">
        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-red-700">
          bKash
        </span>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em]">
          Booking money
        </p>
      </div>

      <div className={compact ? "px-3 py-2.5" : "p-4"}>
        <p
          className={`leading-relaxed text-red-900 ${
            compact ? "text-[11px]" : "text-[12px]"
          }`}
        >
          Please send <strong className="font-semibold">{money(contact.bookingAmount)}</strong>{" "}
          to bKash on{" "}
          <a
            href={`tel:${contact.bkashHref}`}
            className="font-semibold tabular-nums text-red-700 underline decoration-red-400 underline-offset-2 hover:text-red-800"
          >
            {contact.bkashDisplay}
          </a>{" "}
          to confirm your order.
        </p>

        <p
          className={`mt-1 leading-relaxed text-red-800/80 ${
            compact ? "text-[10px]" : "text-[11px]"
          }`}
        >
          Send from your own bKash number and keep the transaction ID.
        </p>
      </div>
    </div>
  );
}
