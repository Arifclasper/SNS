"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { deleteMessage, markMessageRead } from "@/lib/messages";
import { Setting } from "@/lib/models";
import { ready } from "@/lib/mongoose";

async function requireAdmin() {
  if (!(await isAuthed())) redirect("/admin/login");
}

function idFrom(formData: FormData): string {
  return String(formData.get("id") ?? "").trim();
}

/** Marks a message read or unread from the inbox list. */
export async function setMessageReadAction(formData: FormData): Promise<void> {
  await requireAdmin();
  await ready();

  const id = idFrom(formData);
  const read = String(formData.get("read") ?? "1") === "1";
  if (id) await markMessageRead(id, read);

  revalidatePath("/admin/messages");
  revalidatePath("/admin");
}

/** Turns the storefront contact form on or off. */
export async function setMessagesEnabledAction(formData: FormData): Promise<void> {
  await requireAdmin();
  await ready();

  const enabled = String(formData.get("enabled") ?? "0") === "1" ? "1" : "0";
  await Setting.updateOne(
    { _id: "messages_enabled" },
    { $set: { value: enabled } },
    { upsert: true },
  );

  revalidatePath("/admin/messages");
  revalidatePath("/contact");
  revalidatePath("/", "layout");
}

/** Permanently removes the stored message. Confirmed on the client first. */
export async function deleteMessageAction(formData: FormData): Promise<void> {
  await requireAdmin();
  await ready();

  const id = idFrom(formData);
  if (id) await deleteMessage(id);

  revalidatePath("/admin/messages");
  revalidatePath("/admin");
}
