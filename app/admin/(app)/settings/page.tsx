import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { CompanySettingsForm } from "@/components/admin/CompanySettingsForm";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { ContactSettingsForm } from "@/components/admin/ContactSettingsForm";
import { FooterSettingsForm } from "@/components/admin/FooterSettingsForm";
import { AdminProfileForm } from "@/components/admin/AdminProfileForm";
import { CartSettingsForm } from "@/components/admin/CartSettingsForm";
import { CourierCompaniesForm } from "@/components/admin/CourierCompaniesForm";
import { ReceiptNoteForm } from "@/components/admin/ReceiptNoteForm";
import { PrivacyTextForm } from "@/components/admin/PrivacyTextForm";
import { getSettings } from "@/lib/queries";
import {
  CURRENCY_CODE,
  CURRENCY_SYMBOL,
  STORE_NAME,
  STORE_PHONE,
} from "@/lib/config";
import { deliveryFees } from "@/lib/delivery";
import { receiptNote } from "@/lib/receipt-note";
import { privacyText } from "@/lib/privacy";
import {
  cartSuggestionCount,
  footerContent,
  parseCourierCompanies,
  storeContact,
} from "@/lib/settings";

export const metadata = { title: "Settings" };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const settings = await getSettings();
  const fees = deliveryFees(settings);
  const contact = storeContact(settings);
  const footer = footerContent(settings);
  const couriers = parseCourierCompanies(settings);
  const savedMessage =
    sp.saved === "offer"
      ? "Free delivery offer saved."
      : sp.saved === "courier"
        ? "Courier companies saved."
        : sp.saved === "receipt"
          ? "Receipt note saved."
          : sp.saved === "privacy"
            ? "Privacy text saved."
            : "Settings saved.";

  return (
    <>
      <PageHeader
        title="Settings"
        description="Store details used across the storefront and checkout."
      />

      {sp.saved && (
        <div className="mb-5 rounded-[6px] border border-success/25 bg-success-soft px-4 py-3 text-[13px] text-success">
          {savedMessage}
        </div>
      )}

      {sp.error && (
        <div className="mb-5 rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {sp.error}
        </div>
      )}

      <section className="card mb-6 flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="text-[13px] font-semibold text-ink">Homepage pictures</h2>
          <p className="mt-1 text-[12px] text-muted">
            Choose the pictures for the three boxes at the top of the landing page.
          </p>
        </div>
        <Link href="/admin/homepage" className="btn btn-secondary btn-sm">
          Manage homepage
        </Link>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">Company</h2>
            <p className="mt-1 mb-4 text-[12px] text-muted">
              The trading name used across the storefront, on receipts and in the browser title.
            </p>
            <CompanySettingsForm defaultValue={settings.store_name ?? STORE_NAME} />
          </section>

          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">Admin profile</h2>
            <p className="mt-1 mb-4 text-[12px] text-muted">
              Your name and picture appear in the owner console topbar and dashboard.
            </p>
            <AdminProfileForm
              adminName={settings.admin_name?.trim() || "Owner"}
              adminAvatar={settings.admin_avatar ?? ""}
            />
          </section>

          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">Delivery</h2>
            <p className="mt-1 mb-4 text-[12px] text-muted">
              Applied at checkout based on the customer&apos;s delivery area. Free delivery can be
              switched on or off.
            </p>
            <SettingsForm
              shippingFee={fees.dhaka}
              shippingFeeOutside={fees.outside}
              freeThreshold={fees.freeThreshold}
              freeEnabled={fees.freeEnabled}
            />
          </section>

          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">Courier companies</h2>
            <p className="mt-1 mb-4 text-[12px] text-muted">
              The courier list used on order tracking and manual receipts. Add, remove
              or reorder companies; old orders keep the name they were saved with.
            </p>
            <CourierCompaniesForm companies={couriers} />
          </section>

          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">Receipt note</h2>
            <p className="mt-1 mb-4 text-[12px] text-muted">
              A short message printed on every receipt. Leave it blank to hide the note
              box completely.
            </p>
            <ReceiptNoteForm value={receiptNote(settings)} />
          </section>

          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">Privacy page</h2>
            <p className="mt-1 mb-4 text-[12px] text-muted">
              The text shown at <code className="rounded bg-raised px-1">/privacy</code>,
              linked from the storefront footer.
            </p>
            <PrivacyTextForm value={privacyText(settings)} />
          </section>

          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">Cart suggestions</h2>
            <p className="mt-1 mb-4 text-[12px] text-muted">
              How many products appear in “Add more for you” inside the cart.
            </p>
            <CartSettingsForm value={cartSuggestionCount(settings)} />
          </section>

          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">
              Contact, social &amp; booking money
            </h2>
            <p className="mt-1 mb-4 text-[12px] text-muted">
              These details appear across the storefront, at checkout, on the order page and on
              the receipt. Change a number here once and every page follows.
            </p>
            <ContactSettingsForm
              storePhone={settings.store_phone?.trim() || STORE_PHONE}
              storeAddress={settings.store_address ?? ""}
              bkashNumber={settings.bkash_number ?? ""}
              nagadNumber={settings.nagad_number ?? ""}
              onlinePaymentsEnabled={storeContact(settings).onlinePaymentEnabled}
              whatsappNumber={settings.whatsapp_number ?? ""}
              bookingAmount={settings.booking_amount ?? ""}
              facebookUrl={settings.facebook_url ?? ""}
              instagramUrl={settings.instagram_url ?? ""}
              youtubeUrl={settings.youtube_url ?? ""}
              bookingWarningHeading={contact.bookingWarning.heading}
              bookingWarningText={contact.bookingWarning.text}
              bookingWarningNote={contact.bookingWarning.note}
              bookingWarningCartFootnote={contact.bookingWarning.cartFootnote}
              bookingWarningPaymentNotice={contact.bookingWarning.paymentNotice}
              bookingWarningCheckoutHint={contact.bookingWarning.checkoutHint}
            />
          </section>

          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">Footer</h2>
            <p className="mt-1 mb-4 text-[12px] text-muted">
              The Help lines and Ordering column shown at the bottom of every storefront page.
            </p>
            <FooterSettingsForm values={footer} />
          </section>
        </div>

        <aside className="space-y-4">
          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">Store</h2>
            <dl className="mt-3 space-y-2.5 text-[13px]">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Name</dt>
                <dd className="font-medium">{settings.store_name ?? STORE_NAME}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Currency</dt>
                <dd className="font-medium">
                  {settings.currency ?? CURRENCY_SYMBOL} {CURRENCY_CODE}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Payment</dt>
                <dd className="font-medium">Cash on delivery</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Phone</dt>
                <dd className="font-medium tabular-nums">{contact.phoneDisplay}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">bKash</dt>
                <dd className="font-medium tabular-nums">{contact.bkashDisplay}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Booking money</dt>
                <dd className="font-medium tabular-nums">
                  {CURRENCY_SYMBOL}
                  {contact.bookingAmount}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Address</dt>
                <dd className="max-w-[62%] text-right font-medium">{contact.address}</dd>
              </div>
            </dl>
          </section>

          <section className="card p-5">
            <h2 className="text-[13px] font-semibold text-ink">Owner access</h2>
            <p className="mt-2 text-[12px] leading-relaxed text-muted">
              The admin password is set with the <code className="rounded bg-raised px-1">ADMIN_PASSWORD</code>{" "}
              environment variable in <code className="rounded bg-raised px-1">.env.local</code>. Change it
              and restart the server to apply.
            </p>
            <p className="mt-2 text-[12px] leading-relaxed text-muted">
              Sessions last 12 hours. Signing out clears the cookie immediately.
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
