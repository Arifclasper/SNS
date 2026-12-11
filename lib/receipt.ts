import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import { formatDateTime, ORDER_STATUS_LABEL } from "./utils";
import {
  CURRENCY_ASCII_FALLBACK,
  CURRENCY_SYMBOL,
  SITE_URL,
  STORE_LOGO,
  STORE_NAME,
  STORE_NUMBER_LOCALE,
} from "./config";
import type { ManualReceipt, Order, OrderItem } from "./types";
import { storeContact } from "./settings";
import { formatDayKey } from "./accounts";

/**
 * Shared PDF receipt renderer used by the public order route, the admin order
 * route and the owner-created manual receipt route.
 */

const FONT_DIR = path.join(process.cwd(), "assets", "fonts");
const PUBLIC_DIR = path.join(process.cwd(), "public");

const COLORS = {
  brand: "#c22f68",
  brandDark: "#a82458",
  brandSoft: "#fde7f0",
  cream: "#fff6fa",
  creamStrong: "#fffbfd",
  ink: "#2b1622",
  muted: "#7b5b6b",
  line: "#f3dce7",
  lineStrong: "#e7c3d5",
  white: "#ffffff",
  red: "#c81e3a",
  redSoft: "#fee2e2",
  green: "#15803d",
  greenSoft: "#dcfce7",
  amber: "#b45309",
  amberSoft: "#fef3c7",
};

/** Shared guidance printed next to the order code used on the /track page. */
const TRACKING_GUIDE =
  "(Use this code to check your order status on our website.)";

type FontSet = {
  body: string;
  strong: string;
  medium: string;
  unicode: boolean;
};

type ReceiptContext = {
  fonts: FontSet;
  money: (amount: number) => string;
  contact: ReturnType<typeof storeContact>;
  storeName: string;
  logo: Buffer | string | null;
  left: number;
  right: number;
};

type TableColumn = {
  label: string;
  x: number;
  width: number;
  align?: "left" | "right" | "center";
};

function fontPath(file: string) {
  const full = path.join(FONT_DIR, file);
  return fs.existsSync(full) ? full : null;
}

function makeMoney(currency: string) {
  return (amount: number) => {
    const rounded = Math.round(amount * 100) / 100;
    return (
      currency +
      rounded.toLocaleString(STORE_NUMBER_LOCALE, {
        minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
        maximumFractionDigits: 2,
      })
    );
  };
}

function readLocalLogo(value: string): Buffer | null {
  try {
    const clean = value.replace(/^\/+/, "");
    const candidates = [path.join(PUBLIC_DIR, clean), path.join(process.cwd(), clean)];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) return fs.readFileSync(candidate);
    }
  } catch {
    /* ignore unreadable logo paths */
  }
  return null;
}

let defaultLogo: Buffer | null | undefined;

async function resolveLogo(settings: Record<string, string>): Promise<Buffer | string | null> {
  const configured = (settings.store_logo || STORE_LOGO || "/logo.jpeg").trim();

  if (configured.startsWith("/")) {
    const local = readLocalLogo(configured);
    if (local) return local;
  } else if (/^https?:\/\//i.test(configured)) {
    try {
      const response = await fetch(configured, {
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });
      if (response.ok) {
        const type = response.headers.get("content-type") ?? "";
        if (/image\/(jpeg|jpg|png)/i.test(type)) {
          return Buffer.from(await response.arrayBuffer());
        }
        // Cloudinary often serves WebP. Ask for a JPEG version instead.
        if (/image\/webp/i.test(type) && configured.includes("/image/upload/")) {
          const jpegUrl = configured.replace("/image/upload/", "/image/upload/f_jpg/");
          const jpegResponse = await fetch(jpegUrl, {
            cache: "no-store",
            signal: AbortSignal.timeout(4000),
          });
          if (jpegResponse.ok) return Buffer.from(await jpegResponse.arrayBuffer());
        }
      }
    } catch {
      /* fall back to the bundled logo */
    }
  }

  if (defaultLogo === undefined) {
    defaultLogo = readLocalLogo(STORE_LOGO) ?? readLocalLogo("/logo.jpeg");
  }
  return defaultLogo;
}

function registerFonts(doc: PDFKit.PDFDocument): FontSet {
  const regular = fontPath("HindSiliguri-Regular.ttf");
  const medium = fontPath("HindSiliguri-Medium.ttf");
  const bold = fontPath("HindSiliguri-Bold.ttf");
  const unicode = Boolean(regular && bold);

  if (unicode) {
    doc.registerFont("body", regular!);
    doc.registerFont("medium", medium ?? regular!);
    doc.registerFont("bold", bold!);
  }

  return {
    body: unicode ? "body" : "Helvetica",
    medium: unicode ? "medium" : "Helvetica",
    strong: unicode ? "bold" : "Helvetica-Bold",
    unicode,
  };
}

async function createContext(
  doc: PDFKit.PDFDocument,
  settings: Record<string, string>,
): Promise<ReceiptContext> {
  const fonts = registerFonts(doc);
  const currency = fonts.unicode
    ? settings.currency || CURRENCY_SYMBOL
    : CURRENCY_ASCII_FALLBACK;

  return {
    fonts,
    money: makeMoney(currency),
    contact: storeContact(settings),
    storeName: settings.store_name || STORE_NAME,
    logo: await resolveLogo(settings),
    left: 40,
    right: doc.page.width - 40,
  };
}

async function buildPdf(
  settings: Record<string, string>,
  meta: { title: string; subject: string },
  draw: (doc: PDFKit.PDFDocument, ctx: ReceiptContext) => void,
): Promise<Buffer> {
  let cleanup: PDFKit.PDFDocument | null = null;

  try {
    const doc = new PDFDocument({
      size: "A4",
      // The footer intentionally sits near the bottom; keep enough margin for
      // its three small lines so PDFKit never inserts a blank page for them.
      margins: { top: 40, bottom: 28, left: 40, right: 40 },
      info: {
        Title: meta.title,
        Author: settings.store_name || STORE_NAME,
        Subject: meta.subject,
      },
    });
    cleanup = doc;

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    const finished = new Promise<Buffer>((resolve, reject) => {
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);
    });

    const ctx = await createContext(doc, settings);
    draw(doc, ctx);
    doc.end();

    return await finished;
  } catch (error) {
    try {
      cleanup?.destroy();
    } catch {
      /* ignore cleanup errors */
    }
    throw error;
  }
}

function drawTopAccent(doc: PDFKit.PDFDocument) {
  doc.rect(0, 0, doc.page.width, 6).fillColor(COLORS.brand).fill();
}

function drawCard(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  width: number,
  height: number,
  fill = COLORS.cream,
) {
  doc.roundedRect(x, y, width, height, 10).fillColor(fill).fill();
  doc
    .roundedRect(x, y, width, height, 10)
    .lineWidth(0.8)
    .strokeColor(COLORS.line)
    .stroke();
}

function drawLogo(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  x: number,
  y: number,
  size: number,
) {
  const radius = size / 2;
  const cx = x + radius;
  const cy = y + radius;
  let drawn = false;

  if (ctx.logo) {
    try {
      doc.save();
      doc.circle(cx, cy, radius).clip();
      doc.image(ctx.logo, x, y, {
        cover: [size, size],
        align: "center",
        valign: "center",
      });
      doc.restore();
      drawn = true;
    } catch {
      try {
        doc.restore();
      } catch {
        /* ignore */
      }
    }
  }

  if (!drawn) {
    doc.circle(cx, cy, radius).fillColor(COLORS.brand).fill();
    const initial = ctx.storeName.trim().charAt(0).toUpperCase() || "S";
    doc
      .font(ctx.fonts.strong)
      .fontSize(size * 0.38)
      .fillColor(COLORS.white)
      .text(initial, x, cy - size * 0.18, { width: size, align: "center" });
  }

  doc
    .circle(cx, cy, radius)
    .lineWidth(1.5)
    .strokeColor(COLORS.brandSoft)
    .stroke();
}

