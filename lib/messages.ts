import { Message, Setting, isObjectId, toObjectId } from "./models";
import { ready } from "./mongoose";
import { normalizePhone } from "./settings";

/**
 * Customer messages submitted from the storefront contact form.
 *
 * This is a small, self-contained inbox: nothing here touches orders, stock or
 * settings, and no external API is involved. The admin can mark a message read,
 * reply through a prefilled WhatsApp link, or permanently delete it.
 */

export type CustomerMessage = {
  id: string;
  name: string;
  phone: string;
  body: string;
  order_code: string | null;
  status: "new" | "read";
  created_at: string;
  read_at: string | null;
};

export type CreateCustomerMessageInput = {
  name: string;
  phone: string;
  body: string;
  order_code?: string | null;
};

export type CreateCustomerMessageResult =
  | { ok: true }
  | { ok: false; error: string };

export type ListMessagesQuery = {
  status?: "new" | "read" | "all";
  q?: string;
  page?: number;
  perPage?: number;
};

export type ListMessagesResult = {
  rows: CustomerMessage[];
  total: number;
  page: number;
  pages: number;
  unread: number;
};

const NAME_MIN = 2;
const NAME_MAX = 60;
const BODY_MIN = 5;
const BODY_MAX = 1000;
const ORDER_CODE_MAX = 40;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 3;
const DEFAULT_PER_PAGE = 30;

/** Escapes regex metacharacters so a search term is always treated literally. */
function escapedRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function like(value: string) {
  return { $regex: escapedRegex(value), $options: "i" };
}

/** Maps a Mongoose message document to the shape the pages consume. */
export function messageDTO(doc: any): CustomerMessage | undefined {
  if (!doc) return undefined;
  return {
    id: String(doc._id),
    name: doc.name,
    phone: doc.phone,
    body: doc.body,
    order_code: doc.order_code ?? null,
    status: doc.status === "read" ? "read" : "new",
    created_at: doc.created_at,
    read_at: doc.read_at ?? null,
  };
}

/**
 * Owner switch for the storefront contact form. Missing means enabled
 * (preserves the behaviour on databases created before this setting existed).
 */
export async function messagesEnabled(): Promise<boolean> {
  await ready();
  const setting = await Setting.findOne({ _id: "messages_enabled" }).lean();
  const value = (setting?.value as string | undefined)?.trim();
  return value !== "0";
}

/**
 * Validates and stores a storefront message. The phone is stored in
 * international digits so the WhatsApp reply link and rate limit always agree
 * on one format.
 */
export async function createCustomerMessage(
  input: CreateCustomerMessageInput,
): Promise<CreateCustomerMessageResult> {
  try {
    await ready();

    if (!(await messagesEnabled())) {
      return {
        ok: false,
        error:
          "Messages are paused right now. Please contact us on WhatsApp or by phone.",
      };
    }

    const name = String(input.name ?? "")
      .replace(/\s+/g, " ")
      .trim();
    const body = String(input.body ?? "").trim();
    const phone = normalizePhone(input.phone);
    const rawOrderCode = String(input.order_code ?? "").trim();
    const orderCode = rawOrderCode || null;

    if (name.length < NAME_MIN || name.length > NAME_MAX) {
      return { ok: false, error: "Enter your name (2–60 characters)." };
    }
    if (!phone || phone.length < 10 || phone.length > 15) {
      return {
        ok: false,
        error: "Enter a valid phone number so we can reply to you.",
      };
    }
    if (body.length < BODY_MIN || body.length > BODY_MAX) {
      return { ok: false, error: "Write a message between 5 and 1000 characters." };
    }
    if (orderCode && orderCode.length > ORDER_CODE_MAX) {
      return { ok: false, error: "The order number is too long." };
    }

    // At most three messages from the same phone in a rolling ten-minute
    // window. `created_at` is an ISO string, so lexicographic comparison is
    // also chronological comparison.
    const since = new Date(Date.now() - RATE_LIMIT_WINDOW_MS).toISOString();
    const recent = await Message.countDocuments({
      phone,
      created_at: { $gte: since },
    });
    if (recent >= RATE_LIMIT_MAX) {
      return {
        ok: false,
        error:
          "You have sent a few messages already. Please wait a little before sending another.",
      };
    }

    await Message.create({
      name,
      phone,
      body,
      order_code: orderCode,
      status: "new",
      created_at: new Date().toISOString(),
      read_at: null,
    });

    return { ok: true };
  } catch (error) {
    console.error("Could not save customer message", error);
    return {
      ok: false,
      error:
        "Your message could not be sent right now. Please try again or contact us on WhatsApp.",
    };
  }
}

/** Paginated inbox, newest first, with the total unread count for the header. */
export async function listMessages(
  query: ListMessagesQuery = {},
): Promise<ListMessagesResult> {
  await ready();

  const filter: Record<string, any> = {};
  if (query.status === "new" || query.status === "read") {
    filter.status = query.status;
  }

  const q = query.q?.trim() ?? "";
  if (q) {
    const clauses: Record<string, any>[] = [
      { name: like(q) },
      { phone: like(q) },
      { order_code: like(q) },
    ];

    // The list shows phone numbers formatted ("+880 1618-620992"), so an admin
    // may paste one straight into search. Match its normalized digit form too.
    const digits = q.replace(/\D/g, "");
    if (digits.length >= 4) {
      const normalized = normalizePhone(digits);
      if (normalized && normalized !== q) {
        clauses.push({ phone: like(normalized) });
      }
    }

    filter.$or = clauses;
  }

  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const perPage = Math.min(
    100,
    Math.max(1, Math.trunc(query.perPage ?? DEFAULT_PER_PAGE)),
  );

  const [total, docs, unread] = await Promise.all([
    Message.countDocuments(filter),
    Message.find(filter)
      .sort({ created_at: -1, _id: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage)
      .lean(),
    Message.countDocuments({ status: "new" }),
  ]);

  const rows = (docs as any[])
    .map((doc) => messageDTO(doc))
    .filter((row): row is CustomerMessage => Boolean(row));

  return {
    rows,
    total,
    page,
    pages: Math.max(1, Math.ceil(total / perPage)),
    unread,
  };
}

export async function getMessage(id: string): Promise<CustomerMessage | undefined> {
  await ready();
  if (!isObjectId(id)) return undefined;
  const doc = await Message.findOne({ _id: toObjectId(id) }).lean();
  return messageDTO(doc);
}

/** Marks one message read (or unread); returns false for an unknown id. */
export async function markMessageRead(id: string, read = true): Promise<boolean> {
  await ready();
  if (!isObjectId(id)) return false;

  const result = await Message.updateOne(
    { _id: toObjectId(id) },
    {
      $set: {
        status: read ? "read" : "new",
        read_at: read ? new Date().toISOString() : null,
      },
    },
  );

  return (result.modifiedCount ?? 0) > 0;
}

/** Permanently removes the stored copy of one message. */
export async function deleteMessage(id: string): Promise<boolean> {
  await ready();
  if (!isObjectId(id)) return false;

  const result = await Message.deleteOne({ _id: toObjectId(id) });
  return (result.deletedCount ?? 0) > 0;
}

export async function unreadMessageCount(): Promise<number> {
  await ready();
  const count = await Message.countDocuments({ status: "new" });
  return count;
}
