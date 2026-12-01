import { isAuthed } from "@/lib/auth";
import { getManualReceiptById, getSettings } from "@/lib/queries";
import { renderManualReceipt, renderManualReceiptMini } from "@/lib/receipt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Owner-only PDF for a manually created customer receipt. Middleware also
 * protects /api/admin/*, but the explicit check keeps the route safe on its own.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAuthed())) {
    return new Response("Not signed in", { status: 401 });
  }

  const { id } = await params;
  const searchParams = new URL(request.url).searchParams;
  const inline = searchParams.get("inline") === "1";
  const mini = searchParams.get("format") === "mini";

  const receipt = await getManualReceiptById(id);
  if (!receipt) {
    return new Response("Receipt not found", { status: 404 });
  }

  const settings = await getSettings();

  try {
    const pdf = mini
      ? await renderManualReceiptMini({ receipt, settings })
      : await renderManualReceipt({ receipt, settings });
    const base = receipt.receipt_no.replace(/[^\w.-]+/g, "_");
    const filename = `${base}${mini ? "-admin" : ""}.pdf`;

    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    console.error("Could not generate manual receipt", error);
    return new Response("Could not generate receipt", { status: 500 });
  }
}
