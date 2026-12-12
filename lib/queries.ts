import mongoose from "mongoose";
import { cache } from "react";
import { ready } from "./mongoose";
import {
  ADMIN_ORDERS_PAGE_SIZE,
  ADMIN_RECEIPTS_PAGE_SIZE,
  CATALOG_PAGE_SIZE,
  NEW_ARRIVALS_LIMIT,
  RELATED_PRODUCTS_LIMIT,
  STORE_DATE_LOCALE,
} from "./config";
import {
  Category as CategoryModel,
  LedgerEntry as LedgerEntryModel,
  ManualReceipt as ManualReceiptModel,
  NotebookEntry as NotebookEntryModel,
  Order as OrderModel,
  OrderItem as OrderItemModel,
  PageView as PageViewModel,
  Product as ProductModel,
  ProductColor as ProductColorModel,
  ProductVariant as ProductVariantModel,
  Review as ReviewModel,
  Setting as SettingModel,
  StockMove as StockMoveModel,
  categoryDTO,
  isObjectId,
  ledgerEntryDTO,
  manualReceiptDTO,
  notebookEntryDTO,
  orderDTO,
  orderItemDTO,
  productColorDTO,
  productDTO,
  productVariantDTO,
  reviewDTO,
  stockMoveDTO,
} from "./models";
import { baselineDayKey, parseRevenueResetAt } from "./revenue-reset";
import type {
  AdminReview,
  AnalyticsDailyPoint,
  AnalyticsSummary,
  Category,
  CategoryNode,
  CartSuggestion,
  LedgerEntry,
  ManualReceipt,
  NotebookEntry,
  Order,
  OrderItem,
  Product,
  ProductColor,
  ProductStockOption,
  ProductVariant,
  ProductWithCategory,
  Review,
  StockMove,
} from "./types";
import { parseSizes, STORE_TIME_ZONE } from "./utils";

/* ------------------------------- helpers ------------------------------- */

function oid(id: string) {
  return new mongoose.Types.ObjectId(id);
}

/** Escapes regex metacharacters so a search term is always treated literally. */
function escapedRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function like(value: string) {
  return { $regex: escapedRegex(value), $options: "i" };
}

/**
 * Loads the categories referenced by a set of product documents, plus their
 * parents, in at most two queries. Returns a Map keyed by the hex id string.
 */
async function loadCategoryMap(categoryIds: string[]) {
  const map = new Map<string, any>();
  const ids = [...new Set(categoryIds.filter(isObjectId))];
  if (ids.length === 0) return map;

  const direct = await CategoryModel.find({ _id: { $in: ids.map(oid) } }).lean();
  for (const doc of direct) map.set(String(doc._id), doc);

  const parentIds = [
    ...new Set(
      direct
        .map((doc) => (doc.parent_id ? String(doc.parent_id) : null))
        .filter((id): id is string => !!id && isObjectId(id) && !map.has(id)),
    ),
  ];
  if (parentIds.length > 0) {
    const parents = await CategoryModel.find({
      _id: { $in: parentIds.map(oid) },
    }).lean();
    for (const doc of parents) map.set(String(doc._id), doc);
  }

  return map;
}

/** Converts product documents to DTOs and joins the category breadcrumb fields. */
async function decorateProducts(docs: any[]): Promise<ProductWithCategory[]> {
  if (docs.length === 0) return [];

  const products = docs.map((doc) => productDTO(doc) as Product);
  const categories = await loadCategoryMap(products.map((product) => product.category_id));

  return products.map((product) => {
    const category = categories.get(product.category_id);
    const parent = category?.parent_id ? categories.get(String(category.parent_id)) : undefined;
    return {
      ...product,
      category_name: category?.name ?? "",
      category_slug: category?.slug ?? "",
      parent_name: parent?.name ?? null,
      parent_slug: parent?.slug ?? null,
    };
  });
}

async function decorateProduct(doc: any): Promise<ProductWithCategory | undefined> {
  if (!doc) return undefined;
  const [row] = await decorateProducts([doc]);
  return row;
}

/* ------------------------------ categories ------------------------------ */

export async function getCategories(): Promise<Category[]> {
  await ready();
  const docs = await CategoryModel.find().sort({ position: 1, name: 1 }).lean();
  return docs.map((doc) => categoryDTO(doc) as Category);
}

export const getCategoryTree = cache(
  async (includeInactive = false): Promise<CategoryNode[]> => {
    await ready();

    const [docs, counts] = await Promise.all([
      CategoryModel.find(includeInactive ? {} : { is_active: 1 })
        .sort({ position: 1, name: 1 })
        .lean(),
      ProductModel.aggregate([
        { $match: { status: "active" } },
        { $group: { _id: "$category_id", n: { $sum: 1 } } },
      ]),
    ]);

    const countByCategory = new Map<string, number>();
    for (const row of counts as any[]) {
      countByCategory.set(String(row._id), Number(row.n) || 0);
    }

    const byParent = new Map<string | null, CategoryNode[]>();
    for (const doc of docs) {
      const category = categoryDTO(doc) as Category;
      const node: CategoryNode = {
        ...category,
        children: [],
        productCount: countByCategory.get(category.id) ?? 0,
        totalCount: 0,
      };
      const key = category.parent_id ?? null;
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key)!.push(node);
    }

    for (const nodes of byParent.values()) {
      nodes.sort((a, b) => a.position - b.position);
    }

    const roots = byParent.get(null) ?? [];
    for (const root of roots) {
      root.children = byParent.get(root.id) ?? [];
      root.totalCount =
        root.productCount + root.children.reduce((sum, child) => sum + child.productCount, 0);
    }
    return roots;
  },
);

