import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { ready, withTransaction } from "./mongoose";
import {
  Counter,
  Order,
  OrderItem,
  Product,
  ProductColor,
  StockMove,
  isObjectId,
  productColorDTO,
  productDTO,
  toObjectId,
} from "./models";
import { getSettings } from "./queries";
import { buildOrderCode, storeDayKey } from "./order-code";
import { applyStockDelta, readStock } from "./stock";
import { parseSizes } from "./utils";
import type { Product as ProductRow, ProductColor as ProductColorRow } from "./types";
import { MAX_QTY_PER_LINE } from "./config";
import { deliveryFees, shippingForZone, type DeliveryZone } from "./delivery";
import { deliveryOfferApplies, parseDeliveryOffer } from "./delivery-offer";
import { preorderEnabled } from "./promotions";

export type NewOrderInput = {
  customer_name: string;
  phone: string;
  address: string;
  city: string;
  delivery_zone?: DeliveryZone;
  note: string;
  items: { productId: string; qty: number; size?: string | null; colorId?: string | null }[];
};

export type UpdateOrderInput = {
  customer_name: string;
  phone: string;
  address: string;
  city: string;
  delivery_zone: "dhaka" | "outside";
  note?: string;
  items: Array<{ productId: string; size?: string | null; colorId?: string | null; qty: number }>;
};

export type OrderResult =
  | { ok: true; code: string; token: string; total: number; orderId: string }
  | { ok: false; error: string };

/** A rejected edit: the message is safe to show to the user. */
class OrderEditRejected extends Error {}

function isDuplicateKeyError(error: unknown): boolean {
  const candidate = error as { code?: number; cause?: { code?: number } } | null;
  return candidate?.code === 11000 || candidate?.cause?.code === 11000;
}

type OrderLine = {
  productId: string;
  qty: number;
  size: string | null;
  colorId: string | null;
  color: string | null;
};

/**
 * Creates an order, decrements the exact variant (size × colour) — or the
 * legacy colour/product stock — and writes a stock movement per line, all
 * inside a single transaction.
 *
 * The order code is allocated inside that transaction too, so the daily
 * counter and the order always move together: a failed insert rolls the
 * counter back and the number is reused.
 */
