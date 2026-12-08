"use server";

import { createCustomerMessage } from "@/lib/messages";

export type ContactState = {
  ok?: boolean;
  error?: string;
};

/**
 * Server action for the storefront contact form. The honeypot field is checked
 * here (before the model layer) so simple bots never create a message row.
 */
export async function submitMessage(
  _previous: ContactState,
  formData: FormData,
): Promise<ContactState> {
  const honeypot = String(formData.get("website") ?? "").trim();
  if (honeypot) {
    return {
      ok: false,
      error: "Your message could not be sent. Please try again.",
    };
  }

  const result = await createCustomerMessage({
    name: String(formData.get("name") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    body: String(formData.get("message") ?? ""),
    order_code: String(formData.get("order_code") ?? ""),
  });

  return result.ok ? { ok: true } : { ok: false, error: result.error };
}
