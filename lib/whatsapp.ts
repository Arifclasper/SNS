import { SITE_URL, STORE_NAME } from "./config";
import { normalizePhone } from "./settings";
import type { Order } from "./types";
import { ORDER_STATUS_LABEL } from "./utils";

/**
 * Manual WhatsApp order updates.
 *
 * Everything here builds a `wa.me` link with a prefilled message. The owner
 * opens it, edits anything they like, and presses send inside WhatsApp — no
 * WhatsApp API, template approval or server call is involved.
 */

/** International digits for `wa.me`, e.g. `01788171717` → `8801788171717`. */
export function normalizeWhatsAppDigits(phone: string): string {
  return normalizePhone(phone);
}

/** The customer's first name, or "there" when the order has no name. */
function greetingName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "there";
  return trimmed.split(/\s+/)[0];
}

function statusUpdate(order: Order): string {
  const code = order.code;

  switch (order.status) {
    case "new":
      return `Thanks for your order from ${STORE_NAME}! Order ${code} has been received — we'll confirm it shortly.`;
    case "confirmed":
      return `Good news — your order ${code} is confirmed. We'll let you know as soon as it ships.`;
    case "packed":
      return `Your order ${code} is packed and getting ready for the courier. We'll update you again once it ships.`;
    case "shipped": {
      let line = `Your order ${code} has been shipped`;
      if (order.courier) line += ` with ${order.courier}`;
      line += ".";
      if (order.tracking_id) line += ` Tracking ID: ${order.tracking_id}.`;
      return line;
    }
    case "delivered":
      return `Your order ${code} has been delivered. Thank you for shopping with ${STORE_NAME} — we hope you love it!`;
    case "cancelled":
      return `Your order ${code} has been cancelled. If this was a mistake or you have any questions, please contact the store — we're happy to help.`;
    default:
      return `A quick update on your order ${code} — the status is now ${
        ORDER_STATUS_LABEL[order.status] ?? order.status
      }.`;
  }
}

/**
 * Friendly, short update for the customer. It never includes the delivery
 * address or ordered items, and only adds the private order link when the
 * order has a public token.
 */
export function orderUpdateMessage(order: Order): string {
  const lines = [`Hi ${greetingName(order.customer_name)}! 👋`, statusUpdate(order)];

  if (order.public_token) {
    lines.push(`View your order: ${SITE_URL}/order/${order.public_token}`);
  }

  return lines.join("\n\n");
}

/** `wa.me` link with the prefilled update, or null when there is no phone. */
export function orderWhatsAppHref(order: Order): string | null {
  const digits = normalizeWhatsAppDigits(order.phone);
  if (!digits) return null;

  return `https://wa.me/${digits}?text=${encodeURIComponent(orderUpdateMessage(order))}`;
}