function drawBrandHeader(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  options: {
    title: string;
    referenceLabel?: string;
    reference?: string | null;
    referenceLines?: string[];
    referenceColor?: string;
  },
): number {
  const top = 32;
  const height = 132;
  const cardX = ctx.left;
  const cardW = ctx.right - ctx.left;

  drawCard(doc, cardX, top, cardW, height);
  doc.roundedRect(cardX, top, cardW, 6, 3).fillColor(COLORS.brand).fill();

  const logoSize = 54;
  drawLogo(doc, ctx, cardX + 18, top + 22, logoSize);

  const referenceWidth = 190;
  const textX = cardX + 18 + logoSize + 16;
  const textWidth = cardW - (textX - cardX) - referenceWidth - 40;

  doc
    .font(ctx.fonts.strong)
    .fontSize(19)
    .fillColor(COLORS.ink)
    .text(ctx.storeName, textX, top + 24, {
      width: textWidth,
      ellipsis: true,
      lineBreak: false,
    });
  doc
    .font(ctx.fonts.medium)
    .fontSize(8)
    .fillColor(COLORS.brand)
    .text(options.title.toUpperCase(), textX, top + 50, {
      width: textWidth,
      characterSpacing: 1.1,
    });
  doc
    .font(ctx.fonts.body)
    .fontSize(7.5)
    .fillColor(COLORS.muted)
    .text(ctx.contact.phoneDisplay, textX, top + 68, {
      width: textWidth,
      ellipsis: true,
    });

  const reference = options.reference?.trim() ?? "";
  if (reference) {
    const referenceX = cardX + cardW - referenceWidth - 18;
    doc
      .font(ctx.fonts.strong)
      .fontSize(7)
      .fillColor(COLORS.muted)
      .text(options.referenceLabel ?? "", referenceX, top + 24, {
        width: referenceWidth,
        align: "right",
        characterSpacing: 1,
      });

    const referenceSize =
      reference.length > 20
        ? 13
        : reference.length > 16
          ? 15
          : reference.length > 12
            ? 18
            : 20;

    doc
      .font(ctx.fonts.strong)
      .fontSize(referenceSize)
      .fillColor(options.referenceColor ?? COLORS.brand)
      .text(reference, referenceX, top + 38, {
        width: referenceWidth,
        align: "right",
        lineBreak: false,
        ellipsis: true,
      });

    let lineY = top + 68;
    for (const line of options.referenceLines ?? []) {
      doc
        .font(ctx.fonts.body)
        .fontSize(8)
        .fillColor(COLORS.muted)
        .text(line, referenceX, lineY, { width: referenceWidth, align: "right" });
      lineY += 12;
    }
  }

  return top + height;
}

function drawTableHeader(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
  columns: TableColumn[],
): number {
  const height = 22;
  doc
    .roundedRect(ctx.left, y, ctx.right - ctx.left, height, 6)
    .fillColor(COLORS.brandSoft)
    .fill();

  doc.font(ctx.fonts.strong).fontSize(7.5).fillColor(COLORS.brandDark);
  for (const column of columns) {
    doc.text(column.label, column.x, y + 7, {
      width: column.width,
      align: column.align ?? "left",
      characterSpacing: 0.8,
    });
  }

  return y + height;
}

function drawRowBackground(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
  height: number,
  index: number,
) {
  if (index % 2 === 0) {
    doc
      .rect(ctx.left, y, ctx.right - ctx.left, height)
      .fillColor(COLORS.creamStrong)
      .fill();
  }
  doc
    .moveTo(ctx.left, y + height)
    .lineTo(ctx.right, y + height)
    .lineWidth(0.5)
    .strokeColor(COLORS.line)
    .stroke();
}

function drawContinuationHeader(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  reference: string,
  columns: TableColumn[],
): number {
  doc.addPage();
  drawTopAccent(doc);
  doc
    .font(ctx.fonts.strong)
    .fontSize(8)
    .fillColor(COLORS.muted)
    .text(ctx.storeName, ctx.left, 34);
  doc
    .font(ctx.fonts.body)
    .fontSize(8)
    .fillColor(COLORS.muted)
    .text(reference, ctx.left, 34, {
      width: ctx.right - ctx.left,
      align: "right",
    });
  return drawTableHeader(doc, ctx, 54, columns) + 6;
}

function ensureSpace(doc: PDFKit.PDFDocument, y: number, needed: number): number {
  if (y + needed <= doc.page.height - 110) return y;
  doc.addPage();
  drawTopAccent(doc);
  return 54;
}

function drawTotalsCard(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
  rows: { label: string; value: string }[],
  totalValue: string,
): number {
  const boxWidth = 260;
  const rowHeight = 17;
  const boxHeight = 14 + rows.length * rowHeight + 44;
  y = ensureSpace(doc, y, boxHeight);
  const x = ctx.right - boxWidth;

  drawCard(doc, x, y, boxWidth, boxHeight);

  let rowY = y + 13;
  for (const row of rows) {
    doc
      .font(ctx.fonts.body)
      .fontSize(9)
      .fillColor(COLORS.muted)
      .text(row.label, x + 14, rowY, { width: 140 });
    doc
      .font(ctx.fonts.body)
      .fontSize(9)
      .fillColor(COLORS.ink)
      .text(row.value, x + 154, rowY, {
        width: boxWidth - 168,
        align: "right",
      });
    rowY += rowHeight;
  }

  const barY = y + boxHeight - 34;
  doc
    .roundedRect(x + 8, barY, boxWidth - 16, 26, 8)
    .fillColor(COLORS.brand)
    .fill();
  doc
    .font(ctx.fonts.strong)
    .fontSize(9)
    .fillColor(COLORS.white)
    .text("TOTAL", x + 20, barY + 9, { width: 80, characterSpacing: 1 });
  doc
    .font(ctx.fonts.strong)
    .fontSize(13)
    .fillColor(COLORS.white)
    .text(totalValue, x + 96, barY + 6, {
      width: boxWidth - 112,
      align: "right",
    });

  return y + boxHeight;
}

function drawFeatureCard(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
  label: string,
  text: string,
): number {
  const height = 56;
  y = ensureSpace(doc, y, height);
  drawCard(doc, ctx.left, y, ctx.right - ctx.left, height);
  doc
    .font(ctx.fonts.strong)
    .fontSize(7)
    .fillColor(COLORS.brand)
    .text(label.toUpperCase(), ctx.left + 14, y + 12, { characterSpacing: 1 });
  doc
    .font(ctx.fonts.body)
    .fontSize(9)
    .fillColor(COLORS.ink)
    .text(text, ctx.left + 14, y + 26, {
      width: ctx.right - ctx.left - 28,
      height: 20,
      ellipsis: true,
    });
  return y + height + 12;
}

type OrderPaymentNotice = {
  status: Order["payment_status"];
  methodLabel: string;
  amount: number;
  kind: Order["payment_kind"];
  total: number;
};

/**
 * Payment callout for customer-facing receipts. Without `details` this keeps
 * the original red "pay after order" prompt used by manual receipts. Order
 * receipts pass their payment state so the band can stay calm and accurate:
 * green once paid, soft brand while due, neutral for cash on delivery.
 */
