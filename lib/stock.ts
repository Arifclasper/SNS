import type { ClientSession } from "mongoose";
import { ready } from "./mongoose";
import {
  Product,
  ProductColor,
  ProductVariant,
  toObjectId,
} from "./models";

export type StockRef = { productId: string; colorId?: string | null; size?: string | null };

export type ResolvedStock = {
  mode: "variant" | "legacy";
  variantId: string | null;
  before: number;
  after?: number;
  missing?: boolean;
  colorName: string | null;
  size: string | null;
};

/* ------------------------------- helpers -------------------------------- */

/** Matches the storefront's size normalisation: collapse spaces, trim, empty → null. */
function normalizeSize(value: unknown): string | null {
  const size = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
  return size || null;
}

/**
 * Null-safe field match. MongoDB treats a missing field as null for `$in:
 * [null]`, which is what legacy rows (written before the field existed) need.
 */
function nullableMatch(value: unknown) {
  return value == null ? { $in: [null] } : value;
}

/** Adds a transaction session to a query without mutating it when absent. */
function scoped<T>(query: T, session?: ClientSession | null): T {
  if (!session) return query;
  return (query as unknown as { session(s: ClientSession): T }).session(session);
}

function variantFilter(productId: any, colorId: any, size: string | null) {
  return {
    product_id: productId,
    size: nullableMatch(size),
    color_id: nullableMatch(colorId),
  };
}

/* -------------------------------- public -------------------------------- */

/** True when the product has at least one `product_variants` row. */
export async function hasVariants(productId: string): Promise<boolean> {
  const productOid = toObjectId(productId);
  if (!productOid) return false;

  await ready();
  const row = await ProductVariant.findOne({ product_id: productOid })
    .select({ _id: 1 })
    .lean();
  return Boolean(row);
}

/**
 * Reads the stock for one exact colour × size pair.
 *
 * - Variant rows exist and the pair matches → that row's stock.
 * - Variant rows exist but the pair is missing → `missing: true`, `before: 0`.
 * - No variant rows at all → the legacy colour stock, or the product stock
 *   when the ref has no colour. `variantId` stays null so callers can fall
 *   back to the old guarded updates.
 */
export async function readStock(
  ref: StockRef,
  session?: ClientSession | null,
): Promise<ResolvedStock> {
  await ready();

  const productOid = toObjectId(ref.productId);
  const colorOid = toObjectId(ref.colorId ?? null);
  const size = normalizeSize(ref.size);

  if (!productOid) {
    return {
      mode: "legacy",
      variantId: null,
      before: 0,
      missing: true,
      colorName: null,
      size,
    };
  }

  const variant = await scoped(
    ProductVariant.findOne(variantFilter(productOid, colorOid, size)),
    session,
  ).lean();

  if (variant) {
    return {
      mode: "variant",
      variantId: String(variant._id),
      before: Number(variant.stock) || 0,
      colorName: variant.color_name ?? null,
      size: variant.size ?? size,
    };
  }

  const anyVariant = await scoped(
    ProductVariant.findOne({ product_id: productOid }).select({ _id: 1 }),
    session,
  ).lean();

  if (anyVariant) {
    let colorName: string | null = null;
    if (colorOid) {
      const color = await scoped(
        ProductColor.findOne({ _id: colorOid, product_id: productOid }).select({ name: 1 }),
        session,
      ).lean();
      colorName = color?.name ?? null;
    }
    return {
      mode: "variant",
      variantId: null,
      before: 0,
      missing: true,
      colorName,
      size,
    };
  }

  // Legacy: no variants have been created for this product yet.
  if (colorOid) {
    const color = await scoped(
      ProductColor.findOne({ _id: colorOid, product_id: productOid }),
      session,
    ).lean();
    return {
      mode: "legacy",
      variantId: null,
      before: Number(color?.stock) || 0,
      missing: !color,
      colorName: color?.name ?? null,
      size,
    };
  }

  const product = await scoped(
    Product.findOne({ _id: productOid }).select({ stock: 1 }),
    session,
  ).lean();
  return {
    mode: "legacy",
    variantId: null,
    before: Number(product?.stock) || 0,
    missing: !product,
    colorName: null,
    size,
  };
}

