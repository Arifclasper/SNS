"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { AdminState } from "@/app/admin/actions";
import { isAuthed } from "@/lib/auth";
import { Product, Setting, isObjectId } from "@/lib/models";
import { ready } from "@/lib/mongoose";
import {
  DELIVERY_OFFER_KEY,
  MAX_DELIVERY_OFFER_PRODUCTS,
  type DeliveryOfferMode,
} from "@/lib/delivery-offer";
import { RECEIPT_NOTE_KEY, receiptNote } from "@/lib/receipt-note";
import { PRIVACY_TEXT_KEY, PRIVACY_TEXT_MAX } from "@/lib/privacy";

async function requireAdmin() {
  if (!(await isAuthed())) redirect("/admin/login");
}

/** Storefront pages that render delivery, the receipt note or privacy copy. */
function revalidateStorefront() {
  revalidatePath("/admin/settings");
  revalidatePath("/", "layout");
  revalidatePath("/cart");
  revalidatePath("/checkout");
  revalidatePath("/privacy");
}

/** Saves the owner-managed product-based free delivery offer. */
export async function saveDeliveryOffer(
  _prev: AdminState,
  formData: FormData,
): Promise<AdminState> {
  await requireAdmin();
  await ready();

  const raw = String(formData.get("delivery_offer") ?? "").trim();
  if (!raw) return { error: "Could not read the delivery offer. Please try again." };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Could not read the delivery offer. Please try again." };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { error: "Could not read the delivery offer. Please try again." };
  }

  const data = parsed as Record<string, unknown>;
  const enabled = data.enabled === true;
  const mode: DeliveryOfferMode = data.mode === "two" ? "two" : "any";

  const wanted: string[] = [];
  if (Array.isArray(data.productIds)) {
    for (const entry of data.productIds) {
      const id = String(entry ?? "").trim();
      if (isObjectId(id) && !wanted.includes(id)) wanted.push(id);
      if (wanted.length >= MAX_DELIVERY_OFFER_PRODUCTS) break;
    }
  }

  // Products may have been deleted or paused while the form was open, so only
  // keep IDs that are still active in the catalogue.
  let productIds: string[] = [];
  if (wanted.length > 0) {
    const rows = await Product.find({
      _id: { $in: wanted },
      status: "active",
    })
      .select({ _id: 1 })
      .lean();
    const active = new Set(rows.map((row) => String(row._id)));
    productIds = wanted.filter((id) => active.has(id));
  }

  if (enabled && productIds.length === 0) {
    return { error: "Select at least one active product for the offer." };
  }
  if (enabled && mode === "two" && productIds.length < 2) {
    return {
      error: "The “2+ products” rule needs at least two active qualifying products.",
    };
  }

  await Setting.updateOne(
    { _id: DELIVERY_OFFER_KEY },
    { $set: { value: JSON.stringify({ enabled, mode, productIds }) } },
    { upsert: true },
  );

  revalidateStorefront();
  redirect("/admin/settings?saved=offer");
}

/** Saves the note printed on every receipt; blank hides the note box. */
export async function saveReceiptNote(
  _prev: AdminState,
  formData: FormData,
): Promise<AdminState> {
  await requireAdmin();
  await ready();

  const raw = String(formData.get("receipt_note") ?? "");
  const value = receiptNote({ [RECEIPT_NOTE_KEY]: raw });

  await Setting.updateOne(
    { _id: RECEIPT_NOTE_KEY },
    { $set: { value } },
    { upsert: true },
  );

  revalidateStorefront();
  redirect("/admin/settings?saved=receipt");
}

/** Saves the /privacy page copy; blank falls back to the built-in text. */
export async function savePrivacyText(
  _prev: AdminState,
  formData: FormData,
): Promise<AdminState> {
  await requireAdmin();
  await ready();

  const value = String(formData.get("privacy_text") ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/^\n+|\n+$/g, "")
    .trim();

  if (value.length > PRIVACY_TEXT_MAX) {
    return { error: `Privacy text must be ${PRIVACY_TEXT_MAX} characters or fewer.` };
  }

  await Setting.updateOne(
    { _id: PRIVACY_TEXT_KEY },
    { $set: { value } },
    { upsert: true },
  );

  revalidateStorefront();
  redirect("/admin/settings?saved=privacy");
}