function drawPaymentNotice(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
  reference: string,
  details?: OrderPaymentNotice,
): number {
  const width = ctx.right - ctx.left;
  const padX = 14;
  const padY = 11;
  const innerWidth = width - padX * 2;

  let title = "PAYMENT AFTER ORDER";
  let message =
    `After placing order, please send money to ${ctx.contact.bkashDisplay} ` +
    `${ctx.money(ctx.contact.bookingAmount)} with the order number ${reference} ` +
    "for confirming the order.";
  let fill = COLORS.red;
  let titleColor = COLORS.white;
  let bodyColor = COLORS.white;

  if (details) {
    const kindSuffix =
      details.kind === "full"
        ? " (full payment)"
        : details.kind === "booking"
          ? " (booking money)"
          : "";

    if (details.status === "paid") {
      title = "PAYMENT RECEIVED";
      message = `Payment received — thank you. ${details.methodLabel} · ${ctx.money(
        details.amount,
      )}${kindSuffix}.`;
      fill = COLORS.greenSoft;
      titleColor = COLORS.green;
      bodyColor = COLORS.ink;
    } else if (details.status === "pending") {
      title = "PAYMENT AWAITING VERIFICATION";
      message = `Payment submitted — awaiting verification. ${
        details.methodLabel
      } · ${ctx.money(details.amount)}${kindSuffix}.`;
      fill = COLORS.amberSoft;
      titleColor = COLORS.amber;
      bodyColor = COLORS.ink;
    } else if (ctx.contact.onlinePaymentEnabled) {
      const methods = [
        `bKash ${ctx.contact.bkashDisplay}`,
        ctx.contact.nagad ? `Nagad ${ctx.contact.nagadDisplay}` : "",
      ].filter(Boolean);

      if (methods.length > 0) {
        message =
          `Send the booking money ${ctx.money(ctx.contact.bookingAmount)} to ` +
          `${methods.join(" or ")} with order ${reference} to confirm. ` +
          "Or pay the full amount from your order page.";
        fill = COLORS.brandSoft;
        titleColor = COLORS.brandDark;
        bodyColor = COLORS.ink;
      } else {
        title = "CASH ON DELIVERY";
        message = `Please pay ${ctx.money(details.total)} in cash when your order arrives.`;
        fill = COLORS.cream;
        titleColor = COLORS.muted;
        bodyColor = COLORS.ink;
      }
    } else {
      title = "CASH ON DELIVERY";
      message = `Please pay ${ctx.money(details.total)} in cash when your order arrives.`;
      fill = COLORS.cream;
      titleColor = COLORS.muted;
      bodyColor = COLORS.ink;
    }
  }

  doc.font(ctx.fonts.strong).fontSize(9.5);
  const messageHeight = doc.heightOfString(message, {
    width: innerWidth,
    lineGap: 1.5,
  });
  const height = padY + 14 + messageHeight + padY;

  doc.roundedRect(ctx.left, y, width, height, 8).fillColor(fill).fill();

  doc
    .font(ctx.fonts.strong)
    .fontSize(7.5)
    .fillColor(titleColor)
    .text(title, ctx.left + padX, y + padY, {
      width: innerWidth,
      characterSpacing: 1.2,
    });
  doc
    .font(ctx.fonts.strong)
    .fontSize(9.5)
    .fillColor(bodyColor)
    .text(message, ctx.left + padX, y + padY + 14, {
      width: innerWidth,
      lineGap: 1.5,
    });

  return y + height;
}

function drawFooter(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  note: string,
) {
  const y = doc.page.height - 72;
  doc
    .moveTo(ctx.left, y - 12)
    .lineTo(ctx.right, y - 12)
    .dash(2, { space: 3 })
    .lineWidth(0.6)
    .strokeColor(COLORS.lineStrong)
    .stroke()
    .undash();

  doc
    .font(ctx.fonts.strong)
    .fontSize(10)
    .fillColor(COLORS.brand)
    .text(`Thank you for shopping with ${ctx.storeName}.`, ctx.left, y, {
      width: ctx.right - ctx.left,
      align: "center",
    });
  doc
    .font(ctx.fonts.body)
    .fontSize(7.5)
    .fillColor(COLORS.muted)
    .text(note, ctx.left, y + 14, {
      width: ctx.right - ctx.left,
      align: "center",
    });
  doc
    .fontSize(7.5)
    .fillColor(COLORS.muted)
    .text(`${ctx.contact.address} · ${ctx.contact.phoneDisplay}`, ctx.left, y + 27, {
      width: ctx.right - ctx.left,
      align: "center",
    });
}

export async function renderOrderReceipt({
  order,
  items,
  settings,
}: {
  order: Order;
  items: OrderItem[];
  settings: Record<string, string>;
}): Promise<Buffer> {
  return buildPdf(
    settings,
    {
      title: `Receipt ${order.code}`,
      subject: `Order ${order.code}`,
    },
    (doc, ctx) => {
      drawTopAccent(doc);

      const paid = order.payment_status === "paid";
      const methodLabel =
        order.payment_method === "bkash"
          ? "bKash"
          : order.payment_method === "nagad"
            ? "Nagad"
            : "Cash on delivery";
      const kindLabel =
        order.payment_kind === "full"
          ? "full"
          : order.payment_kind === "booking"
            ? "booking"
            : null;
      const paymentStatusLabel = paid
        ? "Paid"
        : order.payment_status === "pending"
          ? "Awaiting verification"
          : "Unpaid";
      const paymentLine = `${methodLabel} · ${paymentStatusLabel}`;
      const noticeAmount = order.payment_amount ?? order.total;

      const trackingNo = order.tracking_id?.trim() ?? "";
      const headerBottom = drawBrandHeader(doc, ctx, {
        title: paid ? "Sales receipt · Paid" : "Sales receipt · Unpaid",
        referenceLabel: "TRACKING NO.",
        reference: trackingNo || null,
        referenceColor: paid ? COLORS.green : COLORS.red,
      });

      const noticeBottom = drawPaymentNotice(
        doc,
        ctx,
        headerBottom + 14,
        order.code,
        {
          status: order.payment_status,
          methodLabel,
          amount: noticeAmount,
          kind: order.payment_kind,
          total: order.total,
        },
      );
      const cardTop = noticeBottom + 14;
      const cardHeight = 142;
      const leftWidth = 350;
      drawCard(doc, ctx.left, cardTop, leftWidth, cardHeight);

      doc
        .font(ctx.fonts.strong)
        .fontSize(7)
        .fillColor(COLORS.brand)
        .text("DELIVER TO", ctx.left + 14, cardTop + 12, { characterSpacing: 1 });
      doc
        .font(ctx.fonts.strong)
        .fontSize(11.5)
        .fillColor(COLORS.ink)
        .text(order.customer_name, ctx.left + 14, cardTop + 28, {
          width: leftWidth - 28,
          ellipsis: true,
          lineBreak: false,
        });

      const address = [order.address, order.city].filter(Boolean).join(", ");
      doc
        .font(ctx.fonts.body)
        .fontSize(9)
        .fillColor(COLORS.ink)
        .text(address, ctx.left + 14, cardTop + 48, {
          width: leftWidth - 28,
          height: 44,
          ellipsis: true,
        });
      doc
        .font(ctx.fonts.body)
        .fontSize(9)
        .fillColor(COLORS.muted)
        .text(order.phone, ctx.left + 14, cardTop + 106, {
          width: leftWidth - 28,
        });

      const metaX = ctx.left + leftWidth + 14;
      const metaWidth = ctx.right - metaX;
      drawCard(doc, metaX, cardTop, metaWidth, cardHeight);

      doc
        .font(ctx.fonts.strong)
        .fontSize(7)
        .fillColor(COLORS.brand)
        .text("ORDER DETAILS", metaX + 14, cardTop + 12, {
          characterSpacing: 1,
        });

      const stampWidth = 52;
      const stampHeight = 15;
      const stampX = metaX + metaWidth - stampWidth - 12;
      doc
        .roundedRect(stampX, cardTop + 9, stampWidth, stampHeight, 7.5)
        .fillColor(paid ? COLORS.greenSoft : COLORS.redSoft)
        .fill();
      doc
        .font(ctx.fonts.strong)
        .fontSize(7)
        .fillColor(paid ? COLORS.green : COLORS.red)
        .text(paid ? "PAID" : "UNPAID", stampX, cardTop + 13, {
          width: stampWidth,
          align: "center",
          characterSpacing: 0.8,
        });

      doc
        .font(ctx.fonts.body)
        .fontSize(8.5)
        .fillColor(COLORS.ink)
        .text(`Order code: ${order.code}`, metaX + 14, cardTop + 26, {
          width: metaWidth - 28,
          lineBreak: false,
        });
      doc
        .font(ctx.fonts.body)
        .fontSize(6.5)
        .fillColor(COLORS.muted)
        .text(TRACKING_GUIDE, metaX + 14, cardTop + 40, {
          width: metaWidth - 28,
          lineGap: 0.5,
        });
      doc
        .font(ctx.fonts.body)
        .fontSize(9)
        .fillColor(COLORS.ink)
        .text(`Placed: ${formatDateTime(order.created_at)}`, metaX + 14, cardTop + 62, {
          width: metaWidth - 28,
        });
      doc.text(
        `Status: ${ORDER_STATUS_LABEL[order.status] ?? order.status}`,
        metaX + 14,
        cardTop + 78,
        { width: metaWidth - 28 },
      );
      doc.text(paymentLine, metaX + 14, cardTop + 94, {
        width: metaWidth - 28,
      });
      if (kindLabel) {
        doc
          .font(ctx.fonts.body)
          .fontSize(7.5)
          .fillColor(COLORS.muted)
          .text(
            `${kindLabel === "booking" ? "Booking money" : "Full payment"} · ${ctx.money(
              noticeAmount,
            )}`,
            metaX + 14,
            cardTop + 110,
            { width: metaWidth - 28, ellipsis: true, lineBreak: false },
          );
      }
      doc
        .font(ctx.fonts.body)
        .fontSize(9)
        .fillColor(COLORS.ink)
        .text(`Items: ${items.reduce((sum, item) => sum + item.qty, 0)}`, metaX + 14, cardTop + 126, {
          width: metaWidth - 28,
        });

      let y = cardTop + cardHeight + 18;

      const columns: TableColumn[] = [
        { label: "ITEM", x: ctx.left + 10, width: 225 },
        { label: "VARIANT", x: ctx.left + 240, width: 85, align: "center" },
        { label: "QTY", x: ctx.left + 330, width: 35, align: "right" },
        { label: "UNIT", x: ctx.left + 370, width: 60, align: "right" },
        { label: "TOTAL", x: ctx.right - 80, width: 80, align: "right" },
      ];

      y = drawTableHeader(doc, ctx, y, columns) + 4;

      items.forEach((item, index) => {
        if (y + 34 > doc.page.height - 110) {
          y = drawContinuationHeader(doc, ctx, `Order ${order.code}`, columns) + 4;
        }

        drawRowBackground(doc, ctx, y, 32, index);
        doc
          .font(ctx.fonts.strong)
          .fontSize(9.5)
          .fillColor(COLORS.ink)
          .text(item.name, columns[0].x, y + 5, {
            width: columns[0].width,
            ellipsis: true,
            lineBreak: false,
          });
        doc
          .font(ctx.fonts.body)
          .fontSize(7.5)
          .fillColor(COLORS.muted)
          .text(item.sku ?? "", columns[0].x, y + 17, {
            width: columns[0].width,
            ellipsis: true,
            lineBreak: false,
          });

        const variant =
          [item.color, item.size].filter((part) => Boolean(part)).join(" / ") || "—";

        doc.font(ctx.fonts.body).fontSize(9).fillColor(COLORS.ink);
        doc.text(variant, columns[1].x, y + 9, {
          width: columns[1].width,
          align: "center",
          lineBreak: false,
          ellipsis: true,
        });
        doc.text(String(item.qty), columns[2].x, y + 9, {
          width: columns[2].width,
          align: "right",
        });
        doc.text(ctx.money(item.unit_price), columns[3].x, y + 9, {
          width: columns[3].width,
          align: "right",
        });
        doc.text(ctx.money(item.unit_price * item.qty), columns[4].x, y + 9, {
          width: columns[4].width,
          align: "right",
        });

        y += 34;
      });

      y = drawTotalsCard(
        doc,
        ctx,
        y + 14,
        [
          { label: "Subtotal", value: ctx.money(order.subtotal) },
          { label: "Tax", value: "included" },
          {
            label: "Delivery fee",
            value: order.shipping === 0 ? "Free" : ctx.money(order.shipping),
          },
        ],
        ctx.money(order.total),
      );

      y += 16;

      if (order.courier) {
        y = drawFeatureCard(doc, ctx, y, "Courier", order.courier);
      }

      drawFooter(
        doc,
        ctx,
        paid
          ? "Payment received · Thank you for shopping with us."
          : order.payment_status === "pending"
            ? "Payment submitted · We will verify it shortly."
            : "Cash on delivery · Orders are confirmed by phone before dispatch.",
      );
    },
  );
}

