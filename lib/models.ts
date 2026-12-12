import mongoose, { type Model } from "mongoose";
import { DEFAULT_LOW_STOCK_THRESHOLD } from "./config";

// Mongoose ships as CommonJS; pulling the values off the default export keeps
// both Next's bundler and plain Node ESM happy.
const { Schema, model, models } = mongoose;

// In production the indexes already exist (created by db:optimize / the local
// verification pass). Skip Mongoose's automatic background index builds so a
// serverless cold start does not re-check every collection. Set
// MONGODB_SYNC_INDEXES=true for the one deploy that introduces new indexes.
if (
  process.env.NODE_ENV === "production" &&
  process.env.MONGODB_SYNC_INDEXES !== "true"
) {
  mongoose.set("autoIndex", false);
}

/*
 * Mongoose models for the SNS Collection store.
 *
 * `created_at` / `updated_at` are stored as ISO strings (not Dates) so the
 * storefront, admin pages and the PDF receipt format them consistently.
 *
 * Every model uses an explicit collection name so Mongoose's pluralizer cannot
 * rename collections such as `product_colors` or `stock_moves`.
 */

const CategorySchema = new Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    parent_id: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      default: null,
      index: true,
    },
    position: { type: Number, default: 0 },
    is_active: { type: Number, default: 1 },
    image: { type: String, default: null },
    created_at: { type: String, required: true },
  },
  { collection: "categories", versionKey: false },
);

const ProductSchema = new Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    sku: { type: String, required: true, unique: true },
    description: { type: String, default: "" },
    /** Optional highlight shown under the price, e.g. a warranty line. */
    notice: { type: String, default: "" },
    /** Whether the notice is shown on the product page. */
    notice_enabled: { type: Boolean, default: false },
    price: { type: Number, required: true },
    compare_at_price: { type: Number, default: null },
    category_id: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: true,
      index: true,
    },
    image: { type: String, default: null },
    video_url: { type: String, default: null },
    video_urls: { type: [String], default: [] },
    stock: { type: Number, default: 0 },
    low_stock_threshold: { type: Number, default: DEFAULT_LOW_STOCK_THRESHOLD },
    status: { type: String, default: "active" },
    sizes: { type: String, default: null },
    /** Global storefront order. 0 for new products until the owner arranges them. */
    position: { type: Number, default: 0, index: true },
    created_at: { type: String, required: true },
    updated_at: { type: String, required: true },
  },
  { collection: "products", versionKey: false },
);
ProductSchema.index({ status: 1, created_at: -1 });
ProductSchema.index({ status: 1, category_id: 1, position: 1 });
ProductSchema.index({ status: 1, position: 1, created_at: -1 });
ProductSchema.index({ category_id: 1, status: 1, created_at: -1 });

const ProductColorSchema = new Schema(
  {
    product_id: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    name: { type: String, required: true },
    image: { type: String, default: null },
    stock: { type: Number, default: 0 },
    position: { type: Number, default: 0 },
    created_at: { type: String, required: true },
  },
  { collection: "product_colors", versionKey: false },
);
ProductColorSchema.index({ product_id: 1, name: 1 }, { unique: true });
ProductColorSchema.index({ product_id: 1, position: 1 });

/*
 * One row per colour × size pair. A product with colours but no sizes has one
 * row per colour with `size: null`; a product with sizes but no colours has
 * one row per size with `color_id: null`. `ProductColor.stock` and
 * `Product.stock` are derived sums of these rows once a product is migrated.
 */
const ProductVariantSchema = new Schema(
  {
    product_id: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    color_id: {
      type: Schema.Types.ObjectId,
      ref: "ProductColor",
      default: null,
      index: true,
    },
    color_name: { type: String, default: null },
    size: { type: String, default: null },
    stock: { type: Number, default: 0 },
    position: { type: Number, default: 0 },
    created_at: { type: String, required: true },
  },
  { collection: "product_variants", versionKey: false },
);
ProductVariantSchema.index(
  { product_id: 1, size: 1, color_id: 1 },
  { unique: true },
);
ProductVariantSchema.index({ product_id: 1, position: 1 });