export const getCategoryBySlug = cache(
  async (slug: string): Promise<Category | undefined> => {
    await ready();
    const doc = await CategoryModel.findOne({ slug }).lean();
    return doc ? (categoryDTO(doc) as Category) : undefined;
  },
);

export async function getCategoryById(id: string): Promise<Category | undefined> {
  if (!isObjectId(id)) return undefined;
  await ready();
  const doc = await CategoryModel.findById(id).lean();
  return doc ? (categoryDTO(doc) as Category) : undefined;
}

export async function getCategoryIdsForSlug(slug: string): Promise<string[]> {
  const category = await getCategoryBySlug(slug);
  if (!category) return [];

  await ready();
  const children = await CategoryModel.find({ parent_id: oid(category.id), is_active: 1 })
    .select({ _id: 1 })
    .lean();
  return [category.id, ...children.map((child) => String(child._id))];
}

/* ------------------------------- products ------------------------------- */

export type ProductQuery = {
  q?: string;
  categoryId?: string | null;
  categoryIds?: string[];
  stock?: "in" | "low" | "out" | "";
  status?: string;
  sort?: string;
  page?: number;
  perPage?: number;
};

export async function listProducts(query: ProductQuery) {
  await ready();

  const filter: Record<string, any> = {};

  if (query.q) {
    filter.$or = [{ name: like(query.q) }, { sku: like(query.q) }];
  }

  if (query.categoryIds && query.categoryIds.length > 0) {
    const ids = query.categoryIds.filter(isObjectId);
    filter.category_id = { $in: ids.length > 0 ? ids.map(oid) : [] };
  } else if (query.categoryId) {
    filter.category_id = isObjectId(query.categoryId)
      ? oid(query.categoryId)
      : { $in: [] };
  }

  if (query.stock === "out") {
    filter.stock = { $lte: 0 };
  } else if (query.stock === "low") {
    filter.$expr = {
      $and: [{ $gt: ["$stock", 0] }, { $lte: ["$stock", "$low_stock_threshold"] }],
    };
  } else if (query.stock === "in") {
    filter.$expr = { $gt: ["$stock", "$low_stock_threshold"] };
  }

  if (query.status && query.status !== "all") {
    filter.status = query.status;
  }

  const sortMap: Record<string, Record<string, 1 | -1>> = {
    manual: { position: 1, created_at: -1, _id: -1 },
    newest: { created_at: -1 },
    "name-asc": { name: 1 },
    "name-desc": { name: -1 },
    "price-asc": { price: 1 },
    "price-desc": { price: -1 },
    "stock-asc": { stock: 1 },
  };
  const sort = sortMap[query.sort ?? "newest"] ?? sortMap.newest;

  const perPage = Math.max(1, query.perPage ?? CATALOG_PAGE_SIZE);
  const page = Math.max(1, query.page ?? 1);
  const offset = (page - 1) * perPage;

  const [total, docs] = await Promise.all([
    ProductModel.countDocuments(filter),
    ProductModel.find(filter).sort(sort).skip(offset).limit(perPage).lean(),
  ]);

  const rows = await decorateProducts(docs);

  return { rows, total, page, perPage, pages: Math.max(1, Math.ceil(total / perPage)) };
}

/**
 * Every product in the owner's global manual order. New products share
 * `position: 0`, so the created_at/_id tie-breaker keeps them newest-first
 * at the top until the next arrange save.
 */
export async function listProductsForArrange(): Promise<Product[]> {
  await ready();
  const docs = await ProductModel.find()
    .sort({ position: 1, created_at: -1, _id: -1 })
    .lean();
  return decorateProducts(docs);
}

export const getProductBySlug = cache(
  async (slug: string): Promise<ProductWithCategory | undefined> => {
    await ready();
    const doc = await ProductModel.findOne({ slug }).lean();
    return decorateProduct(doc);
  },
);

/** Active product slugs used to pre-render product pages at build time. */
export async function listProductSlugs(): Promise<string[]> {
  await ready();
  const docs = await ProductModel.find({ status: "active" })
    .select({ slug: 1, _id: 0 })
    .sort({ position: 1, created_at: -1 })
    .lean();
  return docs
    .map((doc: any) => String(doc.slug ?? "").trim())
    .filter(Boolean);
}

export async function getProductById(id: string): Promise<ProductWithCategory | undefined> {
  if (!isObjectId(id)) return undefined;
  await ready();
  const doc = await ProductModel.findById(id).lean();
  return decorateProduct(doc);
}

/** Active products for a set of IDs, used by the homepage hero slots. */
export async function getProductsByIds(ids: string[]): Promise<Product[]> {
  const unique = [...new Set(ids.filter(isObjectId))];
  if (unique.length === 0) return [];

  await ready();
  const docs = await ProductModel.find({
    status: "active",
    _id: { $in: unique.map(oid) },
  }).lean();
  return docs.map((doc) => productDTO(doc) as Product);
}

export async function getProductColors(productId: string): Promise<ProductColor[]> {
  if (!isObjectId(productId)) return [];

  await ready();
  const docs = await ProductColorModel.find({ product_id: oid(productId) })
    .sort({ position: 1, _id: 1 })
    .lean();
  return docs.map((doc) => productColorDTO(doc) as ProductColor);
}

/** Loads colours for several products in one query (stock and product lists). */
export async function getColorsForProducts(productIds: string[]): Promise<ProductColor[]> {
  const unique = [...new Set(productIds.filter(isObjectId))];
  if (unique.length === 0) return [];

  await ready();
  const docs = await ProductColorModel.find({
    product_id: { $in: unique.map(oid) },
  })
    .sort({ product_id: 1, position: 1, _id: 1 })
    .lean();
  return docs.map((doc) => productColorDTO(doc) as ProductColor);
}

