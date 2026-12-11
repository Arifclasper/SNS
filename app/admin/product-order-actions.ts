"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Product, isObjectId, toObjectId } from "@/lib/models";
import { ready, withTransaction } from "@/lib/mongoose";
import { isAuthed } from "@/lib/auth";

const ARRANGE_PATH = "/admin/products/arrange";

function fail(message: string): never {
  redirect(`${ARRANGE_PATH}?error=${encodeURIComponent(message)}`);
}

/**
 * Shows or hides a product without leaving the page. Used by the compact
 * Active/Inactive switches in the admin product lists.
 */
export async function setProductStatusAction(
  id: string,
  status: "active" | "draft",
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await isAuthed())) {
    return { ok: false, error: "Your session expired. Please sign in again." };
  }

  await ready();

  if (!isObjectId(id)) {
    return { ok: false, error: "That product could not be found." };
  }
  if (status !== "active" && status !== "draft") {
    return { ok: false, error: "Choose either Active or Inactive." };
  }

  await Product.updateOne(
    { _id: toObjectId(id)! },
    { $set: { status, updated_at: new Date().toISOString() } },
  );

  revalidatePath("/admin/products");
  revalidatePath(ARRANGE_PATH);
  revalidatePath("/admin");
  revalidatePath("/products");
  revalidatePath("/");
  revalidatePath("/", "layout");

  return { ok: true };
}

/**
 * Persists a new global product order. `position` is a dense 0-based index in
 * the order the owner arranged on /admin/products/arrange, so the storefront's
 * default "manual" sort (position asc, then newest) matches it exactly.
 */
export async function reorderProducts(formData: FormData) {
  if (!(await isAuthed())) redirect("/admin/login");
  await ready();

  const raw = String(formData.get("order") ?? "");
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    fail("Could not read the new order. Please try again.");
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    fail("The product order was empty.");
  }

  const ids = parsed.filter((value): value is string => typeof value === "string");
  if (ids.length !== parsed.length) {
    fail("The product order was invalid. Please try again.");
  }
  if (new Set(ids).size !== ids.length) {
    fail("The product order contained duplicates. Please try again.");
  }
  if (!ids.every(isObjectId)) {
    fail("The product order was invalid. Please try again.");
  }

  const now = new Date().toISOString();

  await withTransaction(async (session) => {
    await Product.bulkWrite(
      ids.map((id, index) => ({
        updateOne: {
          filter: { _id: toObjectId(id)! },
          update: { $set: { position: index, updated_at: now } },
        },
      })),
      { session },
    );
  });

  revalidatePath("/admin/products");
  revalidatePath(ARRANGE_PATH);
  revalidatePath("/products");
  revalidatePath("/");
  revalidatePath("/", "layout");
  redirect(`${ARRANGE_PATH}?saved=1`);
}
