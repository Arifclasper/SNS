"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { checkAdminPassword, isAuthed } from "@/lib/auth";
import { RevenueReset, Setting } from "@/lib/models";
import { ready } from "@/lib/mongoose";
import { getSettings } from "@/lib/queries";
import {
  REVENUE_RESET_SETTING,
  parseRevenueResetAt,
} from "@/lib/revenue-reset";

/**
 * Password-protected revenue reporting reset and restore.
 *
 * These actions only move the reporting baseline. Orders, payment events,
 * payment statuses, receipts, ledger entries, dues and stock moves are never
 * deleted or rewritten. The submitted password is checked and discarded — it
 * is never stored, logged or copied into the audit row.
 */

async function requireAdmin() {
  if (!(await isAuthed())) redirect("/admin/login");
}

/** Password failures (including a broken config) simply deny the action. */
async function passwordMatches(password: string): Promise<boolean> {
  if (!password) return false;
  try {
    return await checkAdminPassword(password);
  } catch {
    return false;
  }
}

/** Only the Accounts page may be used as a redirect target. */
function safeReturnTo(value: unknown): string {
  const raw = String(value ?? "").trim();
  if (raw === "/admin/accounts") return raw;
  if (raw.startsWith("/admin/accounts?")) {
    if (raw.includes("..") || raw.includes("\\") || raw.includes("//")) {
      return "/admin/accounts";
    }
    return raw;
  }
  return "/admin/accounts";
}

function withFlash(returnTo: string, key: string, value: string): string {
  const [path, rawQuery = ""] = returnTo.split("?");
  const params = new URLSearchParams(rawQuery);
  params.set(key, value);
  return `${path}?${params.toString()}`;
}

function ownerName(settings: Record<string, string>): string {
  return settings.admin_name?.trim() || "Owner";
}

function revalidateRevenueSurfaces() {
  revalidatePath("/admin/accounts");
  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/admin/orders");
}

/** Starts a new baseline now and writes one audit row for the reset. */
export async function resetRevenue(formData: FormData): Promise<void> {
  await requireAdmin();
  await ready();

  const returnTo = safeReturnTo(formData.get("return_to"));
  const password = String(formData.get("password") ?? "");
  if (!(await passwordMatches(password))) {
    redirect(withFlash(returnTo, "revenue", "wrong-password"));
  }

  const settings = await getSettings();
  const at = new Date().toISOString();
  const reason =
    String(formData.get("reason") ?? "")
      .trim()
      .slice(0, 200) || null;

  // Audit first, then activate the baseline, so every active reset has a row.
  await RevenueReset.create({
    at,
    by: ownerName(settings),
    reason,
    undone_at: null,
    undone_by: null,
  });
  await Setting.updateOne(
    { _id: REVENUE_RESET_SETTING },
    { $set: { value: at } },
    { upsert: true },
  );

  revalidateRevenueSurfaces();
  redirect(withFlash(returnTo, "revenue", "reset"));
}

/**
 * Removes the active baseline, marks the latest reset row undone and keeps the
 * audit history. All pre-reset figures become visible again.
 */
export async function restoreRevenue(formData: FormData): Promise<void> {
  await requireAdmin();
  await ready();

  const returnTo = safeReturnTo(formData.get("return_to"));
  const password = String(formData.get("password") ?? "");
  if (!(await passwordMatches(password))) {
    redirect(withFlash(returnTo, "revenue", "wrong-password"));
  }

  const setting = await Setting.findById(REVENUE_RESET_SETTING).lean();
  const baseline = parseRevenueResetAt((setting as any)?.value);
  if (!baseline) {
    redirect(withFlash(returnTo, "revenue", "no-reset"));
  }

  const settings = await getSettings();
  const now = new Date().toISOString();
  const latest = await RevenueReset.findOne({ undone_at: null })
    .sort({ at: -1, _id: -1 })
    .lean();

  if (latest) {
    await RevenueReset.updateOne(
      { _id: (latest as any)._id, undone_at: null },
      { $set: { undone_at: now, undone_by: ownerName(settings) } },
    );
  }
  await Setting.deleteOne({ _id: REVENUE_RESET_SETTING });

  revalidateRevenueSurfaces();
  redirect(withFlash(returnTo, "revenue", "restored"));
}
