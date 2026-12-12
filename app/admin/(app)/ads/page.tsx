import { PageHeader } from "@/components/admin/PageHeader";
import { MetaAdsForm } from "@/components/admin/MetaAdsForm";
import { isValidPixelId, parseMetaSettings } from "@/lib/meta";
import { getSettings } from "@/lib/queries";

export const metadata = { title: "Meta ads" };

function StatusCard({
  label,
  status,
  detail,
  ok,
}: {
  label: string;
  status: string;
  detail: string;
  ok: boolean;
}) {
  return (
    <div className="card p-4">
      <div className="flex items-center gap-2">
        <span
          className={`h-2 w-2 rounded-full ${ok ? "bg-success" : "bg-line-strong"}`}
          aria-hidden="true"
        />
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
          {label}
        </p>
      </div>
      <p className={`mt-2 text-[14px] font-semibold ${ok ? "text-success" : "text-ink"}`}>
        {status}
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-muted">{detail}</p>
    </div>
  );
}

const SETUP_STEPS = [
  "Open Meta Business Suite on a desktop browser and create a Pixel (Events Manager → Data sources → Connect data).",
  "Copy the Pixel ID. It is a 15 or 16 digit number.",
  "Paste the Pixel ID here, save it, and switch Meta Pixel tracking on.",
  "Send a test event and confirm it appears in Events Manager → Test Events.",
  "Paste the domain verification code here and save it. Publish or redeploy so the meta tag goes live.",
  "In Ads Manager, choose this Pixel for the campaign and optimise for the Purchase event.",
] as const;

export default async function MetaAdsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; test?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const settings = await getSettings();
  const meta = parseMetaSettings(settings);

  const pixelValid = isValidPixelId(meta.pixelId);
  const pixelConnected = meta.enabled && pixelValid;
  const capiConnected = meta.enabled && pixelValid && Boolean(meta.capiToken);
  const domainSaved = Boolean(meta.domainVerification);

  const pixelDetail = pixelConnected
    ? `Pixel ID ${meta.pixelId} is reporting storefront events.`
    : pixelValid && !meta.enabled
      ? "The Pixel ID is saved, but tracking is switched off."
      : "Add a 15–16 digit Pixel ID below.";

  const capiDetail = capiConnected
    ? "Purchase events are also sent from the server with each order."
    : meta.capiToken
      ? "A token is saved, but Pixel tracking is off, so server Purchase events are paused."
      : "Add a Conversions API access token to send purchases server-side.";

  return (
    <>
      <PageHeader
        title="Meta ads"
        description="Meta Business Suite is where you create and pay for Facebook and Instagram ads. This page connects the website so the Meta Pixel and Conversions API can report visits, product views, add-to-carts and purchases from those ads."
      />

      {sp.saved && (
        <div className="mb-5 rounded-[6px] border border-success/25 bg-success-soft px-4 py-3 text-[13px] text-success">
          Meta settings saved.
        </div>
      )}

      {sp.test === "ok" && (
        <div className="mb-5 rounded-[6px] border border-success/25 bg-success-soft px-4 py-3 text-[13px] text-success">
          Test event sent. Open Events Manager → Test Events to confirm it arrived.
        </div>
      )}

      {sp.error && (
        <div className="mb-5 rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {sp.error}
        </div>
      )}

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <StatusCard
          label="Meta Pixel"
          ok={pixelConnected}
          status={pixelConnected ? "Connected" : "Not connected"}
          detail={pixelDetail}
        />
        <StatusCard
          label="Conversions API"
          ok={capiConnected}
          status={capiConnected ? "Connected" : "Not connected"}
          detail={capiDetail}
        />
        <StatusCard
          label="Domain verification"
          ok={domainSaved}
          status={domainSaved ? "Saved" : "Missing"}
          detail={
            domainSaved
              ? "The facebook-domain-verification meta tag is added to the storefront."
              : "No verification code is saved yet."
          }
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
        <section className="card p-5">
          <h2 className="text-[13px] font-semibold text-ink">Connection settings</h2>
          <p className="mt-1 mb-4 max-w-[70ch] text-[12px] leading-relaxed text-muted">
            Values are saved in the shop settings. The Pixel is loaded only on the
            storefront, never in this owner console.
          </p>

          <MetaAdsForm
            enabled={meta.enabled}
            pixelId={meta.pixelId}
            domainVerification={meta.domainVerification}
            hasCapiToken={Boolean(meta.capiToken)}
            testEventCode={meta.testEventCode}
          />
        </section>

        <aside className="space-y-4">
          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">Setup checklist</h2>
            <ol className="mt-4 space-y-3">
              {SETUP_STEPS.map((step, index) => (
                <li key={step} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-semibold text-on-brand">
                    {index + 1}
                  </span>
                  <p className="text-[12px] leading-relaxed text-ink-soft">{step}</p>
                </li>
              ))}
            </ol>
          </section>

          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">What is tracked</h2>
            <ul className="mt-3 space-y-2 text-[12px] leading-relaxed text-muted">
              <li>
                <span className="font-medium text-ink">PageView</span> — every storefront page,
                including the first load.
              </li>
              <li>
                <span className="font-medium text-ink">ViewContent</span> — product pages.
              </li>
              <li>
                <span className="font-medium text-ink">AddToCart</span> — product page,
                quick-add and cart suggestions.
              </li>
              <li>
                <span className="font-medium text-ink">InitiateCheckout</span> — when the
                checkout form opens.
              </li>
              <li>
                <span className="font-medium text-ink">Purchase</span> — on the order page,
                with the order code used to deduplicate against the Conversions API.
              </li>
            </ul>
          </section>

          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">Keep it clean</h2>
            <p className="mt-2 text-[12px] leading-relaxed text-muted">
              Leave the Pixel off while building or testing locally. When you change the
              Pixel ID or verification code, save here and open the storefront in a new tab
              to confirm the tag is live.
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