/** Every size × colour stock row for one product, in display order. */
export async function getProductVariants(productId: string): Promise<ProductVariant[]> {
  if (!isObjectId(productId)) return [];

  await ready();
  const docs = await ProductVariantModel.find({ product_id: oid(productId) })
    .sort({ position: 1, size: 1, _id: 1 })
    .lean();
  return docs.map((doc) => productVariantDTO(doc) as ProductVariant);
}

/** Loads variants for several products in one query (stock and product lists). */
export async function getVariantsForProducts(
  productIds: string[],
): Promise<ProductVariant[]> {
  const unique = [...new Set(productIds.filter(isObjectId))];
  if (unique.length === 0) return [];

  await ready();
  const docs = await ProductVariantModel.find({
    product_id: { $in: unique.map(oid) },
  })
    .sort({ product_id: 1, position: 1 })
    .lean();
  return docs.map((doc) => productVariantDTO(doc) as ProductVariant);
}

export async function getRelatedProducts(
  productId: string,
  categoryId: string,
  limit = RELATED_PRODUCTS_LIMIT,
): Promise<ProductWithCategory[]> {
  if (!isObjectId(productId) || !isObjectId(categoryId)) return [];

  await ready();
  const docs = await ProductModel.find({
    category_id: oid(categoryId),
    _id: { $ne: oid(productId) },
    status: "active",
  })
    .sort({ created_at: -1 })
    .limit(limit)
    .lean();
  return decorateProducts(docs);
}

export async function getNewArrivals(
  limit = NEW_ARRIVALS_LIMIT,
): Promise<ProductWithCategory[]> {
  await ready();
  const docs = await ProductModel.find({ status: "active" })
    .sort({ position: 1, created_at: -1, _id: -1 })
    .limit(limit)
    .lean();
  return decorateProducts(docs);
}

/** Decorated products for specific IDs, keeping the requested order. */
export async function getProductsForCardsByIds(
  ids: string[],
): Promise<ProductWithCategory[]> {
  const unique = [...new Set(ids.filter(isObjectId))];
  if (unique.length === 0) return [];

  await ready();
  const docs = await ProductModel.find({
    status: "active",
    _id: { $in: unique.map(oid) },
  }).lean();
  const byId = new Map(docs.map((doc: any) => [String(doc._id), doc]));
  const ordered = unique
    .map((id) => byId.get(id))
    .filter((doc): doc is any => Boolean(doc));
  return decorateProducts(ordered);
}

/**
 * In-stock products for the cart's "Add more for you" strip. Quick-add is only
 * offered when the product has no size or colour choices.
 */
