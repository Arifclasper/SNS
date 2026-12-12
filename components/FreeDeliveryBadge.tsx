/**
 * Red "offer" treatment used wherever a delivery charge is zero because the
 * cart matched the owner's product-based free delivery offer.
 */
export function FreeDeliveryBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`whitespace-nowrap font-semibold text-danger ${className}`.trim()}
      aria-label="Free delivery offer"
    >
      <span aria-hidden="true">🔥</span> Free <span aria-hidden="true">🔥</span>
    </span>
  );
}
