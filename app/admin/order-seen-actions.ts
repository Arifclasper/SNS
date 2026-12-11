"use server";

import { revalidatePath } from "next/cache";
import { isAuthed } from "@/lib/auth";
import { Order, isObjectId, toObjectId } from "@/lib/models";
import { ready } from "@/lib/mongoose";

/**
 * Marks a new order as opened by the owner. The dashboard alarm dot only
 * disappears once the order detail has actually been visited.
 */
export async function markOrderSeenAction(orderId: string): Promise<void> {
  if (!(await isAuthed())) return;
  if (!isObjectId(orderId)) return;

  await ready();
  const now = new Date().toISOString();

  const result = await Order.updateOne(
    { _id: toObjectId(orderId), admin_seen_at: null },
    { $set: { admin_seen_at: now } },
  );

  if (result.modifiedCount) {
    revalidatePath("/admin");
    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${orderId}`);
  }
}
