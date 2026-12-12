import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { Setting } from "./models";
import { ready } from "./mongoose";
import { verifyStoredPassword } from "./password";
import {
  ADMIN_COOKIE,
  ADMIN_MAX_AGE,
  signAdminToken,
  verifyAdminToken,
} from "./jwt";

/** Cookie that unlocks the new-password step after the secret code is entered. */
export const ADMIN_PASSWORD_RESET_COOKIE = "sns_pw_reset";
export const ADMIN_PASSWORD_RESET_PATH = "/admin/change-password";
export const ADMIN_PASSWORD_RESET_MAX_AGE = 600;

const STORED_PASSWORD_SETTING = "admin_password_hash";

const WEAK_PASSWORDS = new Set([
  "change-me",
  "change-me-too",
  "changeme",
  "password",
  "admin",
]);

// The owner explicitly wants the legacy `sns2026` password in production, so
// the minimum is 6 rather than the previous 16. Keep other placeholders out.
const MIN_PASSWORD_LENGTH = 6;

export function adminPassword() {
  const value = process.env.ADMIN_PASSWORD;
  if (!value) {
    throw new Error(
      "ADMIN_PASSWORD is not set. Add the owner console password to .env.local " +
        "(and to the deployment environment).",
    );
  }

  if (process.env.NODE_ENV === "production") {
    if (value.length < MIN_PASSWORD_LENGTH) {
      throw new Error(
        `ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters in production.`,
      );
    }
    if (WEAK_PASSWORDS.has(value.toLowerCase())) {
      throw new Error("ADMIN_PASSWORD is a known placeholder. Set a unique production password.");
    }
  }

  return value;
}

/**
 * Constant-time password comparison. Both sides are hashed first so the
 * comparison length is fixed and does not leak the password length.
 */
function passwordsMatch(input: string, expected: string): boolean {
  const actual = createHash("sha256").update(input).digest();
  const wanted = createHash("sha256").update(expected).digest();
  return timingSafeEqual(actual, wanted);
}

/**
 * Reads the owner-set password hash from the settings collection. Any database
 * problem returns null so login can still fall back to the environment value.
 */
async function storedAdminPasswordHash(): Promise<string | null> {
  try {
    await ready();
    const setting = await Setting.findOne({ _id: STORED_PASSWORD_SETTING }).lean();
    const value = typeof setting?.value === "string" ? setting.value.trim() : "";
    return value || null;
  } catch (error) {
    console.error("Could not read the stored admin password hash", error);
    return null;
  }
}

export async function isAuthed(): Promise<boolean> {
  const store = await cookies();
  return verifyAdminToken(store.get(ADMIN_COOKIE)?.value);
}

/**
 * Verifies the current owner password without touching the session. Used by
 * sensitive reporting actions that must re-confirm the password.
 */
export async function checkAdminPassword(password: string): Promise<boolean> {
  const value = String(password ?? "");
  if (!value) return false;

  const stored = await storedAdminPasswordHash();
  if (stored) return verifyStoredPassword(value, stored);
  return passwordsMatch(value, adminPassword());
}

export async function signIn(password: string): Promise<boolean> {
  const matches = await checkAdminPassword(password);

  if (!matches) return false;

  const store = await cookies();
  store.set(ADMIN_COOKIE, await signAdminToken(), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: ADMIN_MAX_AGE,
    secure: process.env.NODE_ENV === "production",
  });
  return true;
}

export async function signOut(): Promise<void> {
  const store = await cookies();
  store.delete(ADMIN_COOKIE);
}
