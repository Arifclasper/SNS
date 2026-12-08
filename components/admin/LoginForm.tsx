"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction, type AdminState } from "@/app/admin/actions";
import { STORE_NAME, STORE_SHORT_NAME } from "@/lib/config";

export function LoginForm({
  storeName = STORE_NAME,
  storeShortName = STORE_SHORT_NAME,
  changed = false,
}: {
  storeName?: string;
  storeShortName?: string;
  changed?: boolean;
}) {
  const [state, formAction] = useActionState<AdminState, FormData>(loginAction, {});

  return (
    <div className="w-full max-w-[380px]">
      <div className="flex flex-col items-center leading-none">
        <span className="sr-only">{storeName}</span>
        <span className="admin-monogram h-12 w-12 text-[22px]">
          {storeShortName.slice(0, 1)}
        </span>
        <span className="mt-3 font-script text-4xl leading-[0.8] text-brand">{storeShortName}</span>
        <span className="font-brand-serif -mt-1 text-[17px] font-medium italic leading-tight text-muted">
          collection
        </span>
      </div>

      <div className="admin-login-card mt-8 rounded-[20px] p-7">
        <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-brand/80">
          Owner console
        </p>
        <h1 className="mt-1 font-display text-[24px] font-semibold tracking-tight text-ink">
          Owner sign in
        </h1>
        <p className="mt-1 text-[12px] text-muted">
          Manage categories, products and stock.
        </p>

        {changed && (
          <div className="mt-5 rounded-[6px] border border-success/25 bg-success-soft px-3 py-2 text-[12px] text-success">
            Password changed. Sign in with your new password.
          </div>
        )}

        <form action={formAction} className="mt-6 space-y-4">
          {state.error && (
            <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-3 py-2 text-[12px] text-danger">
              {state.error}
            </div>
          )}

          <div>
            <label htmlFor="password" className="label">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              autoFocus
              className="input"
              placeholder="••••••••"
              required
            />
          </div>

          <button type="submit" className="btn btn-primary w-full">
            Sign in
          </button>
        </form>

        <p className="mt-5 text-center text-[11px] leading-relaxed text-muted">
          Set <code className="rounded bg-raised px-1 py-0.5">ADMIN_PASSWORD</code> in
          <code className="ml-1 rounded bg-raised px-1 py-0.5">.env.local</code>
        </p>
      </div>

      <p className="mt-6 text-center text-[12px] text-muted">
        <Link href="/" className="hover:text-ink">
          ← Back to the storefront
        </Link>
      </p>
    </div>
  );
}
