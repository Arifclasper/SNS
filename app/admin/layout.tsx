import type { Metadata } from "next";
import { STORE_SHORT_NAME } from "@/lib/config";
import { getSettings } from "@/lib/queries";

export async function generateMetadata(): Promise<Metadata> {
  let storeName = STORE_SHORT_NAME;

  try {
    const settings = await getSettings();
    storeName = settings.store_name?.trim() || STORE_SHORT_NAME;
  } catch {
    // Fall back to the configured name when settings cannot be read.
  }

  return {
    title: { default: "Owner console", template: `%s · ${storeName} Owner` },
    robots: { index: false, follow: false },
  };
}

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