export async function createOrder(input: NewOrderInput): Promise<OrderResult> {
  // The checkout action can be the first thing a cold serverless instance
  // handles, so open the connection before the first query. `withTransaction`
  // also calls ready(), but that is too late for the product lookups below.
  await ready();

  const merged = new Map<string, OrderLine>();
  for (const item of input.items) {
    if (!isObjectId(item.productId)) continue;
    const productId = String(item.productId);
    const qty = Math.max(1, Math.min(MAX_QTY_PER_LINE, Math.trunc(Number(item.qty) || 1)));
    const size = item.size ? String(item.size).replace(/\s+/g, " ").trim().slice(0, 40) : null;
    const colorId = isObjectId(item.colorId) ? String(item.colorId) : null;
    const key = `${productId}::${size ?? ""}::${colorId ?? ""}`;
    const existing = merged.get(key);
    if (existing) existing.qty += qty;
    else merged.set(key, { productId, qty, size: size || null, colorId, color: null });
  }

  if (merged.size === 0) return { ok: false, error: "Your cart is empty." };

  const lines = [...merged.values()];
  const ids = [...new Set(lines.map((line) => line.productId))];

  // Load every product and its colours once, then validate availability up
  // front so the common failures come back as readable messages.
  const products = new Map<string, ProductRow>();
  const colorsByProduct = new Map<string, ProductColorRow[]>();

  const productRows = await Product.find({ _id: { $in: ids } }).lean();
  for (const row of productRows) {
    const dto = productDTO(row);
    if (dto) products.set(dto.id, dto as ProductRow);
  }

  const colorRows = await ProductColor.find({ product_id: { $in: ids } })
    .sort({ position: 1, _id: 1 })
    .lean();
  for (const row of colorRows) {
    const dto = productColorDTO(row);
    if (!dto) continue;
    const list = colorsByProduct.get(dto.product_id);
    if (list) list.push(dto as ProductColorRow);
    else colorsByProduct.set(dto.product_id, [dto as ProductColorRow]);
  }

  for (const line of lines) {
    const product = products.get(line.productId);
    if (!product || product.status !== "active") {
      return { ok: false, error: "One of the items is no longer available. Please review your cart." };
    }
  }

  // A product that defines sizes must be ordered with one of them, and a
  // product that defines colours must be ordered with one of those too.
  for (const line of lines) {
    const product = products.get(line.productId)!;
    const allowedSizes = parseSizes(product.sizes);
    if (allowedSizes.length === 0) {
      line.size = null;
    } else {
      if (!line.size) {
        return { ok: false, error: `Choose a size for “${product.name}”.` };
      }
      if (!allowedSizes.includes(line.size)) {
        return { ok: false, error: `That size is not available for “${product.name}”.` };
      }
    }

    const colors = colorsByProduct.get(line.productId) ?? [];
    if (colors.length === 0) {
      line.colorId = null;
      line.color = null;
      continue;
    }
    if (!line.colorId) {
      return { ok: false, error: `Choose a colour for “${product.name}”.` };
    }
    const color = colors.find((entry) => entry.id === line.colorId);
    if (!color) {
      return { ok: false, error: `That colour is not available for “${product.name}”.` };
    }
    line.color = color.name;
  }

  // Resolve the exact variant (or legacy product/colour) for every line before
  // opening the transaction. Variant products are checked per size × colour
  // pair; legacy products keep the previous product/colour totals and wording.
  // Sold-out products become pre-orders while the global switch is on: their
  // size/colour rows must still exist, but stock is neither checked nor taken.
  const settings = await getSettings();
  const allowPreorder = preorderEnabled(settings);
  const preorderByLine = new Map<OrderLine, boolean>();
  for (const line of lines) {
    const product = products.get(line.productId)!;
    preorderByLine.set(line, allowPreorder && Number(product.stock) <= 0);
  }

  const modeByLine = new Map<OrderLine, "variant" | "legacy">();
  const legacyProductNeeded = new Map<string, number>();
  const legacyColorNeeded = new Map<
    string,
    { productId: string; name: string; qty: number }
  >();

  for (const line of lines) {
    const product = products.get(line.productId)!;
    const isPreorder = preorderByLine.get(line) === true;
    const stock = await readStock({
      productId: line.productId,
      colorId: line.colorId,
      size: line.size,
    });

    if (stock.mode === "variant") {
      modeByLine.set(line, "variant");
      // Variant rows exist, but not for this exact pair — the combination is
      // not offered even though the size and colour each exist on their own.
      if (stock.missing) {
        return {
          ok: false,
          error: line.colorId
            ? `That size and colour combination is not available for “${product.name}”.`
            : `That size is not available for “${product.name}”.`,
        };
      }
      if (!isPreorder && stock.before < line.qty) {
        return {
          ok: false,
          error:
            line.colorId && line.color
              ? `Only ${Math.max(0, stock.before)} of “${product.name}” in ${line.color} left. Please adjust your cart.`
              : `Only ${Math.max(0, stock.before)} of “${product.name}” left in stock. Please adjust your cart.`,
        };
      }
      continue;
    }

    modeByLine.set(line, "legacy");
    if (isPreorder) continue;

    legacyProductNeeded.set(
      line.productId,
      (legacyProductNeeded.get(line.productId) ?? 0) + line.qty,
    );
    if (line.colorId && line.color) {
      const existing = legacyColorNeeded.get(line.colorId);
      if (existing) existing.qty += line.qty;
      else
        legacyColorNeeded.set(line.colorId, {
          productId: line.productId,
          name: line.color,
          qty: line.qty,
        });
    }
  }

  for (const [productId, qty] of legacyProductNeeded) {
    const product = products.get(productId)!;
    if (product.stock < qty) {
      return {
        ok: false,
        error: `Only ${product.stock} of “${product.name}” left in stock. Please adjust your cart.`,
      };
    }
  }

  for (const [colorId, need] of legacyColorNeeded) {
    const product = products.get(need.productId)!;
    const color = (colorsByProduct.get(need.productId) ?? []).find(
      (entry) => entry.id === colorId,
    );
    if (!color || color.stock < need.qty) {
      return {
        ok: false,
        error: `Only ${color?.stock ?? 0} of “${product.name}” in ${need.name} left. Please adjust your cart.`,
      };
    }
  }

  const hasPreorder = [...preorderByLine.values()].some(Boolean);
  const fees = deliveryFees(settings);
  const zone: DeliveryZone = input.delivery_zone === "outside" ? "outside" : "dhaka";

  let subtotal = 0;
  for (const line of lines) {
    subtotal += products.get(line.productId)!.price * line.qty;
  }

  // The owner's product-based offer is a separate rule from the spend
  // threshold. Record which one made delivery free so the order/receipt can
  // explain it.
  const offer = parseDeliveryOffer(settings);
  const offerFree = deliveryOfferApplies(
    offer,
    lines.map((line) => ({ productId: line.productId })),
  );
  const shipping = shippingForZone(fees, zone, subtotal, offerFree);
  const freeDeliveryReason: "offer" | "threshold" | null = offerFree
    ? "offer"
    : shippingForZone(fees, zone, subtotal) === 0
      ? "threshold"
      : null;
  const total = subtotal + shipping;

  const now = new Date();
  const createdAt = now.toISOString();
  let publicToken = randomBytes(16).toString("base64url");

  try {
    let created: { code: string; orderId: mongoose.Types.ObjectId } | null = null;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        created = await withTransaction(async (session) => {
          // 1. Allocate the next number for today (store timezone).
          const day = storeDayKey(now);
          const counter = await Counter.findOneAndUpdate(
            { _id: `order-day:${day}` },
            { $inc: { last_value: 1 } },
            { upsert: true, returnDocument: "after", session },
          ).lean();
          const sequence = Number(counter?.last_value ?? 1) || 1;
          const code = buildOrderCode(now, sequence);

          // 2. Write the order.
          const orderId = new mongoose.Types.ObjectId();
          await Order.create(
            [
              {
                _id: orderId,
                code,
                public_token: publicToken,
                customer_name: input.customer_name,
                phone: input.phone,
                address: input.address,
                city: input.city,
                delivery_zone: zone,
                note: input.note || null,
                status: "new",
                free_delivery_reason: freeDeliveryReason,
                has_preorder: hasPreorder,
                subtotal,
                shipping,
                total,
                created_at: createdAt,
                updated_at: createdAt,
              },
            ],
            { session },
          );

          // 3. One row per product + size + colour, keeping the exact variant ordered.
          await OrderItem.insertMany(
            lines.map((line) => {
              const product = products.get(line.productId)!;
              return {
                order_id: orderId,
                product_id: toObjectId(line.productId),
                name: product.name,
                sku: product.sku,
                size: line.size,
                color: line.color,
                color_id: toObjectId(line.colorId),
                unit_price: product.price,
                qty: line.qty,
                preorder: preorderByLine.get(line) === true,
              };
            }),
            { session },
          );

          // 4. Decrement the exact variant (or legacy colour/product) for each
          //    line. applyStockDelta guards the write so two simultaneous
          //    checkouts cannot oversell; a failed guard means the cart moved.
          for (const line of lines) {
            if (preorderByLine.get(line) === true) continue;

            const product = products.get(line.productId)!;
            const variantMode = modeByLine.get(line) === "variant";
            try {
              await applyStockDelta(
                {
                  productId: line.productId,
                  colorId: line.colorId,
                  size: variantMode ? line.size : null,
                },
                -line.qty,
                session,
              );
            } catch (error) {
              if (error instanceof Error && error.message === "STOCK_CHANGED") {
                throw new Error(`OUT_OF_STOCK:${product.name}`);
              }
              throw error;
            }

            // One move per ordered line: a variant row, a legacy colour, or the
            // product itself when it has neither sizes nor colours.
            await StockMove.create(
              [
                {
                  product_id: toObjectId(line.productId),
                  delta: -line.qty,
                  reason: "sold",
                  note: `Order ${code}`,
                  color: line.color,
                  size: variantMode ? line.size : null,
                  order_id: orderId,
                  created_at: createdAt,
                },
              ],
              { session },
            );
          }

          return { code, orderId };
        });

        break;
      } catch (error) {
        if (!isDuplicateKeyError(error) || attempt === 4) throw error;

        // Regenerate the token in case the duplicate was caused by an
        // astronomically unlikely token collision.
        publicToken = randomBytes(16).toString("base64url");

        // The failed transaction rolled the counter back, so the next attempt
        // would build the same code. Nudge the counter forward outside the
        // transaction and try again.
        await Counter.updateOne(
          { _id: `order-day:${storeDayKey(now)}` },
          { $inc: { last_value: 1 } },
          { upsert: true },
        );
      }
    }

    if (!created) throw new Error("Could not allocate an order code.");

    return {
      ok: true,
      code: created.code,
      token: publicToken,
      total,
      orderId: String(created.orderId),
    };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("OUT_OF_STOCK:")) {
      const name = error.message.slice("OUT_OF_STOCK:".length);
      return {
        ok: false,
        error: `“${name}” just went out of stock. Please adjust your cart.`,
      };
    }
    return { ok: false, error: "We could not place the order. Please try again." };
  }
}

