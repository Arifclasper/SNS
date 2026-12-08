"use client";

import { useFormStatus } from "react-dom";
import {
  deleteMessageAction,
  setMessageReadAction,
} from "@/app/admin/message-actions";

function ActionButton({
  children,
  pendingLabel = "Working…",
  className,
  title,
  ariaLabel,
}: {
  children: React.ReactNode;
  pendingLabel?: string;
  className: string;
  title?: string;
  ariaLabel?: string;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      title={title}
      aria-label={ariaLabel}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}

export function MessageAdminActions({
  id,
  name,
  status,
  whatsappHref,
}: {
  id: string;
  name: string;
  status: "new" | "read";
  whatsappHref?: string | null;
}) {
  const read = status === "read";

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {whatsappHref && (
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-secondary btn-sm"
          title={`Reply to ${name} on WhatsApp`}
          aria-label={`Reply to ${name} on WhatsApp`}
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.08-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.44-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.87 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.7.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.42-.07-.12-.27-.2-.57-.34M12.05 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26C2.16 6.46 6.6 2.02 12.05 2.02c2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.89 6.99c0 5.45-4.43 9.89-9.88 9.89m8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.69 1.45h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.16-3.48-8.4" />
          </svg>
          Reply on WhatsApp
        </a>
      )}

      <form action={setMessageReadAction}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="read" value={read ? "0" : "1"} />
        <ActionButton
          className="btn btn-secondary btn-sm"
          pendingLabel="Saving…"
          title={read ? "Mark this message unread" : "Mark this message read"}
          ariaLabel={`${read ? "Mark unread" : "Mark read"} message from ${name}`}
        >
          {read ? "Mark unread" : "Mark read"}
        </ActionButton>
      </form>

      <form
        action={deleteMessageAction}
        onSubmit={(event) => {
          if (
            !window.confirm(
              `Delete the message from ${name}? This permanently removes the stored copy from the inbox. This cannot be undone.`,
            )
          ) {
            event.preventDefault();
          }
        }}
      >
        <input type="hidden" name="id" value={id} />
        <ActionButton
          className="btn btn-sm border border-danger/30 bg-white text-danger hover:bg-danger-soft"
          pendingLabel="Deleting…"
          title={`Delete the message from ${name}`}
          ariaLabel={`Delete message from ${name}`}
        >
          Delete
        </ActionButton>
      </form>
    </div>
  );
}
