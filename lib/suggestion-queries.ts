import {
  Product as ProductModel,
  ProductColor as ProductColorModel,
  productDTO,
  toObjectId,
} from "@/lib/models";
import { ready } from "@/lib/mongoose";
import {
  getProductsForCardsByIds,
  getRelatedProducts,
  listCartSuggestions,
} from "@/lib/queries";
import { parseProductSuggestions } from "@/lib/suggestions";
import type { CartSuggestion, ProductWithCategory } from "@/lib/types";
import { parseSizes } from "@/lib/utils";

/**
 * Storefront suggestion products. The owner's ordered picks are used first;
 * when the setting exists but no products are selected we fall back to the
 * automatic suggestions so both strips keep working out of the box.
 */

/** Builds the cart strip, preserving the owner's selected order. */
export async function listSuggestedCartProducts(
  settings: Record<string, string | undefined>,
  limit = 12,
): Promise<CartSuggestion[]> {
  const { enabled, productIds } = parseProductSuggestions(settings);
  if (!enabled) return [];
  if (productIds.length === 0) return listCartSuggestions(limit);

  const max = Math.max(0, Math.trunc(limit));
  if (max === 0) return [];

  await ready();
  const docs = await ProductModel.find({
    _id: { $in: productIds.map((id) => toObjectId(id)) },
    status: "active",
    stock: { $gt: 0 },
  }).lean();

  const byId = new Map(
    docs.map((doc: any) => [String(doc._id).toLowerCase(), doc]),
  );
  const ordered = productIds
    .map((id) => byId.get(id.toLowerCase()))
    .filter((doc): doc is any => Boolean(doc))
    .slice(0, max);

  if (ordered.length === 0) return [];

  const colorRows = await ProductColorModel.find({
    product_id: { $in: ordered.map((doc: any) => doc._id) },
  })
    .select({ product_id: 1 })
    .lean();
  const colored = new Set(colorRows.map((row: any) => String(row.product_id)));

  return ordered
    .map((doc: any) => {
      const product = productDTO(doc);
      if (!product) return null;
      const sizes = parseSizes(product.sizes);
      return {
        id: product.id,
        name: product.name,
        slug: product.slug,
        sku: product.sku,
        price: product.price,
        image: product.image,
        stock: product.stock,
        low_stock_threshold: product.low_stock_threshold,
        can_quick_add: sizes.length === 0 && !colored.has(product.id),
      } satisfies CartSuggestion;
    })
    .filter((product): product is CartSuggestion => Boolean(product));
}

/** Builds the product page row, dropping the product being viewed. */
export async function listSuggestedRelatedProducts(
  settings: Record<string, string | undefined>,
  productId: string,
  categoryId: string,
  limit = 4,
): Promise<ProductWithCategory[]> {
  const { enabled, productIds } = parseProductSuggestions(settings);
  if (!enabled) return [];
  if (productIds.length === 0) {
    return getRelatedProducts(productId, categoryId, limit);
  }

  const max = Math.max(0, Math.trunc(limit));
  if (max === 0) return [];

  const current = productId.trim().toLowerCase();
  const ids = productIds.filter((id) => id.toLowerCase() !== current);
  if (ids.length === 0) return [];

  const products = await getProductsForCardsByIds(ids);
  return products
    .filter((product) => product.id.toLowerCase() !== current)
    .slice(0, max);
}
