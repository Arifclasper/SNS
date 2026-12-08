"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  completePasswordChange,
  startPasswordChange,
  type PasswordState,
} from "@/app/admin/password-actions";

function Submit({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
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

function SecretCodeStep() {
  const [state, formAction] = useActionState<PasswordState, FormData>(
    startPasswordChange,
    {},
  );

  return (
    <form action={formAction} className="space-y-4">
      <FormError error={state.error} />

      <div>
        <label htmlFor="code" className="label">
          Secret code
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
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <Submit label="Continue" pendingLabel="Checking…" />
        <Link
          href="/admin"
          className="text-[12px] text-muted transition-colors hover:text-ink"
          aria-label="Cancel password change"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}

function NewPasswordStep() {
  const [state, formAction] = useActionState<PasswordState, FormData>(
    completePasswordChange,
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
          required
        />
      </div>

      <p className="text-[11px] leading-relaxed text-muted">
        Use 6–100 characters. You will be signed out after saving, so sign back in
        with the new password.
      </p>

      <div className="flex flex-wrap items-center gap-4">
        <Submit label="Change password" pendingLabel="Saving…" />
        <Link
          href="/admin"
          className="text-[12px] text-muted transition-colors hover:text-ink"
          aria-label="Cancel password change"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}

export function ChangePasswordForm({ step }: { step: "code" | "new" }) {
  return step === "new" ? <NewPasswordStep /> : <SecretCodeStep />;
}
