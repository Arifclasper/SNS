"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type CSSProperties } from "react";
import { logoutAction } from "@/app/admin/actions";
import { AdminImage } from "@/components/admin/AdminImage";
import { STORE_NAME, STORE_SHORT_NAME } from "@/lib/config";
import {
  adminThemeLook,
  getAdminTheme,
  type AdminThemeGif,
} from "@/lib/admin-theme";
import type { ThemeCustom } from "@/lib/storefront-theme";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: "grid", exact: true },
  { href: "/admin/analytics", label: "Visitors", icon: "chart" },
  { href: "/admin/homepage", label: "Homepage", icon: "image" },
  { href: "/admin/promotions", label: "Promotions", icon: "flame" },
  { href: "/admin/ads", label: "Meta ads", icon: "megaphone" },
  { href: "/admin/appearance", label: "Appearance", icon: "palette" },
  { href: "/admin/categories", label: "Categories", icon: "tree" },
  { href: "/admin/products", label: "Products", icon: "box" },
  { href: "/admin/stock", label: "Stock", icon: "stack" },
  { href: "/admin/orders", label: "Orders", icon: "bag" },
  { href: "/admin/messages", label: "Messages", icon: "message" },
  { href: "/admin/receipts", label: "Receipts", icon: "receipt" },
  { href: "/admin/accounts", label: "Accounts", icon: "money" },
  { href: "/admin/reviews", label: "Reviews", icon: "star" },
  { href: "/admin/notebook", label: "Pookie notebook", icon: "notebook" },
  { href: "/admin/settings", label: "Settings", icon: "gear" },
];

function Icon({ name }: { name: string }) {
  const common = {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  switch (name) {
    case "grid":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "image":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <circle cx="8.5" cy="9.5" r="1.5" />
          <path d="m21 15-5-5L5 21" />
        </svg>
      );
    case "tree":
      return (
        <svg {...common}>
          <path d="M4 6h6M4 12h6M4 18h6" />
          <path d="M14 6h6M14 12h6M14 18h6" />
          <path d="M10 6v12" />
        </svg>
      );
    case "box":
      return (
        <svg {...common}>
          <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
          <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
        </svg>
      );
    case "stack":
      return (
        <svg {...common}>
          <path d="m12 3 9 5-9 5-9-5 9-5Z" />
          <path d="m3 13 9 5 9-5" />
        </svg>
      );
    case "bag":
      return (
        <svg {...common}>
          <path d="M4 7h16l-1.4 12a2 2 0 0 1-2 1.8H7.4a2 2 0 0 1-2-1.8L4 7Z" />
          <path d="M9 7a3 3 0 0 1 6 0" />
        </svg>
      );
    case "money":
      return (
        <svg {...common}>
          <rect x="2.5" y="6" width="19" height="12" rx="2" />
          <circle cx="12" cy="12" r="2.5" />
          <path d="M6 12h.01M18 12h.01" />
        </svg>
      );
    case "receipt":
      return (
        <svg {...common}>
          <path d="M6 3h12a1 1 0 0 1 1 1v17l-3-2-4 2-4-2-3 2V4a1 1 0 0 1 1-1Z" />
          <path d="M9 8h6M9 12h6M9 16h4" />
        </svg>
      );
    case "star":
      return (
        <svg {...common}>
          <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" />
        </svg>
      );
    case "chart":
      return (
        <svg {...common}>
          <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
        </svg>
      );
    case "palette":
      return (
        <svg {...common}>
          <path d="M12 3a9 9 0 1 0 0 18h1.5a1.8 1.8 0 0 0 0-3.6H12a1.5 1.5 0 0 1 0-3h3.5A4.5 4.5 0 0 0 20 9.9 7.5 7.5 0 0 0 12 3Z" />
          <circle cx="7.5" cy="11" r="1" />
          <circle cx="9.5" cy="7" r="1" />
          <circle cx="14" cy="6.5" r="1" />
          <circle cx="17.5" cy="9" r="1" />
        </svg>
      );
    case "flame":
      return (
        <svg {...common}>
          <path d="M12 22c4 0 7-2.7 7-6.7 0-2.8-1.7-5.1-3.8-7.3-.6 1.5-1.6 2.5-2.7 2.5-.8-2-2.2-3.7-4-4.5.2 3-1.5 4.6-2.7 6.2A8.4 8.4 0 0 0 5 15.3C5 19.3 8 22 12 22Z" />
        </svg>
      );
    case "megaphone":
      return (
        <svg {...common}>
          <path d="m3 11 18-5v12L3 14v-3Z" />
          <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
        </svg>
      );
    case "notebook":
      return (
        <svg {...common}>
          <path d="M5 3.5h11a2 2 0 0 1 2 2V21l-3.2-2-3.3 2-3.3-2L5 21V5.5a2 2 0 0 1 2-2Z" />
          <path d="M9 8h6M9 12h5" />
        </svg>
      );
    case "message":
      return (
        <svg {...common}>
          <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.4 9.4 0 0 1-3.2-.6L3 21l1.7-5.1A8.4 8.4 0 0 1 12 3.1a8.4 8.4 0 0 1 9 8.4Z" />
          <path d="M8.5 11h7M8.5 14h4.5" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2 2 2 0 1 1-4 0 1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15a2 2 0 1 1 0-4 1.7 1.7 0 0 0 1.4-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 4a2 2 0 1 1 4 0 1.7 1.7 0 0 0 2.9 1.4l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 20.6 11a2 2 0 1 1 0 4Z" />
        </svg>
      );
  }
}

