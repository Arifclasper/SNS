export type Category = {
  id: string;
  name: string;
  slug: string;
  parent_id: string | null;
  position: number;
  is_active: number;
  image: string | null;
  created_at: string;
};

export type CategoryNode = Category & {
  children: CategoryNode[];
  productCount: number;
  totalCount: number;
};

export type Product = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  description: string;
  /** Optional highlight shown under the price. */
  notice: string;
  /** Whether the notice is shown on the product page. */
  notice_enabled: boolean;
  price: number;
  compare_at_price: number | null;
  category_id: string;
  image: string | null;
  video_url: string | null;
  video_urls: string[];
  stock: number;
  low_stock_threshold: number;
  status: string;
  sizes: string | null;
  /** Global storefront order; lower numbers appear first. */
  position: number;
  created_at: string;
  updated_at: string;
};

export type ProductWithCategory = Product & {
  category_name: string;
  category_slug: string;
  parent_name: string | null;
  parent_slug: string | null;
};

export type ProductColor = {
  id: string;
  product_id: string;
  name: string;
  image: string | null;
  stock: number;
  position: number;
  created_at: string;
};

/** One stock row per colour × size pair. */
export type ProductVariant = {
  id: string;
  product_id: string;
  color_id: string | null;
  color_name: string | null;
  size: string | null;
  stock: number;
  position: number;
};

export type StockMove = {
  id: string;
  product_id: string;
  delta: number;
  reason: string;
  note: string | null;
  color: string | null;
  size: string | null;
  order_id: string | null;
  created_at: string;
};

export type OrderPaymentEvent = {
  /** booking = booking money, full = final/remaining payment. */
  kind: "booking" | "full";
  amount: number;
  /** ISO timestamp when the owner confirmed this payment. */
  at: string;
  note: string | null;
};

export type Order = {
  id: string;
  code: string;
  public_token: string | null;
  customer_name: string;
  phone: string;
  address: string;
  city: string | null;
  delivery_zone: string;
  note: string | null;
  status: string;
  /** cod | bkash | nagad */
  payment_method: "cod" | "bkash" | "nagad";
  /** full | booking | null */
  payment_kind: "full" | "booking" | null;
  payment_amount: number | null;
  /** due | pending | paid */
  payment_status: "due" | "pending" | "paid";
  payment_ref: string | null;
  payment_sender: string | null;
  paid_at: string | null;
  /** Confirmed payment history, oldest first. */
  payment_events: OrderPaymentEvent[];
  payment_updated_at: string | null;
  /** `offer` when a product-based free delivery offer applied. */
  free_delivery_reason: "offer" | "threshold" | null;
  /** True when at least one line is a pre-order and no stock was deducted. */
  has_preorder: boolean;
  /** Set when the owner first opens the order in the admin console. */
  admin_seen_at: string | null;
  subtotal: number;
  shipping: number;
  total: number;
  tracking_id: string | null;
  courier: string | null;
  created_at: string;
  updated_at: string;
};

export type OrderItem = {
  id: string;
  order_id: string;
  product_id: string | null;
  name: string;
  sku: string | null;
  size: string | null;
  color: string | null;
  color_id: string | null;
  unit_price: number;
  qty: number;
  /** Pre-order line: stock was not checked, deducted or moved. */
  preorder: boolean;
};

export type LedgerKind = "income" | "expense";

export type LedgerEntry = {
  id: string;
  kind: LedgerKind;
  title: string;
  amount: number;
  category: string;
  note: string | null;
  /** Set when the income entry sold inventory. */
  product_id: string | null;
  color_id: string | null;
  size: string | null;
  qty: number | null;
  product_name: string | null;
  color_name: string | null;
  /** Manual receipt that produced this income entry, when it came from one. */
  receipt_id: string | null;
  /** YYYY-MM-DD in the store timezone. */
  entry_date: string;
  created_at: string;
};

