"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  saveMetaSettings,
  sendMetaTestEventAction,
  type MetaState,
} from "@/app/admin/meta-actions";
import { SITE_URL } from "@/lib/config";

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Save Meta settings"}
    </button>
  );
}

function TestButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-secondary btn-sm" disabled={disabled || pending}>
      {pending ? "Sending…" : "Send test event"}
    </button>
  );
}

export function MetaAdsForm({
  enabled,
  pixelId,
  domainVerification,
  hasCapiToken,
  testEventCode,
}: {
  enabled: boolean;
  pixelId: string;
  domainVerification: string;
  hasCapiToken: boolean;
  testEventCode: string;
}) {
  const [state, formAction] = useActionState<MetaState, FormData>(
    saveMetaSettings,
    {},
  );
  const [campaign, setCampaign] = useState("");
  const [adSet, setAdSet] = useState("");
  const [creative, setCreative] = useState("");
  const [copied, setCopied] = useState(false);

  const pixelValid = /^\d{15,16}$/.test(pixelId);
  const canTest = hasCapiToken && pixelValid;

  const params = new URLSearchParams({
    utm_source: "facebook",
    utm_medium: "paid",
  });
  if (campaign.trim()) params.set("utm_campaign", campaign.trim());
  if (adSet.trim()) params.set("utm_term", adSet.trim());
  if (creative.trim()) params.set("utm_content", creative.trim());
  const campaignLink = `${SITE_URL}/?${params.toString()}`;

  async function copyCampaignLink() {
    try {
      await navigator.clipboard.writeText(campaignLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-6">
      <form action={formAction} className="space-y-4">
        {state.error && (
          <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
            {state.error}
          </div>
        )}

        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-[8px] border border-line bg-raised px-4 py-3">
          <span className="min-w-0">
            <span className="block text-[13px] font-medium text-ink">Meta Pixel tracking</span>
            <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">
              Reports page views, product views, add-to-carts, checkouts and purchases from
              the storefront.
            </span>
          </span>
          <span className="relative inline-flex h-6 w-11 shrink-0 items-center">
            <input
              type="checkbox"
              name="meta_pixel_enabled"
              defaultChecked={enabled}
              className="peer sr-only"
              aria-label="Enable Meta Pixel tracking"
            />
            <span className="h-6 w-11 rounded-full bg-line-strong transition-colors peer-checked:bg-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40 peer-focus-visible:ring-offset-2" />
            <span className="absolute left-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5" />
          </span>
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="meta_pixel_id" className="label">
              Meta Pixel ID
            </label>
            <input
              id="meta_pixel_id"
              name="meta_pixel_id"
              inputMode="numeric"
              maxLength={16}
              defaultValue={pixelId}
              className="input tabular-nums"
              placeholder="15 or 16 digits"
            />
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Find it in Meta Events Manager → Data sources → your Pixel.
            </p>
          </div>

          <div>
            <label htmlFor="meta_test_event_code" className="label">
              Test event code
            </label>
            <input
              id="meta_test_event_code"
              name="meta_test_event_code"
              defaultValue={testEventCode}
              className="input"
              placeholder="e.g. TEST12345"
            />
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Optional. Shown in Events Manager → Test Events while you verify the setup.
            </p>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="meta_domain_verification" className="label">
              Domain verification code
            </label>
            <input
              id="meta_domain_verification"
              name="meta_domain_verification"
              defaultValue={domainVerification}
              className="input font-mono text-[12px]"
              placeholder="Paste the code from Meta Business Suite"
            />
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Added to the storefront as a{" "}
              <code className="rounded bg-raised px-1">facebook-domain-verification</code>{" "}
              meta tag. Save, then redeploy or wait for the site to revalidate.
            </p>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="meta_capi_token" className="label">
              Conversions API access token
            </label>
            <input
              id="meta_capi_token"
              name="meta_capi_token"
              type="password"
              autoComplete="new-password"
              className="input font-mono text-[12px]"
              placeholder={hasCapiToken ? "Leave blank to keep the saved token" : "Paste an access token"}
            />
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              {hasCapiToken
                ? "A token is saved. Leave this blank to keep it, or paste a new token to replace it."
                : "Optional. With a token, purchases are also sent from the server so ad blockers or closed tabs do not hide them."}
            </p>
            {hasCapiToken && (
              <label
                htmlFor="remove_meta_capi_token"
                className="mt-2 flex items-center gap-2 text-[12px] text-ink-soft"
              >
                <input
                  id="remove_meta_capi_token"
                  type="checkbox"
                  name="remove_meta_capi_token"
                  className="h-4 w-4 accent-brand"
                />
                Remove saved token
              </label>
            )}
          </div>
        </div>

        <div className="border-t border-line pt-4">
          <SaveButton />
        </div>
      </form>

      <div className="rounded-[8px] border border-line bg-raised p-4">
        <h3 className="text-[13px] font-semibold text-ink">Send a test event</h3>
        <p className="mt-1 text-[11px] leading-relaxed text-muted">
          {hasCapiToken && pixelValid
            ? testEventCode
              ? `Sends a test Purchase with code ${testEventCode}. Open Events Manager → Test Events to watch it arrive.`
              : "Sends a test Purchase. Add a test event code above to see it under Events Manager → Test Events."
            : !pixelValid
              ? "Save a valid 15–16 digit Pixel ID before sending a test event."
              : "Save a Conversions API access token before sending a test event."}
        </p>
        <form action={sendMetaTestEventAction} className="mt-3">
          <TestButton disabled={!canTest} />
        </form>
      </div>

      <div className="border-t border-line pt-5">
        <h3 className="text-[13px] font-semibold text-ink">Campaign link builder</h3>
        <p className="mt-1 text-[11px] leading-relaxed text-muted">
          Use this as the destination URL in Ads Manager so orders and visits are grouped by
          campaign, ad set and creative.
        </p>

        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="utm_campaign" className="label">
              Campaign
            </label>
            <input
              id="utm_campaign"
              value={campaign}
              onChange={(event) => setCampaign(event.target.value)}
              className="input text-[12px]"
              placeholder="e.g. eid-sale"
            />
          </div>
          <div>
            <label htmlFor="utm_term" className="label">
              Ad set
            </label>
            <input
              id="utm_term"
              value={adSet}
              onChange={(event) => setAdSet(event.target.value)}
              className="input text-[12px]"
              placeholder="e.g. dhaka-25-40"
            />
          </div>
          <div>
            <label htmlFor="utm_content" className="label">
              Creative
            </label>
            <input
              id="utm_content"
              value={creative}
              onChange={(event) => setCreative(event.target.value)}
              className="input text-[12px]"
              placeholder="e.g. reel-01"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            readOnly
            value={campaignLink}
            aria-label="Generated campaign link"
            className="input min-w-0 flex-1 bg-white text-[11px] text-ink-soft"
            onFocus={(event) => event.currentTarget.select()}
          />
          <button
            type="button"
            onClick={copyCampaignLink}
            className="btn btn-secondary btn-sm shrink-0"
          >
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        <a
          href="https://business.facebook.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-secondary btn-sm"
        >
          Open Meta Business Suite ↗
        </a>
        <a
          href="https://business.facebook.com/events_manager2"
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-secondary btn-sm"
        >
          Events Manager ↗
        </a>
      </div>
    </div>
  );
}
