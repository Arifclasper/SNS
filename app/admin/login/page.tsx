import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { LoginForm } from "@/components/admin/LoginForm";
import { getSettings } from "@/lib/queries";
import { STORE_NAME, STORE_SHORT_NAME } from "@/lib/config";

export const dynamic = "force-dynamic";

export const metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ changed?: string; reset?: string }>;
}) {
  if (await isAuthed()) redirect("/admin");

  const sp = await searchParams;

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
      <LoginForm
        storeName={storeName}
        storeShortName={storeShortName}
        changed={sp.changed === "1"}
        reset={sp.reset === "1"}
      />
    </div>
  );
}
