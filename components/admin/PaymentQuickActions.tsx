import type { Order } from "@/lib/types";
import {
  dueAmountOf,
  paidAmountOf,
  paymentStateLabel,
  paymentStateOf,
  paymentStateTone,
} from "@/lib/payments";
import { money } from "@/lib/utils";
import { setOrderPaymentStatus } from "@/app/admin/payment-actions";

const TONE_STYLE: Record<ReturnType<typeof paymentStateTone>, string> = {
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  muted: "bg-raised text-muted",
};

function QuickForm({
  orderId,
  returnTo,
  target,
  label,
  tone,
}: {
  orderId: string;
  returnTo: string;
  target: "unpaid" | "booking" | "full" | "claimed";
  label: string;
  tone: "success" | "muted";
}) {
  return (
    <form action={setOrderPaymentStatus}>
      <input type="hidden" name="id" value={orderId} />
      <input type="hidden" name="return_to" value={returnTo} />
      <input type="hidden" name="target" value={target} />
      <button
        type="submit"
        className={`flex w-full items-center rounded-[6px] px-2 py-1.5 text-left text-[12px] font-medium transition-colors ${
          tone === "success"
            ? "text-success hover:bg-success-soft"
            : "text-muted hover:bg-raised hover:text-ink"
        }`}
      >
        {label}
      </button>
    </form>
  );
}

/**
 * Compact payment menu for dashboard cards and order-list rows. It uses a
 * native disclosure so it needs no client JavaScript, and the menu is anchored
 * to the right edge of the summary so it opens over the row without widening
 * the table.
 */
export function PaymentQuickActions({
  order,
  returnTo,
}: {
  order: Order;
  returnTo: string;
}) {
  const state = paymentStateOf(order);
  const tone = paymentStateTone(order);
  const due = dueAmountOf(order);
  const paid = paidAmountOf(order);

  const summary =
    state === "booking_paid"
      ? `Due ${money(due)}`
      : state === "full_paid"
        ? `Paid ${money(paid)}`
        : state === "pending"
          ? order.payment_amount !== null
            ? `Claimed ${money(order.payment_amount)}`
            : "Awaiting review"
          : `Total ${money(order.total)}`;

  return (
    <details className="group relative inline-block text-left">
      <summary
        className={`pill cursor-pointer list-none select-none ${TONE_STYLE[tone]} [&::-webkit-details-marker]:hidden`}
        title="Payment actions"
      >
        {paymentStateLabel(order)}
        <svg
          width="9"
          height="9"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          className="transition-transform group-open:rotate-180"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>

      <div className="z-20 mt-1 w-48 rounded-[8px] border border-line bg-surface p-1.5 shadow-[0_18px_40px_-30px_rgba(43,22,34,0.55)]">
        <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
          {summary}
        </p>

        <div className="space-y-0.5">
          {(state === "unpaid" || state === "pending") && (
            <>
              {state === "pending" && (
                <QuickForm
                  orderId={order.id}
                  returnTo={returnTo}
                  target="claimed"
                  label="Confirm claim"
                  tone="success"
                />
              )}
              <QuickForm
                orderId={order.id}
                returnTo={returnTo}
                target="booking"
                label="Mark booking paid"
                tone="success"
              />
              <QuickForm
                orderId={order.id}
                returnTo={returnTo}
                target="full"
                label="Mark full paid"
                tone="success"
              />
            </>
          )}

          {state === "booking_paid" && (
            <QuickForm
              orderId={order.id}
              returnTo={returnTo}
              target="full"
              label="Mark remaining paid"
              tone="success"
            />
          )}

          {(state === "booking_paid" || state === "full_paid") && (
            <QuickForm
              orderId={order.id}
              returnTo={returnTo}
              target="unpaid"
              label="Mark unpaid"
              tone="muted"
            />
          )}
        </div>
      </div>
    </details>
  );
}
