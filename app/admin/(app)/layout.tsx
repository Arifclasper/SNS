import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { AdminShell } from "@/components/admin/AdminShell";
import { getSettings } from "@/lib/queries";
import { unreadMessageCount } from "@/lib/messages";
import { parseAdminThemeCustom, parseAdminThemeGif } from "@/lib/admin-theme";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!(await isAuthed())) redirect("/admin/login");

  const [settings, unreadMessages] = await Promise.all([
    getSettings(),
    unreadMessageCount().catch(() => 0),
  ]);

  return (
    <AdminShell
      adminName={settings.admin_name?.trim() || "Owner"}
      adminAvatar={settings.admin_avatar ?? ""}
      storeLogo={settings.store_logo?.trim() ?? ""}
      storeName={settings.store_name?.trim() ?? ""}
      unreadMessages={unreadMessages}
      adminThemeId={settings.admin_theme?.trim() || "rose"}
      adminGif={parseAdminThemeGif(settings)}
      adminThemeCustom={parseAdminThemeCustom(settings)}
    >
      {children}
    </AdminShell>
  );
}
