"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { saveFooterSettings, type AdminState } from "@/app/admin/actions";
import type { FooterContent } from "@/lib/settings";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Save footer"}
    </button>
  );
}

export function FooterSettingsForm({ values }: { values: FooterContent }) {
  const [state, formAction] = useActionState<AdminState, FormData>(
    saveFooterSettings,
    {},
  );

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {state.error}
        </div>
      )}

      <div className="space-y-4">
        <div>
          <h3 className="text-[12px] font-semibold text-ink">Help column</h3>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
            Plain text only, one line each. Leave a line blank to hide it. Line 4 is a spare
            slot.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {values.helpLines.map((line, index) => {
            const field = `footer_help_${index + 1}`;
            return (
              <div key={field}>
                <label htmlFor={field} className="label">
                  {index === 3 ? "Help line 4 (optional)" : `Help line ${index + 1}`}
                </label>
                <input
                  id={field}
                  name={field}
                  type="text"
                  maxLength={80}
                  defaultValue={line}
                  className="input"
                />
              </div>
            );
          })}
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <h3 className="text-[12px] font-semibold text-ink">Ordering column</h3>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
            The button always links to the products page. Leave the label blank to hide it.
          </p>
        </div>

        <div>
          <label htmlFor="footer_ordering_heading" className="label">
            Heading
          </label>
          <input
            id="footer_ordering_heading"
            name="footer_ordering_heading"
            type="text"
            maxLength={40}
            defaultValue={values.orderingHeading}
            className="input"
          />
        </div>

        <div>
          <label htmlFor="footer_ordering_text" className="label">
            Text
          </label>
          <textarea
            id="footer_ordering_text"
            name="footer_ordering_text"
            rows={3}
            maxLength={400}
            defaultValue={values.orderingText}
            className="input"
          />
        </div>

        <div>
          <label htmlFor="footer_ordering_cta" className="label">
            Button label
          </label>
          <input
            id="footer_ordering_cta"
            name="footer_ordering_cta"
            type="text"
            maxLength={40}
            defaultValue={values.orderingButtonLabel}
            className="input"
          />
        </div>
      </div>

      <Submit />
    </form>
  );
}
