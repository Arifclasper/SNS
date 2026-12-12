"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { placeOrder, type CheckoutState } from "@/app/(shop)/actions";
import { BookingReminder } from "./BookingReminder";
import { useCart } from "./CartProvider";
import { FreeDeliveryBadge } from "./FreeDeliveryBadge";
import { MetaInitiateCheckout } from "@/components/MetaInitiateCheckout";
import { PaymentNotice } from "./PaymentNotice";
import { ProductArt } from "./ProductArt";
import { cartLineKey, money } from "@/lib/utils";
import { shippingForZone, type DeliveryFees, type DeliveryZone } from "@/lib/delivery";
import { deliveryOfferApplies, type DeliveryOffer } from "@/lib/delivery-offer";
import type { StoreContact } from "@/lib/settings";

const initial: CheckoutState = {};

function SubmitButton({ placed }: { placed: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={`btn btn-primary btn-lg w-full ${placed ? "order-splash" : ""}`}
      disabled={pending || placed}
    >
      {placed ? (
        "✓ Order placed"
      ) : pending ? (
        "Placing order…"
      ) : (
        <>
          <span className="text-[11px] font-semibold opacity-70">1.</span>
          Place order
        </>
      )}
    </button>
  );
}

function Field({
  label,
  name,
  error,
  ...props
}: {
  label: string;
  name: string;
  error?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={name} className="label">
        {label}
      </label>
      <input
        id={name}
        name={name}
        className="input"
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${name}-error` : undefined}
        {...props}
      />
      {error && (
        <p id={`${name}-error`} className="mt-1 text-[12px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function CheckoutForm({
  fees,
  contact,
  deliveryOffer,
}: {
  fees: DeliveryFees;
  contact: StoreContact;
  deliveryOffer: DeliveryOffer;
}) {
  const [state, formAction] = useActionState(placeOrder, initial);
  const { lines, ready, subtotal, clear } = useCart();
  const [zone, setZone] = useState<DeliveryZone>("dhaka");
  const router = useRouter();
  const cleared = useRef(false);

  useEffect(() => {
    const token = state.token;
    if (!state.ok || !token) return;

    if (!cleared.current) {
      cleared.current = true;
      clear();
    }

    const timer = window.setTimeout(() => {
      router.push(`/order/${encodeURIComponent(token)}?placed=1&pay=1#pay`);
    }, 1100);

    return () => window.clearTimeout(timer);
  }, [state.ok, state.token, clear, router]);

  if (ready && lines.length === 0 && !state.ok) {
    return (
      <div className="mx-auto max-w-[560px] px-5 py-20 text-center">
        <h1 className="font-display text-3xl text-ink">Nothing to check out</h1>
        <p className="mt-2 text-[14px] text-muted">Add something to your cart first.</p>
        <Link href="/products" className="btn btn-primary mt-8">
          Browse products
        </Link>
      </div>
    );
  }

  const offerFree = deliveryOfferApplies(deliveryOffer, lines);
  const freeDelivery = offerFree || (fees.freeEnabled && subtotal >= fees.freeThreshold);
  const shipping = shippingForZone(fees, zone, subtotal, offerFree);
  const total = subtotal + shipping;
  const hasPreorder = lines.some((line) => line.preorder);
  const checkoutHint = contact.bookingWarning.checkoutHint.trim();

  return (
    <div className="mx-auto max-w-[1080px] px-4 py-8 sm:px-5 sm:py-12">
      <nav className="flex items-center gap-2 text-[12px] text-muted">
        <Link href="/cart" className="hover:text-ink">
          Cart
        </Link>
        <span className="text-line-strong">/</span>
        <span className="text-ink">Checkout</span>
      </nav>

      <h1 className="mt-4 font-display text-[34px] font-semibold text-ink">Checkout</h1>
      {contact.onlinePaymentEnabled ? (
        checkoutHint ? (
          <p className="mt-1 text-[13px] text-muted">{checkoutHint}</p>
        ) : null
      ) : (
        <p className="mt-1 text-[13px] text-muted">
          Cash on delivery. Pay the courier when your order arrives.
        </p>
      )}

      <form action={formAction} className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <MetaInitiateCheckout
          value={subtotal}
          contentIds={lines.map((l) => l.productId)}
          numItems={lines.reduce((n, l) => n + l.qty, 0)}
        />
        <input
          type="hidden"
          name="items"
          value={JSON.stringify(
            lines.map((l) => ({
              productId: l.productId,
              qty: l.qty,
              size: l.size ?? null,
              colorId: l.colorId ?? null,
            })),
          )}
        />

        <div className="min-w-0 space-y-5">
          {state.error && (
            <div className="rounded-[6px] border border-danger/30 bg-danger-soft px-4 py-3 text-[13px] text-danger">
              {state.error}
            </div>
          )}

          {hasPreorder && (
            <div className="rounded-[6px] border border-warning/30 bg-warning-soft px-4 py-3 text-[12px] font-medium text-warning">
              This order includes a pre-order. We will dispatch it as soon as the
              product is back in stock.
            </div>
          )}

          <PaymentNotice contact={contact} />

          <div className="card p-5 sm:p-6">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.1em] text-muted">
              Delivery details
            </h2>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field
                label="Full name"
                name="customer_name"
                error={state.fields?.customer_name}
                placeholder="e.g. Nusrat Jahan"
                autoComplete="name"
                required
              />
              <Field
                label="Phone"
                name="phone"
                type="tel"
                error={state.fields?.phone}
                placeholder="01XXXXXXXXX"
                autoComplete="tel"
                required
              />
              <Field
                label="City / area"
                name="city"
                error={state.fields?.city}
                placeholder="e.g. Dhanmondi, Dhaka"
                autoComplete="address-level2"
                required
              />
              <div className="sm:col-span-2">
                <span className="label">Delivery area</span>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  {[
                    { value: "dhaka" as const, label: "Inside Dhaka", fee: fees.dhaka },
                    { value: "outside" as const, label: "Outside Dhaka", fee: fees.outside },
                  ].map((option) => {
                    const active = zone === option.value;
                    return (
                      <label
                        key={option.value}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-[8px] border px-3 py-2.5 transition ${
                          active
                            ? "border-brand bg-brand-soft"
                            : "border-line-strong bg-surface hover:border-brand"
                        }`}
                      >
                        <input
                          type="radio"
                          name="delivery_zone"
                          value={option.value}
                          checked={active}
                          onChange={() => setZone(option.value)}
                          className="sr-only"
                        />
                        <span
                          className={`text-[12px] font-medium ${
                            active ? "text-brand-ink" : "text-ink"
                          }`}
                        >
                          {option.label}
                        </span>
                        <span
                          className={`text-[12px] font-semibold tabular-nums ${
                            active ? "text-brand-ink" : "text-ink"
                          }`}
                        >
                          {offerFree ? (
                            <FreeDeliveryBadge />
                          ) : freeDelivery ? (
                            "Free"
                          ) : (
                            money(option.fee)
                          )}
                        </span>
                      </label>
                    );
                  })}
                </div>
                <p className="mt-1 text-[11px] text-muted">
                  {offerFree
                    ? "Free delivery unlocked — your selected products qualify for the offer."
                    : freeDelivery
                      ? `Free delivery unlocked — your order is over ${money(fees.freeThreshold)}.`
                      : "Delivery charge is added to your total."}
                </p>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="address" className="label">
                  Delivery address
                </label>
                <textarea
                  id="address"
                  name="address"
                  rows={3}
                  className="input"
                  placeholder="House, road, landmark"
                  aria-invalid={state.fields?.address ? "true" : undefined}
                  required
                />
                {state.fields?.address && (
                  <p className="mt-1 text-[12px] text-danger">{state.fields.address}</p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="note" className="label">
                  Order note <span className="font-normal text-muted">(optional)</span>
                </label>
                <textarea
                  id="note"
                  name="note"
                  rows={2}
                  className="input"
                  placeholder="Anything we should know — delivery time, gift wrap…"
                />
              </div>
            </div>
          </div>

          <div className="rounded-[6px] bg-raised px-4 py-3 text-[12px] leading-relaxed text-muted">
            By placing this order you agree to be contacted on the number above to confirm
            delivery details.
          </div>
        </div>

        <aside className="min-w-0">
          <div className="card p-5 sm:p-6 lg:sticky lg:top-[150px]">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.1em] text-muted">
              Your order
            </h2>

            <ul className="mt-4 divide-y divide-line">
              {lines.map((line) => (
                <li
                  key={cartLineKey(line.productId, line.size, line.colorId)}
                  className="flex gap-3 py-3"
                >
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[10px] border border-line bg-raised">
                    <ProductArt name={line.name} image={line.image} />
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-on-brand">
                      {line.qty}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[12px] font-medium leading-snug text-ink">
                      {line.name}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted">
                      <span>
                        {line.sku}
                        {line.color ? ` · ${line.color}` : ""}
                        {line.size ? ` · Size ${line.size}` : ""}
                      </span>
                      {line.preorder && (
                        <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-semibold text-warning">
                          Pre-order
                        </span>
                      )}
                    </p>
                  </div>
                  <span className="text-[12px] font-medium tabular-nums">
                    {money(line.price * line.qty)}
                  </span>
                </li>
              ))}
            </ul>

            {hasPreorder && (
              <p className="mt-3 rounded-[6px] bg-warning-soft px-3 py-2 text-[11px] font-medium text-warning">
                Pre-order items do not reserve stock. We will contact you with the
                expected dispatch date.
              </p>
            )}

            <dl className="mt-3 space-y-2 border-t border-line pt-3 text-[13px]">
              <div className="flex justify-between">
                <dt className="text-muted">Subtotal</dt>
                <dd className="tabular-nums">{money(subtotal)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Delivery</dt>
                <dd className="text-right tabular-nums">
                  <span className="block">
                    {shipping === 0 ? (
                      offerFree ? (
                        <FreeDeliveryBadge />
                      ) : (
                        "Free"
                      )
                    ) : (
                      money(shipping)
                    )}
                  </span>
                  <span className="block text-[11px] text-muted">
                    {zone === "outside" ? "Outside Dhaka" : "Inside Dhaka"}
                  </span>
                </dd>
              </div>
            </dl>

            {fees.freeEnabled && shipping > 0 && (
              <p className="mt-2 text-[11px] text-muted">
                Free delivery over {money(fees.freeThreshold)}.
              </p>
            )}
            {fees.freeEnabled && shipping === 0 && (
              <p className="mt-2 text-[11px] text-success">Free delivery applied.</p>
            )}

            <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
              <span className="text-[13px] font-medium">Total</span>
              <span className="font-display text-2xl font-semibold tabular-nums">
                {money(total)}
              </span>
            </div>

            <div className="mt-5">
              <BookingReminder contact={contact} />
            </div>

            <div className="mt-4">
              <SubmitButton placed={Boolean(state.ok)} />
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}