const StockMoveSchema = new Schema(
  {
    product_id: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    delta: { type: Number, required: true },
    reason: { type: String, required: true },
    note: { type: String, default: null },
    color: { type: String, default: null },
    size: { type: String, default: null },
    order_id: { type: Schema.Types.ObjectId, ref: "Order", default: null },
    created_at: { type: String, required: true, index: true },
  },
  { collection: "stock_moves", versionKey: false },
);
StockMoveSchema.index({ product_id: 1, created_at: -1 });

const OrderPaymentEventSchema = new Schema(
  {
    /** booking = booking money, full = final/remaining payment */
    kind: { type: String, enum: ["booking", "full"], required: true },
    amount: { type: Number, required: true },
    at: { type: String, required: true },
    note: { type: String, default: null },
  },
  { _id: false },
);

const OrderSchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    // Unguessable token used by the public order page and receipt URL. The
    // human-readable `code` is deliberately not a secret.
    public_token: { type: String, default: null },
    customer_name: { type: String, required: true },
    phone: { type: String, required: true },
    address: { type: String, required: true },
    city: { type: String, default: null },
    delivery_zone: { type: String, default: "dhaka" },
    note: { type: String, default: null },
    status: { type: String, default: "new" },
    /** cod | bkash | nagad */
    payment_method: { type: String, default: "cod" },
    /** full | booking | null */
    payment_kind: { type: String, default: null },
    payment_amount: { type: Number, default: null },
    /** due | pending | paid */
    payment_status: { type: String, default: "due" },
    payment_ref: { type: String, default: null },
    payment_sender: { type: String, default: null },
    paid_at: { type: String, default: null },
    /** Every confirmed payment for this order, oldest first. */
    payment_events: { type: [OrderPaymentEventSchema], default: [] },
    payment_updated_at: { type: String, default: null },
    /** Why delivery was free: an offer rule or the spend threshold. */
    free_delivery_reason: { type: String, default: null },
    /** True when at least one line is a pre-order (no stock was deducted). */
    has_preorder: { type: Boolean, default: false, index: true },
    /** Set when the owner first opens the order in the admin console. */
    admin_seen_at: { type: String, default: null },
    subtotal: { type: Number, required: true },
    shipping: { type: Number, default: 0 },
    total: { type: Number, required: true },
    tracking_id: { type: String, default: null },
    courier: { type: String, default: null },
    created_at: { type: String, required: true, index: true },
    updated_at: { type: String, default: null },
  },
  { collection: "orders", versionKey: false },
);
OrderSchema.index(
  { public_token: 1 },
  { unique: true, partialFilterExpression: { public_token: { $type: "string" } } },
);
OrderSchema.index({ status: 1, created_at: -1 });
OrderSchema.index({ has_preorder: 1, created_at: -1 });

const OrderItemSchema = new Schema(
  {
    order_id: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true,
    },
    product_id: { type: Schema.Types.ObjectId, ref: "Product", default: null },
    name: { type: String, required: true },
    sku: { type: String, default: null },
    size: { type: String, default: null },
    color: { type: String, default: null },
    color_id: { type: Schema.Types.ObjectId, ref: "ProductColor", default: null },
    unit_price: { type: Number, required: true },
    qty: { type: Number, required: true },
    /** Pre-order line: stock was not checked, deducted or moved. */
    preorder: { type: Boolean, default: false },
  },
  { collection: "order_items", versionKey: false },
);

const CounterSchema = new Schema(
  {
    _id: { type: String, required: true },
    last_value: { type: Number, required: true, default: 0 },
  },
  { collection: "counters", versionKey: false },
);

const SettingSchema = new Schema(
  {
    _id: { type: String, required: true },
    value: { type: String, required: true },
  },
  { collection: "settings", versionKey: false },
);

const MediaSchema = new Schema(
  {
    public_id: { type: String, required: true, unique: true },
    secure_url: { type: String, required: true },
    url: { type: String, required: true },
    resource_type: { type: String, default: "image" },
    format: { type: String, default: null },
    bytes: { type: Number, default: 0 },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    original_filename: { type: String, default: null },
    created_at: { type: String, required: true },
  },
  { collection: "media", versionKey: false },
);