/**
 * Owner-created receipt for a walk-in or offline customer. The tracking number
 * is the most prominent field; the system receipt number stays small.
 */
export async function renderManualReceipt({
  receipt,
  settings,
}: {
  receipt: ManualReceipt;
  settings: Record<string, string>;
}): Promise<Buffer> {
  return buildPdf(
    settings,
    {
      title: `Receipt ${receipt.receipt_no}`,
      subject: `Manual receipt ${receipt.receipt_no}`,
    },
    (doc, ctx) => {
      drawTopAccent(doc);

      const headerBottom = drawBrandHeader(doc, ctx, {
        title: "Sales receipt",
        referenceLabel: "TRACKING NUMBER",
        reference: receipt.tracking_no,
        referenceLines: [
          `Receipt ${receipt.receipt_no}`,
          `Date: ${formatDayKey(receipt.entry_date)}`,
        ],
      });

      const noticeBottom = drawPaymentNotice(
        doc,
        ctx,
        headerBottom + 14,
        receipt.receipt_no,
      );
      const cardTop = noticeBottom + 14;
      const cardHeight = 112;
      const leftWidth = 338;

      drawCard(doc, ctx.left, cardTop, leftWidth, cardHeight);
      doc
        .font(ctx.fonts.strong)
        .fontSize(7)
        .fillColor(COLORS.brand)
        .text("CUSTOMER", ctx.left + 14, cardTop + 12, { characterSpacing: 1 });
      doc
        .font(ctx.fonts.strong)
        .fontSize(11)
        .fillColor(COLORS.ink)
        .text(receipt.customer_name || "Walk-in customer", ctx.left + 14, cardTop + 27, {
          width: leftWidth - 28,
          ellipsis: true,
          lineBreak: false,
        });

      let detailY = cardTop + 46;
      if (receipt.phone) {
        doc
          .font(ctx.fonts.body)
          .fontSize(9)
          .fillColor(COLORS.ink)
          .text(receipt.phone, ctx.left + 14, detailY, { width: leftWidth - 28 });
        detailY += 16;
      }

      if (receipt.delivery_address) {
        doc
          .font(ctx.fonts.strong)
          .fontSize(6.5)
          .fillColor(COLORS.muted)
          .text("DELIVERY LOCATION", ctx.left + 14, detailY, {
            width: leftWidth - 28,
            characterSpacing: 0.8,
          });
        doc
          .font(ctx.fonts.body)
          .fontSize(8.5)
          .fillColor(COLORS.ink)
          .text(receipt.delivery_address, ctx.left + 14, detailY + 10, {
            width: leftWidth - 28,
            height: 32,
            ellipsis: true,
          });
      }

      const metaX = ctx.left + leftWidth + 14;
      const metaWidth = ctx.right - metaX;
      drawCard(doc, metaX, cardTop, metaWidth, cardHeight);
      doc
        .font(ctx.fonts.strong)
        .fontSize(7)
        .fillColor(COLORS.brand)
        .text("DELIVERY AREA", metaX + 14, cardTop + 12, { characterSpacing: 1 });
      doc
        .font(ctx.fonts.strong)
        .fontSize(11)
        .fillColor(COLORS.ink)
        .text(
          receipt.delivery_zone === "outside" ? "Outside Dhaka" : "Inside Dhaka",
          metaX + 14,
          cardTop + 28,
          { width: metaWidth - 28 },
        );
      doc
        .font(ctx.fonts.body)
        .fontSize(9)
        .fillColor(COLORS.muted)
        .text(
          `Fee: ${receipt.delivery_fee === 0 ? "Free" : ctx.money(receipt.delivery_fee)}`,
          metaX + 14,
          cardTop + 48,
          { width: metaWidth - 28 },
        );
      doc.text(
        `Items: ${receipt.items.reduce((sum, item) => sum + item.qty, 0)}`,
        metaX + 14,
        cardTop + 64,
        { width: metaWidth - 28 },
      );

      let y = cardTop + cardHeight + 18;

      const columns: TableColumn[] = [
        { label: "ITEM", x: ctx.left + 10, width: 330 },
        { label: "QTY", x: ctx.right - 190, width: 50, align: "right" },
        { label: "AMOUNT", x: ctx.right - 120, width: 100, align: "right" },
      ];

      y = drawTableHeader(doc, ctx, y, columns) + 4;

      const subtotal =
        Number(receipt.subtotal) ||
        receipt.items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

      receipt.items.forEach((item, index) => {
        if (y + 30 > doc.page.height - 110) {
          y = drawContinuationHeader(doc, ctx, `Receipt ${receipt.receipt_no}`, columns) + 4;
        }

        drawRowBackground(doc, ctx, y, 28, index);
        const size = (item as typeof item & { size?: string | null }).size;
        const colorShown =
          item.color_name && item.description.includes(item.color_name);
        const variant = colorShown
          ? size
          : [item.color_name, size].filter((part) => Boolean(part)).join(" · ");
        const description =
          size && variant && !item.description.includes(size)
            ? `${item.description} · ${variant}`
            : item.description;
        doc
          .font(ctx.fonts.strong)
          .fontSize(9.5)
          .fillColor(COLORS.ink)
          .text(description, columns[0].x, y + 8, {
            width: columns[0].width,
            ellipsis: true,
            lineBreak: false,
          });
        doc
          .font(ctx.fonts.body)
          .fontSize(9.5)
          .fillColor(COLORS.ink)
          .text(String(item.qty), columns[1].x, y + 8, {
            width: columns[1].width,
            align: "right",
          });
        doc
          .font(ctx.fonts.body)
          .fontSize(9.5)
          .fillColor(COLORS.ink)
          .text(ctx.money(item.amount), columns[2].x, y + 8, {
            width: columns[2].width,
            align: "right",
          });

        y += 30;
      });

      drawTotalsCard(
        doc,
        ctx,
        y + 16,
        [
          { label: "Subtotal", value: ctx.money(subtotal) },
          {
            label: "Delivery fee",
            value:
              receipt.delivery_fee === 0 ? "Free" : ctx.money(receipt.delivery_fee),
          },
        ],
        ctx.money(receipt.total),
      );

      drawFooter(doc, ctx, "Keep this receipt — it is your proof of purchase.");
    },
  );
}

