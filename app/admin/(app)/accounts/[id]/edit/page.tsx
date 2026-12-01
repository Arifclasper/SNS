import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/PageHeader";
import { LedgerForm } from "@/components/admin/LedgerForm";
import { getProductStockOptions } from "@/lib/queries";
import { LedgerEntry as LedgerEntryModel, isObjectId, ledgerEntryDTO } from "@/lib/models";
import { ready } from "@/lib/mongoose";
import { storeDayKey } from "@/lib/order-code";
import type { LedgerEntry } from "@/lib/types";

export const metadata = { title: "Edit ledger entry" };

function ledgerReturnTo(value: string | undefined): string {
  const raw = value ?? "/admin/accounts";
  return raw === "/admin" || raw.startsWith("/admin/accounts") ? raw : "/admin/accounts";
}

export default async function EditLedgerEntryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ return_to?: string; error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const returnTo = ledgerReturnTo(sp.return_to);

  if (!isObjectId(id)) notFound();

  await ready();
  const doc = await LedgerEntryModel.findById(id).lean();
  if (!doc) notFound();

  const entry = ledgerEntryDTO(doc) as LedgerEntry;
  const products = await getProductStockOptions();

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <Link href={returnTo} className="text-[12px] text-muted hover:text-ink">
          ← Accounts
        </Link>
        <span className="text-[12px] text-line-strong">/</span>
        <span className="truncate text-[12px] text-muted">{entry.title}</span>
      </div>

      <PageHeader
        title="Edit ledger entry"
        description="Change the amount, description, date or linked stock for this entry."
        action={
          <Link href={returnTo} className="btn btn-secondary btn-sm">
            Back to accounts
          </Link>
        }
      />

      {sp.error && (
        <div className="mb-4 rounded-[6px] border border-danger/25 bg-danger-soft px-3 py-2 text-[12px] text-danger">
          {sp.error}
        </div>
      )}

      <section className="card max-w-[820px] p-4">
        <LedgerForm
          today={storeDayKey()}
          returnTo={returnTo}
          products={products}
          mode="edit"
          initial={entry}
        />
      </section>
    </>
  );
}
