"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  completeForgottenPassword,
  requestPasswordReset,
  type PasswordState,
} from "@/app/admin/password-actions";

function Submit({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary w-full" disabled={pending}>
      {pending ? pendingLabel : label}
    </button>
  );
}

function FormError({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-3 py-2 text-[12px] text-danger">
      {error}
    </div>
  );
}

function ResetCodeStep() {
  const [state, formAction] = useActionState<PasswordState, FormData>(
    requestPasswordReset,
    {},
  );

  return (
    <form action={formAction} className="space-y-4">
      <FormError error={state.error} />

      <div>
        <label htmlFor="code" className="label">
          Reset code
        </label>
        <input
          id="code"
          name="code"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          className="input"
          placeholder="••••"
          required
        />
        <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
          The store reset code is configured by the owner (ADMIN_RESET_CODE).
        </p>
      </div>

      <Submit label="Continue" pendingLabel="Checking…" />
    </form>
  );
}

function NewPasswordStep() {
  const [state, formAction] = useActionState<PasswordState, FormData>(
    completeForgottenPassword,
    {},
  );

  return (
    <form action={formAction} className="space-y-4">
      <FormError error={state.error} />

      <div>
        <label htmlFor="password" className="label">
          New password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={6}
          maxLength={100}
          autoFocus
          className="input"
          placeholder="••••••••"
          required
        />
      </div>

      <div>
        <label htmlFor="confirm" className="label">
          Confirm new password
        </label>
        <input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          minLength={6}
          maxLength={100}
          className="input"
          placeholder="••••••••"
          required
        />
      </div>

      <p className="text-[11px] leading-relaxed text-muted">
        Use 6–100 characters. You will be signed out after saving, so sign back
        in with the new password.
      </p>

      <Submit label="Set new password" pendingLabel="Saving…" />
    </form>
  );
}

export function ForgotPasswordForm({ step }: { step: "code" | "password" }) {
  return step === "password" ? <NewPasswordStep /> : <ResetCodeStep />;
}