/* --------------------------- 80mm thermal receipt -------------------------- */

/** 80mm paper is 226.77 PDF points wide. */
const MINI_WIDTH = Math.round((80 / 25.4) * 72 * 100) / 100;
/** ~100mm wide customer-facing receipt for reading on a phone. */
const MOBILE_WIDTH = Math.round((100 / 25.4) * 72 * 100) / 100;
const MINI_MARGIN = 11;
const MINI_PROBE_HEIGHT = 12000;
const MINI_MAX_SINGLE_HEIGHT = 1600;
const MINI_CONTINUATION_HEIGHT = 1400;
const MINI_ITEM_TOTAL_WIDTH = 62;
const MINI_INK = "#111111";
const MINI_MUTED = "#555555";
const MINI_LINE = "#b8b8b8";

type MiniDraw = (
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  contentBottom: number,
) => number;

function createMiniContext(
  doc: PDFKit.PDFDocument,
  settings: Record<string, string>,
  logo: Buffer | string | null,
  width = MINI_WIDTH,
): ReceiptContext {
  const fonts = registerFonts(doc);
  const currency = fonts.unicode
    ? settings.currency || CURRENCY_SYMBOL
    : CURRENCY_ASCII_FALLBACK;

  return {
    fonts,
    money: makeMoney(currency),
    contact: storeContact(settings),
    storeName: settings.store_name || STORE_NAME,
    logo,
    left: MINI_MARGIN,
    right: width - MINI_MARGIN,
  };
}

/**
 * Measures the receipt first, then renders it into a page that is exactly as
 * tall as the content (within a cap) so the thermal printer does not feed a
 * blank tail. Very long receipts continue on additional pages of the same width.
 */
async function buildMiniPdf(
  settings: Record<string, string>,
  meta: { title: string; subject: string },
  draw: MiniDraw,
  width = MINI_WIDTH,
): Promise<Buffer> {
  const logo = await resolveLogo(settings);

  const probe = new PDFDocument({
    size: [width, MINI_PROBE_HEIGHT],
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
  });
  probe.on("data", () => undefined);

  let measured = 0;
  try {
    const probeCtx = createMiniContext(probe, settings, null, width);
    measured = draw(probe, probeCtx, Number.POSITIVE_INFINITY);
  } finally {
    probe.end();
  }

  const singlePage = measured <= MINI_MAX_SINGLE_HEIGHT;
  const pageHeight = singlePage
    ? Math.max(Math.ceil(measured + MINI_MARGIN), 240)
    : MINI_CONTINUATION_HEIGHT;
  const contentBottom = singlePage
    ? Number.POSITIVE_INFINITY
    : pageHeight - MINI_MARGIN;

  let cleanup: PDFKit.PDFDocument | null = null;

  try {
    const doc = new PDFDocument({
      size: [width, pageHeight],
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      info: {
        Title: meta.title,
        Author: settings.store_name || STORE_NAME,
        Subject: meta.subject,
      },
    });
    cleanup = doc;

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    const finished = new Promise<Buffer>((resolve, reject) => {
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);
    });

    const ctx = createMiniContext(doc, settings, logo, width);
    draw(doc, ctx, contentBottom);
    doc.end();

    return await finished;
  } catch (error) {
    try {
      cleanup?.destroy();
    } catch {
      /* ignore cleanup errors */
    }
    throw error;
  }
}

function miniLine(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
  dashed = false,
) {
  doc
    .moveTo(ctx.left, y)
    .lineTo(ctx.right, y)
    .lineWidth(0.6)
    .strokeColor(MINI_LINE);
  if (dashed) doc.dash(2, { space: 2 });
  doc.stroke();
  if (dashed) doc.undash();
}

function miniEnsure(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
  needed: number,
  contentBottom: number,
): number {
  if (y + needed <= contentBottom) return y;

  doc.addPage({
    size: [doc.page.width, doc.page.height],
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
  });
  doc
    .font(ctx.fonts.body)
    .fontSize(7)
    .fillColor(MINI_MUTED)
    .text(`${ctx.storeName} · continued`, ctx.left, MINI_MARGIN, {
      width: ctx.right - ctx.left,
      align: "center",
    });
  return MINI_MARGIN + 14;
}

/** Monochrome logo block for thermal printing; falls back to the store initial. */
function drawMiniLogo(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  x: number,
  y: number,
  size: number,
) {
  let drawn = false;

  if (ctx.logo) {
    try {
      doc.image(ctx.logo, x, y, {
        fit: [size, size],
        align: "center",
        valign: "center",
      });
      drawn = true;
    } catch {
      /* fall back to the initial below */
    }
  }

  if (!drawn) {
    doc
      .circle(x + size / 2, y + size / 2, size / 2)
      .lineWidth(1)
      .strokeColor(MINI_INK)
      .stroke();
    const initial = ctx.storeName.trim().charAt(0).toUpperCase() || "S";
    doc
      .font(ctx.fonts.strong)
      .fontSize(size * 0.4)
      .fillColor(MINI_INK)
      .text(initial, x, y + size * 0.28, {
        width: size,
        align: "center",
        lineBreak: false,
      });
  }
}

function drawMiniHeader(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
): number {
  const size = 30;
  drawMiniLogo(doc, ctx, ctx.left, y, size);

  const textX = ctx.left + size + 9;
  const textWidth = ctx.right - textX;
  doc
    .font(ctx.fonts.strong)
    .fontSize(13)
    .fillColor(MINI_INK)
    .text(ctx.storeName, textX, y + 3, {
      width: textWidth,
      ellipsis: true,
      lineBreak: false,
    });
  doc
    .font(ctx.fonts.body)
    .fontSize(7.5)
    .fillColor(MINI_MUTED)
    .text(ctx.contact.phoneDisplay, textX, y + 20, {
      width: textWidth,
      ellipsis: true,
      lineBreak: false,
    });

  const bottom = y + size + 7;
  miniLine(doc, ctx, bottom);
  return bottom + 10;
}

function drawMiniTracking(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
  label: string,
  value: string,
): number {
  const reference = value.trim() || "—";
  doc
    .font(ctx.fonts.strong)
    .fontSize(7)
    .fillColor(MINI_MUTED)
    .text(label.toUpperCase(), ctx.left, y, {
      width: ctx.right - ctx.left,
      characterSpacing: 1.2,
    });

  const size =
    reference.length > 22
      ? 17
      : reference.length > 16
        ? 20
        : reference.length > 12
          ? 23
          : 26;

  doc
    .font(ctx.fonts.strong)
    .fontSize(size)
    .fillColor(MINI_INK)
    .text(reference, ctx.left, y + 11, {
      width: ctx.right - ctx.left,
      lineBreak: false,
      ellipsis: true,
    });

  const bottom = y + 11 + size + 7;
  miniLine(doc, ctx, bottom);
  return bottom + 10;
}

function drawMiniMetaRow(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
  label: string,
  value: string,
): number {
  const labelWidth = 68;
  doc
    .font(ctx.fonts.body)
    .fontSize(8.5)
    .fillColor(MINI_MUTED)
    .text(label, ctx.left, y, {
      width: labelWidth,
      lineBreak: false,
      ellipsis: true,
    });
  doc
    .font(ctx.fonts.strong)
    .fontSize(9.5)
    .fillColor(MINI_INK)
    .text(value, ctx.left + labelWidth, y - 0.5, {
      width: ctx.right - ctx.left - labelWidth,
      align: "right",
      lineBreak: false,
      ellipsis: true,
    });
  return y + 13;
}

