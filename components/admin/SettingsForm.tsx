"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { saveSettings, type AdminState } from "@/app/admin/actions";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Save settings"}
    </button>
  );
}

export function SettingsForm({
  shippingFee,
  shippingFeeOutside,
  freeThreshold,
  freeEnabled,
}: {
  shippingFee: number;
  shippingFeeOutside: number;
  freeThreshold: number;
  freeEnabled: boolean;
}) {
  const [state, formAction] = useActionState<AdminState, FormData>(saveSettings, {});

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {state.error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="shipping_fee" className="label">
            Inside Dhaka delivery fee (৳)
          </label>
          <input
            id="shipping_fee"
            name="shipping_fee"
            type="number"
            min="0"
            step="1"
            defaultValue={shippingFee}
            className="input tabular-nums"
          />
        </div>
        <div>
          <label htmlFor="shipping_fee_outside" className="label">
            Outside Dhaka delivery fee (৳)
          </label>
          <input
            id="shipping_fee_outside"
            name="shipping_fee_outside"
            type="number"
            min="0"
            step="1"
            defaultValue={shippingFeeOutside}
            className="input tabular-nums"
          />
        </div>
        <div>
          <label htmlFor="free_shipping_threshold" className="label">
            Free delivery over (৳)
          </label>
          <input
            id="free_shipping_threshold"
            name="free_shipping_threshold"
            type="number"
            min="0"
            step="1"
            defaultValue={freeThreshold}
            className="input tabular-nums"
          />
          <p className="mt-1 text-[11px] text-muted">
            Used only when free delivery is enabled below.
          </p>
        </div>
        <div className="flex items-end">
          <label className="flex items-center gap-2 pb-2 text-[13px] text-ink">
            <input
              type="checkbox"
              name="free_shipping_enabled"
              defaultChecked={freeEnabled}
              className="h-4 w-4 accent-brand"
            />
            Enable free delivery
          </label>
        </div>
      </div>

      <Submit />
    </form>
  );
}
