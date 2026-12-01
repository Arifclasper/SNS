"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { saveContactSettings, type AdminState } from "@/app/admin/actions";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Save contact details"}
    </button>
  );
}

export type ContactSettingsValues = {
  storePhone: string;
  storeAddress: string;
  bkashNumber: string;
  whatsappNumber: string;
  bookingAmount: string;
  facebookUrl: string;
  instagramUrl: string;
  youtubeUrl: string;
};

export function ContactSettingsForm({
  storePhone,
  storeAddress,
  bkashNumber,
  whatsappNumber,
  bookingAmount,
  facebookUrl,
  instagramUrl,
  youtubeUrl,
}: ContactSettingsValues) {
  const [state, formAction] = useActionState<AdminState, FormData>(
    saveContactSettings,
    {},
  );

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {state.error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="store_phone" className="label">
            Company phone number
          </label>
          <input
            id="store_phone"
            name="store_phone"
            type="tel"
            defaultValue={storePhone}
            className="input tabular-nums"
            placeholder="+8801618620992"
          />
          <p className="mt-1 text-[11px] text-muted">
            Used for every phone link on the website and the receipt.
          </p>
        </div>
        <div>
          <label htmlFor="booking_amount" className="label">
            Booking money (৳)
          </label>
          <input
            id="booking_amount"
            name="booking_amount"
            type="number"
            min="1"
            step="1"
            defaultValue={bookingAmount}
            className="input tabular-nums"
            placeholder="150"
          />
          <p className="mt-1 text-[11px] text-muted">
            Leave empty to use the default amount.
          </p>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="store_address" className="label">
            Company address
          </label>
          <input
            id="store_address"
            name="store_address"
            defaultValue={storeAddress}
            className="input"
            placeholder="Chandrima Block-A, Road no-05, House no-05"
          />
        </div>

        <div>
          <label htmlFor="bkash_number" className="label">
            bKash number
          </label>
          <input
            id="bkash_number"
            name="bkash_number"
            type="tel"
            defaultValue={bkashNumber}
            className="input tabular-nums"
            placeholder="Leave empty to use the company phone"
          />
          <p className="mt-1 text-[11px] text-muted">
            Shown wherever we ask for booking money.
          </p>
        </div>
        <div>
          <label htmlFor="whatsapp_number" className="label">
            WhatsApp number
          </label>
          <input
            id="whatsapp_number"
            name="whatsapp_number"
            type="tel"
            defaultValue={whatsappNumber}
            className="input tabular-nums"
            placeholder="Leave empty to use the company phone"
          />
          <p className="mt-1 text-[11px] text-muted">
            Used by the WhatsApp button in the header and footer.
          </p>
        </div>

        <div>
          <label htmlFor="facebook_url" className="label">
            Facebook page link
          </label>
          <input
            id="facebook_url"
            name="facebook_url"
            type="url"
            defaultValue={facebookUrl}
            className="input"
            placeholder="https://www.facebook.com/yourpage"
          />
        </div>
        <div>
          <label htmlFor="instagram_url" className="label">
            Instagram page link
          </label>
          <input
            id="instagram_url"
            name="instagram_url"
            type="url"
            defaultValue={instagramUrl}
            className="input"
            placeholder="https://www.instagram.com/yourpage"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="youtube_url" className="label">
            YouTube page link
          </label>
          <input
            id="youtube_url"
            name="youtube_url"
            type="url"
            defaultValue={youtubeUrl}
            className="input"
            placeholder="https://www.youtube.com/@yourchannel"
          />
          <p className="mt-1 text-[11px] text-muted">
            Adds a YouTube icon beside the other social links.
          </p>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-muted">
        Empty social links are hidden from the header and footer until you add them.
      </p>

      <Submit />
    </form>
  );
}
