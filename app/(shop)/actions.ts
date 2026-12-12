"use server";

import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { isObjectId } from "@/lib/models";
import { createOrder } from "@/lib/orders";
import { getSettings } from "@/lib/queries";
import { sendMetaPurchaseEvent } from "@/lib/meta";
import type { DeliveryZone } from "@/lib/delivery";

export type CheckoutState = {
  error?: string;
  fields?: Record<string, string>;
  ok?: true;
  token?: string;
  code?: string;
  total?: number;
};

export async function placeOrder(
  _prev: CheckoutState,
  formData: FormData,
): Promise<CheckoutState> {
  const deliveryZone: DeliveryZone =
    formData.get("delivery_zone") === "outside" ? "outside" : "dhaka";

  const raw = {
    customer_name: String(formData.get("customer_name") ?? "").trim(),
    phone: String(formData.get("phone") ?? "").trim(),
    address: String(formData.get("address") ?? "").trim(),
    city: String(formData.get("city") ?? "").trim(),
    delivery_zone: deliveryZone,
    note: String(formData.get("note") ?? "").trim(),
    items: String(formData.get("items") ?? ""),
  };

  const fields: Record<string, string> = {};
  if (raw.customer_name.length < 2) fields.customer_name = "Please enter your full name.";
  if (!/^[0-9+\-\s()]{7,20}$/.test(raw.phone)) fields.phone = "Enter a valid phone number.";
  if (raw.address.length < 6) fields.address = "Please enter a delivery address.";
  if (raw.city.length < 2) fields.city = "Please enter your city or area.";

  if (Object.keys(fields).length > 0) {
    return { error: "Please check the highlighted fields.", fields };
  }

  let items: {
    productId: string;
    qty: number;
    size: string | null;
    colorId: string | null;
  }[] = [];
  try {
    const parsed = JSON.parse(raw.items);
    if (Array.isArray(parsed)) {
      items = parsed
        .filter((item) => isObjectId(item?.productId))
        .map((item) => ({
          productId: String(item.productId),
          qty: Number(item?.qty) || 1,
          size: item?.size ? String(item.size).trim().slice(0, 40) : null,
          colorId: isObjectId(item?.colorId) ? String(item.colorId) : null,
        }));
    }
  } catch {
    items = [];
  }

  if (items.length === 0) return { error: "Your cart is empty." };

  const result = await createOrder({ ...raw, items });
  if (!result.ok) return { error: result.error };

  // Meta reporting is best-effort. It must never delay or fail a valid order,
  // so the Conversions API call is scheduled after the response where possible.
  try {
    const [settings, requestHeaders, cookieStore] = await Promise.all([
      getSettings(),
      headers(),
      cookies(),
    ]);

    const forwardedFor = requestHeaders.get("x-forwarded-for") ?? "";
    const clientIp =
      forwardedFor.split(",")[0]?.trim() ||
      requestHeaders.get("x-real-ip")?.trim() ||
      requestHeaders.get("cf-connecting-ip")?.trim() ||
      undefined;

    const purchase = () =>
      sendMetaPurchaseEvent(settings, {
        orderCode: result.code,
        orderId: result.orderId,
        orderToken: result.token,
        orderTotal: result.total,
        productIds: Array.from(new Set(items.map((item) => item.productId))),
        numItems: items.reduce((sum, item) => sum + Math.max(1, item.qty), 0),
        customerName: raw.customer_name,
        phone: raw.phone,
        city: raw.city,
        clientIp,
        userAgent: requestHeaders.get("user-agent") ?? undefined,
        fbp: cookieStore.get("_fbp")?.value,
        fbc: cookieStore.get("_fbc")?.value,
      });

    try {
      after(purchase);
    } catch (error) {
      console.error("Could not schedule the Meta purchase event", error);
      try {
        await purchase();
      } catch (metaError) {
        console.error("Meta purchase event failed", metaError);
      }
    }
  } catch (error) {
    console.error("Could not prepare the Meta purchase event", error);
  }

  return {
    ok: true,
    token: result.token,
    code: result.code,
    total: result.total,
  };
}