export async function listCartSuggestions(limit = 12): Promise<CartSuggestion[]> {
  await ready();
  const docs = await ProductModel.find({ status: "active", stock: { $gt: 0 } })
    .sort({ position: 1, created_at: -1, _id: -1 })
    .limit(limit)
    .lean();

  if (docs.length === 0) return [];

  const ids = docs.map((doc: any) => doc._id);
  const colorRows = await ProductColorModel.find({ product_id: { $in: ids } })
    .select({ product_id: 1 })
    .lean();
  const colored = new Set(colorRows.map((row: any) => String(row.product_id)));

  return docs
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

/* -------------------------------- orders -------------------------------- */

export async function getOrderByCode(code: string): Promise<Order | undefined> {
  await ready();
  const doc = await OrderModel.findOne({ code }).lean();
  return doc ? (orderDTO(doc) as Order) : undefined;
}

/**
 * Public order links are keyed by the unguessable token, never by the
 * sequential order code. That stops anyone enumerating customer names,
 * phone numbers and addresses.
 */
export async function getOrderByToken(token: string): Promise<Order | undefined> {
  if (!token || token.length > 128) return undefined;
  await ready();
  const doc = await OrderModel.findOne({ public_token: token }).lean();
  return doc ? (orderDTO(doc) as Order) : undefined;
}

export async function getOrderById(id: string): Promise<Order | undefined> {
  if (!isObjectId(id)) return undefined;
  await ready();
  const doc = await OrderModel.findById(id).lean();
  return doc ? (orderDTO(doc) as Order) : undefined;
}

export async function getOrderItems(orderId: string): Promise<OrderItem[]> {
  if (!isObjectId(orderId)) return [];

  await ready();
  const docs = await OrderItemModel.find({ order_id: oid(orderId) })
    .sort({ _id: 1 })
    .lean();
  return docs.map((doc) => orderItemDTO(doc) as OrderItem);
}

async function orderItemCounts(ids: any[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (ids.length === 0) return counts;

  const rows = await OrderItemModel.aggregate([
    { $match: { order_id: { $in: ids } } },
    { $group: { _id: "$order_id", n: { $sum: "$qty" } } },
  ]);
  for (const row of rows as any[]) {
    counts.set(String(row._id), Number(row.n) || 0);
  }
  return counts;
}

export async function listOrders(
  query: { status?: string; q?: string; page?: number; preorder?: boolean } = {},
): Promise<{
  rows: (Order & { item_count: number })[];
  total: number;
  page: number;
  pages: number;
}> {
  await ready();

  const filter: Record<string, any> = {};
  if (query.status && query.status !== "all") {
    filter.status = query.status;
  }
  if (query.preorder) {
    filter.has_preorder = true;
  }
  if (query.q) {
    filter.$or = [
      { customer_name: like(query.q) },
      { phone: like(query.q) },
      { code: like(query.q) },
    ];
  }

  const page = Math.max(1, query.page ?? 1);
  const perPage = ADMIN_ORDERS_PAGE_SIZE;

  const [total, docs] = await Promise.all([
    OrderModel.countDocuments(filter),
    OrderModel.find(filter)
      .sort({ created_at: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage)
      .lean(),
  ]);

  const itemCounts = await orderItemCounts(docs.map((doc) => doc._id));

  const rows = docs.map((doc) => ({
    ...(orderDTO(doc) as Order),
    item_count: itemCounts.get(String(doc._id)) ?? 0,
  }));

  return { rows, total, page, pages: Math.max(1, Math.ceil(total / perPage)) };
}

export async function getOrderCounts(): Promise<Record<string, number>> {
  await ready();
  const rows = await OrderModel.aggregate([
    { $group: { _id: "$status", n: { $sum: 1 } } },
  ]);
  const map: Record<string, number> = {};
  for (const row of rows as any[]) {
    map[String(row._id)] = Number(row.n) || 0;
  }
  return map;
}

export async function getPreorderOrderCount(): Promise<number> {
  await ready();
  return OrderModel.countDocuments({ has_preorder: true });
}

/* --------------------------------- stock -------------------------------- */

export async function getStockMoves(productId: string, limit = 20): Promise<StockMove[]> {
  if (!isObjectId(productId)) return [];

  await ready();
  const docs = await StockMoveModel.find({ product_id: oid(productId) })
    .sort({ created_at: -1, _id: -1 })
    .limit(limit)
    .lean();
  return docs.map((doc) => stockMoveDTO(doc) as StockMove);
}

export async function getRecentStockMoves(
  limit = 15,
): Promise<(StockMove & { product_name: string; product_sku: string })[]> {
  await ready();

  const moves = await StockMoveModel.find()
    .sort({ created_at: -1, _id: -1 })
    .limit(limit)
    .lean();
  if (moves.length === 0) return [];

  const productIds = [
    ...new Set(
      moves
        .map((move) => (move.product_id ? String(move.product_id) : null))
        .filter((id): id is string => !!id && isObjectId(id)),
    ),
  ];

  const products = await ProductModel.find({ _id: { $in: productIds.map(oid) } })
    .select({ name: 1, sku: 1 })
    .lean();
  const productMap = new Map<string, any>();
  for (const product of products) productMap.set(String(product._id), product);

  return moves.flatMap((move) => {
    const row = stockMoveDTO(move) as StockMove;
    const product = productMap.get(row.product_id);
    if (!product) return [];
    return [
      {
        ...row,
        product_name: product.name as string,
        product_sku: product.sku as string,
      },
    ];
  });
}

/* ------------------------------- analytics ------------------------------ */

/** YYYY-MM-DD for the store's business day (Asia/Dhaka by default). */
export function storeDayKey(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: STORE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Moves a plain YYYY-MM-DD day key by whole days, using UTC date arithmetic. */
export function shiftDayKey(day: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return storeDayKey();

  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  );
  date.setUTCDate(date.getUTCDate() + Math.trunc(delta));
  return date.toISOString().slice(0, 10);
}

/** Store days start and end at midnight in Dhaka (UTC+06:00, no DST). */
function storeDayBounds(fromDay: string, toDay: string) {
  return {
    start: new Date(`${fromDay}T00:00:00+06:00`).toISOString(),
    end: new Date(`${toDay}T23:59:59.999+06:00`).toISOString(),
  };
}

/** Last path segment of a product URL, ignoring query strings and hashes. */
function productSlugFromPath(path: string): string {
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, "");
  return clean.slice(clean.lastIndexOf("/") + 1);
}

/* --------------------------- visitor trend chart -------------------------- */

export type VisitorChartMode = "day" | "month" | "year";

export type VisitorChartPoint = {
  key: string;
  label: string;
  visitors: number;
  pageViews: number;
};

export type VisitorChart = {
  mode: VisitorChartMode;
  value: string;
  label: string;
  points: VisitorChartPoint[];
  totalVisitors: number;
  totalPageViews: number;
};

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function isChartDay(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isChartMonth(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}$/.test(value)) return false;
  const month = Number(value.slice(5, 7));
  return month >= 1 && month <= 12;
}

function isChartYear(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}$/.test(value) && Number(value) >= 2000 && Number(value) <= 2100);
}

function hourLabel(hour: number) {
  const suffix = hour < 12 ? "AM" : "PM";
  const display = hour % 12 || 12;
  return `${display} ${suffix}`;
}

/**
 * Visitor line-chart data for a single day (24 hourly points), month (one point
 * per day) or year (one point per month). Unique visitors are counted with the
 * same first-party visitor id as the rest of the analytics.
 */