function drawMiniSectionLabel(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
  label: string,
): number {
  doc
    .font(ctx.fonts.strong)
    .fontSize(7)
    .fillColor(MINI_MUTED)
    .text(label, ctx.left, y, {
      width: ctx.right - ctx.left,
      characterSpacing: 1.2,
    });
  return y + 11;
}

function drawMiniCustomer(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
  customer: { name: string; phone: string; address: string },
): number {
  y = drawMiniSectionLabel(doc, ctx, y, "CUSTOMER");
  const width = ctx.right - ctx.left;

  doc
    .font(ctx.fonts.strong)
    .fontSize(14)
    .fillColor(MINI_INK)
    .text(customer.name || "Walk-in customer", ctx.left, y, {
      width,
      ellipsis: true,
      lineBreak: false,
    });
  y += 19;

  if (customer.phone) {
    doc
      .font(ctx.fonts.strong)
      .fontSize(12)
      .fillColor(MINI_INK)
      .text(customer.phone, ctx.left, y, {
        width,
        ellipsis: true,
        lineBreak: false,
      });
    y += 16;
  }

  if (customer.address) {
    doc.font(ctx.fonts.body).fontSize(10.5).fillColor(MINI_INK);
    const natural = doc.heightOfString(customer.address, {
      width,
      lineGap: 1,
    });
    const height = Math.min(natural, 62);
    doc.text(customer.address, ctx.left, y, {
      width,
      height,
      ellipsis: true,
      lineGap: 1,
    });
    y += height + 3;
  }

  return y + 4;
}

function miniItemNameWidth(ctx: ReceiptContext) {
  return ctx.right - ctx.left - MINI_ITEM_TOTAL_WIDTH - 4;
}

function miniItemNameHeight(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  name: string,
): number {
  doc.font(ctx.fonts.strong).fontSize(11.5);
  const lineHeight = doc.currentLineHeight() + 1;
  const natural = doc.heightOfString(name, {
    width: miniItemNameWidth(ctx),
    lineGap: 1,
  });
  return Math.min(natural, lineHeight * 3);
}

function drawMiniItem(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
  item: {
    name: string;
    meta: string;
    qty: number;
    unitPrice: number;
    total: number;
  },
): number {
  const nameWidth = miniItemNameWidth(ctx);
  doc.font(ctx.fonts.strong).fontSize(11.5);
  const nameHeight = miniItemNameHeight(doc, ctx, item.name);

  doc.fillColor(MINI_INK).text(item.name, ctx.left, y, {
    width: nameWidth,
    height: nameHeight + 1,
    ellipsis: true,
    lineGap: 1,
  });
  doc
    .font(ctx.fonts.strong)
    .fontSize(11)
    .fillColor(MINI_INK)
    .text(ctx.money(item.total), ctx.right - MINI_ITEM_TOTAL_WIDTH, y, {
      width: MINI_ITEM_TOTAL_WIDTH,
      align: "right",
      lineBreak: false,
    });

  if (item.meta) {
    doc
      .font(ctx.fonts.body)
      .fontSize(9)
      .fillColor(MINI_MUTED)
      .text(item.meta, ctx.left, y + nameHeight + 2, {
        width: nameWidth,
        ellipsis: true,
        lineBreak: false,
      });
  }

  doc
    .font(ctx.fonts.body)
    .fontSize(9.5)
    .fillColor(MINI_INK)
    .text(`${item.qty} × ${ctx.money(item.unitPrice)}`, ctx.left, y + nameHeight + 14, {
      width: nameWidth,
      ellipsis: true,
      lineBreak: false,
    });

  const bottom = y + nameHeight + 26;
  miniLine(doc, ctx, bottom + 6, true);
  return bottom + 12;
}

function drawMiniTotals(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
  rows: { label: string; value: string }[],
  total: string,
): number {
  const rowHeight = 14;
  miniLine(doc, ctx, y);

  let rowY = y + 8;
  for (const row of rows) {
    doc
      .font(ctx.fonts.body)
      .fontSize(9.5)
      .fillColor(MINI_MUTED)
      .text(row.label, ctx.left, rowY, { width: 110 });
    doc
      .font(ctx.fonts.strong)
      .fontSize(10)
      .fillColor(MINI_INK)
      .text(row.value, ctx.right - 90, rowY - 0.5, {
        width: 90,
        align: "right",
        lineBreak: false,
      });
    rowY += rowHeight;
  }

  miniLine(doc, ctx, rowY);
  rowY += 6;
  doc
    .font(ctx.fonts.strong)
    .fontSize(11)
    .fillColor(MINI_INK)
    .text("TOTAL", ctx.left, rowY + 5, { width: 100 });
  doc
    .font(ctx.fonts.strong)
    .fontSize(16)
    .fillColor(MINI_INK)
    .text(total, ctx.right - 120, rowY, {
      width: 120,
      align: "right",
      lineBreak: false,
    });

  return rowY + 24;
}

function drawMiniPaymentNotice(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
  reference: string,
): number {
  const width = ctx.right - ctx.left;
  const pad = 8;
  const innerWidth = width - pad * 2;
  const message =
    `Send ${ctx.money(ctx.contact.bookingAmount)} to bKash ` +
    `${ctx.contact.bkashDisplay} after ordering. Reference: ${reference}.`;

  doc.font(ctx.fonts.strong).fontSize(8.5);
  const messageHeight = doc.heightOfString(message, {
    width: innerWidth,
    lineGap: 1,
  });
  const height = pad + 11 + messageHeight + pad;

  doc
    .roundedRect(ctx.left, y, width, height, 3)
    .lineWidth(1)
    .strokeColor(MINI_INK)
    .stroke();
  doc
    .font(ctx.fonts.strong)
    .fontSize(7)
    .fillColor(MINI_INK)
    .text("PAYMENT AFTER ORDER", ctx.left + pad, y + pad, {
      width: innerWidth,
      characterSpacing: 1.1,
    });
  doc
    .font(ctx.fonts.strong)
    .fontSize(8.5)
    .fillColor(MINI_INK)
    .text(message, ctx.left + pad, y + pad + 11, {
      width: innerWidth,
      lineGap: 1,
    });

  return y + height;
}

function drawMiniFooter(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
): number {
  const width = ctx.right - ctx.left;
  miniLine(doc, ctx, y, true);

  let current = y + 9;
  doc
    .font(ctx.fonts.strong)
    .fontSize(8)
    .fillColor(MINI_INK)
    .text("Admin copy", ctx.left, current, {
      width,
      align: "center",
      characterSpacing: 0.8,
    });
  current += 12;
  doc
    .font(ctx.fonts.body)
    .fontSize(7.5)
    .fillColor(MINI_MUTED)
    .text(ctx.storeName, ctx.left, current, {
      width,
      align: "center",
      ellipsis: true,
    });
  current += 10;

  doc.font(ctx.fonts.body).fontSize(7.5).fillColor(MINI_MUTED);
  const address = `${ctx.contact.address} · ${ctx.contact.phoneDisplay}`;
  const height = doc.heightOfString(address, {
    width,
    align: "center",
    lineGap: 0.5,
  });
  doc.text(address, ctx.left, current, {
    width,
    align: "center",
    lineGap: 0.5,
  });

  return current + height;
}

/** Centered customer-facing title for the mobile receipt. */
function drawMobileTitle(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
): number {
  doc
    .font(ctx.fonts.strong)
    .fontSize(12)
    .fillColor(COLORS.brand)
    .text("CUSTOMER RECEIPT", ctx.left, y, {
      width: ctx.right - ctx.left,
      align: "center",
      characterSpacing: 1.6,
      lineBreak: false,
    });
  return y + 19;
}

