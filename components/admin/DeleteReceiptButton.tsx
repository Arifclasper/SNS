"use client";

import { deleteManualReceipt } from "@/app/admin/actions";

export function DeleteReceiptButton({
  id,
  returnTo,
  label = "Delete receipt",
  compact = false,
}: {
  id: string;
  returnTo: string;
  label?: string;
  compact?: boolean;
}) {
  return (
    <form
      action={deleteManualReceipt}
      onSubmit={(event) => {
        if (
          !window.confirm(
            "Delete this receipt? Any stock it used will be returned to inventory and its linked income entry will be removed. This cannot be undone.",
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="return_to" value={returnTo} />
      {compact ? (
        <button
          type="submit"
          className="flex h-7 w-7 items-center justify-center rounded-[6px] text-muted transition-colors hover:bg-danger-soft hover:text-danger"
          aria-label={label}
          title={label}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 7h16" />
            <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" />
            <path d="M6.5 7l.9 12a2 2 0 0 0 2 1.9h5.2a2 2 0 0 0 2-1.9l.9-12" />
          </svg>
        </button>
      ) : (
        <button
          type="submit"
          className="btn btn-sm border border-danger/30 bg-white text-danger hover:bg-danger-soft"
        >
          {label}
        </button>
      )}
    </form>
  );
}