export async function getVisitorChart(
  requestedMode: string | undefined,
  requestedValue: string | undefined,
): Promise<VisitorChart> {
  await ready();

  const today = storeDayKey();
  const mode: VisitorChartMode =
    requestedMode === "day" || requestedMode === "year" ? requestedMode : "month";

  let value: string;
  let fromDay: string;
  let toDay: string;
  let label: string;

  if (mode === "day") {
    value = isChartDay(requestedValue) ? requestedValue : today;
    fromDay = value;
    toDay = value;
    label = new Date(`${value}T12:00:00Z`).toLocaleDateString(STORE_DATE_LOCALE, {
      timeZone: "UTC",
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } else if (mode === "month") {
    value = isChartMonth(requestedValue) ? requestedValue : today.slice(0, 7);
    const year = Number(value.slice(0, 4));
    const month = Number(value.slice(5, 7));
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    fromDay = `${value}-01`;
    toDay = `${value}-${String(lastDay).padStart(2, "0")}`;
    label = new Date(`${value}-01T12:00:00Z`).toLocaleDateString(STORE_DATE_LOCALE, {
      timeZone: "UTC",
      month: "long",
      year: "numeric",
    });
  } else {
    value = isChartYear(requestedValue) ? requestedValue : today.slice(0, 4);
    fromDay = `${value}-01-01`;
    toDay = `${value}-12-31`;
    label = value;
  }

  const match = { day: { $gte: fromDay, $lte: toDay } };

  const groupId =
    mode === "day"
      ? {
          $dateToString: {
            format: "%H",
            date: "$created_at",
            timezone: STORE_TIME_ZONE,
          },
        }
      : mode === "year"
        ? { $substrBytes: ["$day", 5, 2] }
        : "$day";

  const [rows, totalVisitors, totalPageViews] = await Promise.all([
    PageViewModel.aggregate([
      { $match: match },
      {
        $group: {
          _id: groupId,
          visitorIds: { $addToSet: "$visitor_id" },
          pageViews: { $sum: 1 },
        },
      },
      {
        $project: {
          visitors: { $size: "$visitorIds" },
          pageViews: 1,
        },
      },
    ]) as Promise<{ _id: string; visitors: number; pageViews: number }[]>,
    PageViewModel.distinct("visitor_id", match).then((ids) => ids.length),
    PageViewModel.countDocuments(match),
  ]);

  const byKey = new Map(
    rows.map((row) => [
      String(row._id),
      { visitors: Number(row.visitors) || 0, pageViews: Number(row.pageViews) || 0 },
    ]),
  );

  let points: VisitorChartPoint[];

  if (mode === "day") {
    points = Array.from({ length: 24 }, (_, hour) => {
      const key = String(hour).padStart(2, "0");
      return {
        key,
        label: hourLabel(hour),
        visitors: byKey.get(key)?.visitors ?? 0,
        pageViews: byKey.get(key)?.pageViews ?? 0,
      };
    });
  } else if (mode === "month") {
    const year = Number(value.slice(0, 4));
    const month = Number(value.slice(5, 7));
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    points = Array.from({ length: lastDay }, (_, index) => {
      const day = index + 1;
      const key = `${value}-${String(day).padStart(2, "0")}`;
      return {
        key,
        label: String(day),
        visitors: byKey.get(key)?.visitors ?? 0,
        pageViews: byKey.get(key)?.pageViews ?? 0,
      };
    });
  } else {
    points = MONTHS_SHORT.map((monthLabel, index) => {
      const key = String(index + 1).padStart(2, "0");
      return {
        key: `${value}-${key}`,
        label: monthLabel,
        visitors: byKey.get(key)?.visitors ?? 0,
        pageViews: byKey.get(key)?.pageViews ?? 0,
      };
    });
  }

  return {
    mode,
    value,
    label,
    points,
    totalVisitors,
    totalPageViews,
  };
}

export async function getAnalytics(
  fromDay: string,
  toDay: string,
): Promise<AnalyticsSummary> {
  await ready();

  const from = /^\d{4}-\d{2}-\d{2}$/.test(fromDay) ? fromDay : storeDayKey();
  const to = /^\d{4}-\d{2}-\d{2}$/.test(toDay) ? toDay : from;
  const [startDay, endDay] = from > to ? [to, from] : [from, to];

  const match = { day: { $gte: startDay, $lte: endDay } };
  const { start, end } = storeDayBounds(startDay, endDay);

  const [
    visitorIds,
    pageViews,
    productViews,
    dailyPageRows,
    dailyOrderRows,
    topPageRows,
    topProductRows,
    sourceRows,
    deviceRows,
  ] = await Promise.all([
    PageViewModel.distinct("visitor_id", match),
    PageViewModel.countDocuments(match),
    PageViewModel.countDocuments({ ...match, path: /^\/product\// }),
    PageViewModel.aggregate([
      { $match: match },
      {
        $facet: {
          pageViews: [{ $group: { _id: "$day", n: { $sum: 1 } } }],
          visitors: [
            { $group: { _id: { day: "$day", visitor: "$visitor_id" } } },
            { $group: { _id: "$_id.day", n: { $sum: 1 } } },
          ],
        },
      },
    ]),
    OrderModel.aggregate([
      {
        $match: {
          status: { $ne: "cancelled" },
          created_at: { $gte: start, $lte: end },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: { $toDate: "$created_at" },
              timezone: STORE_TIME_ZONE,
            },
          },
          n: { $sum: 1 },
        },
      },
    ]),
    PageViewModel.aggregate([
      { $match: match },
      { $group: { _id: "$path", n: { $sum: 1 } } },
      { $sort: { n: -1, _id: 1 } },
      { $limit: 10 },
    ]),
    PageViewModel.aggregate([
      { $match: { ...match, path: /^\/product\/[^/?#]+/ } },
      { $group: { _id: "$path", n: { $sum: 1 } } },
      { $sort: { n: -1, _id: 1 } },
      { $limit: 10 },
    ]),
    PageViewModel.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $ifNull: ["$referrer_host", "Direct"] },
          n: { $sum: 1 },
        },
      },
      { $sort: { n: -1, _id: 1 } },
      { $limit: 10 },
    ]),
    PageViewModel.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $ifNull: ["$device", "desktop"] },
          n: { $sum: 1 },
        },
      },
      { $sort: { n: -1, _id: 1 } },
    ]),
  ]);

  const pageFacet = (dailyPageRows as any[])[0] ?? {};
  const viewsByDay = new Map<string, number>();
  for (const row of (pageFacet.pageViews ?? []) as any[]) {
    viewsByDay.set(String(row._id), Number(row.n) || 0);
  }
  const visitorsByDay = new Map<string, number>();
  for (const row of (pageFacet.visitors ?? []) as any[]) {
    visitorsByDay.set(String(row._id), Number(row.n) || 0);
  }
  const ordersByDay = new Map<string, number>();
  for (const row of dailyOrderRows as any[]) {
    ordersByDay.set(String(row._id), Number(row.n) || 0);
  }

  const daily: AnalyticsDailyPoint[] = [];
  let orders = 0;
  for (let cursor = startDay; cursor <= endDay; cursor = shiftDayKey(cursor, 1)) {
    const dayOrders = ordersByDay.get(cursor) ?? 0;
    orders += dayOrders;
    daily.push({
      day: cursor,
      visitors: visitorsByDay.get(cursor) ?? 0,
      pageViews: viewsByDay.get(cursor) ?? 0,
      orders: dayOrders,
    });
  }

  const productPaths = (topProductRows as any[]).map((row) => ({
    path: String(row._id),
    views: Number(row.n) || 0,
  }));
  const slugs = [
    ...new Set(productPaths.map((row) => productSlugFromPath(row.path)).filter(Boolean)),
  ];
  const products =
    slugs.length > 0
      ? await ProductModel.find({ slug: { $in: slugs } })
          .select({ name: 1, slug: 1 })
          .lean()
      : [];
  const productNames = new Map<string, string>();
  for (const product of products as any[]) {
    productNames.set(String(product.slug), String(product.name ?? ""));
  }

  return {
    visitors: visitorIds.length,
    pageViews,
    productViews,
    orders,
    conversion:
      visitorIds.length > 0
        ? Math.round((orders / visitorIds.length) * 1000) / 10
        : 0,
    daily,
    topPages: (topPageRows as any[]).map((row) => ({
      path: String(row._id),
      views: Number(row.n) || 0,
    })),
    topProducts: productPaths
      .map((row) => {
        const slug = productSlugFromPath(row.path);
        return {
          slug,
          name: productNames.get(slug) || null,
          views: row.views,
        };
      })
      .filter((row) => row.slug),
    sources: (sourceRows as any[]).map((row) => ({
      source: String(row._id ?? "Direct").trim() || "Direct",
      views: Number(row.n) || 0,
    })),
    devices: (deviceRows as any[]).map((row) => ({
      device: String(row._id ?? "desktop").trim() || "desktop",
      views: Number(row.n) || 0,
    })),
  };
}

