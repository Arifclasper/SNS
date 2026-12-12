"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { saveReceiptNote } from "@/app/admin/store-extra-actions";
import type { AdminState } from "@/app/admin/actions";
import { RECEIPT_NOTE_MAX } from "@/lib/receipt-note";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Save receipt note"}
    </button>
  );
}

export function ReceiptNoteForm({ value }: { value: string }) {
  const [state, formAction] = useActionState<AdminState, FormData>(
    saveReceiptNote,
    {},
  );

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {state.error}
        </div>
      )}

      <div>
        <label htmlFor="receipt_note" className="label">
          Note on every receipt
        </label>
        <textarea
          id="receipt_note"
          name="receipt_note"
          rows={5}
          maxLength={RECEIPT_NOTE_MAX}
          defaultValue={value}
          className="input"
          placeholder="e.g. Thank you for shopping with us. Exchange within 3 days with the receipt."
        />
        <p className="mt-1 text-[11px] leading-relaxed text-muted">
          Leave blank to hide the note box on every receipt. Line breaks are kept.
        </p>
      </div>

      <Submit />
    </form>
  );
}
