import Link from "next/link";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { ForgotPasswordForm } from "@/components/admin/ForgotPasswordForm";
import { getSettings } from "@/lib/queries";
import { STORE_NAME, STORE_SHORT_NAME } from "@/lib/config";

export const dynamic = "force-dynamic";

export const metadata = { title: "Forgot password" };

export default async function ForgotPasswordPage() {
  if (await isAuthed()) redirect("/admin");

  let storeName = STORE_NAME;
  let storeShortName = STORE_SHORT_NAME;

  try {
    const settings = await getSettings();
    storeName = settings.store_name?.trim() || STORE_NAME;
    storeShortName = storeName.split(/\s+/)[0]?.trim() || STORE_SHORT_NAME;
  } catch {
    // Keep the configured defaults when settings cannot be read.
  }

  return (
    <div className="admin-login flex min-h-screen items-center justify-center px-5 py-16">
      <div className="w-full max-w-[380px]">
        <div className="flex items-center justify-center gap-3 leading-none">
          <span className="sr-only">{storeName}</span>
          <span className="admin-monogram h-12 w-12 shrink-0 text-[22px]">
            {storeShortName.slice(0, 1)}
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-script text-4xl leading-[0.8] text-brand">
              {storeShortName}
            </span>
            <span className="font-brand-serif -mt-0.5 text-[19px] font-medium italic leading-tight text-muted">
              collection
            </span>
          </span>
        </div>

        <div className="admin-login-card mt-8 rounded-[20px] p-7">
          <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-brand/80">
            Owner console
          </p>
          <h1 className="mt-1 font-display text-[24px] font-semibold tracking-tight text-ink">
            Forgot password
          </h1>
          <p className="mt-1 text-[12px] text-muted">
            Enter the reset code for this store. You can then choose a new
            password.
          </p>

          <div className="mt-6">
            <ForgotPasswordForm step="code" />
          </div>

          <p className="mt-5 text-center text-[12px] text-muted">
            <Link href="/admin/login" className="hover:text-ink">
              ← Back to sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
