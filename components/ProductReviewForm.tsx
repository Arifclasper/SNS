"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  submitProductReview,
  type ReviewSubmitState,
} from "@/app/(shop)/product/[slug]/actions";

const initial: ReviewSubmitState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary w-full" disabled={pending}>
      {pending ? "Posting…" : "Post review"}
    </button>
  );
}

export function ProductReviewForm({ productId }: { productId: string }) {
  const [state, formAction] = useActionState(submitProductReview, initial);
  const [rating, setRating] = useState(5);
  const [name, setName] = useState("");
  const [text, setText] = useState("");

  if (state.ok) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="rounded-[10px] border border-success/25 bg-success-soft p-4"
      >
        <p className="text-[13px] font-semibold text-success">
          Thanks! Your review is awaiting approval.
        </p>
        <p className="mt-1 text-[12px] leading-relaxed text-muted">
          Only your name and review will be shown once it is posted.
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="product_id" value={productId} />
      <input type="hidden" name="rating" value={rating} />
      {/* Honeypot: hidden from people, tempting for bots. Checked in actions.ts. */}
      <input
        type="text"
        name="website"
        aria-hidden="true"
        tabIndex={-1}
        autoComplete="off"
        className="hidden"
      />

      {state.error && (
        <div
          role="alert"
          className="rounded-[6px] border border-danger/30 bg-danger-soft px-3 py-2 text-[12px] text-danger"
        >
          {state.error}
        </div>
      )}

      <div>
        <label htmlFor="product-review-name" className="label">
          Your name
        </label>
        <input
          id="product-review-name"
          name="name"
          className="input text-[13px]"
          placeholder="e.g. Nusrat J."
          autoComplete="name"
          minLength={2}
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={state.fields?.name ? "true" : undefined}
          aria-describedby={state.fields?.name ? "product-review-name-error" : undefined}
          required
        />
        {state.fields?.name && (
          <p id="product-review-name-error" className="mt-1 text-[11px] text-danger">
            {state.fields.name}
          </p>
        )}
      </div>

      <div>
        <span className="label">Rating</span>
        <div className="flex h-9 items-center gap-1">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              aria-label={`${star} star${star === 1 ? "" : "s"}`}
              className={`text-[22px] leading-none transition-transform hover:scale-110 ${
                star <= rating ? "text-warning" : "text-line-strong"
              }`}
            >
              ★
            </button>
          ))}
          <span className="ml-1 text-[11px] text-muted">{rating} / 5</span>
        </div>
      </div>

      <div>
        <label htmlFor="product-review-text" className="label">
          Your review
        </label>
        <textarea
          id="product-review-text"
          name="text"
          rows={4}
          className="input text-[13px]"
          placeholder="How did the fit, fabric and colour work out?"
          minLength={5}
          maxLength={700}
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-invalid={state.fields?.text ? "true" : undefined}
          aria-describedby={state.fields?.text ? "product-review-text-error" : undefined}
          required
        />
        {state.fields?.text && (
          <p id="product-review-text-error" className="mt-1 text-[11px] text-danger">
            {state.fields.text}
          </p>
        )}
      </div>

      <div className="space-y-2 pt-1">
        <SubmitButton />
        <p className="text-center text-[11px] leading-relaxed text-muted">
          Only your name and review will be shown. Reviews appear after moderation.
        </p>
      </div>
    </form>
  );
}
