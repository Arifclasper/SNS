"use client";

import Link from "next/link";
import { BookingReminder } from "./BookingReminder";
import { CartSuggestions } from "./CartSuggestions";
import { useCart } from "./CartProvider";
import { FreeDeliveryBadge } from "./FreeDeliveryBadge";
import { QuantityStepper } from "./QuantityStepper";
import { ProductArt } from "./ProductArt";
import { cartLineKey, money } from "@/lib/utils";
import { shippingForZone, type DeliveryFees } from "@/lib/delivery";
import { deliveryOfferApplies, type DeliveryOffer } from "@/lib/delivery-offer";
import type { StoreContact } from "@/lib/settings";
import type { CartSuggestion } from "@/lib/types";

function TrashIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d="M4 7h16" />
      <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" />
      <path d="M6.5 7l.9 12a2 2 0 0 0 2 1.9h5.2a2 2 0 0 0 2-1.9l.9-12" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  );
}

export function CartView({
  fees,
  contact,
  suggestions,
  suggestionLimit,
  deliveryOffer,
}: {
  fees: DeliveryFees;
  contact: StoreContact;
  suggestions: CartSuggestion[];
  suggestionLimit: number;
  deliveryOffer: DeliveryOffer;
}) {
  const { lines, ready, setQty, remove, subtotal } = useCart();

  if (!ready) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-16">
        <div className="h-8 w-40 animate-pulse rounded bg-sunken" />
        <div className="mt-8 h-40 animate-pulse rounded-[10px] bg-sunken" />
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-20 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-sunken">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-muted">
            <path d="M3 6h18l-1.5 11.5a2 2 0 0 1-2 1.5h-11a2 2 0 0 1-2-1.5L3 6Z" />
            <path d="M8 6a4 4 0 0 1 8 0" />
          </svg>
        </div>
        <h1 className="mt-6 font-display text-3xl text-ink">Your cart is empty</h1>
        <p className="mx-auto mt-2 max-w-[40ch] text-[14px] text-muted">
          Nothing in here yet. Have a look at the collection — it is small on purpose.
        </p>
        <Link href="/products" className="btn btn-primary mt-8">
          Browse products
        </Link>
      </div>
    );
  }

  const offerFree = deliveryOfferApplies(deliveryOffer, lines);
  const shipping = shippingForZone(fees, "dhaka", subtotal, offerFree);
  const total = subtotal + shipping;

  return (
    <div className="mx-auto max-w-[1080px] px-5 py-12">
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="font-display text-[34px] font-semibold text-ink">Your cart</h1>
        <Link href="/products" className="text-[13px] text-muted link-underline hover:text-ink">
          Continue shopping
        </Link>
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_340px]">
        <div className="border-t border-line">
          {lines.map((line) => {
            const lineId = cartLineKey(line.productId, line.size, line.colorId);
            return (
            <div key={lineId} className="flex gap-4 border-b border-line py-5">
              <Link
                href={`/product/${line.slug}`}
                className="h-[88px] w-[88px] shrink-0 overflow-hidden rounded-[12px] border border-line bg-raised"
              >
                <ProductArt name={line.name} image={line.image} />
              </Link>

              <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <Link
                    href={`/product/${line.slug}`}
                    className="line-clamp-2 text-[14px] font-medium text-ink hover:text-brand"
                  >
                    {line.name}
                  </Link>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-muted">
                    <span>
                      {line.sku}
                      {line.color ? ` · ${line.color}` : ""}
                      {line.size ? ` · Size ${line.size}` : ""} · {money(line.price)} each
                    </span>
                    {line.preorder && (
                      <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-semibold text-warning">
                        Pre-order
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-4 sm:gap-5">
                  <QuantityStepper
                    value={line.qty}
                    onChange={(qty) => setQty(lineId, qty)}
                    compact
                  />
                  <div className="flex min-w-[5.5rem] flex-col items-end gap-1.5">
                    <span className="text-[14px] font-semibold tabular-nums text-ink">
                      {money(line.price * line.qty)}
                    </span>
                    <button
                      type="button"
                      onClick={() => remove(lineId)}
                      className="flex h-8 items-center gap-1.5 rounded-[6px] px-1.5 text-[12px] text-muted transition-colors hover:bg-danger-soft hover:text-danger focus-visible:bg-danger-soft focus-visible:text-danger"
                      aria-label={`Remove ${line.name} from cart`}
                    >
                      <TrashIcon />
                      <span className="hidden sm:inline">Remove</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
            );
          })}
          <div className="mt-5 lg:hidden">
            <div className="flex items-baseline justify-between">
              <span className="text-[13px] font-medium">
                {shipping === 0 ? "Total" : "Estimated total"}
              </span>
              <span className="font-display text-2xl font-semibold tabular-nums text-ink">
                {money(total)}
              </span>
            </div>
            <Link
              href="/checkout"
              className="btn btn-primary btn-lg mt-3 w-full"
            >
              Continue to checkout
            </Link>
          </div>

          <CartSuggestions
            suggestions={suggestions}
            limit={suggestionLimit}
          />
        </div>

        <aside>
          <div className="card sticky top-[150px] p-6">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.1em] text-muted">
              Order summary
            </h2>

            <dl className="mt-4 space-y-2.5 text-[13px]">
              <div className="flex justify-between">
                <dt className="text-muted">Subtotal</dt>
                <dd className="font-medium tabular-nums">{money(subtotal)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Delivery</dt>
                <dd className="text-right font-medium tabular-nums">
                  {shipping === 0 ? (
                    offerFree ? (
                      <FreeDeliveryBadge />
                    ) : (
                      "Free"
                    )
                  ) : (
                    `From ${money(fees.dhaka)}`
                  )}
                  {shipping > 0 && (
                    <span className="mt-0.5 block text-[11px] font-normal text-muted">
                      {money(fees.dhaka)} inside Dhaka · {money(fees.outside)} outside
                    </span>
                  )}
                </dd>
              </div>
            </dl>

            {fees.freeEnabled && shipping > 0 && !offerFree && (
              <p className="mt-3 rounded-[6px] bg-raised px-3 py-2 text-[12px] text-muted">
                Add {money(fees.freeThreshold - subtotal)} more for free delivery.
              </p>
            )}

            <div className="mt-4 flex items-baseline justify-between border-t border-line pt-4">
              <span className="text-[13px] font-medium">
                {shipping === 0 ? "Total" : "Estimated total"}
              </span>
              <span className="font-display text-2xl font-semibold tabular-nums text-ink">
                {money(total)}
              </span>
            </div>

            {shipping > 0 && (
              <p className="mt-1 text-right text-[11px] text-muted">
                Final delivery charge is set by your area at checkout.
              </p>
            )}

            <div className="mt-5">
              <BookingReminder compact contact={contact} />
            </div>

            <Link
              href="/checkout"
              className="btn btn-primary btn-lg mt-4 hidden w-full lg:inline-flex"
            >
              Continue to checkout
            </Link>

            {contact.bookingWarning.cartFootnote && (
              <p className="mt-3 text-center text-[11px] text-muted">
                {contact.bookingWarning.cartFootnote}
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