/**
 * Moves an order between statuses. Cancelling returns every item to stock
 * and records the reversal in the stock history.
 */
export async function setOrderStatus(
  id: string,
  status: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const allowed = ["new", "confirmed", "packed", "shipped", "delivered", "cancelled"];
  if (!isObjectId(id) || !allowed.includes(status)) {
    return { ok: false, error: "Invalid status." };
  }

  await ready();

  const order = await Order.findOne({ _id: id }).lean();
  if (!order) return { ok: false, error: "Order not found." };

  const now = new Date().toISOString();

  if (order.status !== "cancelled" && status === "cancelled") {
    try {
      await withTransaction(async (session) => {
        const items = await OrderItem.find({ order_id: id }).lean();
        for (const item of items) {
          if (!item.product_id || item.preorder) continue;

          // Put the quantity back on the exact variant that was sold. Legacy
          // orders (products without variants) are handled by the legacy branch
          // inside applyStockDelta, which also restores the product total.
          try {
            await applyStockDelta(
              {
                productId: String(item.product_id),
                colorId: item.color_id ? String(item.color_id) : null,
                size: item.size ?? null,
              },
              item.qty,
              session,
            );
          } catch (error) {
            if (error instanceof Error && error.message === "STOCK_CHANGED") {
              // The product/variant was removed after the sale; keep
              // cancelling the remaining lines instead of failing the order.
              continue;
            }
            throw error;
          }

          await StockMove.create(
            [
              {
                product_id: item.product_id,
                delta: item.qty,
                reason: "return",
                note: `Cancelled ${order.code}`,
                color: item.color ?? null,
                size: item.size ?? null,
                order_id: order._id,
                created_at: now,
              },
            ],
            { session },
          );
        }
        await Order.updateOne(
          { _id: order._id },
          { $set: { status, updated_at: now } },
          { session },
        );
      });
    } catch {
      return { ok: false, error: "Could not cancel the order." };
    }
    return { ok: true };
  }

  await Order.updateOne({ _id: id }, { $set: { status, updated_at: now } });
  return { ok: true };
}

