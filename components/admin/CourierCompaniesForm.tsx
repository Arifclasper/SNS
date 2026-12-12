"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  saveCourierCompanies,
  type CourierCompaniesState,
} from "@/app/admin/courier-actions";
import {
  MAX_COURIER_COMPANIES,
  MAX_COURIER_NAME_LENGTH,
} from "@/lib/settings";

function cleanName(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Save courier companies"}
    </button>
  );
}

export function CourierCompaniesForm({ companies }: { companies: string[] }) {
  const [state, formAction] = useActionState<CourierCompaniesState, FormData>(
    saveCourierCompanies,
    {},
  );
  const [names, setNames] = useState<string[]>(companies);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  const addCompany = () => {
    const name = cleanName(draft);
    if (!name) {
      setError("Type a courier company name first.");
      return;
    }
    if (name.length > MAX_COURIER_NAME_LENGTH) {
      setError(`Courier names can be at most ${MAX_COURIER_NAME_LENGTH} characters.`);
      return;
    }
    if (name.toLowerCase() === "other") {
      setError("Name the courier company explicitly — “Other” is not a company.");
      return;
    }
    if (names.some((entry) => entry.toLowerCase() === name.toLowerCase())) {
      setError("That courier company is already in the list.");
      return;
    }
    if (names.length >= MAX_COURIER_COMPANIES) {
      setError(`You can keep at most ${MAX_COURIER_COMPANIES} courier companies.`);
      return;
    }
    setNames((current) => [...current, name]);
    setDraft("");
    setError("");
  };

  const removeCompany = (index: number) => {
    setNames((current) => current.filter((_, position) => position !== index));
    setError("");
  };

  const moveCompany = (index: number, direction: -1 | 1) => {
    setNames((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setError("");
  };

  return (
    <form action={formAction} className="space-y-3">
      {(state.error || error) && (
        <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {state.error || error}
        </div>
      )}

      <input type="hidden" name="courier_companies" value={JSON.stringify(names)} />

      {names.length === 0 ? (
        <p className="rounded-[6px] border border-line bg-raised px-3 py-2 text-[12px] text-muted">
          No courier companies yet. Add at least one below.
        </p>
      ) : (
        <ol className="divide-y divide-line overflow-hidden rounded-[8px] border border-line">
          {names.map((name, index) => (
            <li key={`${name}-${index}`} className="flex items-center gap-2 bg-surface px-3 py-2">
              <span className="w-5 shrink-0 text-right text-[11px] tabular-nums text-muted">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">
                {name}
              </span>
              <button
                type="button"
                onClick={() => moveCompany(index, -1)}
                disabled={index === 0}
                className="btn btn-secondary btn-sm"
                aria-label={`Move ${name} up`}
                title="Move up"
              >
                ↑
              </button>
              <button
                type="button"
                onClick={() => moveCompany(index, 1)}
                disabled={index === names.length - 1}
                className="btn btn-secondary btn-sm"
                aria-label={`Move ${name} down`}
                title="Move down"
              >
                ↓
              </button>
              <button
                type="button"
                onClick={() => removeCompany(index)}
                className="btn btn-secondary btn-sm text-danger"
                aria-label={`Remove ${name}`}
                title="Remove"
              >
                ×
              </button>
            </li>
          ))}
        </ol>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[200px] flex-1">
          <label htmlFor="courier_name" className="label">
            Add a courier company
          </label>
          <input
            id="courier_name"
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              if (error) setError("");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addCompany();
              }
            }}
            maxLength={MAX_COURIER_NAME_LENGTH}
            className="input"
            placeholder="e.g. SA Paribahan"
            autoComplete="off"
          />
        </div>
        <button
          type="button"
          onClick={addCompany}
          disabled={names.length >= MAX_COURIER_COMPANIES}
          className="btn btn-secondary"
        >
          + Add company
        </button>
      </div>

      <p className="text-[11px] leading-relaxed text-muted">
        {names.length} of {MAX_COURIER_COMPANIES} companies · up to{" "}
        {MAX_COURIER_NAME_LENGTH} characters each. This list powers the order and
        manual-receipt courier selectors, the receipt layout and the admin filters.
        Existing orders keep the courier name they were saved with.
      </p>

      <Submit />
    </form>
  );
}
