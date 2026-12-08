import type { Metadata } from "next";
import { TrackForm } from "./TrackForm";

export const metadata: Metadata = { title: "Track your order" };

export default function TrackPage() {
  return (
    <div className="mx-auto max-w-[760px] px-5 py-14">
      <div className="text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
          Order tracking
        </p>
        <h1 className="mt-2 font-display text-[36px] font-semibold text-ink">
          Track your order
        </h1>
        <p className="mx-auto mt-3 max-w-[48ch] text-[14px] leading-relaxed text-muted">
          Enter the order number from your receipt or confirmation page to see the
          latest status.
        </p>
      </div>

      <div className="mt-8">
        <TrackForm />
      </div>

      <p className="mx-auto mt-8 max-w-[52ch] text-center text-[11px] leading-relaxed text-muted">
        For your privacy, tracking shows only the order status and delivery progress —
        not your name, phone number, address or items. Full details stay on your
        private order page.
      </p>
    </div>
  );
}
