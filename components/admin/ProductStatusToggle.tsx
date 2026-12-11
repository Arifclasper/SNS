"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { setProductStatusAction } from "@/app/admin/product-order-actions";

export function ProductStatusToggle({
  id,
  status,
  name,
  refreshOnSave = false,
  onStatusChange,
}: {
  id: string;
  status: string;
  name: string;
  refreshOnSave?: boolean;
  onStatusChange?: (status: "active" | "draft") => void;
}) {
  const [active, setActive] = useState(status === "active");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  useEffect(() => {
    setActive(status === "active");
  }, [status]);

  function toggle() {
    const next = active ? "draft" : "active";
    setError("");

    startTransition(async () => {
      try {
        const result = await setProductStatusAction(id, next);
        if (!result.ok) {
          setError(result.error);
          return;
        }

        setActive(next === "active");
        onStatusChange?.(next);
        if (refreshOnSave) router.refresh();
      } catch {
        setError("Could not update the product. Please try again.");
      }
    });
  }

  return (
    <div className="flex min-w-0 shrink-0 flex-col items-end gap-0.5">
      <button
        type="button"
        role="switch"
        aria-checked={active}
        aria-label={`${name}: ${active ? "Active" : "Inactive"}`}
        onClick={toggle}
        disabled={pending}
        className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2 text-[11px] font-semibold transition-colors disabled:cursor-wait disabled:opacity-60 ${
          active
            ? "border-brand bg-brand text-on-brand"
            : "border-line-strong bg-sunken text-muted"
        }`}
      >
        <span
          className={`relative h-3.5 w-6 shrink-0 rounded-full transition-colors ${
            active ? "bg-on-brand/30" : "bg-line-strong"
          }`}
          aria-hidden="true"
        >
          <span
            className={`absolute left-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-white shadow-sm transition-transform ${
              active ? "translate-x-2.5" : "translate-x-0"
            }`}
          />
        </span>
        <span>{active ? "Active" : "Inactive"}</span>
      </button>
      {error && (
        <p className="max-w-[20ch] text-right text-[10px] leading-tight text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
