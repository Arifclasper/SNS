"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { saveCartSuggestionCount, type AdminState } from "@/app/admin/actions";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Save cart suggestions"}
    </button>
  );
}

export function CartSettingsForm({ value }: { value: number }) {
  const [state, formAction] = useActionState<AdminState, FormData>(
    saveCartSuggestionCount,
    {},
  );

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {state.error}
        </div>
      )}

      <div>
        <label htmlFor="cart_suggestions_count" className="label">
          Products to show
        </label>
        <select
          id="cart_suggestions_count"
          name="cart_suggestions_count"
          defaultValue={String(value)}
          className="input"
        >
          {[1, 2, 3, 4].map((count) => (
            <option key={count} value={count}>
              {count} {count === 1 ? "product" : "products"}
            </option>
          ))}
        </select>
        <p className="mt-1 text-[11px] text-muted">
          How many products appear in the cart&apos;s Add more for you strip. One
          or two keeps the cart compact.
        </p>
      </div>

      <Submit />
    </form>
  );
}
