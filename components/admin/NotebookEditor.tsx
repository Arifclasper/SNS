"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import {
  saveNotebookEntry,
  type NotebookState,
} from "@/app/admin/notebook-actions";
import { STORE_DATE_LOCALE, STORE_NUMBER_LOCALE } from "@/lib/config";
import { STORE_TIME_ZONE } from "@/lib/utils";

const MAX_CHARS = 5000;

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Save today's page"}
    </button>
  );
}

function formatSavedAt(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(STORE_DATE_LOCALE, {
    timeZone: STORE_TIME_ZONE,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function NotebookEditor({
  initialBody,
  initialSavedAt,
}: {
  initialBody: string;
  initialSavedAt: string | null;
}) {
  const router = useRouter();
  const [state, formAction] = useActionState<NotebookState, FormData>(
    saveNotebookEntry,
    {},
  );
  const [body, setBody] = useState(initialBody);
  const refreshedFor = useRef<string | null>(null);

  // Refresh once per successful save so today's card and the past-pages list
  // pick up the new timestamp without wiping what is being typed.
  useEffect(() => {
    if (!state.ok || !state.savedAt) return;
    if (refreshedFor.current === state.savedAt) return;
    refreshedFor.current = state.savedAt;
    router.refresh();
  }, [state.ok, state.savedAt, router]);

  const justSaved = Boolean(state.ok && state.savedAt);
  const savedAt = state.savedAt ?? initialSavedAt;
  const savedLabel = savedAt ? formatSavedAt(savedAt) : "";
  const nearLimit = body.length >= MAX_CHARS - 200;

  return (
    <form action={formAction} className="space-y-3">
      <div>
        <label
          htmlFor="notebook_body"
          className="pookie-title block text-[20px] leading-snug text-brand-ink"
        >
          Today&apos;s page
        </label>
        <p className="mb-2 mt-0.5 text-[11px] leading-relaxed text-muted">
          Thoughts, reminders, little wins — whatever today needs.
        </p>
        <textarea
          id="notebook_body"
          name="body"
          rows={10}
          maxLength={MAX_CHARS}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          className="input resize-y border-line-strong/80 bg-surface/80 font-brand-serif text-[16px] leading-8 text-ink placeholder:italic placeholder:text-muted/70 focus:bg-surface"
          placeholder="Dear diary… / Today I'm grateful for… / Remember to…"
          aria-describedby="notebook_body_count"
        />
      </div>

      {state.error && (
        <p
          role="alert"
          className="rounded-[6px] border border-danger/25 bg-danger-soft px-3 py-2 text-[12px] text-danger"
        >
          {state.error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p
          id="notebook_body_count"
          className={`text-[11px] tabular-nums ${
            nearLimit ? "text-warning" : "text-muted"
          }`}
        >
          {body.length.toLocaleString(STORE_NUMBER_LOCALE)} /{" "}
          {MAX_CHARS.toLocaleString(STORE_NUMBER_LOCALE)} characters
        </p>

        <div className="flex flex-wrap items-center gap-3">
          {savedLabel && (
            <span
              className={`text-[11px] ${
                justSaved ? "font-medium text-success" : "text-muted"
              }`}
            >
              {justSaved ? "Saved at" : "Last saved"} {savedLabel}
            </span>
          )}
          <SubmitButton />
        </div>
      </div>
    </form>
  );
}
