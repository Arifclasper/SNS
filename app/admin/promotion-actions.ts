"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { Product, Setting, toObjectId } from "@/lib/models";
import { ready } from "@/lib/mongoose";
import {
  MAX_CUSTOM_PROMOTIONS,
  PROMOTIONS_KEY,
  parsePromotions,
  type PromotionSettings,
} from "@/lib/promotions";

export type PromotionState = { error?: string };

async function requireAdmin() {
  if (!(await isAuthed())) redirect("/admin/login");
}

export async function savePromotions(
  _prev: PromotionState,
  formData: FormData,
): Promise<PromotionState> {
  await requireAdmin();
  await ready();

  const raw = String(formData.get("promotions") ?? "");
  if (!raw) {
    return { error: "The promotion settings were not submitted. Try again." };
  }

  let submitted: unknown;
  try {
    submitted = JSON.parse(raw);
  } catch {
    return { error: "The promotion settings are not valid." };
  }
  if (!submitted || typeof submitted !== "object" || Array.isArray(submitted)) {
    return { error: "The promotion settings are not valid." };
  }

  const data = submitted as Record<string, unknown>;
  if (Array.isArray(data.custom) && data.custom.length > MAX_CUSTOM_PROMOTIONS) {
    return { error: `You can add up to ${MAX_CUSTOM_PROMOTIONS} custom badges.` };
  }

  const promotions: PromotionSettings = parsePromotions({
    [PROMOTIONS_KEY]: raw,
  });

  // Only active products may carry a customer-facing badge. Every id has
  // already been checked against the ObjectId shape by the parser.
  const productIds = [
    ...promotions.newArrival.productIds,
    ...promotions.hotOffer.productIds,
    ...promotions.freeDelivery.productIds,
    ...promotions.custom.flatMap((promotion) => promotion.productIds),
  ];
  const uniqueIds = [...new Set(productIds)];
  if (uniqueIds.length > 0) {
    const rows = await Product.find({
      _id: { $in: uniqueIds.map((id) => toObjectId(id)) },
      status: "active",
    })
      .select({ _id: 1 })
      .lean();
    const found = new Set(
      rows.map((row: { _id: unknown }) => String(row._id).toLowerCase()),
    );
    if (uniqueIds.some((id) => !found.has(id.toLowerCase()))) {
      return { error: "One of those products is no longer available." };
    }
  }

  await Setting.updateOne(
    { _id: PROMOTIONS_KEY },
    { $set: { value: JSON.stringify(promotions) } },
    { upsert: true },
  );

  revalidatePath("/admin/promotions");
  revalidatePath("/");
  revalidatePath("/products");
  revalidatePath("/product/[slug]", "layout");
  revalidatePath("/category/[slug]", "layout");
  revalidatePath("/cart");
  revalidatePath("/checkout");
  revalidatePath("/", "layout");

  redirect("/admin/promotions?saved=promotions");
}
