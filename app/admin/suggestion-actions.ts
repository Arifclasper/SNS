"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { Product, Setting, toObjectId } from "@/lib/models";
import { ready } from "@/lib/mongoose";
import {
  PRODUCT_SUGGESTIONS_KEY,
  parseProductSuggestions,
} from "@/lib/suggestions";

export type SuggestionState = { error?: string };

async function requireAdmin() {
  if (!(await isAuthed())) redirect("/admin/login");
}

export async function saveSuggestionSettings(
  _prev: SuggestionState,
  formData: FormData,
): Promise<SuggestionState> {
  await requireAdmin();
  await ready();

  const raw = String(formData.get("product_suggestions") ?? "");
  if (!raw) {
    return { error: "The suggestion settings were not submitted. Try again." };
  }

  let submitted: { enabled: boolean; productIds: string[] };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { error: "The suggestion settings are not valid." };
    }
    submitted = parseProductSuggestions({ [PRODUCT_SUGGESTIONS_KEY]: raw });
  } catch {
    return { error: "The suggestion settings are not valid." };
  }

  // Turning the feature off should always be possible, so only vet the picks
  // while suggestions are switched on.
  if (submitted.enabled && submitted.productIds.length > 0) {
    const rows = await Product.find({
      _id: { $in: submitted.productIds.map((id) => toObjectId(id)) },
      status: "active",
    })
      .select({ _id: 1 })
      .lean();
    const found = new Set(
      rows.map((row: any) => String(row._id).toLowerCase()),
    );
    if (submitted.productIds.some((id) => !found.has(id.toLowerCase()))) {
      return { error: "One of those products is no longer available." };
    }
  }

  await Setting.updateOne(
    { _id: PRODUCT_SUGGESTIONS_KEY },
    {
      $set: {
        value: JSON.stringify({
          enabled: submitted.enabled,
          productIds: submitted.productIds,
        }),
      },
    },
    { upsert: true },
  );

  revalidatePath("/admin/promotions");
  revalidatePath("/cart");
  revalidatePath("/");
  revalidatePath("/product/[slug]", "layout");
  revalidatePath("/", "layout");

  redirect("/admin/promotions?saved=suggestions");
}
