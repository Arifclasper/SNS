"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { NotebookEntry } from "@/lib/models";
import { ready } from "@/lib/mongoose";
import { storeDayKey } from "@/lib/queries";

export type NotebookState = { ok?: boolean; error?: string; savedAt?: string };

const MAX_NOTEBOOK_BODY = 5000;

/**
 * Upserts today's notebook page. Past days are never touched: the day key is
 * always the current store day, so an old page stays read-only.
 */
export async function saveNotebookEntry(
  _prev: NotebookState,
  formData: FormData,
): Promise<NotebookState> {
  if (!(await isAuthed())) redirect("/admin/login");

  const day = storeDayKey();
  const body = String(formData.get("body") ?? "").trim();

  if (body.length < 1) return { error: "Write something first." };
  if (body.length > MAX_NOTEBOOK_BODY) {
    return { error: "Keep the page under 5000 characters." };
  }

  await ready();
  const now = new Date().toISOString();

  await NotebookEntry.updateOne(
    { day },
    {
      $set: { body, updated_at: now },
      $setOnInsert: { created_at: now },
    },
    { upsert: true },
  );

  revalidatePath("/admin/notebook");
  revalidatePath("/admin");

  return { ok: true, savedAt: now };
}
