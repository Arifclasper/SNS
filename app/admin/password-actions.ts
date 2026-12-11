"use server";

import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  ADMIN_PASSWORD_RESET_COOKIE,
  ADMIN_PASSWORD_RESET_MAX_AGE,
  ADMIN_PASSWORD_RESET_PATH,
  isAuthed,
  signOut,
} from "@/lib/auth";
import { PasswordAttempt, Setting } from "@/lib/models";
import { ready } from "@/lib/mongoose";
import { hashPassword } from "@/lib/password";

export type PasswordState = { error?: string };

const WRONG_CODE_DELAY_MS = 400;
const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 100;

/*
 * The public "Forgot password?" flow uses its own short-lived cookie so it
 * never collides with the logged-in Change password flow above. The name must
 * match the constant in app/admin/reset-password/page.tsx.
 */
const ADMIN_FORGOT_COOKIE = "sns_pw_forgot";
const ADMIN_FORGOT_PATH = "/admin";
const ADMIN_FORGOT_MAX_AGE = 600;
const MAX_RESET_ATTEMPTS = 5;
const RESET_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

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

function forgotCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: ADMIN_FORGOT_PATH,
    maxAge: ADMIN_FORGOT_MAX_AGE,
    secure: process.env.NODE_ENV === "production",
  };
}

/**
 * Hashes the caller's IP before it touches the database. The raw address is
 * only read from the proxy headers and is never stored or logged.
 */
async function hashedClientIp(): Promise<string> {
  const requestHeaders = await headers();
  const forwarded = requestHeaders.get("x-forwarded-for") ?? "";
  const ip =
    forwarded.split(",")[0]?.trim() ||
    requestHeaders.get("x-real-ip")?.trim() ||
    "unknown";

  return createHash("sha256").update(ip).digest("hex");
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

/* -------------------- public forgot-password flow -------------------- */

/**
 * Step one of the public reset: verifies the store reset code. No login is
 * required, but signed-in owners are sent to the authenticated Change password
 * page instead. Guesses are rate-limited per hashed IP.
 */
export async function requestPasswordReset(
  _prev: PasswordState,
  formData: FormData,
): Promise<PasswordState> {
  if (await isAuthed()) redirect("/admin");

  const code = String(formData.get("code") ?? "").trim();

  let overLimit = false;
  try {
    await ready();
    const ipHash = await hashedClientIp();
    const since = new Date(Date.now() - RESET_ATTEMPT_WINDOW_MS);

    const recentAttempts = await PasswordAttempt.countDocuments({
      ip_hash: ipHash,
      created_at: { $gte: since },
    });

    overLimit = recentAttempts >= MAX_RESET_ATTEMPTS;
    if (!overLimit) {
      await PasswordAttempt.create({ ip_hash: ipHash, created_at: new Date() });
    }
  } catch (error) {
    console.error("Could not check the reset-code rate limit", error);
    return {
      error: "Password reset is temporarily unavailable. Please try again.",
    };
  }

  if (overLimit) {
    return {
      error: "Too many reset attempts. Please wait 15 minutes and try again.",
    };
  }

  if (code !== resetCode()) {
    // Slow repeated guesses without blocking the whole server.
    await new Promise((resolve) => setTimeout(resolve, WRONG_CODE_DELAY_MS));
    return { error: "Incorrect reset code." };
  }

  const store = await cookies();
  store.set(ADMIN_FORGOT_COOKIE, "1", forgotCookieOptions());
  redirect("/admin/reset-password");
}

/**
 * Step two of the public reset: stores a new scrypt hash after the reset-code
 * cookie proves the code was entered. Never reveals whether a hash exists.
 */
export async function completeForgottenPassword(
  _prev: PasswordState,
  formData: FormData,
): Promise<PasswordState> {
  const store = await cookies();
  if (store.get(ADMIN_FORGOT_COOKIE)?.value !== "1") {
    return {
      error: "Your reset session expired. Start again from the forgot-password page.",
    };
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

  store.set(ADMIN_FORGOT_COOKIE, "", { ...forgotCookieOptions(), maxAge: 0 });
  await signOut();
  redirect("/admin/login?reset=1");
}