const LedgerEntrySchema = new Schema(
  {
    /** "income" covers other sales; "expense" covers money spent. */
    kind: { type: String, enum: ["income", "expense"], default: "expense" },
    title: { type: String, required: true },
    amount: { type: Number, required: true },
    category: { type: String, default: "other" },
    note: { type: String, default: null },
    /** When an income entry sold inventory, the product it came from. */
    product_id: { type: Schema.Types.ObjectId, ref: "Product", default: null },
    color_id: { type: Schema.Types.ObjectId, ref: "ProductColor", default: null },
    size: { type: String, default: null },
    qty: { type: Number, default: null },
    /** Snapshots so the ledger still reads correctly if a product is deleted. */
    product_name: { type: String, default: null },
    color_name: { type: String, default: null },
    /** Manual receipt that produced this income entry, when it came from one. */
    receipt_id: {
      type: Schema.Types.ObjectId,
      ref: "ManualReceipt",
      default: null,
      index: true,
    },
    /** YYYY-MM-DD in the store timezone. The date the money moved. */
    entry_date: { type: String, required: true, index: true },
    created_at: { type: String, required: true },
  },
  { collection: "ledger_entries", versionKey: false },
);
LedgerEntrySchema.index({ kind: 1, created_at: -1 });
LedgerEntrySchema.index({ entry_date: -1, created_at: -1 });

const ManualReceiptItemSchema = new Schema(
  {
    description: { type: String, required: true },
    qty: { type: Number, required: true },
    /** Product price × qty at the time the receipt was created. */
    amount: { type: Number, required: true },
    product_id: { type: Schema.Types.ObjectId, ref: "Product", default: null },
    color_id: { type: Schema.Types.ObjectId, ref: "ProductColor", default: null },
    color_name: { type: String, default: null },
    size: { type: String, default: null },
    unit_price: { type: Number, default: 0 },
  },
  { _id: false },
);

const ManualReceiptSchema = new Schema(
  {
    /** Auto-generated short number, e.g. RCPT-261110-0001. */
    receipt_no: { type: String, required: true, unique: true },
    /** Entered by the owner and printed large on the PDF. */
    tracking_no: { type: String, required: true, index: true },
    /** Managed courier company snapshot; null on older receipts. */
    courier: { type: String, default: null },
    /** Optional for walk-in customers. */
    customer_name: { type: String, default: "" },
    /** Optional for walk-in customers. */
    phone: { type: String, default: "" },
    items: { type: [ManualReceiptItemSchema], default: [] },
    /** Sum of the item amounts before delivery. */
    subtotal: { type: Number, default: 0 },
    /** Delivery location selected by the owner. */
    delivery_zone: {
      type: String,
      enum: ["dhaka", "outside", "free"],
      default: "dhaka",
    },
    /** Delivery charge saved with the receipt. */
    delivery_fee: { type: Number, default: 0 },
    /** Optional address the customer wants the order delivered to. */
    delivery_address: { type: String, default: "" },
    /** YYYY-MM-DD in the store timezone. */
    entry_date: { type: String, required: true, index: true },
    /** Items subtotal + delivery fee. */
    total: { type: Number, required: true },
    created_at: { type: String, required: true, index: true },
  },
  { collection: "manual_receipts", versionKey: false },
);

/*
 * Auditable revenue reporting resets. A row is written every time the owner
 * starts a new revenue baseline or restores the previous one. No orders,
 * payments, receipts or ledger entries are ever deleted by this feature.
 */
const RevenueResetSchema = new Schema(
  {
    /** ISO timestamp when reporting starts (or started) for this baseline. */
    at: { type: String, required: true, index: true },
    /** Admin name snapshot. */
    by: { type: String, default: "Owner" },
    reason: { type: String, default: null },
    undone_at: { type: String, default: null },
    undone_by: { type: String, default: null },
  },
  { collection: "revenue_resets", versionKey: false },
);
RevenueResetSchema.index({ at: -1 });

const ReviewSchema = new Schema(
  {
    name: { type: String, required: true },
    rating: { type: Number, min: 1, max: 5, default: 5 },
    text: { type: String, required: true },
    /** Avatar shown beside the review. */
    image: { type: String, default: null },
    /** Up to 4 extra photos shown in the review gallery. */
    images: { type: [String], default: [] },
    /** Product this review belongs to; null for homepage testimonials. */
    product_id: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      default: null,
      index: true,
    },
    /** pending = awaiting admin approval; published = visible to customers. */
    status: {
      type: String,
      enum: ["pending", "published"],
      default: "published",
    },
    /** 1 = visible on the homepage, 0 = hidden. */
    is_active: { type: Number, default: 1, index: true },
    /** Manual display order. */
    position: { type: Number, default: 0, index: true },
    created_at: { type: String, required: true },
  },
  { collection: "reviews", versionKey: false },
);
ReviewSchema.index({ is_active: 1, position: 1 });
ReviewSchema.index({ product_id: 1, status: 1, created_at: -1 });

