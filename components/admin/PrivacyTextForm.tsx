"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { savePrivacyText } from "@/app/admin/store-extra-actions";
import type { AdminState } from "@/app/admin/actions";
import { PRIVACY_TEXT_MAX } from "@/lib/privacy";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Save privacy text"}
    </button>
  );
}

export function PrivacyTextForm({ value }: { value: string }) {
  const [state, formAction] = useActionState<AdminState, FormData>(
    savePrivacyText,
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
        <label htmlFor="privacy_text" className="label">
          Privacy page text
        </label>
        <textarea
          id="privacy_text"
          name="privacy_text"
          rows={12}
          maxLength={PRIVACY_TEXT_MAX}
          defaultValue={value}
          className="input"
        />
        <p className="mt-1 text-[11px] leading-relaxed text-muted">
          Shown at <code className="rounded bg-raised px-1">/privacy</code> and linked
          in the footer. Leave it blank to restore the default text.
        </p>
      </div>

      <Submit />
    </form>
  );
}
