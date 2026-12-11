"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  submitOrderPayment,
  type OrderPaymentState,
} from "@/app/(shop)/order/[token]/actions";
import { money } from "@/lib/utils";

const initial: OrderPaymentState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary w-full" disabled={pending}>
      {pending ? "Submitting…" : "I have paid"}
    </button>
  );
}

export function OrderPaymentPanel({
  token,
  total,
  bookingAmount,
  bkashDisplay,
  nagadDisplay,
  nagadEnabled,
  paymentStatus,
  initialOpen,
}: {
  token: string;
  total: number;
  bookingAmount: number;
  bkashDisplay: string;
  nagadDisplay: string;
  nagadEnabled: boolean;
  paymentStatus: "due" | "pending" | "paid";
  initialOpen: boolean;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [state, formAction] = useActionState(submitOrderPayment, initial);
  const canBook = bookingAmount > 0 && bookingAmount < total;
  const [kind, setKind] = useState<"booking" | "full">(canBook ? "booking" : "full");
  const [method, setMethod] = useState<"bkash" | "nagad">("bkash");
  const [copied, setCopied] = useState(false);

  const methods = [
    { value: "bkash" as const, label: "bKash", number: bkashDisplay },
    ...(nagadEnabled && nagadDisplay
      ? [{ value: "nagad" as const, label: "Nagad", number: nagadDisplay }]
      : []),
  ];

  const receiver = method === "nagad" ? nagadDisplay : bkashDisplay;
  const receiverLabel = method === "nagad" ? "Nagad" : "bKash";
  const paying = kind === "booking" ? bookingAmount : total;

  async function copyReceiver() {
    try {
      await navigator.clipboard.writeText(receiver);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* Clipboard unavailable — the number stays visible to copy by hand. */
    }
  }

  if (state.ok) {
    return (
      <div className="card px-5 py-4" role="status" aria-live="polite">
        <p className="text-[13px] font-semibold text-success">
          Payment submitted — we&apos;ll verify it shortly.
        </p>
        <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
          Keep your transaction ID handy in case we need to check it.
        </p>
      </div>
    );
  }

  if (paymentStatus === "pending") {
    return (
      <div className="card px-5 py-4">
        <p className="text-[13px] font-semibold text-warning">
          Payment pending verification
        </p>
        <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
          We have your payment details and will confirm them shortly. You can pay the
          rest on delivery.
        </p>
      </div>
    );
  }

  if (paymentStatus === "paid") return null;

  if (!open) {
    return (
      <div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="btn btn-primary btn-lg pay-cta-blink w-full"
        >
          2. Pay booking money
        </button>
        <p className="mt-2 text-center text-[11px] leading-relaxed text-muted">
          Pay booking money by bKash or Nagad, or pay the full amount now.
        </p>
      </div>
    );
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <h2 className="text-[13px] font-semibold text-ink">2. Pay booking money</h2>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-[11px] font-medium text-muted transition-colors hover:text-ink"
        >
          Pay later / continue
        </button>
      </div>

      <form action={formAction} className="space-y-4 px-5 py-4">
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="method" value={method} />
        <input type="hidden" name="kind" value={kind} />

        {state.error && (
          <div
            role="alert"
            className="rounded-[6px] border border-danger/30 bg-danger-soft px-3 py-2 text-[12px] text-danger"
          >
            {state.error}
          </div>
        )}

        <fieldset>
          <legend className="label">Amount</legend>
          <div className="mt-1 grid gap-2">
            {canBook && (
              <label
                className={`flex cursor-pointer items-start gap-2 rounded-[8px] border px-3 py-2.5 transition ${
                  kind === "booking"
                    ? "border-brand bg-brand-soft"
                    : "border-line-strong bg-surface hover:border-brand"
                }`}
              >
                <input
                  type="radio"
                  name="amount_choice"
                  checked={kind === "booking"}
                  onChange={() => setKind("booking")}
                  className="sr-only"
                />
                <span className="min-w-0">
                  <span
                    className={`block text-[12px] font-medium ${
                      kind === "booking" ? "text-brand-ink" : "text-ink"
                    }`}
                  >
                    Pay booking money {money(bookingAmount)}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-muted">
                    {money(Math.max(0, total - bookingAmount))} rest on delivery
                  </span>
                </span>
              </label>
            )}

            <label
              className={`flex cursor-pointer items-start gap-2 rounded-[8px] border px-3 py-2.5 transition ${
                kind === "full"
                  ? "border-brand bg-brand-soft"
                  : "border-line-strong bg-surface hover:border-brand"
              }`}
            >
              <input
                type="radio"
                name="amount_choice"
                checked={kind === "full"}
                onChange={() => setKind("full")}
                className="sr-only"
              />
              <span className="min-w-0">
                <span
                  className={`block text-[12px] font-medium ${
                    kind === "full" ? "text-brand-ink" : "text-ink"
                  }`}
                >
                  Pay full amount {money(total)}
                </span>
                <span className="mt-0.5 block text-[11px] text-muted">
                  Nothing to pay on delivery
                </span>
              </span>
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend className="label">Method</legend>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {methods.map((option) => {
              const active = method === option.value;
              return (
                <label
                  key={option.value}
                  className={`cursor-pointer rounded-[8px] border px-3 py-2.5 transition ${
                    active
                      ? "border-brand bg-brand-soft"
                      : "border-line-strong bg-surface hover:border-brand"
                  }`}
                >
                  <input
                    type="radio"
                    name="method_choice"
                    value={option.value}
                    checked={active}
                    onChange={() => {
                      setMethod(option.value);
                      setCopied(false);
                    }}
                    className="sr-only"
                  />
                  <span
                    className={`block text-[12px] font-semibold ${
                      active ? "text-brand-ink" : "text-ink"
                    }`}
                  >
                    {option.label}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-muted">
                    {option.number}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="rounded-[10px] border border-line bg-raised px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
            {receiverLabel} receiver
          </p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[13px] font-semibold text-ink">{receiver}</p>
            <button
              type="button"
              onClick={copyReceiver}
              className="btn btn-secondary btn-sm"
            >
              <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            Send {money(paying)} first, then enter the TrxID and the number you paid
            from.
          </p>
        </div>

        <div>
          <label htmlFor="payment-ref" className="label">
            Transaction ID (TrxID)
          </label>
          <input
            id="payment-ref"
            name="ref"
            className="input"
            placeholder="e.g. 9F7K2M4P1Q"
            minLength={6}
            maxLength={40}
            autoComplete="off"
            spellCheck={false}
            required
            aria-invalid={state.fields?.ref ? "true" : undefined}
            aria-describedby={state.fields?.ref ? "payment-ref-error" : undefined}
          />
          {state.fields?.ref && (
            <p id="payment-ref-error" className="mt-1 text-[11px] text-danger">
              {state.fields.ref}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="payment-sender" className="label">
            Your {receiverLabel} number
          </label>
          <input
            id="payment-sender"
            name="sender"
            type="tel"
            className="input"
            placeholder="01XXXXXXXXX"
            autoComplete="tel"
            required
            aria-invalid={state.fields?.sender ? "true" : undefined}
            aria-describedby={state.fields?.sender ? "payment-sender-error" : undefined}
          />
          {state.fields?.sender && (
            <p id="payment-sender-error" className="mt-1 text-[11px] text-danger">
              {state.fields.sender}
            </p>
          )}
        </div>

        <div className="pt-1">
          <SubmitButton />
          <p className="mt-2 text-center text-[11px] leading-relaxed text-muted">
            We will verify your TrxID before confirming the order.
          </p>
        </div>
      </form>
    </div>
  );
}