/*
 * One hashed visitor IP per order-tracking attempt. The TTL index below makes
 * MongoDB drop rows automatically after 15 minutes, which is long enough to
 * throttle repeated lookups without keeping personal data around.
 */
const TrackingAttemptSchema = new Schema(
  {
    ip_hash: { type: String, required: true, index: true },
    created_at: { type: Date, required: true },
  },
  { collection: "tracking_attempts", versionKey: false },
);
TrackingAttemptSchema.index({ created_at: 1 }, { expireAfterSeconds: 900 });

/*
 * One hashed visitor IP per review submission. Same TTL pattern as tracking:
 * rows vanish automatically after 15 minutes, long enough to stop repeated
 * submissions without keeping personal data around.
 */
const ReviewAttemptSchema = new Schema(
  {
    ip_hash: { type: String, required: true, index: true },
    created_at: { type: Date, required: true },
  },
  { collection: "review_attempts", versionKey: false },
);
ReviewAttemptSchema.index({ created_at: 1 }, { expireAfterSeconds: 900 });

/*
 * One row per storefront page view. `visitor_id` comes from a random first-party
 * cookie - no IP addresses, names or contact details are stored. `day` is the
 * Asia/Dhaka calendar day so the admin's "today" matches the store's day. Rows
 * expire after a year to keep the collection bounded.
 */
const PageViewSchema = new Schema(
  {
    visitor_id: { type: String, required: true, index: true },
    path: { type: String, required: true },
    referrer_host: { type: String, default: null },
    /** mobile | tablet | desktop */
    device: { type: String, default: "desktop" },
    /** Asia/Dhaka day key, e.g. 2026-12-11. */
    day: { type: String, required: true, index: true },
    created_at: { type: Date, required: true, default: Date.now },
  },
  { collection: "page_views", versionKey: false },
);
PageViewSchema.index({ day: 1, visitor_id: 1 });
PageViewSchema.index({ day: 1, path: 1 });
PageViewSchema.index({ created_at: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 365 });

/*
 * One hashed visitor IP per payment submission. Same throw-away TTL pattern as
 * tracking and review attempts; rate-limited without keeping personal data.
 */
const PaymentAttemptSchema = new Schema(
  {
    ip_hash: { type: String, required: true, index: true },
    created_at: { type: Date, required: true },
  },
  { collection: "payment_attempts", versionKey: false },
);
PaymentAttemptSchema.index({ created_at: 1 }, { expireAfterSeconds: 900 });

/* One hashed visitor IP per reset-code guess. Rate-limits the public forgot-password form. */
const PasswordAttemptSchema = new Schema(
  {
    ip_hash: { type: String, required: true, index: true },
    created_at: { type: Date, required: true },
  },
  { collection: "password_attempts", versionKey: false },
);
PasswordAttemptSchema.index({ created_at: 1 }, { expireAfterSeconds: 900 });

/*
 * Owner-only daily notebook. One page per Asia/Dhaka day; today's row is
 * upserted, past days stay read-only. Nothing here is ever shown to customers.
 */
const NotebookEntrySchema = new Schema(
  {
    day: { type: String, required: true, unique: true, index: true },
    body: { type: String, default: "" },
    created_at: { type: String, required: true },
    updated_at: { type: String, required: true },
  },
  { collection: "notebook_entries", versionKey: false },
);
NotebookEntrySchema.index({ day: -1 });

/*
 * Customer messages submitted from the storefront contact form. This is a
 * purely additive collection: nothing here writes to products, orders or
 * settings. The admin can mark a message read, reply via WhatsApp, or delete
 * the stored copy.
 */
const MessageSchema = new Schema(
  {
    name: { type: String, required: true },
    phone: { type: String, required: true },
    body: { type: String, required: true },
    order_code: { type: String, default: null },
    /** `new` until an admin opens it, then `read`. */
    status: { type: String, default: "new", index: true },
    created_at: { type: String, required: true },
    read_at: { type: String, default: null },
  },
  { collection: "messages", versionKey: false },
);
MessageSchema.index({ created_at: -1 });
MessageSchema.index({ status: 1, created_at: -1 });