/* ------------------------------- dashboard ------------------------------ */

export async function getDashboard() {
  await ready();

  const today = storeDayKey();
  const monthStart = `${today.slice(0, 8)}01`;

  const [
    productCount,
    categoryCount,
    lowStock,
    outOfStock,
    newOrders,
    revenueRows,
    lowStockRows,
    recentOrders,
    recentIncome,
    recentExpenses,
    recentReceipts,
    manualOrders,
    visitorsToday,
    pendingReviews,
    monthRevenueRows,
    preorderOrders,
  ] = await Promise.all([
    ProductModel.countDocuments(),
    CategoryModel.countDocuments(),
    ProductModel.countDocuments({
      stock: { $gt: 0 },
      $expr: { $lte: ["$stock", "$low_stock_threshold"] },
    }),
    ProductModel.countDocuments({ stock: { $lte: 0 } }),
    OrderModel.countDocuments({ status: "new" }),
    OrderModel.aggregate([
      { $match: { status: { $ne: "cancelled" } } },
      { $group: { _id: null, n: { $sum: "$total" } } },
    ]),
    ProductModel.find({ $expr: { $lte: ["$stock", "$low_stock_threshold"] } })
      .sort({ stock: 1 })
      .limit(6)
      .lean()
      .then((docs) => decorateProducts(docs)),
    OrderModel.find().sort({ created_at: -1 }).limit(5).lean(),
    // Receipt-backed income is shown through the receipt row instead, so the
    // same manual sale is never listed twice.
    LedgerEntryModel.find({ kind: "income", receipt_id: null })
      .sort({ created_at: -1 })
      .limit(5)
      .lean(),
    LedgerEntryModel.find({ kind: "expense" }).sort({ created_at: -1 }).limit(5).lean(),
    ManualReceiptModel.find().sort({ created_at: -1 }).limit(5).lean(),
    ManualReceiptModel.countDocuments(),
    PageViewModel.distinct("visitor_id", { day: today }).then((ids) => ids.length),
    ReviewModel.countDocuments({ status: "pending" }),
    OrderModel.aggregate([
      {
        $match: {
          status: { $ne: "cancelled" },
          created_at: {
            $gte: new Date(`${monthStart}T00:00:00+06:00`).toISOString(),
            $lte: new Date().toISOString(),
          },
        },
      },
      { $group: { _id: null, n: { $sum: "$total" } } },
    ]),
    OrderModel.countDocuments({ has_preorder: true }),
  ]);

  const revenue = Number((revenueRows as any[])[0]?.n) || 0;
  const revenueThisMonth = Number((monthRevenueRows as any[])[0]?.n) || 0;
  const itemCounts = await orderItemCounts(recentOrders.map((doc: any) => doc._id));

  return {
    productCount,
    categoryCount,
    lowStock,
    outOfStock,
    newOrders,
    revenue,
    lowStockRows,
    recentOrders: recentOrders.map((doc) => ({
      ...(orderDTO(doc) as Order),
      item_count: itemCounts.get(String(doc._id)) ?? 0,
    })),
    recentIncome: recentIncome.map((doc) => ledgerEntryDTO(doc) as LedgerEntry),
    recentExpenses: recentExpenses.map((doc) => ledgerEntryDTO(doc) as LedgerEntry),
    recentReceipts: recentReceipts.map((doc) => manualReceiptDTO(doc) as ManualReceipt),
    manualOrders,
    visitorsToday,
    pendingReviews,
    revenueThisMonth,
    preorderOrders,
  };
}

/* -------------------------------- accounts ------------------------------ */

type DayRange = { from: string; to: string };

const ORDER_DAY_EXPR = {
  $dateToString: {
    format: "%Y-%m-%d",
    date: { $dateFromString: { dateString: "$created_at" } },
    timezone: STORE_TIME_ZONE,
  },
};

