"use client";

import { useEffect } from "react";
import { markOrderSeenAction } from "@/app/admin/order-seen-actions";

/** One-shot marker: visiting this page clears the dashboard alarm dot. */
export function MarkOrderSeen({ orderId }: { orderId: string }) {
  useEffect(() => {
    void markOrderSeenAction(orderId);
  }, [orderId]);

  return null;
}