export const Category: Model<any> =
  (models.Category as Model<any>) || model("Category", CategorySchema);
export const Product: Model<any> =
  (models.Product as Model<any>) || model("Product", ProductSchema);
export const ProductColor: Model<any> =
  (models.ProductColor as Model<any>) || model("ProductColor", ProductColorSchema);
export const ProductVariant: Model<any> =
  (models.ProductVariant as Model<any>) ||
  model("ProductVariant", ProductVariantSchema);
export const StockMove: Model<any> =
  (models.StockMove as Model<any>) || model("StockMove", StockMoveSchema);
export const Order: Model<any> =
  (models.Order as Model<any>) || model("Order", OrderSchema);
export const OrderItem: Model<any> =
  (models.OrderItem as Model<any>) || model("OrderItem", OrderItemSchema);
export const Counter: Model<any> =
  (models.Counter as Model<any>) || model("Counter", CounterSchema);
export const Setting: Model<any> =
  (models.Setting as Model<any>) || model("Setting", SettingSchema);
export const Media: Model<any> =
  (models.Media as Model<any>) || model("Media", MediaSchema);
export const LedgerEntry: Model<any> =
  (models.LedgerEntry as Model<any>) || model("LedgerEntry", LedgerEntrySchema);
export const ManualReceipt: Model<any> =
  (models.ManualReceipt as Model<any>) || model("ManualReceipt", ManualReceiptSchema);
export const RevenueReset: Model<any> =
  (models.RevenueReset as Model<any>) ||
  model("RevenueReset", RevenueResetSchema);
export const Review: Model<any> =
  (models.Review as Model<any>) || model("Review", ReviewSchema);
export const TrackingAttempt: Model<any> =
  (models.TrackingAttempt as Model<any>) ||
  model("TrackingAttempt", TrackingAttemptSchema);
export const ReviewAttempt: Model<any> =
  (models.ReviewAttempt as Model<any>) ||
  model("ReviewAttempt", ReviewAttemptSchema);
export const PageView: Model<any> =
  (models.PageView as Model<any>) || model("PageView", PageViewSchema);
export const PaymentAttempt: Model<any> =
  (models.PaymentAttempt as Model<any>) ||
  model("PaymentAttempt", PaymentAttemptSchema);
export const PasswordAttempt: Model<any> =
  (models.PasswordAttempt as Model<any>) ||
  model("PasswordAttempt", PasswordAttemptSchema);
export const NotebookEntry: Model<any> =
  (models.NotebookEntry as Model<any>) ||
  model("NotebookEntry", NotebookEntrySchema);
export const Message: Model<any> =
  (models.Message as Model<any>) || model("Message", MessageSchema);

export const ALL_MODELS = [
  Category,
  Product,
  ProductColor,
  ProductVariant,
  StockMove,
  Order,
  OrderItem,
  Counter,
  Setting,
  Media,
  LedgerEntry,
  ManualReceipt,
  RevenueReset,
  Review,
  TrackingAttempt,
  ReviewAttempt,
  PageView,
  PaymentAttempt,
  PasswordAttempt,
  NotebookEntry,
  Message,
];

/* ------------------------------- helpers ------------------------------- */

export const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;

export function isObjectId(value: unknown): value is string {
  return typeof value === "string" && OBJECT_ID_RE.test(value);
}

export function toObjectId(value: string | null | undefined) {
  if (!value || !isObjectId(value)) return null;
  return new mongoose.Types.ObjectId(value);
}

function idOf(value: any): string | null {
  if (value == null) return null;
  if (typeof value === "string") return value;
  if (typeof value === "object" && "_id" in value) return String(value._id);
  return String(value);
}

/* ---------------------------- DTO mappers ----------------------------- */

export function categoryDTO(doc: any) {
  if (!doc) return undefined;
  return {
    id: idOf(doc._id)!,
    name: doc.name,
    slug: doc.slug,
    parent_id: idOf(doc.parent_id),
    position: doc.position ?? 0,
    is_active: doc.is_active ?? 1,
    image: doc.image ?? null,
    created_at: doc.created_at,
  };
}

