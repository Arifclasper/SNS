"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  saveSuggestionSettings,
  type SuggestionState,
} from "@/app/admin/suggestion-actions";
import {
  ProductMultiPicker,
  type ProductPickerOption,
} from "@/components/admin/ProductMultiPicker";
import { MAX_PRODUCT_SUGGESTIONS } from "@/lib/suggestions";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Save suggestions"}
    </button>
  );
}

export function SuggestionSettingsForm({
  products,
  enabled,
  productIds,
}: {
  products: ProductPickerOption[];
  enabled: boolean;
  productIds: string[];
}) {
  const [state, formAction] = useActionState<SuggestionState, FormData>(
    saveSuggestionSettings,
    {},
  );
  const [showSuggestions, setShowSuggestions] = useState(enabled);
  const [chosen, setChosen] = useState<string[]>(productIds);

  return (
    <form action={formAction} className="mt-4 space-y-4">
      {state.error && (
        <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {state.error}
        </div>
      )}

      <div>
        <label
          htmlFor="suggestion-settings-enabled"
          className="flex items-center gap-2 text-[13px] font-medium text-ink"
        >
          <input
            id="suggestion-settings-enabled"
            type="checkbox"
            checked={showSuggestions}
            onChange={(event) => setShowSuggestions(event.target.checked)}
            className="h-4 w-4 accent-brand"
          />
          Show suggestion boxes
        </label>
        <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
          Selected products appear in the cart&apos;s &ldquo;Add more for you&rdquo;
          strip and on product pages. If suggestions are on but none are selected,
          automatic suggestions are used.
        </p>
      </div>

      <ProductMultiPicker
        products={products}
        value={chosen}
        onChange={setChosen}
        max={MAX_PRODUCT_SUGGESTIONS}
        label="Suggested products"
        hint="Pick products in the order they should appear. If you leave this empty, automatic suggestions are used."
        emptyText="No products selected — automatic suggestions will be used when enabled."
        searchPlaceholder="Search products…"
      />

      <input
        type="hidden"
        name="product_suggestions"
        value={JSON.stringify({
          enabled: showSuggestions,
          productIds: chosen,
        })}
      />

      <div className="border-t border-line pt-4">
        <Submit />
      </div>
    </form>
  );
}
