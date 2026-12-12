"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Order, Setting, isObjectId, toObjectId } from "@/lib/models";
import { ready } from "@/lib/mongoose";
import { getOrderById, getSettings } from "@/lib/queries";
import { isAuthed } from "@/lib/auth";
import {
  COURIER_COMPANIES_KEY,
  MAX_COURIER_COMPANIES,
  MAX_COURIER_NAME_LENGTH,
  parseCourierCompanies,
} from "@/lib/settings";

export type CourierCompaniesState = { error?: string };

async function requireAdmin() {
  if (!(await isAuthed())) redirect("/admin/login");
}

function idFrom(value: unknown): string | null {
  const raw = String(value ?? "").trim();
  return isObjectId(raw) ? raw : null;
}

/** Saves the managed courier list shown on orders and manual receipts. */
export async function saveCourierCompanies(
  _prev: CourierCompaniesState,
  formData: FormData,
): Promise<CourierCompaniesState> {
  await requireAdmin();
  await ready();

  let parsed: unknown;
  try {
    parsed = JSON.parse(String(formData.get("courier_companies") ?? "[]"));
  } catch {
    return { error: "Could not read the courier list. Reload the page and try again." };
  }

  if (!Array.isArray(parsed)) {
    return { error: "Could not read the courier list. Reload the page and try again." };
  }

  const names: string[] = [];
  const seen = new Set<string>();

  for (const entry of parsed) {
    const name = String(entry ?? "")
      .replace(/\s+/g, " ")
      .trim();

    if (!name) continue;
    if (name.length > MAX_COURIER_NAME_LENGTH) {
      return {
        error: `Courier names can be at most ${MAX_COURIER_NAME_LENGTH} characters.`,
      };
    }
    if (name.toLowerCase() === "other") {
      return { error: "Name the courier company explicitly — “Other” is not a company." };
    }
    const key = name.toLowerCase();
    if (seen.has(key)) {
      return { error: `“${name}” is listed more than once.` };
    }
    seen.add(key);
    names.push(name);
    if (names.length > MAX_COURIER_COMPANIES) {
      return {
        error: `You can keep at most ${MAX_COURIER_COMPANIES} courier companies.`,
      };
    }
  }

  if (names.length === 0) {
    return { error: "Add at least one courier company." };
  }

  await Setting.updateOne(
    { _id: COURIER_COMPANIES_KEY },
    { $set: { value: JSON.stringify(names) } },
    { upsert: true },
  );

  revalidatePath("/admin/settings");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/orders/[id]", "page");
  revalidatePath("/admin/orders/[id]/edit", "page");
  revalidatePath("/admin/receipts");
  revalidatePath("/admin/receipts/new");
  revalidatePath("/admin/receipts/[id]", "page");
  revalidatePath("/admin/receipts/[id]/edit", "page");
  revalidatePath("/", "layout");

  redirect("/admin/settings?saved=courier");
}

/**
 * Saves the order courier and tracking ID. Only companies from Admin →
 * Settings are accepted (plus the courier already saved on this order, so old
 * names survive); there is no free-text "Other" fallback. A courier requires a
 * tracking number, while "Not assigned" may be saved with or without one.
 */
async function persistOrderTracking(formData: FormData): Promise<string> {
  await requireAdmin();
  await ready();

  const id = idFrom(formData.get("id"));
  if (!id) redirect("/admin/orders");

  const order = await getOrderById(id);
  if (!order) redirect("/admin/orders");

  const choice = String(formData.get("courier_choice") ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_COURIER_NAME_LENGTH);
  const tracking =
    String(formData.get("tracking_id") ?? "").trim().slice(0, 64) || null;

  const companies = parseCourierCompanies(await getSettings());
  const currentCourier = (order.courier ?? "").trim();

  if (choice && choice !== currentCourier && !companies.includes(choice)) {
    redirect(
      `/admin/orders/${id}?error=${encodeURIComponent(
        "Choose a courier company from Settings.",
      )}`,
    );
  }

  if (choice && !tracking) {
    redirect(
      `/admin/orders/${id}?error=${encodeURIComponent(
        "Enter the tracking number for the selected courier.",
      )}`,
    );
  }

  await Order.updateOne(
    { _id: toObjectId(id) },
    {
      $set: {
        tracking_id: tracking,
        courier: choice || null,
        updated_at: new Date().toISOString(),
      },
    },
  );

  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/admin/orders");
  if (order.public_token) revalidatePath(`/order/${order.public_token}`);
  revalidatePath("/", "layout");

  return id;
}

export async function saveOrderTrackingCustom(formData: FormData): Promise<void> {
  const id = await persistOrderTracking(formData);
  redirect(`/admin/orders/${id}?saved=1`);
}

export async function saveOrderTrackingAndPrint(formData: FormData): Promise<void> {
  const id = await persistOrderTracking(formData);
  // The detail page starts the mini-receipt download once it re-renders.
  redirect(`/admin/orders/${id}?saved=1&print=1`);
}
