"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { trackOrder, type TrackState } from "@/app/(shop)/track/actions";
import { OrderStatusTimeline } from "@/components/OrderStatusTimeline";
import {
  formatDateTime,
  money,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_STYLE,
} from "@/lib/utils";

const initial: TrackState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Checking…" : "Track order"}
    </button>
  );
}

export function TrackForm() {
  const [state, formAction] = useActionState(trackOrder, initial);
  const order = state.order;

  return (
    <div>
      <form action={formAction} className="card p-5 sm:p-6">
        {state.error && (
          <div
            role="alert"
            className="mb-5 rounded-[6px] border border-danger/30 bg-danger-soft px-4 py-3 text-[13px] text-danger"
          >
            {state.error}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="track-code" className="label">
              Order number
            </label>
            <input
              id="track-code"
              name="code"
              defaultValue={state.fields?.code ?? ""}
              className="input"
              placeholder="SNS-261105-0001"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              required
            />
          </div>

          <div>
            <label htmlFor="track-phone" className="label">
              Phone number
            </label>
            <input
              id="track-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              defaultValue={state.fields?.phone ?? ""}
              className="input"
              placeholder="01XXXXXXXXX"
              autoComplete="tel"
              required
            />
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] leading-relaxed text-muted">
            Use the order number from your confirmation page and the phone number you
            ordered with.
          </p>
          <SubmitButton />
        </div>
      </form>

      {order && (
        <div className="mt-6 space-y-5" aria-live="polite">
          <OrderStatusTimeline status={order.status} />

          <div className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Order
                </p>
                <h2 className="mt-1 font-display text-[26px] font-semibold leading-tight text-ink">
                  {order.code}
                </h2>
              </div>
              <span
                className={`pill ${
                  ORDER_STATUS_STYLE[order.status] ?? "bg-raised text-muted"
                }`}
              >
                {ORDER_STATUS_LABEL[order.status] ?? order.status}
              </span>
            </div>

            <dl className="mt-5 grid gap-4 border-t border-line pt-4 text-[13px] sm:grid-cols-3">
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  Total
                </dt>
                <dd className="mt-1 font-display text-lg font-semibold tabular-nums text-ink">
                  {money(order.total)}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  Courier
                </dt>
                <dd className="mt-1 text-ink">
                  {order.courier || "Not assigned yet"}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  Tracking number
                </dt>
                <dd className="mt-1 break-all font-mono text-[12px] text-ink">
                  {order.tracking_id || "Not available yet"}
                </dd>
              </div>
            </dl>

            <p className="mt-4 text-[11px] leading-relaxed text-muted">
              Placed {formatDateTime(order.created_at)} · Updated{" "}
              {formatDateTime(order.updated_at)}
            </p>

            {order.public_token && (
              <div className="mt-5">
                <Link
                  href={`/order/${encodeURIComponent(order.public_token)}`}
                  className="btn btn-secondary btn-sm"
                >
                  View full order
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
