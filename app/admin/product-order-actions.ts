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