export function productDTO(doc: any) {
  if (!doc) return undefined;
  const videos = (Array.isArray(doc.video_urls) ? doc.video_urls : [])
    .map((value: unknown) => String(value ?? "").trim())
    .filter(Boolean);
  const legacy = String(doc.video_url ?? "").trim();
  if (legacy && !videos.includes(legacy)) videos.push(legacy);

  return {
    id: idOf(doc._id)!,
    name: doc.name,
    slug: doc.slug,
    sku: doc.sku,
    description: doc.description ?? "",
    notice: doc.notice ?? "",
    notice_enabled: Boolean(doc.notice_enabled),
    price: doc.price,
    compare_at_price: doc.compare_at_price ?? null,
    category_id: idOf(doc.category_id)!,
    image: doc.image ?? null,
    video_url: videos[0] ?? null,
    video_urls: videos,
    stock: doc.stock ?? 0,
    low_stock_threshold: doc.low_stock_threshold ?? 5,
    status: doc.status ?? "active",
    sizes: doc.sizes ?? null,
    position: doc.position ?? 0,
    created_at: doc.created_at,
    updated_at: doc.updated_at,
  };
}

export function productColorDTO(doc: any) {
  if (!doc) return undefined;
  return {
    id: idOf(doc._id)!,
    product_id: idOf(doc.product_id)!,
    name: doc.name,
    image: doc.image ?? null,
    stock: doc.stock ?? 0,
    position: doc.position ?? 0,
    created_at: doc.created_at,
  };
}

export function productVariantDTO(doc: any) {
  if (!doc) return undefined;
  return {
    id: idOf(doc._id)!,
    product_id: idOf(doc.product_id)!,
    color_id: idOf(doc.color_id),
    color_name: doc.color_name ?? null,
    size: doc.size ?? null,
    stock: doc.stock ?? 0,
    position: doc.position ?? 0,
  };
}

export function stockMoveDTO(doc: any) {
  if (!doc) return undefined;
  return {
    id: idOf(doc._id)!,
    product_id: idOf(doc.product_id)!,
    delta: doc.delta,
    reason: doc.reason,
    note: doc.note ?? null,
    color: doc.color ?? null,
    size: doc.size ?? null,
    order_id: idOf(doc.order_id),
    created_at: doc.created_at,
  };
}

export function orderDTO(doc: any) {
  if (!doc) return undefined;
  return {
    id: idOf(doc._id)!,
    code: doc.code,
    public_token: doc.public_token ?? null,
    customer_name: doc.customer_name,
    phone: doc.phone,
    address: doc.address,
    city: doc.city ?? null,
    delivery_zone: doc.delivery_zone === "outside" ? "outside" : "dhaka",
    note: doc.note ?? null,
    status: doc.status ?? "new",
    payment_method:
      doc.payment_method === "bkash" || doc.payment_method === "nagad"
        ? doc.payment_method
        : "cod",
    payment_kind:
      doc.payment_kind === "full" || doc.payment_kind === "booking"
        ? doc.payment_kind
        : null,
    payment_amount:
      doc.payment_amount == null ? null : Number(doc.payment_amount),
    payment_status:
      doc.payment_status === "paid" || doc.payment_status === "pending"
        ? doc.payment_status
        : "due",
    payment_ref: doc.payment_ref ?? null,
    payment_sender: doc.payment_sender ?? null,
    paid_at: doc.paid_at ?? null,
    payment_events: (Array.isArray(doc.payment_events) ? doc.payment_events : []).map(
      (event: any) => ({
        kind: event?.kind === "booking" ? "booking" : "full",
        amount: Number(event?.amount) || 0,
        at: String(event?.at ?? ""),
        note: event?.note ?? null,
      }),
    ),
    payment_updated_at: doc.payment_updated_at ?? null,
    free_delivery_reason:
      doc.free_delivery_reason === "offer" || doc.free_delivery_reason === "threshold"
        ? doc.free_delivery_reason
        : null,
    has_preorder: Boolean(doc.has_preorder),
    admin_seen_at: doc.admin_seen_at ?? null,
    subtotal: doc.subtotal,
    shipping: doc.shipping,
    total: doc.total,
    tracking_id: doc.tracking_id ?? null,
    courier: doc.courier ?? null,
    created_at: doc.created_at,
    updated_at: doc.updated_at ?? doc.created_at,
  };
}

