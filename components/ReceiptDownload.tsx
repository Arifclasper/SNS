/**
 * Manual receipt download — no auto-start, so the customer stays in control.
 * The PDF is available for every order, paid or unpaid.
 */
export function ReceiptDownload({
  token,
  code,
  trackingId,
  step = null,
}: {
  token: string;
  code: string;
  trackingId?: string | null;
  step?: number | null;
}) {
  const receiptHref = `/api/orders/${encodeURIComponent(token)}/receipt`;
  const mobileHref = `${receiptHref}?format=mobile`;
  const title = step === 3 ? "3. Download receipt" : "Download receipt";

  return (
    <section className="mt-6 card px-5 py-4">
      <h2 className="text-[13px] font-semibold text-ink">{title}</h2>

      <div className="mt-3 rounded-[10px] border border-line bg-raised px-4 py-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
          Tracking code
        </p>
        <p className="mt-1 break-all font-mono text-[20px] font-semibold leading-tight text-ink">
          {code}
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-muted">
          (Use this code to check your order status on our website.)
        </p>
        {trackingId ? (
          <p className="mt-2 border-t border-line pt-2 text-[12px] text-ink">
            Courier tracking:{" "}
            <span className="break-all font-mono">{trackingId}</span>
          </p>
        ) : null}
      </div>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <a
          href={mobileHref}
          download={`${code}-phone.pdf`}
          className="btn btn-primary btn-sm justify-center"
        >
          Download phone receipt (PDF)
        </a>
        <a
          href={receiptHref}
          download={`${code}.pdf`}
          className="btn btn-secondary btn-sm justify-center"
        >
          Full-size receipt (PDF)
        </a>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-muted">
        Your receipt is always available here — paid or unpaid.
      </p>
    </section>
  );
}