/**
 * Deletes an order and its line items. Unless the order was already cancelled
 * (which returned its stock when the status changed), every item is put back on
 * the exact variant/colour it was sold from first, and the restore is recorded
 * in the stock history.
 */
export async function deleteOrder(
  orderId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isObjectId(orderId)) return { ok: false, error: "Order not found." };

  await ready();

  const order = await Order.findOne({ _id: orderId }).lean();
  if (!order) return { ok: false, error: "Order not found." };

  const now = new Date().toISOString();

  try {
    await withTransaction(async (session) => {
      // Clear the sale's existing movements before restoring, so the return
      // moves written below are the ones left in the stock history.
      await StockMove.deleteMany({ order_id: order._id }, { session });

      if (order.status !== "cancelled") {
        const items = await OrderItem.find({ order_id: order._id })
          .session(session)
          .lean();

        for (const item of items) {
          if (!item.product_id || item.preorder) continue;

          // Put the quantity back on the exact variant that was sold. Legacy
          // orders (products without variants) are handled by the legacy branch
          // inside applyStockDelta, which also restores the product total.
          try {
            await applyStockDelta(
              {
                productId: String(item.product_id),
                colorId: item.color_id ? String(item.color_id) : null,
                size: item.size ?? null,
              },
              item.qty,
              session,
            );
          } catch (error) {
            if (error instanceof Error && error.message === "STOCK_CHANGED") {
              // The product/variant was removed after the sale; delete the
              // order without restoring that line.
              continue;
            }
            throw error;
          }

          await StockMove.create(
            [
              {
                product_id: item.product_id,
                delta: item.qty,
                reason: "return",
                note: `Order deleted ${order.code}`,
                color: item.color ?? null,
                size: item.size ?? null,
                // The order document is deleted below, so the audit row must not
                // keep a foreign key to it (db:verify would flag an orphan).
                order_id: null,
                created_at: now,
              },
            ],
            { session },
          );
        }
      }

      await OrderItem.deleteMany({ order_id: order._id }, { session });
      await Order.deleteOne({ _id: order._id }, { session });
    });
  } catch {
    return { ok: false, error: "Could not delete the order." };
  }

  return { ok: true };
}

