import Link from "next/link";
import { setMessagesEnabledAction } from "@/app/admin/message-actions";
import { CallLink } from "@/components/admin/CallLink";
import { MessageAdminActions } from "@/components/admin/MessageAdminActions";
import { PageHeader } from "@/components/admin/PageHeader";
import { STORE_NAME } from "@/lib/config";
import {
  listMessages,
  messagesEnabled,
  type CustomerMessage,
} from "@/lib/messages";
import { getSettings } from "@/lib/queries";
import { formatPhone, normalizePhone } from "@/lib/settings";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "Messages" };

/** Greeting plus a short quote of the customer's own message. */
function whatsappReplyHref(
  message: CustomerMessage,
  storeName: string,
): string | null {
  const digits = normalizePhone(message.phone);
  if (!digits) return null;

  const firstName = message.name.trim().split(/\s+/)[0] || "there";
  const flat = message.body.replace(/\s+/g, " ").trim();
  const excerpt = flat.length > 140 ? `${flat.slice(0, 139)}…` : flat;
  const reference = message.order_code
    ? `About order ${message.order_code} — how can we help?`
    : "How can we help?";

  const text = [
    `Hi ${firstName}! Thanks for your message to ${storeName}.`,
    `You wrote: “${excerpt}”`,
    reference,
  ].join("\n\n");

  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

type StatusFilter = "all" | "new" | "read";

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const status: StatusFilter =
    sp.status === "new" || sp.status === "read" ? sp.status : "all";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const page = Math.max(1, Number(sp.page) || 1);

  const [result, settings, acceptingMessages] = await Promise.all([
    listMessages({
      status,
      q,
      page,
    }),
    getSettings(),
    messagesEnabled(),
  ]);

  const storeName = settings.store_name?.trim() || STORE_NAME;

  const tabHref = (value: StatusFilter) => {
    const params = new URLSearchParams();
    if (value !== "all") params.set("status", value);
    if (q) params.set("q", q);
    return `/admin/messages${params.toString() ? `?${params}` : ""}`;
  };

  const pageHref = (n: number) => {
    const params = new URLSearchParams();
    if (status !== "all") params.set("status", status);
    if (q) params.set("q", q);
    if (n > 1) params.set("page", String(n));
    return `/admin/messages${params.toString() ? `?${params}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Messages"
        description="Messages sent from the storefront contact form. Reply on WhatsApp, mark them read, or delete them."
        action={
          <span
            className={`pill ${
              result.unread > 0
                ? "bg-brand-soft text-brand-ink"
                : "bg-raised text-muted"
            }`}
          >
            {result.unread} unread
          </span>
        }
      />

      <section className="card mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="text-[13px] font-semibold text-ink">Contact form</h2>
          <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
            {acceptingMessages
              ? "Customers can send messages from the storefront contact page."
              : "The contact form is paused. The Contact page still shows your WhatsApp and phone details."}
          </p>
        </div>
        <form action={setMessagesEnabledAction} className="flex items-center gap-2">
          <input
            type="hidden"
            name="enabled"
            value={acceptingMessages ? "0" : "1"}
          />
          <span
            className={`pill ${
              acceptingMessages ? "bg-success-soft text-success" : "bg-sunken text-muted"
            }`}
          >
            {acceptingMessages ? "On" : "Paused"}
          </span>
          <button
            type="submit"
            className={`btn btn-sm ${
              acceptingMessages
                ? "border border-line-strong bg-white text-ink-soft hover:bg-raised"
                : "btn-primary"
            }`}
          >
            {acceptingMessages ? "Pause messages" : "Turn messages on"}
          </button>
        </form>
      </section>

      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        {(
          [
            ["all", "All"],
            ["new", "New"],
            ["read", "Read"],
          ] as const
        ).map(([value, label]) => (
          <Link
            key={value}
            href={tabHref(value)}
            className={`rounded-[6px] px-3 py-1.5 text-[12px] font-medium ${
              status === value ? "bg-ink text-white" : "text-ink-soft hover:bg-raised"
            }`}
          >
            {label}
          </Link>
        ))}

        <form className="ml-auto flex items-center gap-2" action="/admin/messages">
          {status !== "all" && <input type="hidden" name="status" value={status} />}
          <input
            name="q"
            defaultValue={q}
            className="input h-8 w-[210px] text-[12px]"
            placeholder="Name, phone or order…"
            aria-label="Search messages"
          />
          <button type="submit" className="btn btn-secondary btn-sm h-8">
            Search
          </button>
        </form>
      </div>

      {result.rows.length === 0 ? (
        <div className="card px-5 py-16 text-center">
          <p className="font-display text-xl text-ink">
            {q || status !== "all" ? "No matching messages" : "No messages yet"}
          </p>
          <p className="mt-1 text-[12px] text-muted">
            {q || status !== "all"
              ? "Try a different filter or search term."
              : "When a customer sends a message from the contact page it will appear here."}
          </p>
          {(q || status !== "all") && (
            <Link href="/admin/messages" className="btn btn-secondary btn-sm mt-4">
              Clear filters
            </Link>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {result.rows.map((message) => {
            const phoneDigits = normalizePhone(message.phone);
            const phoneLabel = formatPhone(message.phone) || message.phone;
            const replyHref = whatsappReplyHref(message, storeName);
            const read = message.status === "read";
            const readLabel = read
              ? message.read_at
                ? `Read ${formatDateTime(message.read_at)}`
                : "Read"
              : "Not read yet";

            return (
              <li key={message.id} className="card p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <p className="text-[14px] font-semibold text-ink">{message.name}</p>
                    <span
                      className={`pill ${
                        read
                          ? "bg-sunken text-muted"
                          : "bg-brand-soft text-brand-ink"
                      }`}
                    >
                      {read ? "Read" : "New"}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted">
                    Received {formatDateTime(message.created_at)}
                  </p>
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                  {phoneDigits ? (
                    <a
                      href={`tel:+${phoneDigits}`}
                      className="tabular-nums transition-colors hover:text-ink"
                    >
                      {phoneLabel}
                    </a>
                  ) : (
                    <span className="tabular-nums">{phoneLabel}</span>
                  )}
                  <CallLink phone={message.phone} compact />
                  {message.order_code && (
                    <Link
                      href={`/admin/orders?q=${encodeURIComponent(message.order_code)}`}
                      className="font-mono text-[11px] font-medium text-brand transition-colors hover:text-brand-hover"
                    >
                      Order {message.order_code}
                    </Link>
                  )}
                </div>

                <p className="mt-3 whitespace-pre-line break-words text-[13px] leading-relaxed text-ink-soft">
                  {message.body}
                </p>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                  <p className="text-[10px] text-muted">{readLabel}</p>
                  <MessageAdminActions
                    id={message.id}
                    name={message.name}
                    status={message.status}
                    whatsappHref={replyHref}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {result.pages > 1 && (
        <nav className="mt-5 flex items-center justify-between" aria-label="Pagination">
          <p className="text-[12px] text-muted">
            Page {result.page} of {result.pages}
          </p>
          <div className="flex items-center gap-1">
            {Array.from({ length: result.pages }, (_, index) => index + 1).map((n) => (
              <Link
                key={n}
                href={pageHref(n)}
                aria-current={n === result.page ? "page" : undefined}
                className={`flex h-8 min-w-8 items-center justify-center rounded-[6px] px-2 text-[12px] font-medium ${
                  n === result.page ? "bg-ink text-white" : "text-ink-soft hover:bg-raised"
                }`}
              >
                {n}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </>
  );
}