/** Big boxed order code that the customer types on the public track page. */
function drawMobileTrackingBox(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
  code: string,
  website: string,
): number {
  const width = ctx.right - ctx.left;
  const pad = 12;
  const innerWidth = width - pad * 2;
  const reference = code.trim() || "—";

  doc.font(ctx.fonts.strong).fontSize(7);
  const labelHeight = doc.currentLineHeight();
  let codeSize =
    reference.length > 24
      ? 17
      : reference.length > 20
        ? 20
        : reference.length > 16
          ? 23
          : reference.length > 12
            ? 26
            : 28;
  doc.font(ctx.fonts.strong).fontSize(codeSize);
  while (codeSize > 14 && doc.widthOfString(reference) > innerWidth) {
    codeSize -= 1;
    doc.fontSize(codeSize);
  }
  const codeHeight = doc.currentLineHeight();
  doc.font(ctx.fonts.body).fontSize(8.5);
  const hintHeight = doc.heightOfString(TRACKING_GUIDE, {
    width: innerWidth,
    align: "center",
    lineGap: 1,
  });
  doc.font(ctx.fonts.strong).fontSize(9.5);
  const urlHeight = doc.currentLineHeight();

  const height =
    pad + labelHeight + 2 + codeHeight + 3 + hintHeight + 5 + urlHeight + pad;

  doc
    .roundedRect(ctx.left, y, width, height, 5)
    .fillColor(COLORS.cream)
    .fill();
  doc
    .roundedRect(ctx.left, y, width, height, 5)
    .lineWidth(1.2)
    .strokeColor(COLORS.brand)
    .stroke();

  let current = y + pad;
  doc
    .font(ctx.fonts.strong)
    .fontSize(7)
    .fillColor(COLORS.brandDark)
    .text("TRACKING CODE", ctx.left + pad, current, {
      width: innerWidth,
      align: "center",
      characterSpacing: 1.2,
    });
  current += labelHeight + 2;
  doc
    .font(ctx.fonts.strong)
    .fontSize(codeSize)
    .fillColor(MINI_INK)
    .text(reference, ctx.left + pad, current, {
      width: innerWidth,
      align: "center",
      lineBreak: false,
      ellipsis: true,
    });
  current += codeHeight + 3;
  doc
    .font(ctx.fonts.body)
    .fontSize(8.5)
    .fillColor(MINI_MUTED)
    .text(TRACKING_GUIDE, ctx.left + pad, current, {
      width: innerWidth,
      align: "center",
      lineGap: 1,
    });
  current += hintHeight + 5;
  doc
    .font(ctx.fonts.strong)
    .fontSize(9.5)
    .fillColor(COLORS.brand)
    .text(website, ctx.left + pad, current, {
      width: innerWidth,
      align: "center",
      lineBreak: false,
    });

  return y + height;
}

/** Filled PAID / AWAITING VERIFICATION / UNPAID band with its amount. */
function drawMobilePaymentBand(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
  status: Order["payment_status"],
  amount: number,
): number {
  const width = ctx.right - ctx.left;
  const height = 34;
  const label =
    status === "paid"
      ? "PAID"
      : status === "pending"
        ? "AWAITING VERIFICATION"
        : "UNPAID";
  const fill =
    status === "paid"
      ? COLORS.green
      : status === "pending"
        ? COLORS.amber
        : MINI_INK;
  const size = label.length > 12 ? 10 : 14;

  doc.roundedRect(ctx.left, y, width, height, 4).fillColor(fill).fill();
  doc
    .font(ctx.fonts.strong)
    .fontSize(size)
    .fillColor(COLORS.white)
    .text(label, ctx.left + 10, y + (height - size) / 2 - 1, {
      width: width - 120,
      lineBreak: false,
      ellipsis: true,
    });
  doc
    .font(ctx.fonts.strong)
    .fontSize(12)
    .fillColor(COLORS.white)
    .text(ctx.money(amount), ctx.right - 95, y + 10, {
      width: 85,
      align: "right",
      lineBreak: false,
    });

  return y + height;
}

/** Customer-facing footer: thank-you copy, site address and contact details. */
function drawMobileFooter(
  doc: PDFKit.PDFDocument,
  ctx: ReceiptContext,
  y: number,
  website: string,
): number {
  const width = ctx.right - ctx.left;
  miniLine(doc, ctx, y);
  let current = y + 10;

  const thanks = `Thank you for shopping with ${ctx.storeName}.`;
  doc.font(ctx.fonts.strong).fontSize(9).fillColor(MINI_INK);
  const thanksHeight = doc.heightOfString(thanks, {
    width,
    align: "center",
    lineGap: 1,
  });
  doc.text(thanks, ctx.left, current, {
    width,
    align: "center",
    lineGap: 1,
  });
  current += thanksHeight + 3;

  doc
    .font(ctx.fonts.strong)
    .fontSize(8.5)
    .fillColor(COLORS.brand)
    .text(website, ctx.left, current, {
      width,
      align: "center",
      lineBreak: false,
    });
  current += 12;

  const contactLine = `${ctx.contact.address} · ${ctx.contact.phoneDisplay}`;
  doc.font(ctx.fonts.body).fontSize(7.5).fillColor(MINI_MUTED);
  const contactHeight = doc.heightOfString(contactLine, {
    width,
    align: "center",
    lineGap: 0.5,
  });
  doc.text(contactLine, ctx.left, current, {
    width,
    align: "center",
    lineGap: 0.5,
  });

  return current + contactHeight;
}

/** Compact receipt for 80mm thermal printers used by the admin panel. */
export async function renderOrderReceiptMini({
  order,
  items,
  settings,
}: {
  order: Order;
  items: OrderItem[];
  settings: Record<string, string>;
}): Promise<Buffer> {
  return buildMiniPdf(
    settings,
    {
      title: `Receipt ${order.code}`,
      subject: `Admin thermal receipt ${order.code}`,
    },
    (doc, ctx, contentBottom) => {
      let y = MINI_MARGIN;
      y = drawMiniHeader(doc, ctx, y);
      y = drawMiniTracking(
        doc,
        ctx,
        y,
        "Tracking no.",
        order.tracking_id?.trim() || order.code,
      );
      y = drawMiniMetaRow(doc, ctx, y, "Order no", order.code);
      y = drawMiniMetaRow(doc, ctx, y, "Date", formatDateTime(order.created_at));
      y = drawMiniMetaRow(
        doc,
        ctx,
        y,
        "Status",
        ORDER_STATUS_LABEL[order.status] ?? order.status,
      );
      y += 6;

      y = miniEnsure(doc, ctx, y, 120, contentBottom);
      y = drawMiniCustomer(doc, ctx, y, {
        name: order.customer_name,
        phone: order.phone,
        address: [order.address, order.city].filter(Boolean).join(", "),
      });
      y += 4;

      y = miniEnsure(doc, ctx, y, 24, contentBottom);
      doc
        .font(ctx.fonts.strong)
        .fontSize(7)
        .fillColor(MINI_MUTED)
        .text(`ITEMS (${items.reduce((sum, item) => sum + item.qty, 0)})`, ctx.left, y, {
          width: ctx.right - ctx.left,
          characterSpacing: 1.1,
        });
      y += 13;

      for (const item of items) {
        const variant =
          [item.color, item.size].filter((part) => Boolean(part)).join(" / ");
        const meta = [variant, item.sku].filter((part) => Boolean(part)).join(" · ");
        const nameHeight = miniItemNameHeight(doc, ctx, item.name);
        y = miniEnsure(doc, ctx, y, nameHeight + 40, contentBottom);
        y = drawMiniItem(doc, ctx, y, {
          name: item.name,
          meta,
          qty: item.qty,
          unitPrice: item.unit_price,
          total: item.unit_price * item.qty,
        });
      }

      y += 4;
      y = miniEnsure(doc, ctx, y, 2 * 14 + 42, contentBottom);
      y = drawMiniTotals(
        doc,
        ctx,
        y,
        [
          { label: "Subtotal", value: ctx.money(order.subtotal) },
          {
            label: "Delivery",
            value: order.shipping === 0 ? "Free" : ctx.money(order.shipping),
          },
        ],
        ctx.money(order.total),
      );

      y += 10;
      y = miniEnsure(doc, ctx, y, 80, contentBottom);
      y = drawMiniPaymentNotice(doc, ctx, y, order.code);
      y += 12;

      y = miniEnsure(doc, ctx, y, 100, contentBottom);
      y = drawMiniFooter(doc, ctx, y);

      return y + MINI_MARGIN;
    },
  );
}