export function AdminShell({
  children,
  adminName,
  adminAvatar,
  storeLogo,
  storeName,
  unreadMessages = 0,
  adminThemeId = "rose",
  adminGif = null,
  adminThemeCustom,
}: {
  children: React.ReactNode;
  adminName?: string;
  adminAvatar?: string;
  storeLogo?: string;
  storeName?: string;
  unreadMessages?: number;
  adminThemeId?: string;
  adminGif?: AdminThemeGif | null;
  adminThemeCustom?: ThemeCustom;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const ownerName = adminName?.trim() || STORE_SHORT_NAME;
  const ownerInitial = ownerName.slice(0, 1).toUpperCase();
  const logo = storeLogo?.trim() || "";
  const topbarStoreName = storeName?.trim() || STORE_NAME;
  const shortStoreName = topbarStoreName.split(/\s+/)[0] || STORE_SHORT_NAME;
  const theme = getAdminTheme(adminThemeId);
  const look = adminThemeLook(adminThemeId, adminGif, adminThemeCustom);
  const sidebarInvert = look.sidebarInvert;
  const topbarInvert = look.topbarInvert;

  const isActive = (item: (typeof NAV)[number]) =>
    item.exact ? pathname === item.href : pathname.startsWith(item.href);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-[72px] items-center gap-2 border-b border-line/80 px-5">
        <Link href="/admin" className="flex items-center gap-2.5">
          <AdminImage
            src={logo}
            alt={topbarStoreName}
            className="admin-monogram shrink-0 object-cover"
            fallback={
              <span className="admin-monogram">{STORE_SHORT_NAME.slice(0, 1)}</span>
            }
          />
          <span className="flex flex-col leading-none">
            <span className="font-script text-[32px] leading-[0.8] text-brand">
              {shortStoreName}
            </span>
            <span className="font-brand-serif -mt-0.5 text-[18px] font-medium italic leading-tight text-muted">
              collection
            </span>
          </span>
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto p-3">
        <p className="admin-nav-label px-2.5 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
          Manage
        </p>
        <ul className="space-y-1">
          {NAV.map((item) => {
            const active = isActive(item);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={`admin-nav-link flex items-center gap-3 rounded-[10px] px-2.5 py-2 text-[13px] font-medium transition-all ${
                    active
                      ? "admin-nav-active bg-brand-soft text-brand-ink shadow-[0_10px_24px_-20px_rgba(194,47,104,0.65)]"
                      : sidebarInvert
                        ? "text-white/75 hover:bg-white/10 hover:text-white"
                        : "text-ink-soft hover:bg-white/70 hover:text-ink"
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                      active
                        ? sidebarInvert
                          ? "bg-white/15 text-brand-ink"
                          : "bg-white text-brand shadow-sm ring-1 ring-line"
                        : sidebarInvert
                          ? "bg-white/10 text-white/65"
                          : "bg-white/60 text-muted"
                    }`}
                  >
                    <Icon name={item.icon} />
                  </span>
                  {item.label}
                  {item.href === "/admin/messages" && unreadMessages > 0 && (
                    <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-[10px] font-semibold text-on-brand">
                      {unreadMessages > 99 ? "99+" : unreadMessages}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-line p-3">
        <div className="mb-2 flex items-center gap-2.5 rounded-[10px] px-2.5 py-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-strong text-[12px] font-semibold text-on-strong ring-1 ring-line">
            <AdminImage
              src={adminAvatar}
              fallbackSrc={logo}
              alt={ownerName}
              className="h-full w-full object-cover"
              fallback={ownerInitial}
            />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[12px] font-semibold text-ink">
              {ownerName}
            </span>
            <span className="block text-[10px] uppercase tracking-[0.14em] text-muted">
              Owner
            </span>
          </span>
        </div>
        <Link
          href="/"
          target="_blank"
          className="flex items-center gap-2 rounded-[6px] px-2.5 py-2 text-[12px] text-muted transition-colors hover:bg-raised hover:text-ink"
        >
          View storefront ↗
        </Link>
        <Link
          href="/admin/change-password"
          className="flex items-center gap-2 rounded-[6px] px-2.5 py-2 text-[12px] text-muted transition-colors hover:bg-raised hover:text-ink"
        >
          Change password
        </Link>
        <form action={logoutAction}>
          <button
            type="submit"
            className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-2 text-left text-[12px] text-muted transition-colors hover:bg-raised hover:text-danger"
          >
            Sign out
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div
      className={`admin-app min-h-screen bg-raised admin-theme-${theme.id}`}
      style={look.style as CSSProperties}
    >
      <aside
        className={`admin-sidebar fixed inset-y-0 left-0 z-30 hidden w-[236px] border-r border-line bg-surface lg:block ${
          sidebarInvert ? "admin-sidebar-invert" : ""
        }`}
      >
        {sidebar}
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
          <aside
            className={`admin-sidebar absolute inset-y-0 left-0 w-[260px] bg-surface shadow-xl ${
              sidebarInvert ? "admin-sidebar-invert" : ""
            }`}
          >
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-[236px]">
        <header
          className={`admin-topbar sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line px-4 backdrop-blur lg:px-8 ${
            topbarInvert ? "admin-topbar-invert" : ""
          }`}
        >
          <div className="flex min-w-0 items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] text-ink ${
                topbarInvert ? "hover:bg-white/10" : "hover:bg-raised"
              }`}
              aria-label="Open menu"
            >
              <span className="flex w-4 flex-col gap-1">
                <span className="h-[1.5px] w-full bg-current" />
                <span className="h-[1.5px] w-full bg-current" />
                <span className="h-[1.5px] w-full bg-current" />
              </span>
            </button>
            <Link
              href="/admin"
              aria-label={topbarStoreName}
              className="flex min-w-0 items-center gap-2"
            >
              <AdminImage
                src={logo}
                alt={topbarStoreName}
                className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-line"
                fallback={
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-strong text-[13px] font-semibold text-on-strong">
                    {shortStoreName.slice(0, 1)}
                  </span>
                }
              />
              <span className="flex min-w-0 flex-col leading-none">
                <span className="font-script text-[22px] leading-[0.8] text-brand">
                  {shortStoreName}
                </span>
                <span className="font-brand-serif -mt-0.5 truncate text-[12px] font-medium italic leading-tight text-muted">
                  collection
                </span>
              </span>
            </Link>
          </div>

          <p className="hidden text-[12px] text-muted lg:block">
            {topbarStoreName} · owner console
          </p>

          <div className="flex shrink-0 items-center gap-3">
            <Link
              href="/"
              target="_blank"
              className="hidden text-[12px] text-muted hover:text-ink sm:inline"
            >
              View store ↗
            </Link>
            <span className="flex items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-strong text-[11px] font-semibold text-on-strong ring-1 ring-line">
                <AdminImage
                  src={adminAvatar}
                  fallbackSrc={logo}
                  alt={ownerName}
                  className="h-full w-full object-cover"
                  fallback={ownerInitial}
                />
              </span>
              <span className="hidden text-[12px] font-medium text-ink sm:inline">
                {ownerName}
              </span>
            </span>
          </div>
        </header>

        <main className="px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