/**
 * Applies a signed stock change to the exact variant when the product has
 * variants, otherwise to the legacy colour or product row.
 *
 * Every update is guarded the same way `adjustStock` guards its writes: a
 * negative change only matches when enough stock is on hand, so two concurrent
 * writers cannot drive stock below zero. A missed guard throws
 * `STOCK_CHANGED`; callers should show a "try again" message and reload.
 */
export async function applyStockDelta(
  ref: StockRef,
  delta: number,
  session?: ClientSession | null,
): Promise<ResolvedStock> {
  await ready();

  const productOid = toObjectId(ref.productId);
  const colorOid = toObjectId(ref.colorId ?? null);
  const resolved = await readStock(ref, session);
  const amount = Math.trunc(Number(delta) || 0);

  if (!productOid) throw new Error("STOCK_CHANGED");

  if (resolved.mode === "variant") {
    if (!resolved.variantId) throw new Error("STOCK_CHANGED");

    const guard: Record<string, any> = {
      _id: toObjectId(resolved.variantId),
      product_id: productOid,
    };
    if (amount < 0) guard.stock = { $gte: -amount };

    const updated = await ProductVariant.updateOne(
      guard,
      { $inc: { stock: amount } },
      { session: session ?? undefined },
    );
    if (updated.matchedCount === 0) throw new Error("STOCK_CHANGED");

    await recomputeDerivedStock(String(productOid), session);

    return {
      ...resolved,
      after: resolved.before + amount,
    };
  }

  const now = new Date().toISOString();

  if (colorOid) {
    const guard: Record<string, any> = { _id: colorOid, product_id: productOid };
    if (amount < 0) guard.stock = { $gte: -amount };

    const updated = await ProductColor.updateOne(
      guard,
      { $inc: { stock: amount } },
      { session: session ?? undefined },
    );
    if (updated.matchedCount === 0) throw new Error("STOCK_CHANGED");

    const totals = await scoped(
      ProductColor.aggregate([
        { $match: { product_id: productOid } },
        { $group: { _id: null, total: { $sum: "$stock" } } },
      ]),
      session,
    );

    await Product.updateOne(
      { _id: productOid },
      { $set: { stock: Number(totals[0]?.total) || 0, updated_at: now } },
      { session: session ?? undefined },
    );

    return {
      ...resolved,
      after: resolved.before + amount,
    };
  }

  const guard: Record<string, any> = { _id: productOid };
  if (amount < 0) guard.stock = { $gte: -amount };

  const updated = await Product.updateOne(
    guard,
    { $inc: { stock: amount }, $set: { updated_at: now } },
    { session: session ?? undefined },
  );
  if (updated.matchedCount === 0) throw new Error("STOCK_CHANGED");

  return {
    ...resolved,
    after: resolved.before + amount,
  };
}

/**
 * Rebuilds the denormalised totals from the variant rows: each colour gets the
 * sum of its own variants and the product gets the grand total. Products that
 * have not been migrated (no variants) are left untouched.
 */
export async function recomputeDerivedStock(
  productId: string,
  session?: ClientSession | null,
): Promise<void> {
  const productOid = toObjectId(productId);
  if (!productOid) return;

  await ready();

  const groups = (await scoped(
    ProductVariant.aggregate([
      { $match: { product_id: productOid } },
      { $group: { _id: "$color_id", total: { $sum: "$stock" } } },
    ]),
    session,
  )) as Array<{ _id: any; total: number }>;

  if (groups.length === 0) return;

  const now = new Date().toISOString();
  let total = 0;

  for (const group of groups) {
    const stock = Number(group.total) || 0;
    total += stock;
    if (group._id == null) continue;

    await ProductColor.updateOne(
      { _id: group._id, product_id: productOid },
      { $set: { stock } },
      { session: session ?? undefined },
    );
  }

  await Product.updateOne(
    { _id: productOid },
    { $set: { stock: total, updated_at: now } },
    { session: session ?? undefined },
  );
}
