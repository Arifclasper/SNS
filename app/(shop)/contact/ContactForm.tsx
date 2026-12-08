"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { submitMessage, type ContactState } from "./actions";

const initial: ContactState = {};

type Fields = {
  name: string;
  phone: string;
  message: string;
  order_code: string;
};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={pending}>
      {pending ? "Sending…" : "Send message"}
    </button>
  );
}

export function ContactForm({
  defaultOrder = "",
  initialSent = false,
}: {
  defaultOrder?: string;
  initialSent?: boolean;
}) {
  const [state, formAction] = useActionState(submitMessage, initial);
  const [initialSuccess, setInitialSuccess] = useState(initialSent);
  const [dismissedState, setDismissedState] = useState<ContactState | null>(null);
  const [fields, setFields] = useState<Fields>({
    name: "",
    phone: "",
    message: "",
    order_code: defaultOrder,
  });

  // A successful action replaces the state object, so remembering the exact
  // object that was dismissed is enough to show "Send another message" again
  // without a flash of stale success content.
  const showSuccess =
    initialSuccess || (Boolean(state.ok) && state !== dismissedState);

  useEffect(() => {
    if (!state.ok) return;
    // Clear the fields before the customer sends another message. The success
    // card is already on screen, so this reset is never visible.
    setFields({
      name: "",
      phone: "",
      message: "",
      order_code: defaultOrder,
    });
  }, [state, defaultOrder]);

  const startAnother = () => {
    setInitialSuccess(false);
    setDismissedState(state);
  };

  if (showSuccess) {
    return (
      <div className="card p-6 text-center sm:p-8" role="status" aria-live="polite">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success-soft text-success">
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m5 12 5 5L20 7" />
          </svg>
        </span>
        <h2 className="mt-5 font-display text-[26px] font-semibold text-ink">
          Message sent
        </h2>
        <p className="mx-auto mt-2 max-w-[40ch] text-[13px] leading-relaxed text-muted">
          Thank you — we have your message. We will reply on WhatsApp or call you back during
          shop hours.
        </p>
        <div className="mt-6 flex flex-col items-center justify-center gap-2 sm:flex-row">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={startAnother}
          >
            Send another message
          </button>
          <Link href="/products" className="btn btn-primary btn-sm">
            Continue shopping
          </Link>
        </div>
      </div>
    );
  }

  return (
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
          <label htmlFor="contact-name" className="label">
            Your name
          </label>
          <input
            id="contact-name"
            name="name"
            className="input"
            placeholder="e.g. Nusrat Jahan"
            autoComplete="name"
            minLength={2}
            maxLength={60}
            value={fields.name}
            onChange={(event) => {
              const value = event.target.value;
              setFields((previous) => ({ ...previous, name: value }));
            }}
            required
          />
        </div>

        <div>
          <label htmlFor="contact-phone" className="label">
            Phone / WhatsApp
          </label>
          <input
            id="contact-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            className="input"
            placeholder="01XXXXXXXXX"
            autoComplete="tel"
            maxLength={20}
            value={fields.phone}
            onChange={(event) => {
              const value = event.target.value;
              setFields((previous) => ({ ...previous, phone: value }));
            }}
            required
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="contact-message" className="label">
            Message
          </label>
          <textarea
            id="contact-message"
            name="message"
            rows={5}
            className="input"
            placeholder="How can we help? Include the size, colour or order details you are asking about."
            minLength={5}
            maxLength={1000}
            value={fields.message}
            onChange={(event) => {
              const value = event.target.value;
              setFields((previous) => ({ ...previous, message: value }));
            }}
            required
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="contact-order" className="label">
            Order number <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="contact-order"
            name="order_code"
            className="input sm:max-w-[280px]"
            placeholder="SNS-261105-0001"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={40}
            value={fields.order_code}
            onChange={(event) => {
              const value = event.target.value;
              setFields((previous) => ({ ...previous, order_code: value }));
            }}
          />
        </div>
      </div>

      {/* Honeypot: hidden from people, tempting for bots. Checked in actions.ts. */}
      <div className="sr-only" aria-hidden="true">
        <label htmlFor="contact-website">Website</label>
        <input
          id="contact-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
        />
      </div>

      <div className="mt-5 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-[46ch] text-[11px] leading-relaxed text-muted">
          We use your phone number only to reply to this message. Please do not send passwords
          or payment details.
        </p>
        <SubmitButton />
      </div>
    </form>
  );
}
