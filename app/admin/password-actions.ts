"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  ADMIN_PASSWORD_RESET_COOKIE,
  ADMIN_PASSWORD_RESET_MAX_AGE,
  ADMIN_PASSWORD_RESET_PATH,
  isAuthed,
  signOut,
} from "@/lib/auth";
import { Setting } from "@/lib/models";
import { ready } from "@/lib/mongoose";
import { hashPassword } from "@/lib/password";

export type PasswordState = { error?: string };

const WRONG_CODE_DELAY_MS = 400;
const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 100;

/** The secret code stays on the server; it is never sent to the browser. */
function resetCode(): string {
  return process.env.ADMIN_RESET_CODE?.trim() || "1971";
}

function resetCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: ADMIN_PASSWORD_RESET_PATH,
    maxAge: ADMIN_PASSWORD_RESET_MAX_AGE,
    secure: process.env.NODE_ENV === "production",
  };
}

async function requireAdmin(): Promise<void> {
  if (!(await isAuthed())) redirect("/admin/login");
}

async function clearResetCookie(): Promise<void> {
  const store = await cookies();
  store.set(ADMIN_PASSWORD_RESET_COOKIE, "", {
    ...resetCookieOptions(),
    maxAge: 0,
  });
}

export async function startPasswordChange(
  _prev: PasswordState,
  formData: FormData,
): Promise<PasswordState> {
  await requireAdmin();

  const code = String(formData.get("code") ?? "").trim();
  if (code !== resetCode()) {
    // Slow repeated guesses without blocking the whole server.
    await new Promise((resolve) => setTimeout(resolve, WRONG_CODE_DELAY_MS));
    return { error: "Incorrect secret code." };
  }

  const store = await cookies();
  store.set(ADMIN_PASSWORD_RESET_COOKIE, "1", resetCookieOptions());
  redirect(ADMIN_PASSWORD_RESET_PATH);
}

export async function completePasswordChange(
  _prev: PasswordState,
  formData: FormData,
): Promise<PasswordState> {
  await requireAdmin();

  const store = await cookies();
  if (store.get(ADMIN_PASSWORD_RESET_COOKIE)?.value !== "1") {
    return { error: "Enter the secret code first, then choose a new password." };
  }

  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (
    password.length < MIN_PASSWORD_LENGTH ||
    password.length > MAX_PASSWORD_LENGTH
  ) {
    return {
      error: `Use between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
    };
  }
  if (password !== confirm) {
    return { error: "The passwords do not match." };
  }

  try {
    const hash = await hashPassword(password);
    const changedAt = new Date().toISOString();

    await ready();
    await Setting.updateOne(
      { _id: "admin_password_hash" },
      { $set: { value: hash } },
      { upsert: true },
    );
    await Setting.updateOne(
      { _id: "admin_password_changed_at" },
      { $set: { value: changedAt } },
      { upsert: true },
    );
  } catch (error) {
    console.error("Could not save the new admin password", error);
    return { error: "Could not save the new password. Please try again." };
  }

  await clearResetCookie();
  await signOut();
  redirect("/admin/login?changed=1");
}

/** Optional escape hatch that discards the short-lived reset session. */
export async function cancelPasswordChange(): Promise<void> {
  await requireAdmin();
  await clearResetCookie();
  redirect("/admin");
}