/**
 * Inclusive day bounds for the requested period, optionally starting no
 * earlier than the active revenue baseline. A null baseline means history
 * mode (or no reset), so only the period bounds apply.
 */
function dayFilter(
  range: DayRange,
  baseline: string | null = null,
): Record<string, string> | null {
  const cutoff = baselineDayKey(baseline);
  let from = range.from;
  if (cutoff && (!from || cutoff > from)) from = cutoff;

  if (!from && !range.to) return null;
  const filter: Record<string, string> = {};
  if (from) filter.$gte = from;
  if (range.to) filter.$lte = range.to;
  return filter;
}

/**
 * Orders store `created_at` as ISO strings, so the exact reset instant is a
 * direct bound. Without this, orders created earlier on the reset day would
 * still count in the "starts from zero" delivered-order totals.
 */
function baselineOrderMatch(
  baseline: string | null,
): Record<string, any> | null {
  const parsed = parseRevenueResetAt(baseline);
  return parsed ? { created_at: { $gte: parsed } } : null;
}

export async function getAccountsSummary(
  range: DayRange,
  baseline: string | null = null,
) {
  await ready();

  const match = dayFilter(range, baseline);
  const exactBaseline = baselineOrderMatch(baseline);
  const rows = await OrderModel.aggregate([
    { $addFields: { day: ORDER_DAY_EXPR } },
    ...(match ? [{ $match: { day: match } }] : []),
    ...(exactBaseline ? [{ $match: exactBaseline }] : []),
    {
      $facet: {
        totals: [
          { $match: { status: "delivered" } },
          {
            $group: {
              _id: null,
              orders: { $sum: 1 },
              sales: { $sum: "$subtotal" },
              delivery: { $sum: "$shipping" },
              gross: { $sum: "$total" },
            },
          },
        ],
        statuses: [{ $group: { _id: "$status", n: { $sum: 1 } } }],
      },
    },
  ]);

  const result = (rows as any[])[0] ?? {};
  const totals = (result.totals ?? [])[0] ?? {};
  const statuses: Record<string, number> = {};
  for (const row of (result.statuses ?? []) as any[]) {
    statuses[String(row._id)] = Number(row.n) || 0;
  }

  return {
    orders: Number(totals.orders) || 0,
    sales: Number(totals.sales) || 0,
    delivery: Number(totals.delivery) || 0,
    gross: Number(totals.gross) || 0,
    statuses,
  };
}

export async function listAccountOrders(
  range: DayRange,
  limit = 200,
  baseline: string | null = null,
): Promise<Order[]> {
  await ready();

  const match = dayFilter(range, baseline);
  const exactBaseline = baselineOrderMatch(baseline);
  const docs = await OrderModel.aggregate([
    { $addFields: { day: ORDER_DAY_EXPR } },
    ...(match ? [{ $match: { day: match } }] : []),
    ...(exactBaseline ? [{ $match: exactBaseline }] : []),
    { $sort: { created_at: -1 } },
    { $limit: limit },
  ]);

  return (docs as any[]).map((doc) => orderDTO(doc) as Order);
}

export async function listLedgerEntries(
  range: DayRange,
  baseline: string | null = null,
): Promise<LedgerEntry[]> {
  await ready();

  const cutoff = baselineDayKey(baseline);
  let from = range.from;
  if (cutoff && (!from || cutoff > from)) from = cutoff;

  const filter: Record<string, any> = {};
  if (from || range.to) {
    filter.entry_date = {};
    if (from) filter.entry_date.$gte = from;
    if (range.to) filter.entry_date.$lte = range.to;
  }

  // Same-day entries recorded before the reset must not leak into the new
  // baseline; `created_at` is the moment the owner recorded the money.
  const exactBaseline = parseRevenueResetAt(baseline);
  if (exactBaseline) filter.created_at = { $gte: exactBaseline };

  const docs = await LedgerEntryModel.find(filter)
    .sort({ entry_date: -1, created_at: -1 })
    .limit(500)
    .lean();

  return docs.map((doc) => ledgerEntryDTO(doc) as LedgerEntry);
}

/** Products and colour/size options for the ledger and receipt pickers. */
export async function getProductStockOptions(): Promise<ProductStockOption[]> {
  await ready();

  const products = await ProductModel.find()
    .sort({ name: 1 })
    .select({ name: 1, price: 1, stock: 1 })
    .lean();

  const ids = products.map((doc: any) => doc._id);
  const [colors, variants] = await Promise.all([
    ids.length > 0
      ? ProductColorModel.find({ product_id: { $in: ids } })
          .sort({ position: 1, _id: 1 })
          .lean()
      : [],
    ids.length > 0
      ? ProductVariantModel.find({ product_id: { $in: ids } })
          .sort({ product_id: 1, position: 1 })
          .lean()
      : [],
  ]);

  const byProduct = new Map<string, { id: string; name: string; stock: number }[]>();
  for (const color of colors as any[]) {
    const key = String(color.product_id);
    const list = byProduct.get(key) ?? [];
    list.push({
      id: String(color._id),
      name: color.name,
      stock: Number(color.stock) || 0,
    });
    byProduct.set(key, list);
  }

  const variantsByProduct = new Map<
    string,
    { id: string; colorId: string | null; colorName: string | null; size: string | null; stock: number }[]
  >();
  for (const variant of variants as any[]) {
    const key = String(variant.product_id);
    const list = variantsByProduct.get(key) ?? [];
    list.push({
      id: String(variant._id),
      colorId: variant.color_id ? String(variant.color_id) : null,
      colorName: variant.color_name ?? null,
      size: variant.size ?? null,
      stock: Number(variant.stock) || 0,
    });
    variantsByProduct.set(key, list);
  }

  return (products as any[]).map((doc) => ({
    id: String(doc._id),
    name: doc.name,
    price: Number(doc.price) || 0,
    stock: Number(doc.stock) || 0,
    colors: byProduct.get(String(doc._id)) ?? [],
    variants: variantsByProduct.get(String(doc._id)) ?? [],
  }));
}