export type ManualReceiptItem = {
  description: string;
  qty: number;
  /** Line total for this item. */
  amount: number;
  product_id: string | null;
  color_id: string | null;
  color_name: string | null;
  size: string | null;
  unit_price: number;
};

export type ManualReceipt = {
  id: string;
  /** Auto-generated short receipt number, e.g. RCPT-261110-0001. */
  receipt_no: string;
  /** Admin-entered tracking number shown large on the PDF. */
  tracking_no: string;
  /** Managed courier company snapshot; null on older receipts. */
  courier: string | null;
  /** Optional — may be blank for a walk-in customer. */
  customer_name: string;
  /** Optional — may be blank. */
  phone: string;
  items: ManualReceiptItem[];
  /** Sum of the item amounts before delivery. */
  subtotal: number;
  delivery_zone: "dhaka" | "outside" | "free";
  /** Delivery charge snapshot for this receipt. */
  delivery_fee: number;
  /** Optional delivery address. */
  delivery_address: string;
  /** YYYY-MM-DD in the store timezone. */
  entry_date: string;
  /** Items subtotal + delivery fee. */
  total: number;
  created_at: string;
};

export type Review = {
  id: string;
  name: string;
  /** 1–5 stars. */
  rating: number;
  text: string;
  /** Reviewer avatar. */
  image: string | null;
  /** Up to 4 extra photos shown in the review gallery. */
  images: string[];
  /** Product the review belongs to; null for homepage testimonials. */
  product_id: string | null;
  /** Pending reviews wait for the owner to post them. */
  status: "pending" | "published";
  /** 1 = visible, 0 = hidden. */
  is_active: number;
  /** Homepage display order. */
  position: number;
  created_at: string;
};

/** Review row used in the admin console, with its product's name. */
export type AdminReview = Review & {
  product_name: string | null;
  product_slug: string | null;
};

export type ProductStockOption = {
  id: string;
  name: string;
  price: number;
  stock: number;
  colors: { id: string; name: string; stock: number }[];
  variants: {
    id: string;
    colorId: string | null;
    colorName: string | null;
    size: string | null;
    stock: number;
  }[];
};

/* ------------------------------ homepage hero ----------------------------- */

export type HeroOffer = {
  image: string;
  badge: string;
  title: string;
  href: string;
};

export type HeroSlide = {
  productId: string | null;
  image: string;
  title: string;
  href: string;
};

export type HeroContent = {
  offer: HeroOffer;
  upcoming: HeroSlide;
  carousel: HeroSlide[];
};

export type CartLine = {
  productId: string;
  name: string;
  slug: string;
  sku: string;
  price: number;
  image: string | null;
  size: string | null;
  colorId: string | null;
  color: string | null;
  qty: number;
  /** Customer chose to pre-order a sold-out product. */
  preorder?: boolean;
};

export type RevenueReset = {
  id: string;
  /** ISO timestamp when this baseline started. */
  at: string;
  by: string;
  reason: string | null;
  undone_at: string | null;
  undone_by: string | null;
};

export type CartSuggestion = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  price: number;
  image: string | null;
  stock: number;
  low_stock_threshold: number;
  /** True when the product has no size or colour choices. */
  can_quick_add: boolean;
};

/* ------------------------------- notebook ------------------------------- */

export type NotebookEntry = {
  id: string;
  /** Asia/Dhaka day key, YYYY-MM-DD. */
  day: string;
  body: string;
  created_at: string;
  updated_at: string;
};

/* ------------------------------- analytics ------------------------------ */

export type AnalyticsDailyPoint = {
  day: string;
  visitors: number;
  pageViews: number;
  orders: number;
};

export type AnalyticsSummary = {
  visitors: number;
  pageViews: number;
  productViews: number;
  orders: number;
  /** Orders per 100 visitors for the period. */
  conversion: number;
  daily: AnalyticsDailyPoint[];
  topPages: { path: string; views: number }[];
  topProducts: { slug: string; name: string | null; views: number }[];
  sources: { source: string; views: number }[];
  devices: { device: string; views: number }[];
};