/**
 * Replaces an order's customer details and line items.
 *
 * Stock is restored for the current items first, then the replacement lines
 * are checked against the live (restored) stock, written to the order and
 * taken from stock — all in one transaction, so a rejected edit leaves both
 * the order and the stock untouched.
 */
export async function updateOrder(
  orderId: string,
  input: UpdateOrderInput,
): Promise<{ ok: true; orderId: string } | { ok: false; error: string }> {
  if (!isObjectId(orderId)) return { ok: false, error: "Order not found." };

  await ready();

  const order = await Order.findOne({ _id: orderId }).lean();
  if (!order) return { ok: false, error: "Order not found." };

  // A cancelled order already returned its stock. Editing it would take stock
  // that was never re-reserved, so require a status change first.
  if (order.status === "cancelled") {
    return {
      ok: false,
      error: "This order was cancelled. Change its status before editing.",
    };
  }

  const customerName = String(input.customer_name ?? "").trim();
  const phone = String(input.phone ?? "").trim();
  const address = String(input.address ?? "").trim();
  const city = String(input.city ?? "").trim();
  const note = String(input.note ?? "").trim();

  if (!customerName) return { ok: false, error: "Please enter your full name." };
  if (!phone) return { ok: false, error: "Enter a valid phone number." };
  if (!address) return { ok: false, error: "Please enter a delivery address." };
  if (!city) return { ok: false, error: "Please enter your city or area." };

  if (input.delivery_zone !== "dhaka" && input.delivery_zone !== "outside") {
    return { ok: false, error: "Choose a delivery area." };
  }
  const zone: DeliveryZone = input.delivery_zone;

  // Normalise and merge exactly like createOrder, so editing an order uses the
  // same line identity and clamping rules as placing one.
  const merged = new Map<string, OrderLine>();
  for (const item of input.items ?? []) {
    if (!isObjectId(item.productId)) continue;
    const productId = String(item.productId);
    const qty = Math.max(1, Math.min(MAX_QTY_PER_LINE, Math.trunc(Number(item.qty) || 1)));
    const size = item.size ? String(item.size).replace(/\s+/g, " ").trim().slice(0, 40) : null;
    const colorId = isObjectId(item.colorId) ? String(item.colorId) : null;
    const key = `${productId}::${size ?? ""}::${colorId ?? ""}`;
    const existing = merged.get(key);
    if (existing) existing.qty += qty;
    else merged.set(key, { productId, qty, size: size || null, colorId, color: null });
  }

  if (merged.size === 0) return { ok: false, error: "Your cart is empty." };

  const lines = [...merged.values()];
  const ids = [...new Set(lines.map((line) => line.productId))];

  // Load the products and their colours once, mirroring createOrder's
  // product/colour validation and its user-facing messages.
  const products = new Map<string, ProductRow>();
  const colorsByProduct = new Map<string, ProductColorRow[]>();

  const productRows = await Product.find({ _id: { $in: ids } }).lean();
  for (const row of productRows) {
    const dto = productDTO(row);
    if (dto) products.set(dto.id, dto as ProductRow);
  }

  const colorRows = await ProductColor.find({ product_id: { $in: ids } })
    .sort({ position: 1, _id: 1 })
    .lean();
  for (const row of colorRows) {
    const dto = productColorDTO(row);
    if (!dto) continue;
    const list = colorsByProduct.get(dto.product_id);
    if (list) list.push(dto as ProductColorRow);
    else colorsByProduct.set(dto.product_id, [dto as ProductColorRow]);
  }

  for (const line of lines) {
    const product = products.get(line.productId);
    if (!product || product.status !== "active") {
      return { ok: false, error: "One of the items is no longer available. Please review your cart." };
    }
  }

  for (const line of lines) {
    const product = products.get(line.productId)!;
    const allowedSizes = parseSizes(product.sizes);
    if (allowedSizes.length === 0) {
      line.size = null;
    } else {
      if (!line.size) {
        return { ok: false, error: `Choose a size for “${product.name}”.` };
      }
      if (!allowedSizes.includes(line.size)) {
        return { ok: false, error: `That size is not available for “${product.name}”.` };
      }
    }

    const colors = colorsByProduct.get(line.productId) ?? [];
    if (colors.length === 0) {
      line.colorId = null;
      line.color = null;
      continue;
    }
    if (!line.colorId) {
      return { ok: false, error: `Choose a colour for “${product.name}”.` };
    }
    const color = colors.find((entry) => entry.id === line.colorId);
    if (!color) {
      return { ok: false, error: `That colour is not available for “${product.name}”.` };
    }
    line.color = color.name;
  }

  // Settings are read once, outside the transaction; the shipping fee is
  // recomputed from the new subtotal.
  const settings = await getSettings();
  const allowPreorder = preorderEnabled(settings);
  const fees = deliveryFees(settings);

  let subtotal = 0;
  for (const line of lines) {
    subtotal += products.get(line.productId)!.price * line.qty;
  }

  const offer = parseDeliveryOffer(settings);
  const offerFree = deliveryOfferApplies(
    offer,
    lines.map((line) => ({ productId: line.productId })),
  );
  const shipping = shippingForZone(fees, zone, subtotal, offerFree);
  const freeDeliveryReason: "offer" | "threshold" | null = offerFree
    ? "offer"
    : shippingForZone(fees, zone, subtotal) === 0
      ? "threshold"
      : null;
  const total = subtotal + shipping;

  const now = new Date().toISOString();

  try {
    await withTransaction(async (session) => {
      // 1. Restore the current items first, so the replacement lines can
      //    reuse their own stock (and see the true live availability).
      const oldItems = await OrderItem.find({ order_id: order._id })
        .session(session)
        .lean();

      for (const item of oldItems) {
        if (!item.product_id || item.preorder) continue;

        await applyStockDelta(
          {
            productId: String(item.product_id),
            colorId: item.color_id ? String(item.color_id) : null,
            size: item.size ?? null,
          },
          item.qty,
          session,
        );

        await StockMove.create(
          [
            {
              product_id: item.product_id,
              delta: item.qty,
              reason: "return",
              note: `Order edited ${order.code}`,
              color: item.color ?? null,
              size: item.size ?? null,
              order_id: order._id,
              created_at: now,
            },
          ],
          { session },
        );
      }

      // 2. Decide which replacement lines are pre-orders from the stock that
      //    exists after the old lines were restored. Sold-out products skip
      //    the stock check and never consume stock.
      const currentProducts = (await Product.find({ _id: { $in: ids } })
        .session(session)
        .select({ _id: 1, stock: 1 })
        .lean()) as any[];
      const stockById = new Map(
        currentProducts.map((row) => [String(row._id), Number(row.stock) || 0]),
      );
      const preorderByLine = new Map<OrderLine, boolean>();
      for (const line of lines) {
        const product = products.get(line.productId)!;
        const currentStock = stockById.get(line.productId) ?? product.stock;
        preorderByLine.set(line, allowPreorder && currentStock <= 0);
      }
      const hasPreorder = [...preorderByLine.values()].some(Boolean);

      // Validate the replacement lines against live stock, after the restore.
      // Cumulative counters stop two lines from overselling the same target.
      // A rejection throws so the restore is rolled back.
      const modeByLine = new Map<OrderLine, "variant" | "legacy">();
      const variantNeeded = new Map<string, number>();
      const legacyProductNeeded = new Map<string, number>();
      const legacyColorNeeded = new Map<
        string,
        { productId: string; name: string; qty: number }
      >();

      for (const line of lines) {
        const product = products.get(line.productId)!;
        const stock = await readStock(
          {
            productId: line.productId,
            colorId: line.colorId,
            size: line.size,
          },
          session,
        );

        if (stock.mode === "variant") {
          modeByLine.set(line, "variant");

          if (stock.missing) {
            throw new OrderEditRejected(
              line.colorId
                ? `That size and colour combination is not available for “${product.name}”.`
                : `That size is not available for “${product.name}”.`,
            );
          }

          if (preorderByLine.get(line) === true) continue;

          const key = `${line.productId}::${line.size ?? ""}::${line.colorId ?? ""}`;
          const used = variantNeeded.get(key) ?? 0;
          const left = Math.max(0, stock.before - used);
          if (left < line.qty) {
            throw new OrderEditRejected(
              line.colorId && line.color
                ? `Only ${left} of “${product.name}” in ${line.color} left. Please adjust your cart.`
                : `Only ${left} of “${product.name}” left in stock. Please adjust your cart.`,
            );
          }
          variantNeeded.set(key, used + line.qty);
          continue;
        }

        modeByLine.set(line, "legacy");
        if (preorderByLine.get(line) === true) continue;

        legacyProductNeeded.set(
          line.productId,
          (legacyProductNeeded.get(line.productId) ?? 0) + line.qty,
        );
        if (line.colorId && line.color) {
          const existing = legacyColorNeeded.get(line.colorId);
          if (existing) existing.qty += line.qty;
          else
            legacyColorNeeded.set(line.colorId, {
              productId: line.productId,
              name: line.color,
              qty: line.qty,
            });
        }
      }

      for (const [productId, qty] of legacyProductNeeded) {
        const product = products.get(productId)!;
        const stock = await readStock({ productId }, session);
        const left = Math.max(0, stock.before);
        if (left < qty) {
          throw new OrderEditRejected(
            `Only ${left} of “${product.name}” left in stock. Please adjust your cart.`,
          );
        }
      }

      for (const [colorId, need] of legacyColorNeeded) {
        const product = products.get(need.productId)!;
        const stock = await readStock(
          { productId: need.productId, colorId },
          session,
        );
        const left = Math.max(0, stock.before);
        if (left < need.qty) {
          throw new OrderEditRejected(
            `Only ${left} of “${product.name}” in ${need.name} left. Please adjust your cart.`,
          );
        }
      }

      // 3. Replace the line items, keeping the current product price as the
      //    price snapshot for the edited order.
      await OrderItem.deleteMany({ order_id: order._id }, { session });
      await OrderItem.insertMany(
        lines.map((line) => {
          const product = products.get(line.productId)!;
          return {
            order_id: order._id,
            product_id: toObjectId(line.productId),
            name: product.name,
            sku: product.sku,
            size: line.size,
            color: line.color,
            color_id: toObjectId(line.colorId),
            unit_price: product.price,
            qty: line.qty,
            preorder: preorderByLine.get(line) === true,
          };
        }),
        { session },
      );

      // 4. Take the new stock and record one sale movement per line. Pre-order
      //    lines never touch stock.
      for (const line of lines) {
        if (preorderByLine.get(line) === true) continue;

        const product = products.get(line.productId)!;
        const variantMode = modeByLine.get(line) === "variant";
        try {
          await applyStockDelta(
            {
              productId: line.productId,
              colorId: line.colorId,
              size: variantMode ? line.size : null,
            },
            -line.qty,
            session,
          );
        } catch (error) {
          if (error instanceof Error && error.message === "STOCK_CHANGED") {
            throw new Error(`OUT_OF_STOCK:${product.name}`);
          }
          throw error;
        }

        await StockMove.create(
          [
            {
              product_id: toObjectId(line.productId),
              delta: -line.qty,
              reason: "sold",
              note: `Order edited ${order.code}`,
              color: line.color,
              size: variantMode ? line.size : null,
              order_id: order._id,
              created_at: now,
            },
          ],
          { session },
        );
      }

      // 5. Update only the editable fields. The code, public token, status,
      //    tracking, courier and created_at stay untouched.
      await Order.updateOne(
        { _id: order._id },
        {
          $set: {
            customer_name: customerName,
            phone,
            address,
            city,
            delivery_zone: zone,
            note: note || null,
            free_delivery_reason: freeDeliveryReason,
            has_preorder: hasPreorder,
            subtotal,
            shipping,
            total,
            updated_at: now,
          },
        },
        { session },
      );
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("OUT_OF_STOCK:")) {
      const name = error.message.slice("OUT_OF_STOCK:".length);
      return {
        ok: false,
        error: `“${name}” just went out of stock. Please adjust your cart.`,
      };
    }
    if (error instanceof OrderEditRejected) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "Could not update the order." };
  }

  return { ok: true, orderId: String(order._id) };
}
