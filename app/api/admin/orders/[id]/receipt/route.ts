import { isAuthed } from "@/lib/auth";
import { getOrderById, getOrderItems, getSettings } from "@/lib/queries";
import { renderOrderReceipt, renderOrderReceiptMini } from "@/lib/receipt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Owner-only receipt. Middleware also protects /api/admin/*, but this check
 * keeps the route safe if the matcher is ever changed.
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

  const order = await getOrderById(id);
  if (!order) {
    return new Response("Receipt not found", { status: 404 });
  }

  const items = await getOrderItems(order.id);
  const settings = await getSettings();

  try {
    const pdf = mini
      ? await renderOrderReceiptMini({ order, items, settings })
      : await renderOrderReceipt({ order, items, settings });
    const filename = `${order.code}${mini ? "-admin" : ""}.pdf`;

    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    console.error("Could not generate receipt", error);
    return new Response("Could not generate receipt", { status: 500 });
  }
}