/** Customer-facing receipt sized for reading and sharing on a phone. */
export async function renderOrderReceiptMobile({
  order,
  items,
  settings,
}: {
  order: Order;
  items: OrderItem[];
  settings: Record<string, string>;
}): Promise<Buffer> {
  return buildMiniPdf(
    settings,
    {
      title: `Customer receipt ${order.code}`,
      subject: `Customer receipt ${order.code}`,
    },
    (doc, ctx, contentBottom) => {
      const website = `${SITE_URL.replace(/^https?:\/\//i, "")}/track`;
      const methodLabel =
        order.payment_method === "bkash"
          ? "bKash"
          : order.payment_method === "nagad"
            ? "Nagad"
            : "Cash on delivery";
      const paymentLabel =
        order.payment_status === "paid"
          ? "PAID"
          : order.payment_status === "pending"
            ? "AWAITING VERIFICATION"
            : "UNPAID";
      const paymentAmount =
        order.payment_status === "due"
          ? order.total
          : order.payment_amount ?? order.total;
      const kindLabel =
        order.payment_kind === "full"
          ? "Full payment"
          : order.payment_kind === "booking"
            ? "Booking payment"
            : "";
      const trackingId = order.tracking_id?.trim() ?? "";

      let y = MINI_MARGIN;
      y = drawMiniHeader(doc, ctx, y);
      y = drawMobileTitle(doc, ctx, y + 2);
      y = miniEnsure(doc, ctx, y, 115, contentBottom);
      y = drawMobileTrackingBox(doc, ctx, y, order.code, website);
      y += 8;

      if (trackingId) {
        y = miniEnsure(doc, ctx, y, 20, contentBottom);
        y = drawMiniMetaRow(doc, ctx, y, "Courier tracking", trackingId);
      }

      y = miniEnsure(doc, ctx, y, 60, contentBottom);
      y = drawMiniMetaRow(doc, ctx, y, "Date", formatDateTime(order.created_at));
      y = drawMiniMetaRow(
        doc,
        ctx,
        y,
        "Order status",
        ORDER_STATUS_LABEL[order.status] ?? order.status,
      );
      y = drawMiniMetaRow(
        doc,
        ctx,
        y,
        "Payment",
        `${paymentLabel} · ${methodLabel}`,
      );
      y += 8;

      y = miniEnsure(doc, ctx, y, 110, contentBottom);
      y = drawMiniCustomer(doc, ctx, y, {
        name: order.customer_name,
        phone: order.phone,
        address: [order.address, order.city].filter(Boolean).join(", "),
      });
      y += 4;

      y = miniEnsure(doc, ctx, y, 24, contentBottom);
      doc
        .font(ctx.fonts.strong)
        .fontSize(7)
        .fillColor(MINI_MUTED)
        .text(`ITEMS (${items.reduce((sum, item) => sum + item.qty, 0)})`, ctx.left, y, {
          width: ctx.right - ctx.left,
          characterSpacing: 1.1,
        });
      y += 13;

      for (const item of items) {
        const variant =
          [item.color, item.size].filter((part) => Boolean(part)).join(" / ");
        const meta = [variant, item.sku].filter((part) => Boolean(part)).join(" · ");
        const nameHeight = miniItemNameHeight(doc, ctx, item.name);
        y = miniEnsure(doc, ctx, y, nameHeight + 40, contentBottom);
        y = drawMiniItem(doc, ctx, y, {
          name: item.name,
          meta,
          qty: item.qty,
          unitPrice: item.unit_price,
          total: item.unit_price * item.qty,
        });
      }

      y += 4;
      y = miniEnsure(doc, ctx, y, 2 * 14 + 42, contentBottom);
      y = drawMiniTotals(
        doc,
        ctx,
        y,
        [
          { label: "Subtotal", value: ctx.money(order.subtotal) },
          {
            label: "Delivery",
            value: order.shipping === 0 ? "Free" : ctx.money(order.shipping),
          },
        ],
        ctx.money(order.total),
      );

      y += 10;
      y = miniEnsure(doc, ctx, y, 125, contentBottom);
      y = drawMiniSectionLabel(doc, ctx, y, "PAYMENT DETAILS");
      y = drawMiniMetaRow(doc, ctx, y, "Method", methodLabel);
      if (kindLabel) {
        y = drawMiniMetaRow(doc, ctx, y, "Type", kindLabel);
      }
      if (order.payment_ref?.trim()) {
        y = drawMiniMetaRow(doc, ctx, y, "TrxID", order.payment_ref.trim());
      }
      y += 6;
      y = miniEnsure(doc, ctx, y, 40, contentBottom);
      y = drawMobilePaymentBand(doc, ctx, y, order.payment_status, paymentAmount);

      y += 12;
      y = miniEnsure(doc, ctx, y, 90, contentBottom);
      y = drawMobileFooter(doc, ctx, y, website);

      return y + MINI_MARGIN;
    },
    MOBILE_WIDTH,
  );
}

/** Compact receipt for 80mm thermal printers, manual (walk-in) receipts. */
export async function renderManualReceiptMini({
  receipt,
  settings,
}: {
  receipt: ManualReceipt;
  settings: Record<string, string>;
}): Promise<Buffer> {
  return buildMiniPdf(
    settings,
    {
      title: `Receipt ${receipt.receipt_no}`,
      subject: `Admin thermal receipt ${receipt.receipt_no}`,
    },
    (doc, ctx, contentBottom) => {
      let y = MINI_MARGIN;
      y = drawMiniHeader(doc, ctx, y);
      y = drawMiniTracking(
        doc,
        ctx,
        y,
        "Tracking no.",
        receipt.tracking_no?.trim() || receipt.receipt_no,
      );
      y = drawMiniMetaRow(doc, ctx, y, "Receipt no", receipt.receipt_no);
      y = drawMiniMetaRow(doc, ctx, y, "Date", formatDayKey(receipt.entry_date));
      y = drawMiniMetaRow(
        doc,
        ctx,
        y,
        "Delivery",
        receipt.delivery_zone === "outside" ? "Outside Dhaka" : "Inside Dhaka",
      );
      y += 6;

      const deliveryAddress =
        receipt.delivery_address?.trim() ||
        (receipt.delivery_zone === "outside" ? "Outside Dhaka" : "Inside Dhaka");

      y = miniEnsure(doc, ctx, y, 120, contentBottom);
      y = drawMiniCustomer(doc, ctx, y, {
        name: receipt.customer_name,
        phone: receipt.phone,
        address: deliveryAddress,
      });
      y += 4;

      y = miniEnsure(doc, ctx, y, 24, contentBottom);
      doc
        .font(ctx.fonts.strong)
        .fontSize(7)
        .fillColor(MINI_MUTED)
        .text(
          `ITEMS (${receipt.items.reduce((sum, item) => sum + item.qty, 0)})`,
          ctx.left,
          y,
          {
            width: ctx.right - ctx.left,
            characterSpacing: 1.1,
          },
        );
      y += 13;

      for (const item of receipt.items) {
        const size = item.size;
        const colorShown =
          item.color_name && item.description.includes(item.color_name);
        const variant = colorShown
          ? size
          : [item.color_name, size].filter((part) => Boolean(part)).join(" · ");
        const description =
          size && variant && !item.description.includes(size)
            ? `${item.description} · ${variant}`
            : item.description;
        const unitPrice =
          Number(item.unit_price) ||
          (item.qty > 0 ? Number(item.amount) / item.qty : 0);
        const nameHeight = miniItemNameHeight(doc, ctx, description);

        y = miniEnsure(doc, ctx, y, nameHeight + 40, contentBottom);
        y = drawMiniItem(doc, ctx, y, {
          name: description,
          meta: "",
          qty: item.qty,
          unitPrice,
          total: Number(item.amount) || 0,
        });
      }

      const subtotal =
        Number(receipt.subtotal) ||
        receipt.items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

      y += 4;
      y = miniEnsure(doc, ctx, y, 2 * 14 + 42, contentBottom);
      y = drawMiniTotals(
        doc,
        ctx,
        y,
        [
          { label: "Subtotal", value: ctx.money(subtotal) },
          {
            label: "Delivery",
            value:
              receipt.delivery_fee === 0 ? "Free" : ctx.money(receipt.delivery_fee),
          },
        ],
        ctx.money(receipt.total),
      );

      y += 10;
      y = miniEnsure(doc, ctx, y, 80, contentBottom);
      y = drawMiniPaymentNotice(doc, ctx, y, receipt.receipt_no);
      y += 12;

      y = miniEnsure(doc, ctx, y, 100, contentBottom);
      y = drawMiniFooter(doc, ctx, y);

      return y + MINI_MARGIN;
    },
  );
}
