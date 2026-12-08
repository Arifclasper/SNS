import { cookies } from "next/headers";
import { ChangePasswordForm } from "@/components/admin/ChangePasswordForm";
import { PageHeader } from "@/components/admin/PageHeader";
import { ADMIN_PASSWORD_RESET_COOKIE } from "@/lib/auth";

export const metadata = { title: "Change password" };

export default async function ChangePasswordPage() {
  const store = await cookies();
  const step =
    store.get(ADMIN_PASSWORD_RESET_COOKIE)?.value === "1" ? "new" : "code";

  return (
    <>
      <PageHeader
        title="Change password"
        description={
          step === "new"
            ? "Choose a new password. You will be signed out after saving."
            : "Enter the secret code to continue."
        }
      />

      <section className="card max-w-[460px] p-5">
        <ChangePasswordForm step={step} />
      </section>
    </>
  );
}
