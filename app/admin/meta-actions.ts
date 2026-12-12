"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import {
  META_CAPI_TOKEN_KEY,
  META_DOMAIN_VERIFICATION_KEY,
  META_PIXEL_ENABLED_KEY,
  META_PIXEL_ID_KEY,
  META_TEST_EVENT_CODE_KEY,
  isValidPixelId,
  sendMetaTestEvent,
} from "@/lib/meta";
import { Setting } from "@/lib/models";
import { ready } from "@/lib/mongoose";
import { getSettings } from "@/lib/queries";

export type MetaState = { error?: string; ok?: string };

async function requireAdmin() {
  if (!(await isAuthed())) redirect("/admin/login");
}

/** Removes control characters and trims a submitted value. */
function clean(value: unknown, maxLength: number): string {
  return String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, maxLength);
}

async function saveSetting(key: string, value: string) {
  await Setting.updateOne({ _id: key }, { $set: { value } }, { upsert: true });
}

export async function saveMetaSettings(
  _prev: MetaState,
  formData: FormData,
): Promise<MetaState> {
  await requireAdmin();
  await ready();

  const enabled = formData.get(META_PIXEL_ENABLED_KEY) === "on";
  const pixelId = clean(formData.get(META_PIXEL_ID_KEY), 32).replace(/\D/g, "");
  const domainVerification = clean(
    formData.get(META_DOMAIN_VERIFICATION_KEY),
    120,
  ).replace(/[^A-Za-z0-9_-]/g, "");
  const testEventCode = clean(formData.get(META_TEST_EVENT_CODE_KEY), 100).replace(
    /[^A-Za-z0-9_-]/g,
    "",
  );
  const submittedToken = clean(formData.get(META_CAPI_TOKEN_KEY), 2000).replace(
    /\s+/g,
    "",
  );
  const removeToken = formData.get("remove_meta_capi_token") === "on";

  if (pixelId && !isValidPixelId(pixelId)) {
    return { error: "The Meta Pixel ID must be 15 or 16 digits." };
  }
  if (enabled && !isValidPixelId(pixelId)) {
    return {
      error: "Add a valid 15–16 digit Pixel ID before turning the Meta Pixel on.",
    };
  }

  await Promise.all([
    saveSetting(META_PIXEL_ENABLED_KEY, enabled ? "1" : "0"),
    saveSetting(META_PIXEL_ID_KEY, pixelId),
    saveSetting(META_DOMAIN_VERIFICATION_KEY, domainVerification),
    saveSetting(META_TEST_EVENT_CODE_KEY, testEventCode),
  ]);

  // A blank token field keeps the saved token so the owner does not have to
  // paste it again just to toggle the pixel or edit the Pixel ID.
  if (removeToken) {
    await saveSetting(META_CAPI_TOKEN_KEY, "");
  } else if (submittedToken) {
    await saveSetting(META_CAPI_TOKEN_KEY, submittedToken);
  }

  revalidatePath("/admin/ads");
  // The Pixel lives in the storefront layout, so refresh every shop page.
  revalidatePath("/", "layout");

  redirect("/admin/ads?saved=1");
}

export async function sendMetaTestEventAction(_formData: FormData): Promise<void> {
  await requireAdmin();

  const settings = await getSettings();
  const result = await sendMetaTestEvent(settings);

  if (!result.ok) {
    redirect(`/admin/ads?error=${encodeURIComponent(result.error)}`);
  }

  redirect("/admin/ads?test=ok");
}
