import type { Order } from "@/lib/types";
import {
  dueAmountOf,
  orderPaymentEvents,
  paidAmountOf,
  paymentEventLabel,
  paymentStateOf,
} from "@/lib/payments";
import { formatDateTime, money } from "@/lib/utils";
import { setOrderPaymentStatus } from "@/app/admin/payment-actions";

const PAYMENT_METHOD_LABEL: Record<Order["payment_method"], string> = {
  cod: "Cash on delivery",
  bkash: "bKash",
  nagad: "Nagad",
};

const PAYMENT_KIND_LABEL: Record<"booking" | "full", string> = {
  booking: "Booking money",
  full: "Full payment",
};

const STATE_PANEL: Record<
  ReturnType<typeof paymentStateOf>,
  { title: string; className: string }
> = {
  booking_paid: {
    title: "✓ Booking confirmed",
    className: "border-success/30 bg-success-soft text-success",
  },
  full_paid: {
    title: "✓ Full money received",
    className: "border-success/30 bg-success-soft text-success",
  },
  pending: {
    title: "Pending verification",
    className: "border-warning/30 bg-warning-soft text-warning",
  },
  unpaid: {
    title: "Unpaid",
    className: "border-line bg-raised text-ink-soft",
  },
};

function PaymentButton({
  orderId,
  returnTo,
  target,
  label,
  variant,
  amount,
}: {
  orderId: string;
  returnTo: string;
  target: "unpaid" | "booking" | "full" | "claimed";
  label: string;
  variant: "solid" | "soft" | "secondary";
  amount?: number;
}) {
  const className =
    variant === "solid"
      ? "btn btn-sm border-transparent bg-success text-white hover:opacity-90"
      : variant === "soft"
        ? "btn btn-sm border border-success/30 bg-success-soft text-success hover:bg-success/10"
        : "btn btn-secondary btn-sm";

  return (
    <form action={setOrderPaymentStatus}>
      <input type="hidden" name="id" value={orderId} />
      <input type="hidden" name="return_to" value={returnTo} />
      <input type="hidden" name="target" value={target} />
      <button type="submit" className={className}>
        {label}
        {amount !== undefined && amount > 0 ? (
          <span className="font-semibold tabular-nums">{money(amount)}</span>
        ) : null}
      </button>
    </form>
  );
}

export function OrderPaymentControls({
  order,
  returnTo,
}: {
  order: Order;
  returnTo?: string;
}) {
  const backTo = returnTo ?? `/admin/orders/${order.id}`;
  const state = paymentStateOf(order);
  const paid = paidAmountOf(order);
  const due = dueAmountOf(order);
  const events = orderPaymentEvents(order);
  const panel = STATE_PANEL[state];

  return (
    <section className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-[13px] font-semibold text-ink">Payment</h2>
        {state === "unpaid" ? (
          <span className="pill bg-raised text-muted">Unpaid</span>
        ) : state === "pending" ? (
          <span className="pill bg-warning-soft text-warning">Pending</span>
        ) : (
          <span className="pill bg-success-soft text-success">Paid</span>
        )}
      </div>

      <div
        className={`mt-3 rounded-[10px] border px-4 py-3 ${panel.className}`}
        role="status"
        aria-live="polite"
      >
        <p className="font-display text-[19px] font-semibold leading-tight">
          {panel.title}
        </p>
        {state === "booking_paid" && (
          <p className="mt-1 text-[12px] font-semibold tabular-nums">
            Paid {money(paid)} · Due {money(due)}
          </p>
        )}
        {state === "full_paid" && (
          <p className="mt-1 text-[12px] font-semibold tabular-nums">
            Paid {money(paid)} · Nothing due
          </p>
        )}
        {state === "pending" && (
          <p className="mt-1 text-[12px] font-medium">
            Check the claim below, then confirm what the customer sent.
          </p>
        )}
        {state === "unpaid" && (
          <p className="mt-1 text-[12px] font-medium">
            No money has been confirmed for this order yet.
          </p>
        )}
      </div>

      <dl className="mt-4 space-y-2 text-[12px]">
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Method</dt>
          <dd className="font-medium">{PAYMENT_METHOD_LABEL[order.payment_method]}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Kind</dt>
          <dd className="font-medium">
            {order.payment_kind ? PAYMENT_KIND_LABEL[order.payment_kind] : "—"}
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">
            {state === "pending" ? "Claimed amount" : "Confirmed / claimed amount"}
          </dt>
          <dd className="font-medium tabular-nums">
            {order.payment_amount === null ? "—" : money(order.payment_amount)}
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">TrxID</dt>
          <dd
            className={`min-w-0 break-all text-right ${
              order.payment_ref ? "font-mono text-[11px] text-ink-soft" : "text-muted"
            }`}
          >
            {order.payment_ref || "Not provided"}
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Sender</dt>
          <dd
            className={`text-right ${
              order.payment_sender ? "font-medium tabular-nums" : "text-muted"
            }`}
          >
            {order.payment_sender || "Not provided"}
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Paid at</dt>
          <dd className="text-right font-medium tabular-nums">
            {order.paid_at ? formatDateTime(order.paid_at) : "—"}
          </dd>
        </div>
      </dl>

      <div className="mt-4 border-t border-line pt-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
            Payment history
          </h3>
          <span className="text-[11px] font-medium tabular-nums text-muted">
            {money(paid)} confirmed
          </span>
        </div>

        {events.length === 0 ? (
          <p className="mt-2 text-[12px] text-muted">No confirmed payments yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line rounded-[8px] border border-line">
            {events.map((event, index) => (
              <li
                key={`${event.at}-${index}`}
                className="flex items-start justify-between gap-3 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-[12px] font-medium text-ink">
                    {paymentEventLabel(event.kind)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {formatDateTime(event.at)}
                    {event.note ? ` · ${event.note}` : ""}
                  </p>
                </div>
                <span className="shrink-0 text-[12px] font-semibold tabular-nums">
                  {money(event.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
        {(state === "unpaid" || state === "pending") && (
          <>
            {state === "pending" && (
              <PaymentButton
                orderId={order.id}
                returnTo={backTo}
                target="claimed"
                label="Confirm claimed payment"
                variant="solid"
              />
            )}
            <PaymentButton
              orderId={order.id}
              returnTo={backTo}
              target="booking"
              label="Mark booking paid"
              variant="soft"
            />
            <PaymentButton
              orderId={order.id}
              returnTo={backTo}
              target="full"
              label="Mark full paid"
              variant={state === "pending" ? "soft" : "solid"}
            />
          </>
        )}

        {state === "booking_paid" && (
          <>
            <PaymentButton
              orderId={order.id}
              returnTo={backTo}
              target="full"
              label="Mark remaining paid"
              variant="solid"
              amount={due}
            />
            <PaymentButton
              orderId={order.id}
              returnTo={backTo}
              target="unpaid"
              label="Mark unpaid"
              variant="secondary"
            />
          </>
        )}

        {state === "full_paid" && (
          <PaymentButton
            orderId={order.id}
            returnTo={backTo}
            target="unpaid"
            label="Mark unpaid"
            variant="secondary"
          />
        )}
      </div>
    </section>
  );
}