/* ----------------------------- manual receipts -------------------------- */

export async function listManualReceipts(
  query: { q?: string; page?: number } = {},
): Promise<{
  rows: ManualReceipt[];
  total: number;
  page: number;
  pages: number;
}> {
  await ready();

  const filter: Record<string, any> = {};
  if (query.q) {
    filter.$or = [
      { receipt_no: like(query.q) },
      { tracking_no: like(query.q) },
      { customer_name: like(query.q) },
      { phone: like(query.q) },
    ];
  }

  const page = Math.max(1, query.page ?? 1);
  const perPage = ADMIN_RECEIPTS_PAGE_SIZE;

  const [total, docs] = await Promise.all([
    ManualReceiptModel.countDocuments(filter),
    ManualReceiptModel.find(filter)
      .sort({ created_at: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage)
      .lean(),
  ]);

  return {
    rows: docs.map((doc) => manualReceiptDTO(doc) as ManualReceipt),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / perPage)),
  };
}

export async function getManualReceiptById(id: string): Promise<ManualReceipt | undefined> {
  if (!isObjectId(id)) return undefined;

  await ready();
  const doc = await ManualReceiptModel.findById(id).lean();
  return doc ? (manualReceiptDTO(doc) as ManualReceipt) : undefined;
}

/* -------------------------------- reviews ------------------------------- */

export async function listReviews(): Promise<Review[]> {
  await ready();

  const docs = await ReviewModel.find()
    .sort({ position: 1, created_at: 1 })
    .lean();

  return docs.map((doc) => reviewDTO(doc) as Review);
}

/** Visible homepage testimonials only — product reviews live on product pages. */
export async function listActiveReviews(limit = 6): Promise<Review[]> {
  await ready();

  const docs = await ReviewModel.find({
    is_active: 1,
    product_id: null,
    status: { $ne: "pending" },
  })
    .sort({ position: 1, created_at: 1 })
    .limit(limit)
    .lean();

  return docs.map((doc) => reviewDTO(doc) as Review);
}

/** Published, visible reviews for one product, newest first. */
export async function listProductReviews(productId: string): Promise<Review[]> {
  if (!isObjectId(productId)) return [];

  await ready();
  const docs = await ReviewModel.find({
    product_id: oid(productId),
    status: "published",
    is_active: 1,
  })
    .sort({ created_at: -1 })
    .lean();

  return docs.map((doc) => reviewDTO(doc) as Review);
}

/** Joins each review with its product's name/slug for the admin console. */
async function withProductInfo(docs: any[]): Promise<AdminReview[]> {
  const reviews = docs.map((doc) => reviewDTO(doc) as Review);
  const productIds = [
    ...new Set(
      reviews
        .map((review) => review.product_id)
        .filter((id): id is string => !!id && isObjectId(id)),
    ),
  ];

  const productMap = new Map<string, { name: string; slug: string }>();
  if (productIds.length > 0) {
    const products = await ProductModel.find({
      _id: { $in: productIds.map(oid) },
    })
      .select({ name: 1, slug: 1 })
      .lean();
    for (const product of products) {
      productMap.set(String(product._id), {
        name: product.name,
        slug: product.slug,
      });
    }
  }

  return reviews.map((review) => {
    const product = review.product_id ? productMap.get(review.product_id) : undefined;
    return {
      ...review,
      product_name: product?.name ?? null,
      product_slug: product?.slug ?? null,
    };
  });
}

export async function listAdminReviews(): Promise<AdminReview[]> {
  await ready();

  const docs = await ReviewModel.find().sort({ created_at: -1 }).lean();
  return withProductInfo(docs);
}

export async function getAdminReviewById(id: string): Promise<AdminReview | undefined> {
  if (!isObjectId(id)) return undefined;

  await ready();
  const doc = await ReviewModel.findById(id).lean();
  if (!doc) return undefined;

  const [review] = await withProductInfo([doc]);
  return review;
}

export async function getReviewById(id: string): Promise<Review | undefined> {
  if (!isObjectId(id)) return undefined;

  await ready();
  const doc = await ReviewModel.findById(id).lean();
  return doc ? (reviewDTO(doc) as Review) : undefined;
}

/* -------------------------------- notebook ------------------------------ */

export async function listNotebookEntries(limit = 180): Promise<NotebookEntry[]> {
  await ready();
  const docs = await NotebookEntryModel.find()
    .sort({ day: -1 })
    .limit(limit)
    .lean();
  return docs.map((doc) => notebookEntryDTO(doc) as NotebookEntry);
}

export async function getNotebookEntryByDay(
  day: string,
): Promise<NotebookEntry | undefined> {
  await ready();
  const doc = await NotebookEntryModel.findOne({ day }).lean();
  return notebookEntryDTO(doc) as NotebookEntry | undefined;
}

/* -------------------------------- settings ------------------------------ */

export const getSettings = cache(async (): Promise<Record<string, string>> => {
  await ready();
  const docs = await SettingModel.find().lean();
  return Object.fromEntries(docs.map((doc) => [String(doc._id), doc.value as string]));
});

/* -------------------------------- search -------------------------------- */

export async function searchCatalog(q: string, limit = 8): Promise<ProductWithCategory[]> {
  await ready();
  const docs = await ProductModel.find({
    status: "active",
    $or: [{ name: like(q) }, { sku: like(q) }],
  })
    .sort({ name: 1 })
    .limit(limit)
    .lean();
  return decorateProducts(docs);
}
