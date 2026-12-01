"use client";

import { useFormStatus } from "react-dom";
import { deleteOrderAction } from "@/app/admin/actions";

export function DeleteOrderButton({
  id,
  code,
  returnTo,
}: {
  id: string;
  code?: string;
  returnTo: string;
}) {
  const label = code ?? id;

  return (
    <form
      action={deleteOrderAction}
      onSubmit={(event) => {
        if (
          !window.confirm(
            `Delete order ${label}? Stock will be returned and the sale removed. This cannot be undone.`,
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="return_to" value={returnTo} />
      <DeleteButton label={label} />
    </form>
  );
}

function DeleteButton({ label }: { label: string }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="flex h-7 w-7 items-center justify-center rounded-[6px] text-muted transition-colors hover:bg-danger-soft hover:text-danger disabled:cursor-not-allowed disabled:opacity-50"
      aria-label={`Delete order ${label}`}
      title={`Delete order ${label} permanently`}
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
  );
}