export function orderItemDTO(doc: any) {
  if (!doc) return undefined;
  return {
    id: idOf(doc._id)!,
    order_id: idOf(doc.order_id)!,
    product_id: idOf(doc.product_id),
    name: doc.name,
    sku: doc.sku ?? null,
    size: doc.size ?? null,
    color: doc.color ?? null,
    color_id: idOf(doc.color_id),
    unit_price: doc.unit_price,
    qty: doc.qty,
    preorder: Boolean(doc.preorder),
  };
}

export function ledgerEntryDTO(doc: any) {
  if (!doc) return undefined;
  return {
    id: idOf(doc._id)!,
    kind: doc.kind === "income" ? "income" : "expense",
    title: doc.title,
    amount: doc.amount,
    category: doc.category ?? "other",
    note: doc.note ?? null,
    product_id: idOf(doc.product_id),
    color_id: idOf(doc.color_id),
    size: doc.size ?? null,
    qty: doc.qty ?? null,
    product_name: doc.product_name ?? null,
    color_name: doc.color_name ?? null,
    receipt_id: idOf(doc.receipt_id),
    entry_date: doc.entry_date,
    created_at: doc.created_at,
  };
}

export function manualReceiptDTO(doc: any) {
  if (!doc) return undefined;
  return {
    id: idOf(doc._id)!,
    receipt_no: doc.receipt_no,
    tracking_no: doc.tracking_no,
    courier: doc.courier ?? null,
    customer_name: doc.customer_name ?? "",
    phone: doc.phone ?? "",
    items: (Array.isArray(doc.items) ? doc.items : []).map((item: any) => ({
      description: item.description,
      qty: Number(item.qty) || 0,
      amount: Number(item.amount) || 0,
      product_id: idOf(item.product_id),
      color_id: idOf(item.color_id),
      color_name: item.color_name ?? null,
      size: item.size ?? null,
      unit_price: Number(item.unit_price) || 0,
    })),
    subtotal:
      Number(doc.subtotal) ||
      (Array.isArray(doc.items) ? doc.items : []).reduce(
        (sum: number, item: any) => sum + (Number(item.amount) || 0),
        0,
      ),
    delivery_zone:
      doc.delivery_zone === "outside" || doc.delivery_zone === "free"
        ? doc.delivery_zone
        : "dhaka",
    delivery_fee: Number(doc.delivery_fee) || 0,
    delivery_address: doc.delivery_address ?? "",
    entry_date: doc.entry_date,
    total: Number(doc.total) || 0,
    created_at: doc.created_at,
  };
}

export function revenueResetDTO(doc: any) {
  if (!doc) return undefined;
  return {
    id: idOf(doc._id)!,
    at: String(doc.at ?? ""),
    by: String(doc.by ?? "Owner"),
    reason: doc.reason ?? null,
    undone_at: doc.undone_at ?? null,
    undone_by: doc.undone_by ?? null,
  };
}

export function reviewDTO(doc: any) {
  if (!doc) return undefined;
  return {
    id: idOf(doc._id)!,
    name: doc.name,
    rating: Math.min(5, Math.max(1, Number(doc.rating) || 5)),
    text: doc.text,
    image: doc.image ?? null,
    images: (Array.isArray(doc.images) ? doc.images : [])
      .map((value: unknown) => String(value ?? "").trim())
      .filter(Boolean),
    product_id: idOf(doc.product_id) ?? null,
    status: doc.status === "pending" ? "pending" : "published",
    is_active: doc.is_active === 0 ? 0 : 1,
    position: Number(doc.position) || 0,
    created_at: doc.created_at,
  };
}

export function notebookEntryDTO(doc: any) {
  if (!doc) return undefined;
  return {
    id: idOf(doc._id)!,
    day: String(doc.day ?? ""),
    body: String(doc.body ?? ""),
    created_at: String(doc.created_at ?? ""),
    updated_at: String(doc.updated_at ?? doc.created_at ?? ""),
  };
}

export function mediaDTO(doc: any) {  if (!doc) return undefined;
  return {
    id: idOf(doc._id)!,
    public_id: doc.public_id,
    secure_url: doc.secure_url,
    url: doc.url,
    resource_type: doc.resource_type,
    format: doc.format,
    bytes: doc.bytes,
    width: doc.width,
    height: doc.height,
    original_filename: doc.original_filename,
    created_at: doc.created_at,
  };
}
