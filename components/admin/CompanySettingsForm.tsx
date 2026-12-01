"use client";

import { useFormStatus } from "react-dom";
import { saveCompanySettings } from "@/app/admin/actions";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Save company"}
    </button>
  );
}

export function CompanySettingsForm({ defaultValue }: { defaultValue: string }) {
  return (
    <form action={saveCompanySettings} className="space-y-4">
      <div>
        <label htmlFor="store_name" className="label">
          Company name
        </label>
        <input
          id="store_name"
          name="store_name"
          type="text"
          maxLength={80}
          required
          defaultValue={defaultValue}
          className="input"
          placeholder="e.g. SNS Collection"
        />
        <p className="mt-1 text-[11px] text-muted">
          Shown in the header, footer, receipts and browser title.
        </p>
      </div>

      <Submit />
    </form>
  );
}
