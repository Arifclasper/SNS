"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import mongoose, { type ClientSession, type Model } from "mongoose";

const { Types } = mongoose;
import {
  Category,
  Counter,
  LedgerEntry,
  ManualReceipt,
  Media,
  Order,
  Product,
  ProductColor,
  ProductVariant,
  Review,
  Setting,
  StockMove,
  categoryDTO,
  isObjectId,
  ledgerEntryDTO,
  orderDTO,
  productColorDTO,
  productDTO,
  reviewDTO,
  toObjectId,
} from "@/lib/models";
import { ready, withTransaction } from "@/lib/mongoose";
import { buildReceiptCode, storeDayKey } from "@/lib/order-code";
import { deliveryFees, shippingForZone } from "@/lib/delivery";
import { getSettings } from "@/lib/queries";
import { destroyImage, publicIdFromUrl } from "@/lib/cloudinary";
import { isAuthed, signIn, signOut } from "@/lib/auth";
import { deleteOrder, setOrderStatus, updateOrder } from "@/lib/orders";
import { applyStockDelta, readStock, type StockRef } from "@/lib/stock";
import { cleanHeroUrl, parseHeroSettings } from "@/lib/hero";
import { parseHomepageContent } from "@/lib/homepage-content";
import { httpUrl, normalizePhone, parseCourierCompanies } from "@/lib/settings";
import { isStorefrontThemeId } from "@/lib/storefront-theme";
import {
  CUSTOM_GIF_THEME_ID,
  cleanAdminGifUrl,
  isAdminThemeId,
} from "@/lib/admin-theme";
import {
  DEFAULT_WATERMARK_OPACITY,
  WATERMARK_OPACITY_KEY,
} from "@/lib/watermark";
import { normalizeVideoUrl } from "@/lib/video";
import {
  cleanColorName,
  MAX_COLORS,
  normalizeSizes,
  slugify,
} from "@/lib/utils";
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  HOMEPAGE_HEADING_MAX,
  HOMEPAGE_KICKER_MAX,
  HOMEPAGE_SUBTITLE_MAX,
} from "@/lib/config";
import { EXPENSE_CATEGORIES } from "@/lib/accounts";

export type AdminState = { error?: string; ok?: string; fields?: Record<string, string> };

async function requireAdmin() {
  if (!(await isAuthed())) redirect("/admin/login");
}

/** Reads an ObjectId string from a form field, treating bad values as absent. */
function idFrom(value: unknown): string | null {
  const raw = String(value ?? "").trim();
  return isObjectId(raw) ? raw : null;
}

/** Best-effort removal of a Cloudinary asset plus its media row. */
async function purgeImage(
  url: string | null | undefined,
  session?: ClientSession | null,
): Promise<void> {
  if (!url) return;
  await destroyImage(publicIdFromUrl(url));
  await Media.deleteMany({ secure_url: url }, session ? { session } : {});
}

async function uniqueSlug(
  model: Model<any>,
  base: string,
  excludeId?: string | null,
): Promise<string> {
  const root = slugify(base) || "item";
  let candidate = root;
  let n = 2;
  while (true) {
    const row = await model
      .findOne({
        slug: candidate,
        ...(excludeId ? { _id: { $ne: toObjectId(excludeId) } } : {}),
      })
      .lean();
    if (!row) return candidate;
    candidate = `${root}-${n++}`;
  }
}

/* ------------------------------- auth ------------------------------- */

export async function loginAction(_prev: AdminState, formData: FormData): Promise<AdminState> {
  const password = String(formData.get("password") ?? "");
  if (!password) return { error: "Enter the owner password." };

  try {
    if (!(await signIn(password))) return { error: "That password is not correct." };
  } catch (error) {
    // A missing/weak ADMIN_PASSWORD or JWT_SECRET should surface as a clear
    // server error instead of an unhandled 500 on the login form.
    console.error("Admin sign-in is unavailable", error);
    return {
      error:
        "Sign-in is temporarily unavailable. Check the ADMIN_PASSWORD and JWT_SECRET environment variables.",
    };
  }

  redirect("/admin");
}

export async function logoutAction() {
  await signOut();
  redirect("/admin/login");
}

/* ----------------------------- categories ---------------------------- */

export async function saveCategory(_prev: AdminState, formData: FormData): Promise<AdminState> {
  await requireAdmin();
  await ready();

  const id = idFrom(formData.get("id"));
  const name = String(formData.get("name") ?? "").trim();
  const parentId = idFrom(formData.get("parent_id"));

  if (name.length < 2) return { error: "Give the category a name (at least 2 characters)." };

  if (parentId) {
    const parent = categoryDTO(
      await Category.findOne({ _id: toObjectId(parentId) }).lean(),
    );
    if (!parent) return { error: "That parent category no longer exists." };
    if (parent.parent_id !== null)
      return { error: "Categories can only be two levels deep." };
    if (id && parentId === id) return { error: "A category cannot be its own parent." };
    if (id) {
      const kids = await Category.countDocuments({ parent_id: toObjectId(id) });
      if (kids > 0)
        return {
          error: "This category has subcategories, so it has to stay at the top level.",
        };
    }
  }

  const slug = await uniqueSlug(Category, name, id);
  const now = new Date().toISOString();
  const image = cleanHeroUrl(formData.get("image"));
  const existing = id
    ? categoryDTO(await Category.findOne({ _id: toObjectId(id) }).lean())
    : undefined;

  try {
    if (id) {
      await Category.updateOne(
        { _id: toObjectId(id) },
        {
          $set: {
            name,
            slug,
            parent_id: toObjectId(parentId),
            image: image || null,
          },
        },
      );
    } else {
      const last = await Category.findOne({ parent_id: toObjectId(parentId) })
        .sort({ position: -1 })
        .lean();
      const position = (Number(last?.position) || 0) + 1;
      await Category.create({
        name,
        slug,
        parent_id: toObjectId(parentId),
        position,
        is_active: 1,
        image: image || null,
        created_at: now,
      });
    }
  } catch {
    return { error: "Could not save the category. Try a different name." };
  }

  if (existing?.image && existing.image !== image) {
    await purgeImage(existing.image);
  }

  revalidatePath("/admin/categories");
  revalidatePath("/", "layout");
  redirect("/admin/categories?saved=1");
}

export type SubcategoryState = {
  error?: string;
  id?: string;
  name?: string;
  parentId?: string;
};

/** Creates a category from inside the product form, without leaving the page. */
export async function createSubcategory(
  _prev: SubcategoryState,
  formData: FormData,
): Promise<SubcategoryState> {
  await requireAdmin();
  await ready();

  const name = String(formData.get("name") ?? "").trim();
  const parentId = idFrom(formData.get("parent_id"));

  if (name.length < 2) {
    return { error: "Give the subcategory a name (at least 2 characters)." };
  }
  if (!parentId) return { error: "Choose the parent category." };

  const parent = categoryDTO(
    await Category.findOne({ _id: toObjectId(parentId) }).lean(),
  );
  if (!parent) return { error: "That parent category no longer exists." };
  if (parent.parent_id !== null) {
    return { error: "Categories can only be two levels deep." };
  }

  const slug = await uniqueSlug(Category, name);
  const last = await Category.findOne({ parent_id: toObjectId(parentId) })
    .sort({ position: -1 })
    .lean();
  const position = (Number(last?.position) || 0) + 1;

  try {
    const doc = await Category.create({
      name,
      slug,
      parent_id: toObjectId(parentId),
      position,
      is_active: 1,
      image: null,
      created_at: new Date().toISOString(),
    });

    revalidatePath("/admin/categories");
    revalidatePath("/admin/products");
    revalidatePath("/", "layout");

    return { id: String(doc._id), name, parentId: parent.id };
  } catch {
    return { error: "Could not create the subcategory. Try a different name." };
  }
}

export async function deleteCategory(formData: FormData) {
  await requireAdmin();
  await ready();
  const id = idFrom(formData.get("id"));
  if (!id) redirect("/admin/categories");

  const current = categoryDTO(
    await Category.findOne({ _id: toObjectId(id) }).lean(),
  );

  const children = await Category.countDocuments({ parent_id: toObjectId(id) });
  const products = await Product.countDocuments({ category_id: toObjectId(id) });

  if (children > 0)
    redirect(`/admin/categories?error=${encodeURIComponent("Move or delete the subcategories first.")}`);
  if (products > 0)
    redirect(
      `/admin/categories?error=${encodeURIComponent(
        `This category still has ${products} product${products === 1 ? "" : "s"}. Move them first.`,
      )}`,
    );

  await Category.deleteOne({ _id: toObjectId(id) });
  if (current?.image) await purgeImage(current.image);
  revalidatePath("/admin/categories");
  revalidatePath("/", "layout");
  redirect("/admin/categories?deleted=1");
}

export async function moveCategory(formData: FormData) {
  await requireAdmin();
  await ready();
  const id = idFrom(formData.get("id"));
  const direction = String(formData.get("direction"));
  if (!id) redirect("/admin/categories");

  const current = categoryDTO(
    await Category.findOne({ _id: toObjectId(id) }).lean(),
  );
  if (!current) redirect("/admin/categories");

  const siblings = (
    await Category.find({ parent_id: toObjectId(current.parent_id) })
      .sort({ position: 1, _id: 1 })
      .lean() as unknown[]
  ).map((doc) => categoryDTO(doc) as NonNullable<ReturnType<typeof categoryDTO>>);

  const index = siblings.findIndex((sibling) => sibling.id === id);
  const swapWith = direction === "up" ? siblings[index - 1] : siblings[index + 1];
  if (index === -1 || !swapWith) redirect("/admin/categories");

  await Category.updateOne(
    { _id: toObjectId(id) },
    { $set: { position: swapWith.position } },
  );
  await Category.updateOne(
    { _id: toObjectId(swapWith.id) },
    { $set: { position: current.position } },
  );

  revalidatePath("/admin/categories");
  revalidatePath("/", "layout");
  redirect("/admin/categories");
}

export async function toggleCategory(formData: FormData) {
  await requireAdmin();
  await ready();
  const id = idFrom(formData.get("id"));
  const next = Number(formData.get("next")) === 1 ? 1 : 0;
  if (!id) redirect("/admin/categories");
  await Category.updateOne({ _id: toObjectId(id) }, { $set: { is_active: next } });
  revalidatePath("/admin/categories");
  revalidatePath("/", "layout");
  redirect("/admin/categories");
}

/* ------------------------------- reviews ------------------------------ */

export async function saveReview(_prev: AdminState, formData: FormData): Promise<AdminState> {
  await requireAdmin();
  await ready();

  const id = idFrom(formData.get("id"));
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const text = String(formData.get("text") ?? "").trim().slice(0, 700);
  const rating = Math.min(
    5,
    Math.max(1, Math.trunc(Number(formData.get("rating") || 5))),
  );
  const image = cleanHeroUrl(formData.get("image"));
  const images = Array.from(
    new Set(
      formData
        .getAll("images")
        .map((value) => cleanHeroUrl(value))
        .filter(Boolean),
    ),
  ).slice(0, 4);

  if (name.length < 2) return { error: "Enter the customer name." };
  if (text.length < 5) return { error: "Write a short review first." };

  const existing = id
    ? reviewDTO(await Review.findOne({ _id: toObjectId(id) }).lean())
    : undefined;

  if (id && !existing) return { error: "That review no longer exists." };

  try {
    if (id) {
      await Review.updateOne(
        { _id: toObjectId(id) },
        { $set: { name, rating, text, image: image || null, images } },
      );
    } else {
      const last = await Review.findOne().sort({ position: -1 }).lean();
      const position = (Number(last?.position) || 0) + 1;
      await Review.create({
        name,
        rating,
        text,
        image: image || null,
        images,
        product_id: null,
        status: "published",
        is_active: 1,
        position,
        created_at: new Date().toISOString(),
      });
    }
  } catch {
    return { error: "Could not save the review. Please try again." };
  }

  const purgeUrls = new Set<string>();
  if (existing?.image && existing.image !== image) {
    purgeUrls.add(existing.image);
  }
  for (const url of existing?.images ?? []) {
    if (!images.includes(url) && url !== image) purgeUrls.add(url);
  }
  for (const url of purgeUrls) await purgeImage(url);

  revalidatePath("/admin/reviews");
  revalidatePath("/", "layout");
  redirect("/admin/reviews?saved=1");
}

export async function deleteReview(formData: FormData) {
  await requireAdmin();
  await ready();
  const id = idFrom(formData.get("id"));
  if (!id) redirect("/admin/reviews");

  const existing = reviewDTO(
    await Review.findOne({ _id: toObjectId(id) }).lean(),
  );

  await Review.deleteOne({ _id: toObjectId(id) });

  const purgeUrls = new Set<string>();
  if (existing?.image) purgeUrls.add(existing.image);
  for (const url of existing?.images ?? []) purgeUrls.add(url);
  for (const url of purgeUrls) await purgeImage(url);

  revalidatePath("/admin/reviews");
  revalidatePath("/", "layout");
  redirect("/admin/reviews?deleted=1");
}

export async function toggleReview(formData: FormData) {
  await requireAdmin();
  await ready();
  const id = idFrom(formData.get("id"));
  const next = Number(formData.get("next")) === 1 ? 1 : 0;
  if (!id) redirect("/admin/reviews");

  await Review.updateOne({ _id: toObjectId(id) }, { $set: { is_active: next } });
  revalidatePath("/admin/reviews");
  revalidatePath("/", "layout");
  redirect("/admin/reviews");
}

/** Publish a customer review waiting in the pending list. */
export async function approveReview(formData: FormData) {
  await requireAdmin();
  await ready();
  const id = idFrom(formData.get("id"));
  if (!id) redirect("/admin/reviews");

  await Review.updateOne(
    { _id: toObjectId(id) },
    { $set: { status: "published", is_active: 1 } },
  );

  revalidatePath("/admin/reviews");
  revalidatePath("/", "layout");
  redirect("/admin/reviews?posted=1");
}

export async function moveReview(formData: FormData) {
  await requireAdmin();
  await ready();
  const id = idFrom(formData.get("id"));
  const direction = String(formData.get("direction"));
  if (!id) redirect("/admin/reviews");

  const current = reviewDTO(
    await Review.findOne({ _id: toObjectId(id) }).lean(),
  );
  if (!current) redirect("/admin/reviews");

  const reviews = (
    (await Review.find({ product_id: null }).sort({ position: 1, created_at: 1 }).lean()) as any[]
  ).map((doc) => reviewDTO(doc)!);

  const index = reviews.findIndex((review) => review.id === id);
  const swapWith = direction === "up" ? reviews[index - 1] : reviews[index + 1];
  if (index === -1 || !swapWith) redirect("/admin/reviews");

  await Review.updateOne(
    { _id: toObjectId(id) },
    { $set: { position: swapWith.position } },
  );
  await Review.updateOne(
    { _id: toObjectId(swapWith.id) },
    { $set: { position: current.position } },
  );

  revalidatePath("/admin/reviews");
  revalidatePath("/", "layout");
  redirect("/admin/reviews");
}

/* ------------------------------ products ----------------------------- */

type ColorInput = { id: string | null; name: string; image: string | null };
type VariantInput = { color: number | null; size: string | null; stock: number };

export async function saveProduct(_prev: AdminState, formData: FormData): Promise<AdminState> {
  await requireAdmin();

  const id = idFrom(formData.get("id"));
  const name = String(formData.get("name") ?? "").trim();
  const sku = String(formData.get("sku") ?? "").trim().toUpperCase();
  const description = String(formData.get("description") ?? "").trim();
  const notice = String(formData.get("notice") ?? "").trim().slice(0, 200);
  const noticeEnabled = formData.get("notice_enabled") === "on";
  const price = Number(formData.get("price"));
  const compareRaw = String(formData.get("compare_at_price") ?? "").trim();
  const compareAt = compareRaw ? Number(compareRaw) : null;
  const categoryId = idFrom(formData.get("category_id"));
  const stock = Math.max(0, Math.trunc(Number(formData.get("stock") || 0)));
  const threshold = Math.max(
    0,
    Math.trunc(
      Number(formData.get("low_stock_threshold") || DEFAULT_LOW_STOCK_THRESHOLD),
    ),
  );
  const status = String(formData.get("status") ?? "active");
  const sizes = normalizeSizes(String(formData.get("sizes") ?? ""));
  const sizesValue = sizes.length ? JSON.stringify(sizes) : null;

  const MAX_PRODUCT_VIDEOS = 8;
  const videoInputs = formData
    .getAll("video_url")
    .map((value) => String(value ?? "").trim())
    .filter(Boolean);
  const videoUrls: string[] = [];
  let videoError = "";

  for (let index = 0; index < videoInputs.length; index++) {
    const normalized = await normalizeVideoUrl(videoInputs[index]);
    if (normalized.error) {
      videoError =
        videoInputs.length > 1
          ? `Video ${index + 1}: ${normalized.error}`
          : normalized.error;
      break;
    }
    if (normalized.url && !videoUrls.includes(normalized.url)) {
      videoUrls.push(normalized.url);
    }
  }

  if (!videoError && videoUrls.length > MAX_PRODUCT_VIDEOS) {
    videoError = `A product can have at most ${MAX_PRODUCT_VIDEOS} videos.`;
  }

  const colors: ColorInput[] = [];
  try {
    const parsed: unknown = JSON.parse(String(formData.get("colors") ?? "[]"));
    if (Array.isArray(parsed)) {
      for (const entry of parsed) {
        const raw = entry as { id?: unknown; name?: unknown; image?: unknown };
        const colorName = cleanColorName(raw?.name);
        if (!colorName) continue;
        colors.push({
          id: idFrom(raw?.id),
          name: colorName,
          image: String(raw?.image ?? "").trim().slice(0, 500) || null,
        });
      }
    }
  } catch {
    return { error: "The colour list could not be read. Please re-enter the colours." };
  }

  if (colors.length > MAX_COLORS) {
    return { error: `A product can have at most ${MAX_COLORS} colours.` };
  }

  const seenColorNames = new Set<string>();
  for (const color of colors) {
    const key = color.name.toLowerCase();
    if (seenColorNames.has(key)) {
      return {
        error: "Colour names must be unique.",
        fields: { colors: `“${color.name}” is listed more than once.` },
      };
    }
    seenColorNames.add(key);
  }

  const hasMatrix = colors.length > 0 || sizes.length > 0;
  const variants: VariantInput[] = [];

  try {
    const parsed: unknown = JSON.parse(String(formData.get("variants") ?? "[]"));
    if (!Array.isArray(parsed)) {
      return { error: "The stock table could not be read. Please re-enter the stock." };
    }

    const seenVariants = new Set<string>();
    for (const entry of parsed) {
      const raw = entry as { color?: unknown; size?: unknown; stock?: unknown };
      const amount = Number(raw?.stock);

      if (!Number.isInteger(amount) || amount < 0) {
        return { error: "Each stock quantity must be a whole number of zero or more." };
      }

      let variantSize: string | null = null;
      if (raw?.size != null && String(raw.size).trim()) {
        const candidate = String(raw.size).replace(/\s+/g, " ").trim().slice(0, 40);
        if (!sizes.includes(candidate)) {
          return { error: `“${candidate}” is not one of this product's sizes.` };
        }
        variantSize = candidate;
      }

      let variantColor: number | null = null;
      if (raw?.color != null) {
        const index = Number(raw.color);
        if (!Number.isInteger(index) || index < 0 || index >= colors.length) {
          return { error: "The stock table refers to a colour that is not on the form." };
        }
        variantColor = index;
      } else if (colors.length > 0) {
        return { error: "Choose a colour for every stock entry." };
      }

      const key = `${variantColor ?? "none"}|${variantSize ?? ""}`;
      if (seenVariants.has(key)) {
        return { error: "The same colour and size is listed twice in the stock table." };
      }
      seenVariants.add(key);
      variants.push({ color: variantColor, size: variantSize, stock: amount });
    }
  } catch {
    return { error: "The stock table could not be read. Please re-enter the stock." };
  }

  if (!hasMatrix && variants.length > 0) {
    return { error: "Stock entries need colours or sizes." };
  }

  const variantStockTotal = variants.reduce((sum, variant) => sum + variant.stock, 0);
  const effectiveStock = hasMatrix ? variantStockTotal : stock;

  // When colours are used, the first colour photo can act as the storefront
  // cover if the owner did not pick a separate main picture.
  const coverImage =
    String(formData.get("image") ?? "").trim() || colors.find((color) => color.image)?.image || null;

  const fields: Record<string, string> = {};
  if (name.length < 2) fields.name = "Enter a product name.";
  if (sku.length < 2) fields.sku = "Enter a SKU, e.g. SNS-W-101.";
  if (!Number.isFinite(price) || price <= 0) fields.price = "Price must be greater than zero.";
  if (compareRaw && !Number.isFinite(compareAt)) fields.compare_at_price = "Enter a valid number.";
  if (!categoryId) fields.category_id = "Choose a category.";
  if (videoError) fields.video_url = videoError;

  if (Object.keys(fields).length) return { error: "Check the highlighted fields.", fields };

  await ready();

  const category = categoryDTO(
    await Category.findOne({ _id: toObjectId(categoryId) }).lean(),
  );
  if (!category) return { error: "That category no longer exists." };

  const skuTaken = await Product.findOne({
    sku,
    ...(id ? { _id: { $ne: toObjectId(id) } } : {}),
  }).lean();
  if (skuTaken) {
    return {
      fields: { sku: "That SKU is already used by another product." },
      error: "SKU must be unique.",
    };
  }

  const slug = await uniqueSlug(Product, name, id);

  // Cloudinary deletions cannot be rolled back with the Mongo transaction, so
  // collect the old URLs and remove them only after the transaction commits.
  const purgeUrls: string[] = [];

  try {
    await withTransaction(async (session) => {
      const now = new Date().toISOString();
      const productOid = id ? new Types.ObjectId(id) : new Types.ObjectId();

      const existingProduct = id
        ? productDTO(await Product.findOne({ _id: productOid }).session(session).lean())
        : undefined;

      if (
        existingProduct?.image &&
        existingProduct.image !== coverImage
      ) {
        purgeUrls.push(existingProduct.image);
      }

      // A product without colours and sizes keeps the legacy single quantity.
      // Any variant rows left from an earlier matrix are removed so the
      // legacy product stock is the only source of truth again.
      if (!hasMatrix) {
        await ProductVariant.deleteMany({ product_id: productOid }, { session });
      }

      if (id) {
        await Product.updateOne(
          { _id: productOid },
          {
            $set: {
              name,
              slug,
              sku,
              description,
              notice,
              notice_enabled: noticeEnabled,
              price,
              compare_at_price: compareAt,
              category_id: toObjectId(categoryId),
              image: coverImage,
              video_url: videoUrls[0] ?? null,
              video_urls: videoUrls,
              sizes: sizesValue,
              stock: effectiveStock,
              low_stock_threshold: threshold,
              status,
              updated_at: now,
            },
          },
          { session },
        );
        if (!hasMatrix && existingProduct && existingProduct.stock !== effectiveStock) {
          await StockMove.create(
            [
              {
                product_id: productOid,
                delta: effectiveStock - existingProduct.stock,
                reason: "correction",
                note: "Edited on product form",
                color: null,
                size: null,
                order_id: null,
                created_at: now,
              },
            ],
            { session },
          );
        }
      } else {
        await Product.create(
          [
            {
              _id: productOid,
              name,
              slug,
              sku,
              description,
              notice,
              notice_enabled: noticeEnabled,
              price,
              compare_at_price: compareAt,
              category_id: toObjectId(categoryId),
              image: coverImage,
              video_url: videoUrls[0] ?? null,
              video_urls: videoUrls,
              sizes: sizesValue,
              stock: effectiveStock,
              low_stock_threshold: threshold,
              status,
              created_at: now,
              updated_at: now,
            },
          ],
          { session },
        );
        if (!hasMatrix && effectiveStock > 0) {
          await StockMove.create(
            [
              {
                product_id: productOid,
                delta: effectiveStock,
                reason: "received",
                note: "Initial stock",
                color: null,
                size: null,
                order_id: null,
                created_at: now,
              },
            ],
            { session },
          );
        }
      }

      // Reconcile the colour rows: remove missing ones first so renaming a
      // colour to the name of a removed one cannot hit the unique index.
      const existingColors = (
        await ProductColor.find({ product_id: productOid })
          .session(session)
          .lean() as unknown[]
      ).map(
        (doc) => productColorDTO(doc) as NonNullable<ReturnType<typeof productColorDTO>>,
      );

      const submittedIds = new Set(
        colors
          .map((color) => color.id)
          .filter((colorId): colorId is string => Boolean(colorId)),
      );

      for (const existing of existingColors) {
        if (!submittedIds.has(existing.id)) {
          if (existing.image) purgeUrls.push(existing.image);
          await ProductColor.deleteOne(
            { _id: toObjectId(existing.id), product_id: productOid },
            { session },
          );
        }
      }

      const existingById = new Map(existingColors.map((color) => [color.id, color]));
      const colorIds: string[] = [];

      for (let index = 0; index < colors.length; index++) {
        const color = colors[index];
        const match = color.id ? existingById.get(color.id) : undefined;

        if (match) {
          if (match.image && match.image !== color.image) {
            purgeUrls.push(match.image);
          }
          await ProductColor.updateOne(
            { _id: toObjectId(match.id), product_id: productOid },
            {
              $set: {
                name: color.name,
                image: color.image,
                position: index,
              },
            },
            { session },
          );
          colorIds.push(match.id);
        } else {
          const colorOid = new Types.ObjectId();
          await ProductColor.create(
            [
              {
                _id: colorOid,
                product_id: productOid,
                name: color.name,
                image: color.image,
                stock: 0,
                position: index,
                created_at: now,
              },
            ],
            { session },
          );
          colorIds.push(String(colorOid));
        }
      }

      if (hasMatrix) {
        // Reconcile the colour × size rows against what the form submitted.
        const existingVariants = (
          (await ProductVariant.find({ product_id: productOid })
            .session(session)
            .lean()) as any[]
        ).map((doc) => ({
          id: String(doc._id),
          color_id: doc.color_id ? String(doc.color_id) : null,
          color_name: doc.color_name ?? null,
          size: doc.size ?? null,
          stock: Number(doc.stock) || 0,
        }));

        const variantKey = (colorId: string | null, size: string | null) =>
          `${colorId ?? "none"}|${size ?? ""}`;
        const existingByKey = new Map(
          existingVariants.map((variant) => [
            variantKey(variant.color_id, variant.size),
            variant,
          ]),
        );
        const submittedKeys = new Set<string>();

        for (const variant of variants) {
          const colorId = variant.color == null ? null : colorIds[variant.color];
          const colorName = variant.color == null ? null : colors[variant.color].name;
          const position =
            variant.size != null ? Math.max(0, sizes.indexOf(variant.size)) : (variant.color ?? 0);
          const key = variantKey(colorId, variant.size);
          submittedKeys.add(key);

          const existing = existingByKey.get(key);

          if (existing) {
            await ProductVariant.updateOne(
              { _id: toObjectId(existing.id), product_id: productOid },
              {
                $set: {
                  stock: variant.stock,
                  color_name: colorName,
                  position,
                },
              },
              { session },
            );
            if (existing.stock !== variant.stock) {
              await StockMove.create(
                [
                  {
                    product_id: productOid,
                    delta: variant.stock - existing.stock,
                    reason: "correction",
                    note: "Edited on product form",
                    color: colorName ?? existing.color_name ?? null,
                    size: variant.size,
                    order_id: null,
                    created_at: now,
                  },
                ],
                { session },
              );
            }
          } else {
            await ProductVariant.create(
              [
                {
                  product_id: productOid,
                  color_id: toObjectId(colorId),
                  color_name: colorName,
                  size: variant.size,
                  stock: variant.stock,
                  position,
                  created_at: now,
                },
              ],
              { session },
            );
            if (variant.stock > 0) {
              await StockMove.create(
                [
                  {
                    product_id: productOid,
                    delta: variant.stock,
                    reason: "received",
                    note: id ? "Added on product form" : "Initial stock",
                    color: colorName,
                    size: variant.size,
                    order_id: null,
                    created_at: now,
                  },
                ],
                { session },
              );
            }
          }
        }

        for (const existing of existingVariants) {
          if (submittedKeys.has(variantKey(existing.color_id, existing.size))) continue;
          await ProductVariant.deleteOne(
            { _id: toObjectId(existing.id), product_id: productOid },
            { session },
          );
          if (existing.stock > 0) {
            await StockMove.create(
              [
                {
                  product_id: productOid,
                  delta: -existing.stock,
                  reason: "correction",
                  note: "Removed on product form",
                  color: existing.color_name,
                  size: existing.size,
                  order_id: null,
                  created_at: now,
                },
              ],
              { session },
            );
          }
        }

        // Maintain the denormalised totals the rest of the app reads.
        const colorTotals = new Map<string, number>();
        for (const variant of variants) {
          if (variant.color == null) continue;
          const colorId = colorIds[variant.color];
          colorTotals.set(colorId, (colorTotals.get(colorId) ?? 0) + variant.stock);
        }

        for (let index = 0; index < colors.length; index++) {
          const colorOid = toObjectId(colorIds[index]);
          if (!colorOid) continue;
          await ProductColor.updateOne(
            { _id: colorOid, product_id: productOid },
            { $set: { stock: colorTotals.get(colorIds[index]) ?? 0 } },
            { session },
          );
        }

        await Product.updateOne(
          { _id: productOid },
          { $set: { stock: variantStockTotal, updated_at: now } },
          { session },
        );
      }
    });
  } catch {
    return { error: "Could not save the product. Please try again." };
  }

  for (const url of purgeUrls) await purgeImage(url);

  revalidatePath("/admin/products");
  revalidatePath("/", "layout");
  redirect("/admin/products?saved=1");
}

export async function deleteProduct(formData: FormData) {
  await requireAdmin();
  const id = idFrom(formData.get("id"));
  if (!id) redirect("/admin/products");
  const productOid = toObjectId(id);
  if (!productOid) redirect("/admin/products");

  const purgeUrls: string[] = [];

  await withTransaction(async (session) => {
    const product = productDTO(
      await Product.findOne({ _id: productOid }).session(session).lean(),
    );
    const colors = (
      await ProductColor.find({ product_id: productOid })
        .session(session)
        .lean() as unknown[]
    ).map(
      (doc) => productColorDTO(doc) as NonNullable<ReturnType<typeof productColorDTO>>,
    );

    await ProductColor.deleteMany({ product_id: productOid }, { session });
    await ProductVariant.deleteMany({ product_id: productOid }, { session });
    await StockMove.deleteMany({ product_id: productOid }, { session });
    await Product.deleteOne({ _id: productOid }, { session });

    if (product?.image) purgeUrls.push(product.image);
    for (const color of colors) {
      if (color.image) purgeUrls.push(color.image);
    }
  });

  for (const url of purgeUrls) await purgeImage(url);

  revalidatePath("/admin/products");
  revalidatePath("/", "layout");
  redirect("/admin/products?deleted=1");
}

/* ------------------------------- stock ------------------------------- */

export async function adjustStock(formData: FormData) {
  await requireAdmin();
  await ready();

  const productId = idFrom(formData.get("product_id"));
  const delta = Math.trunc(Number(formData.get("delta") || 0));
  const reason = String(formData.get("reason") ?? "correction");
  const note = String(formData.get("note") ?? "").trim() || null;
  const colorId = idFrom(formData.get("color_id"));
  const rawSize = String(formData.get("size") ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
  const size = rawSize || null;

  if (!productId || !Number.isFinite(delta) || delta === 0) {
    redirect(`/admin/stock?error=${encodeURIComponent("Enter a non-zero quantity change.")}`);
  }

  const productOid = toObjectId(productId);
  if (!productOid) redirect("/admin/stock");

  const product = productDTO(
    await Product.findOne({ _id: productOid }).lean(),
  );
  if (!product) redirect("/admin/stock");

  const colors = (
    await ProductColor.find({ product_id: productOid })
      .sort({ position: 1, _id: 1 })
      .lean() as unknown[]
  ).map(
    (doc) => productColorDTO(doc) as NonNullable<ReturnType<typeof productColorDTO>>,
  );

  const color = colorId ? colors.find((entry) => entry.id === colorId) : undefined;
  if (colorId && !color) {
    redirect(
      `/admin/stock?error=${encodeURIComponent("Choose a size and colour that exists.")}`,
    );
  }

  const ref = { productId: product.id, colorId, size };
  const resolved = await readStock(ref);

  if (resolved.mode === "variant") {
    if (resolved.missing) {
      redirect(
        `/admin/stock?error=${encodeURIComponent("Choose a size and colour that exists.")}`,
      );
    }
  } else if (colors.length > 0 && !colorId) {
    redirect(`/admin/stock?error=${encodeURIComponent("Choose a colour to adjust.")}`);
  }

  if (resolved.before + delta < 0) {
    const where = [
      color ? ` of ${color.name}` : "",
      size ? ` in size ${size}` : "",
    ].join("");
    redirect(
      `/admin/stock?error=${encodeURIComponent(
        `Cannot remove ${Math.abs(delta)} — only ${resolved.before}${where} on hand.`,
      )}`,
    );
  }

  const now = new Date().toISOString();

  try {
    await withTransaction(async (session) => {
      const applied = await applyStockDelta(ref, delta, session);

      await StockMove.create(
        [
          {
            product_id: productOid,
            delta,
            reason,
            note,
            color: color?.name ?? applied.colorName ?? null,
            size: applied.size ?? size,
            order_id: null,
            created_at: now,
          },
        ],
        { session },
      );
    });
  } catch {
    redirect(
      `/admin/stock?error=${encodeURIComponent("That stock changed. Please try again.")}`,
    );
  }

  revalidatePath("/admin/stock");
  revalidatePath("/admin");
  revalidatePath("/", "layout");
  const label = [product.name, color?.name, size].filter(Boolean).join(" · ");
  redirect(`/admin/stock?adjusted=${encodeURIComponent(label)}`);
}

/* ------------------------------- orders ------------------------------ */

export async function updateOrderStatus(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");

  const result = await setOrderStatus(id, status);
  if (!result.ok) {
    redirect(`/admin/orders/${id}?error=${encodeURIComponent(result.error)}`);
  }

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/admin");
  revalidatePath("/admin/stock");
  redirect(`/admin/orders/${id}?updated=1`);
}

export async function saveOrderTracking(formData: FormData) {
  await requireAdmin();
  await ready();

  const id = idFrom(formData.get("id"));
  const tracking = String(formData.get("tracking_id") ?? "").trim().slice(0, 64) || null;
  const courier = String(formData.get("courier") ?? "").trim().slice(0, 40) || null;
  const intent = String(formData.get("intent") ?? "save");

  if (!id) redirect("/admin/orders");

  const orderOid = toObjectId(id);
  if (!orderOid) redirect("/admin/orders");

  const order = orderDTO(
    await Order.findOne({ _id: orderOid }).lean(),
  );
  if (!order) redirect("/admin/orders");

  await Order.updateOne(
    { _id: orderOid },
    {
      $set: {
        tracking_id: tracking,
        courier,
        updated_at: new Date().toISOString(),
      },
    },
  );

  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/admin/orders");
  revalidatePath("/", "layout");

  if (intent === "print") {
    // The detail page starts the download once it re-renders, which is more
    // reliable than redirecting straight at a file response.
    redirect(`/admin/orders/${id}?saved=1&print=1`);
  }

  redirect(`/admin/orders/${id}?saved=1`);
}

/** Owner-only payment verification. Customers can never mark an order paid. */
export async function setOrderPaymentStatus(formData: FormData) {
  await requireAdmin();
  await ready();

  const id = idFrom(formData.get("id"));
  const status = String(formData.get("payment_status") ?? "");
  if (!id || (status !== "paid" && status !== "due")) redirect("/admin/orders");

  const orderOid = toObjectId(id);
  if (!orderOid) redirect("/admin/orders");

  const now = new Date().toISOString();
  await Order.updateOne(
    { _id: orderOid },
    {
      $set: {
        payment_status: status,
        paid_at: status === "paid" ? now : null,
        updated_at: now,
      },
    },
  );

  const order = orderDTO(
    await Order.findOne({ _id: orderOid }).select("public_token").lean(),
  );

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/", "layout");
  if (order?.public_token) revalidatePath(`/order/${order.public_token}`);

  redirect(`/admin/orders/${id}?payment=1`);
}

/** Only pages inside the orders section (or the dashboard) may be returned to. */
function ordersReturnTo(formData: FormData): string {
  const raw = String(formData.get("return_to") ?? "/admin/orders");
  const allowed =
    raw === "/admin" || raw === "/admin/orders" || raw.startsWith("/admin/orders/");
  return allowed ? raw : "/admin/orders";
}

export async function deleteOrderAction(formData: FormData): Promise<void> {
  await requireAdmin();
  await ready();

  const id = String(formData.get("id") ?? "").trim();
  const target = ordersReturnTo(formData);
  const sep = target.includes("?") ? "&" : "?";

  const result = await deleteOrder(id);
  if (!result.ok) {
    redirect(`${target}${sep}error=${encodeURIComponent(result.error)}`);
  }

  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  revalidatePath("/admin/stock");
  revalidatePath("/admin/accounts");
  revalidatePath("/", "layout");

  redirect(`${target}${sep}deleted=1`);
}

export async function updateOrderAction(formData: FormData): Promise<void> {
  await requireAdmin();
  await ready();

  const orderId = String(formData.get("order_id") ?? "").trim();
  if (!isObjectId(orderId)) redirect("/admin/orders");

  const rawReturn = String(formData.get("return_to") ?? "").trim();
  const fallbackTarget = `/admin/orders/${orderId}`;
  const target =
    rawReturn === "/admin" ||
    rawReturn === "/admin/orders" ||
    rawReturn.startsWith("/admin/orders/")
      ? rawReturn
      : fallbackTarget;
  const editTarget = `/admin/orders/${orderId}/edit`;

  const redirectToEdit = (message: string): never =>
    redirect(`${editTarget}?error=${encodeURIComponent(message)}`);

  const productIds = formData
    .getAll("item_product_id")
    .map((value) => String(value ?? "").trim());
  const sizeValues = formData.getAll("item_size").map((value) =>
    String(value ?? "")
      .replace(/\s+/g, " ")
      .trim(),
  );
  const colorIds = formData
    .getAll("item_color_id")
    .map((value) => String(value ?? "").trim());
  const qtys = formData.getAll("item_qty").map((value) => Number(value));

  if (
    productIds.length !== sizeValues.length ||
    productIds.length !== colorIds.length ||
    productIds.length !== qtys.length
  ) {
    redirectToEdit("Could not read the item rows. Please reload and try again.");
  }

  // Do not silently drop a row: a removed product posts an empty id, and the
  // order must be fixed before it can be saved.
  const items = productIds.map((productId, index) => {
    if (!isObjectId(productId)) {
      redirectToEdit(
        "One of the items is no longer in the catalogue. Replace or remove it before saving.",
      );
    }

    return {
      productId,
      size: sizeValues[index] || null,
      colorId: colorIds[index] || null,
      qty: qtys[index] ?? 0,
    };
  });

  const result = await updateOrder(orderId, {
    customer_name: String(formData.get("customer_name") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    address: String(formData.get("address") ?? ""),
    city: String(formData.get("city") ?? ""),
    delivery_zone:
      String(formData.get("delivery_zone") ?? "") === "outside" ? "outside" : "dhaka",
    note: String(formData.get("note") ?? ""),
    items,
  });

  if (!result.ok) redirectToEdit(result.error);

  // lib/orders.ts owns the order edit itself, so stamp the edit time here.
  await Order.updateOne(
    { _id: new Types.ObjectId(orderId) },
    { $set: { updated_at: new Date().toISOString() } },
  );

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin");
  revalidatePath("/admin/stock");
  revalidatePath("/admin/accounts");
  revalidatePath("/", "layout");

  const sep = target.includes("?") ? "&" : "?";
  redirect(`${target}${sep}updated=1`);
}

/* ------------------------------ settings ----------------------------- */

export async function saveSettings(_prev: AdminState, formData: FormData): Promise<AdminState> {
  await requireAdmin();
  await ready();
  const shipping = Number(formData.get("shipping_fee"));
  const shippingOutside = Number(formData.get("shipping_fee_outside"));
  const threshold = Number(formData.get("free_shipping_threshold"));
  const freeEnabled = formData.get("free_shipping_enabled") === "on" ? "1" : "0";

  if (!Number.isFinite(shipping) || shipping < 0)
    return { error: "Inside Dhaka delivery fee must be zero or more." };
  if (!Number.isFinite(shippingOutside) || shippingOutside < 0)
    return { error: "Outside Dhaka delivery fee must be zero or more." };
  if (!Number.isFinite(threshold) || threshold < 0)
    return { error: "Free-delivery threshold must be zero or more." };

  await Setting.updateOne(
    { _id: "shipping_fee" },
    { $set: { value: String(shipping) } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "shipping_fee_outside" },
    { $set: { value: String(shippingOutside) } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "free_shipping_threshold" },
    { $set: { value: String(threshold) } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "free_shipping_enabled" },
    { $set: { value: freeEnabled } },
    { upsert: true },
  );

  revalidatePath("/", "layout");
  redirect("/admin/settings?saved=1");
}

export async function saveCompanySettings(formData: FormData) {
  await requireAdmin();
  await ready();

  const storeName = String(formData.get("store_name") ?? "").trim();

  if (!storeName) {
    redirect(`/admin/settings?error=${encodeURIComponent("Enter the company name.")}`);
  }
  if (storeName.length > 80) {
    redirect(
      `/admin/settings?error=${encodeURIComponent(
        "Company name must be 80 characters or fewer.",
      )}`,
    );
  }

  await Setting.updateOne(
    { _id: "store_name" },
    { $set: { value: storeName } },
    { upsert: true },
  );

  revalidatePath("/admin/settings");
  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/products");
  revalidatePath("/", "layout");

  redirect("/admin/settings?saved=1");
}

/* -------------------------- contact & social ------------------------- */

export async function saveContactSettings(
  _prev: AdminState,
  formData: FormData,
): Promise<AdminState> {
  await requireAdmin();
  await ready();

  const rawPhone = String(formData.get("store_phone") ?? "").trim();
  const rawAddress = String(formData.get("store_address") ?? "").trim();
  const rawBkash = String(formData.get("bkash_number") ?? "").trim();
  const rawNagad = String(formData.get("nagad_number") ?? "").trim();
  const rawWhatsapp = String(formData.get("whatsapp_number") ?? "").trim();
  const rawAmount = String(formData.get("booking_amount") ?? "").trim();
  const rawFacebook = String(formData.get("facebook_url") ?? "").trim();
  const rawInstagram = String(formData.get("instagram_url") ?? "").trim();
  const rawYoutube = String(formData.get("youtube_url") ?? "").trim();
  const rawWarningHeading = String(formData.get("booking_warning_heading") ?? "").trim();
  const rawWarningText = String(formData.get("booking_warning_text") ?? "").trim();
  const rawWarningNote = String(formData.get("booking_warning_note") ?? "").trim();
  const rawWarningCartFootnote = String(
    formData.get("booking_warning_cart_footnote") ?? "",
  ).trim();
  const rawPaymentNotice = String(formData.get("payment_notice_text") ?? "").trim();
  const rawCheckoutHint = String(formData.get("checkout_payment_hint") ?? "").trim();
  const onlinePaymentsEnabled = formData.get("online_payments_enabled") === "on";

  const phone = normalizePhone(rawPhone);
  if (!phone || phone.length < 10 || phone.length > 15)
    return { error: "Enter a valid company phone number." };

  const bkash = normalizePhone(rawBkash);
  if (rawBkash && (!bkash || bkash.length < 10 || bkash.length > 15))
    return { error: "Enter a valid bKash number, or leave it empty to use the company phone." };

  const nagad = normalizePhone(rawNagad);
  if (rawNagad && (!nagad || nagad.length < 10 || nagad.length > 15))
    return { error: "Enter a valid Nagad number, or leave it empty to hide Nagad." };

  const whatsapp = normalizePhone(rawWhatsapp);
  if (rawWhatsapp && (!whatsapp || whatsapp.length < 10 || whatsapp.length > 15))
    return { error: "Enter a valid WhatsApp number, or leave it empty to use the company phone." };

  const amount = Number(rawAmount);
  if (rawAmount && (!Number.isFinite(amount) || amount < 1))
    return { error: "Booking money must be at least 1 taka, or left empty for the default." };

  const facebook = httpUrl(rawFacebook);
  if (rawFacebook && !facebook)
    return { error: "Facebook link must be a full https:// address." };

  const instagram = httpUrl(rawInstagram);
  if (rawInstagram && !instagram)
    return { error: "Instagram link must be a full https:// address." };

  const youtube = httpUrl(rawYoutube);
  if (rawYoutube && !youtube)
    return { error: "YouTube link must be a full https:// address." };

  if (rawAddress.length > 240)
    return { error: "Address must be 240 characters or fewer." };
  if (rawWarningHeading.length > 40)
    return { error: "The booking warning heading must be 40 characters or fewer." };
  if (rawWarningText.length > 300)
    return { error: "The booking warning main text must be 300 characters or fewer." };
  if (rawWarningNote.length > 200)
    return { error: "The booking warning note must be 200 characters or fewer." };
  if (rawWarningCartFootnote.length > 120)
    return { error: "The cart footnote must be 120 characters or fewer." };
  if (rawPaymentNotice.length > 400)
    return { error: "The payment notice must be 400 characters or fewer." };
  if (rawCheckoutHint.length > 240)
    return { error: "The checkout intro line must be 240 characters or fewer." };

  await Setting.updateOne(
    { _id: "store_phone" },
    { $set: { value: `+${phone}` } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "store_address" },
    { $set: { value: rawAddress } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "bkash_number" },
    { $set: { value: bkash ? `+${bkash}` : "" } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "nagad_number" },
    { $set: { value: nagad ? `+${nagad}` : "" } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "online_payment_enabled" },
    { $set: { value: onlinePaymentsEnabled ? "1" : "0" } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "whatsapp_number" },
    { $set: { value: whatsapp ? `+${whatsapp}` : "" } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "booking_amount" },
    { $set: { value: rawAmount ? String(Math.trunc(amount)) : "" } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "facebook_url" },
    { $set: { value: facebook } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "instagram_url" },
    { $set: { value: instagram } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "youtube_url" },
    { $set: { value: youtube } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "booking_warning_heading" },
    { $set: { value: rawWarningHeading } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "booking_warning_text" },
    { $set: { value: rawWarningText } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "booking_warning_note" },
    { $set: { value: rawWarningNote } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "booking_warning_cart_footnote" },
    { $set: { value: rawWarningCartFootnote } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "payment_notice_text" },
    { $set: { value: rawPaymentNotice } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "checkout_payment_hint" },
    { $set: { value: rawCheckoutHint } },
    { upsert: true },
  );

  revalidatePath("/admin/settings");
  revalidatePath("/");
  revalidatePath("/cart");
  revalidatePath("/checkout");
  revalidatePath("/order/[token]", "page");
  revalidatePath("/", "layout");
  redirect("/admin/settings?saved=1");
}

/* ------------------------------- footer -------------------------------- */

export async function saveFooterSettings(
  _prev: AdminState,
  formData: FormData,
): Promise<AdminState> {
  await requireAdmin();
  await ready();

  const helpLines = [1, 2, 3, 4].map((index) =>
    String(formData.get(`footer_help_${index}`) ?? "").trim(),
  );
  const heading = String(formData.get("footer_ordering_heading") ?? "").trim();
  const text = String(formData.get("footer_ordering_text") ?? "").trim();
  const cta = String(formData.get("footer_ordering_cta") ?? "").trim();

  if (helpLines.some((line) => line.length > 80))
    return { error: "Each help line must be 80 characters or fewer." };
  if (heading.length > 40)
    return { error: "The Ordering heading must be 40 characters or fewer." };
  if (text.length > 400)
    return { error: "The Ordering text must be 400 characters or fewer." };
  if (cta.length > 40)
    return { error: "The button label must be 40 characters or fewer." };

  const entries: [string, string][] = [
    ...helpLines.map(
      (line, index) => [`footer_help_${index + 1}`, line] as [string, string],
    ),
    ["footer_ordering_heading", heading],
    ["footer_ordering_text", text],
    ["footer_ordering_cta", cta],
  ];

  for (const [key, value] of entries) {
    await Setting.updateOne({ _id: key }, { $set: { value } }, { upsert: true });
  }

  revalidatePath("/admin/settings");
  revalidatePath("/", "layout");
  redirect("/admin/settings?saved=1");
}

/* --------------------------- storefront theme -------------------------- */

export async function saveStorefrontTheme(
  _prev: AdminState,
  formData: FormData,
): Promise<AdminState> {
  await requireAdmin();
  await ready();

  const theme = String(formData.get("theme") ?? "").trim();
  if (!isStorefrontThemeId(theme)) {
    return { error: "Choose a theme first." };
  }

  await Setting.updateOne(
    { _id: "storefront_theme" },
    { $set: { value: theme } },
    { upsert: true },
  );

  revalidatePath("/", "layout");
  revalidatePath("/admin/appearance");
  redirect("/admin/appearance?saved=1");
}

/* --------------------------- cart suggestions -------------------------- */

export async function saveCartSuggestionCount(
  _prev: AdminState,
  formData: FormData,
): Promise<AdminState> {
  await requireAdmin();
  await ready();

  const value = Number(formData.get("cart_suggestions_count"));
  if (!Number.isFinite(value) || value < 1 || value > 4) {
    return { error: "Choose between 1 and 4 products to show." };
  }

  await Setting.updateOne(
    { _id: "cart_suggestions_count" },
    { $set: { value: String(Math.trunc(value)) } },
    { upsert: true },
  );

  revalidatePath("/cart");
  revalidatePath("/", "layout");
  redirect("/admin/settings?saved=1");
}

/* ---------------------------- admin theme ------------------------------ */

export async function saveAdminTheme(
  _prev: AdminState,
  formData: FormData,
): Promise<AdminState> {
  await requireAdmin();
  await ready();

  const rawTheme = String(formData.get("admin_theme") ?? "").trim();
  const themeId =
    rawTheme === CUSTOM_GIF_THEME_ID
      ? CUSTOM_GIF_THEME_ID
      : isAdminThemeId(rawTheme)
        ? rawTheme
        : "";

  if (!themeId) return { error: "Choose an admin theme." };

  const gifUrl = cleanAdminGifUrl(formData.get("admin_theme_gif"));
  const rawOverlay = Number(formData.get("admin_theme_gif_overlay") || 70);
  const overlay = Number.isFinite(rawOverlay)
    ? Math.min(90, Math.max(0, Math.trunc(rawOverlay)))
    : 70;
  const mode = formData.get("admin_theme_gif_mode") === "dark" ? "dark" : "light";

  if (themeId === CUSTOM_GIF_THEME_ID && !gifUrl) {
    return { error: "Upload or paste a GIF for the custom theme." };
  }

  const entries: [string, string][] = [
    ["admin_theme", themeId],
    ["admin_theme_gif", gifUrl],
    ["admin_theme_gif_overlay", String(overlay)],
    ["admin_theme_gif_mode", mode],
  ];

  for (const [key, value] of entries) {
    await Setting.updateOne({ _id: key }, { $set: { value } }, { upsert: true });
  }

  revalidatePath("/admin", "layout");
  revalidatePath("/admin/appearance");
  redirect("/admin/appearance?adminSaved=1");
}

/* ----------------------------- admin profile --------------------------- */
export async function saveAdminProfile(
  _prev: AdminState,
  formData: FormData,
): Promise<AdminState> {
  await requireAdmin();
  await ready();

  const name = String(formData.get("admin_name") ?? "").trim().slice(0, 80);
  const avatar = cleanHeroUrl(formData.get("admin_avatar"));

  if (name.length < 2) return { error: "Enter the admin name." };

  await Setting.updateOne(
    { _id: "admin_name" },
    { $set: { value: name } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "admin_avatar" },
    { $set: { value: avatar } },
    { upsert: true },
  );

  revalidatePath("/admin", "layout");
  revalidatePath("/admin/settings");
  redirect("/admin/settings?saved=1");
}

export async function saveHomepageSettings(formData: FormData) {
  await requireAdmin();
  await ready();

  const hero = parseHeroSettings({
    hero_offer: String(formData.get("hero_offer") ?? ""),
    hero_upcoming: String(formData.get("hero_upcoming") ?? ""),
    hero_carousel: String(formData.get("hero_carousel") ?? ""),
  });
  const logo = cleanHeroUrl(formData.get("store_logo"));
  const watermark = cleanHeroUrl(formData.get("homepage_watermark"));

  const opacityField = String(formData.get(WATERMARK_OPACITY_KEY) ?? "").trim();
  const parsedOpacity = Number(opacityField);
  const homepageWatermarkOpacity =
    opacityField && Number.isFinite(parsedOpacity)
      ? Math.min(100, Math.max(0, Math.round(parsedOpacity)))
      : DEFAULT_WATERMARK_OPACITY;

  // Welcome copy: collapse single-line fields to one space, keep the heading's
  // internal line breaks, and persist empty strings so the owner can hide a
  // line (the read-side helper only falls back when the key is missing).
  const kicker = String(formData.get("homepage_kicker") ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, HOMEPAGE_KICKER_MAX);
  const subtitle = String(formData.get("homepage_subtitle") ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, HOMEPAGE_SUBTITLE_MAX);
  const headingLines = String(formData.get("homepage_heading") ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim());
  while (headingLines.length > 0 && !headingLines[0]) headingLines.shift();
  while (headingLines.length > 0 && !headingLines[headingLines.length - 1]) {
    headingLines.pop();
  }
  const heading = headingLines.join("\n").slice(0, HOMEPAGE_HEADING_MAX);
  const welcomeAudioEnabledField = formData.get("welcome_audio_enabled");
  const welcomeAudioEnabled =
    welcomeAudioEnabledField === null
      ? undefined
      : welcomeAudioEnabledField === "on"
        ? "1"
        : "0";
  const welcomeAudioText = String(formData.get("welcome_audio_text") ?? "")
    .trim()
    .slice(0, 300);

  // Sanitise every owner-editable landing-page value through the shared reader
  // so the storefront and the admin form always see the same clean shape.
  // Missing fields fall back to defaults; explicit empty JSON (for example
  // `[]` or an empty label) is preserved so the owner can hide things.
  const field = (name: string): string | undefined => {
    const value = formData.get(name);
    return value === null ? undefined : String(value);
  };
  const content = parseHomepageContent({
    homepage_kicker: kicker,
    homepage_heading: heading,
    homepage_subtitle: subtitle,
    homepage_cta_primary: field("homepage_cta_primary"),
    homepage_cta_secondary: field("homepage_cta_secondary"),
    homepage_highlights: field("homepage_highlights"),
    homepage_promises: field("homepage_promises"),
    homepage_sections: field("homepage_sections"),
    homepage_announcement: field("homepage_announcement"),
    homepage_audio: field("homepage_audio"),
    homepage_track_button_enabled: field("homepage_track_button_enabled") ?? "1",
    welcome_audio_enabled: welcomeAudioEnabled,
    welcome_audio_text: welcomeAudioText,
  });

  await Setting.updateOne(
    { _id: "store_logo" },
    { $set: { value: logo } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "homepage_watermark" },
    { $set: { value: watermark } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: WATERMARK_OPACITY_KEY },
    { $set: { value: String(homepageWatermarkOpacity) } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "homepage_kicker" },
    { $set: { value: kicker } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "homepage_heading" },
    { $set: { value: heading } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "homepage_subtitle" },
    { $set: { value: subtitle } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "homepage_cta_primary" },
    { $set: { value: JSON.stringify(content.primary) } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "homepage_cta_secondary" },
    { $set: { value: JSON.stringify(content.secondary) } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "homepage_highlights" },
    { $set: { value: JSON.stringify(content.highlights) } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "homepage_promises" },
    { $set: { value: JSON.stringify(content.promises) } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "homepage_sections" },
    { $set: { value: JSON.stringify(content.sections) } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "homepage_announcement" },
    { $set: { value: JSON.stringify(content.announcement) } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "homepage_audio" },
    { $set: { value: JSON.stringify(content.audio) } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "welcome_audio_enabled" },
    { $set: { value: content.audio.mode === "off" ? "0" : "1" } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "welcome_audio_text" },
    { $set: { value: welcomeAudioText } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "homepage_track_button_enabled" },
    { $set: { value: content.trackButtonEnabled ? "1" : "0" } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "hero_offer" },
    { $set: { value: JSON.stringify(hero.offer) } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "hero_upcoming" },
    { $set: { value: JSON.stringify(hero.upcoming) } },
    { upsert: true },
  );
  await Setting.updateOne(
    { _id: "hero_carousel" },
    { $set: { value: JSON.stringify(hero.carousel) } },
    { upsert: true },
  );

  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/admin/homepage");
  redirect("/admin/homepage?saved=1");
}

/* ------------------------------- accounts ------------------------------- */

function accountsReturnTo(formData: FormData): string {
  const raw = String(formData.get("return_to") ?? "/admin/accounts");
  const allowed = raw === "/admin" || raw.startsWith("/admin/accounts");
  return allowed ? raw : "/admin/accounts";
}

export async function addLedgerEntry(
  _prev: AdminState,
  formData: FormData,
): Promise<AdminState> {
  await requireAdmin();
  await ready();

  const kind = String(formData.get("kind") ?? "expense") === "income" ? "income" : "expense";
  const title = String(formData.get("title") ?? "").trim();
  const amount = Number(formData.get("amount"));
  const category =
    String(formData.get("category") ?? "").trim().slice(0, 40) ||
    (kind === "income" ? "offline-sale" : "other");
  const entryDate = String(formData.get("entry_date") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  const productId = kind === "income" ? idFrom(formData.get("product_id")) : null;
  const colorId = kind === "income" ? idFrom(formData.get("color_id")) : null;
  const qty = Math.trunc(Number(formData.get("qty") || 0));
  const rawSize =
    kind === "income"
      ? String(formData.get("size") ?? "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 40)
      : "";
  const size = rawSize || null;

  if (title.length < 2) return { error: "Enter a short description of the entry." };
  if (!Number.isFinite(amount) || amount <= 0)
    return { error: "Amount must be greater than zero." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate))
    return { error: "Choose the date the money moved." };

  const link = {
    product_id: null as ReturnType<typeof toObjectId>,
    color_id: null as ReturnType<typeof toObjectId>,
    size: null as string | null,
    qty: null as number | null,
    product_name: null as string | null,
    color_name: null as string | null,
  };

  let stockRef: { productId: string; colorId: string | null; size: string | null } | null =
    null;

  if (productId) {
    if (!Number.isFinite(qty) || qty <= 0)
      return { error: "Enter how many units were sold." };

    const product = productDTO(await Product.findOne({ _id: toObjectId(productId) }).lean());
    if (!product) return { error: "That product no longer exists." };

    const productOid = toObjectId(product.id);
    const colors = (
      (await ProductColor.find({ product_id: productOid })
        .sort({ position: 1, _id: 1 })
        .lean()) as unknown[]
    ).map((doc) => productColorDTO(doc)!);

    const ref = { productId: product.id, colorId, size };
    const resolved = await readStock(ref);

    if (resolved.mode === "variant") {
      if (resolved.missing)
        return { error: "Choose a size and colour that was sold." };
      if (resolved.before < qty) {
        const where = [
          resolved.colorName ? ` in ${resolved.colorName}` : "",
          size ? ` in size ${size}` : "",
        ].join("");
        return {
          error: `Only ${resolved.before} of “${product.name}”${where} on hand.`,
        };
      }
      link.color_id = colorId ? toObjectId(colorId) : null;
      link.color_name = resolved.colorName;
    } else {
      if (colors.length > 0) {
        const color = colors.find((entry) => entry.id === colorId);
        if (!color) return { error: "Choose the colour that was sold." };
        if (color.stock < qty)
          return {
            error: `Only ${color.stock} of “${product.name}” in ${color.name} on hand.`,
          };
        link.color_id = toObjectId(color.id);
        link.color_name = color.name;
      } else {
        if (product.stock < qty)
          return { error: `Only ${product.stock} of “${product.name}” on hand.` };
      }
    }

    link.product_id = productOid;
    link.size = size;
    link.qty = qty;
    link.product_name = product.name;
    stockRef = ref;
  }

  const now = new Date().toISOString();
  const rounded = Math.round(amount * 100) / 100;

  try {
    await withTransaction(async (session) => {
      if (stockRef && link.qty) {
        await applyStockDelta(stockRef, -link.qty, session);

        await StockMove.create(
          [
            {
              product_id: link.product_id,
              delta: -link.qty,
              reason: "other-sale",
              note: title.slice(0, 120),
              color: link.color_name,
              size: link.size,
              order_id: null,
              created_at: now,
            },
          ],
          { session },
        );
      }

      await LedgerEntry.create(
        [
          {
            kind,
            title: title.slice(0, 120),
            amount: rounded,
            category,
            note: note ? note.slice(0, 400) : null,
            product_id: link.product_id,
            color_id: link.color_id,
            size: link.size,
            qty: link.qty,
            product_name: link.product_name,
            color_name: link.color_name,
            entry_date: entryDate,
            created_at: now,
          },
        ],
        { session },
      );
    });
  } catch (error) {
    if (error instanceof Error && error.message === "STOCK_CHANGED") {
      return { error: "That stock changed while saving. Please try again." };
    }
    return { error: "Could not save the entry. Please try again." };
  }

  revalidatePath("/admin/accounts");
  revalidatePath("/admin/stock");
  revalidatePath("/admin");
  revalidatePath("/", "layout");
  const target = accountsReturnTo(formData);
  redirect(`${target}${target.includes("?") ? "&" : "?"}saved=1`);
}

export async function updateLedgerEntry(
  _prev: AdminState,
  formData: FormData,
): Promise<AdminState> {
  await requireAdmin();
  await ready();

  const id = idFrom(formData.get("id"));
  const kind = String(formData.get("kind") ?? "expense") === "income" ? "income" : "expense";
  const title = String(formData.get("title") ?? "").trim();
  const amount = Number(formData.get("amount"));
  const rawCategory = String(formData.get("category") ?? "").trim().slice(0, 40);
  const entryDate = String(formData.get("entry_date") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  const productId = kind === "income" ? idFrom(formData.get("product_id")) : null;
  const colorId = kind === "income" ? idFrom(formData.get("color_id")) : null;
  const qty = Math.trunc(Number(formData.get("qty") || 0));
  const rawSize =
    kind === "income"
      ? String(formData.get("size") ?? "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 40)
      : "";
  const size = rawSize || null;

  if (!id) return { error: "That entry no longer exists." };
  if (title.length < 2) return { error: "Enter a short description of the entry." };
  if (!Number.isFinite(amount) || amount <= 0)
    return { error: "Amount must be greater than zero." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate))
    return { error: "Choose the date the money moved." };
  if (kind === "income" && productId && (!Number.isFinite(qty) || qty <= 0))
    return { error: "Enter how many units were sold." };

  const category =
    kind === "income"
      ? "offline-sale"
      : EXPENSE_CATEGORIES.some((entry) => entry.value === rawCategory)
        ? rawCategory
        : "other";

  const existing = ledgerEntryDTO(
    await LedgerEntry.findOne({ _id: toObjectId(id) }).lean(),
  ) as
    | {
        kind: "income" | "expense";
        title: string;
        product_id: string | null;
        color_id: string | null;
        size: string | null;
        qty: number | null;
        product_name: string | null;
        color_name: string | null;
        receipt_id: string | null;
      }
    | undefined;

  if (!existing) return { error: "That entry no longer exists." };

  // Receipt-linked entries are owned by their receipt: editing them here would
  // change the money total without moving the stock the receipt already took.
  if (existing.receipt_id) {
    return { error: "This entry belongs to a receipt. Edit or delete the receipt instead." };
  }

  // Same target and quantity: leave stock (and its move log) completely alone.
  const sameStockTarget =
    existing.kind === "income" &&
    kind === "income" &&
    Boolean(existing.product_id) &&
    existing.product_id === productId &&
    (existing.color_id ?? null) === (colorId ?? null) &&
    (existing.size ?? null) === (size ?? null) &&
    (existing.qty ?? 0) === qty &&
    qty > 0;

  const link = {
    product_id: null as ReturnType<typeof toObjectId>,
    color_id: null as ReturnType<typeof toObjectId>,
    size: null as string | null,
    qty: null as number | null,
    product_name: null as string | null,
    color_name: null as string | null,
  };

  if (sameStockTarget) {
    link.product_id = toObjectId(existing.product_id);
    link.color_id = toObjectId(existing.color_id);
    link.size = existing.size;
    link.qty = existing.qty;
    link.product_name = existing.product_name;
    link.color_name = existing.color_name;
  }

  const now = new Date().toISOString();
  const rounded = Math.round(amount * 100) / 100;

  try {
    await withTransaction(async (session) => {
      // Undo the old entry's stock effect before applying the new one.
      if (
        !sameStockTarget &&
        existing.kind === "income" &&
        existing.product_id &&
        existing.qty &&
        existing.qty > 0
      ) {
        const productOid = new Types.ObjectId(existing.product_id);
        const product = await Product.findOne({ _id: productOid })
          .session(session)
          .lean();

        if (product) {
          const oldRef = {
            productId: existing.product_id,
            colorId: existing.color_id,
            size: existing.size,
          };
          const restored = await readStock(oldRef, session);
          const oldMissing =
            restored.mode === "variant"
              ? Boolean(restored.missing)
              : Boolean(existing.color_id && restored.missing);

          if (!oldMissing) {
            await applyStockDelta(oldRef, existing.qty, session);

            await StockMove.create(
              [
                {
                  product_id: productOid,
                  delta: existing.qty,
                  reason: "other-sale-return",
                  note: `Ledger entry edited: ${existing.title}`.slice(0, 160),
                  color: restored.colorName ?? existing.color_name ?? null,
                  size: restored.size ?? existing.size ?? null,
                  order_id: null,
                  created_at: now,
                },
              ],
              { session },
            );
          }
        }
      }

      // Apply the submitted sale, now that any restored stock is visible.
      if (!sameStockTarget && kind === "income" && productId) {
        const productOid = toObjectId(productId)!;
        const product = productDTO(
          await Product.findOne({ _id: productOid }).session(session).lean(),
        );
        if (!product) throw new Error("PRODUCT_GONE");

        const colors = (
          (await ProductColor.find({ product_id: productOid })
            .sort({ position: 1, _id: 1 })
            .session(session)
            .lean()) as unknown[]
        ).map((doc) => productColorDTO(doc)!);

        const newRef = { productId: product.id, colorId, size };
        const resolved = await readStock(newRef, session);

        if (resolved.mode === "variant") {
          if (resolved.missing) throw new Error("PAIR_REQUIRED");
        } else {
          if (colors.length > 0) {
            if (!colors.some((entry) => entry.id === colorId))
              throw new Error("COLOR_REQUIRED");
          }
          if (resolved.missing) throw new Error("PAIR_REQUIRED");
        }

        const colorName =
          resolved.colorName ??
          colors.find((entry) => entry.id === colorId)?.name ??
          null;

        if (resolved.before < qty) {
          const where = [
            colorName ? ` in ${colorName}` : "",
            size ? ` in size ${size}` : "",
          ].join("");
          throw new Error(
            `STOCK_SHORT:Only ${resolved.before} of “${product.name}”${where} on hand.`,
          );
        }

        await applyStockDelta(newRef, -qty, session);

        link.product_id = productOid;
        link.color_id = colorId ? toObjectId(colorId) : null;
        link.size = size;
        link.qty = qty;
        link.product_name = product.name;
        link.color_name = colorName;

        await StockMove.create(
          [
            {
              product_id: productOid,
              delta: -qty,
              reason: "other-sale",
              note: title.slice(0, 120),
              color: colorName,
              size,
              order_id: null,
              created_at: now,
            },
          ],
          { session },
        );
      }

      const saved = await LedgerEntry.updateOne(
        { _id: toObjectId(id) },
        {
          $set: {
            kind,
            title: title.slice(0, 120),
            amount: rounded,
            category,
            note: note ? note.slice(0, 400) : null,
            product_id: link.product_id,
            color_id: link.color_id,
            size: link.size,
            qty: link.qty,
            product_name: link.product_name,
            color_name: link.color_name,
            entry_date: entryDate,
          },
        },
        { session },
      );
      if (saved.matchedCount === 0) throw new Error("ENTRY_GONE");
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.startsWith("STOCK_SHORT:"))
        return { error: error.message.slice("STOCK_SHORT:".length) };
      if (error.message === "STOCK_CHANGED")
        return { error: "That stock changed while saving. Please try again." };
      if (error.message === "PRODUCT_GONE")
        return { error: "That product no longer exists." };
      if (error.message === "COLOR_REQUIRED")
        return { error: "Choose the colour that was sold." };
      if (error.message === "PAIR_REQUIRED")
        return { error: "Choose a size and colour that was sold." };
      if (error.message === "ENTRY_GONE")
        return { error: "That entry no longer exists." };
    }
    return { error: "Could not save the entry. Please try again." };
  }

  revalidatePath("/admin/accounts");
  revalidatePath("/admin/stock");
  revalidatePath("/admin");
  revalidatePath("/", "layout");
  const target = accountsReturnTo(formData);
  redirect(`${target}${target.includes("?") ? "&" : "?"}updated=1`);
}

export async function deleteLedgerEntry(formData: FormData): Promise<void> {
  await requireAdmin();
  await ready();

  const id = String(formData.get("id") ?? "");
  const entry =
    id && isObjectId(id)
      ? (ledgerEntryDTO(
          await LedgerEntry.findOne({ _id: new Types.ObjectId(id) }).lean(),
        ) as
          | {
              kind: "income" | "expense";
              product_id: string | null;
              color_id: string | null;
              size: string | null;
              qty: number | null;
              title: string;
              color_name: string | null;
              receipt_id: string | null;
            }
          | undefined)
      : undefined;

  const target = accountsReturnTo(formData);
  if (!entry) redirect(target);

  // The receipt owns this entry and its stock movements. Removing the entry on
  // its own would leave the receipt and the ledger out of sync.
  if (entry.receipt_id) {
    redirect(`${target}${target.includes("?") ? "&" : "?"}error=1`);
  }

  const now = new Date().toISOString();

  try {
    await withTransaction(async (session) => {
      if (
        entry.kind === "income" &&
        entry.product_id &&
        entry.qty &&
        entry.qty > 0
      ) {
        const productOid = new Types.ObjectId(entry.product_id);
        const product = await Product.findOne({ _id: productOid })
          .session(session)
          .lean();

        if (product) {
          const ref = {
            productId: entry.product_id,
            colorId: entry.color_id,
            size: entry.size,
          };
          const restored = await readStock(ref, session);
          const missing =
            restored.mode === "variant"
              ? Boolean(restored.missing)
              : Boolean(entry.color_id && restored.missing);

          if (!missing) {
            await applyStockDelta(ref, entry.qty, session);

            await StockMove.create(
              [
                {
                  product_id: productOid,
                  delta: entry.qty,
                  reason: "other-sale-return",
                  note: `Ledger entry removed: ${entry.title}`.slice(0, 160),
                  color: restored.colorName ?? entry.color_name ?? null,
                  size: restored.size ?? entry.size ?? null,
                  order_id: null,
                  created_at: now,
                },
              ],
              { session },
            );
          }
        }
      }

      await LedgerEntry.deleteOne({ _id: new Types.ObjectId(id) }, { session });
    });
  } catch {
    redirect(`${target}${target.includes("?") ? "&" : "?"}error=1`);
  }

  revalidatePath("/admin/accounts");
  revalidatePath("/admin/stock");
  revalidatePath("/admin");
  revalidatePath("/", "layout");
  redirect(`${target}${target.includes("?") ? "&" : "?"}deleted=1`);
}

/* ----------------------------- manual receipts --------------------------- */

export async function createManualReceipt(
  _prev: AdminState,
  formData: FormData,
): Promise<AdminState> {
  await requireAdmin();
  await ready();

  const customerName = String(formData.get("customer_name") ?? "").trim().slice(0, 120);
  const phone = String(formData.get("phone") ?? "").trim().slice(0, 40);
  const trackingNo = String(formData.get("tracking_no") ?? "").trim().slice(0, 80);
  const deliveryAddress = String(formData.get("delivery_address") ?? "")
    .trim()
    .slice(0, 300);
  const entryDate = String(formData.get("entry_date") ?? "").trim();
  const courierRaw = String(formData.get("courier") ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
  const courier = courierRaw || null;

  if (!trackingNo) return { error: "Enter the tracking number." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate)) {
    return { error: "Choose the date shown on the receipt." };
  }

  const settings = await getSettings();
  if (courier && !parseCourierCompanies(settings).includes(courier)) {
    return { error: "Choose a courier company from Settings." };
  }

  const productIds = formData
    .getAll("item_product_id")
    .map((value) => String(value ?? "").trim());
  const sizeValues = formData.getAll("item_size").map((value) =>
    String(value ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 40),
  );
  const colorIds = formData
    .getAll("item_color_id")
    .map((value) => String(value ?? "").trim());
  const qtys = formData.getAll("item_qty").map((value) => Number(value));

  if (
    productIds.length !== sizeValues.length ||
    productIds.length !== colorIds.length ||
    productIds.length !== qtys.length
  ) {
    return { error: "Could not read the item rows. Please reload and try again." };
  }

  const rowCount = productIds.length;

  const productOids = Array.from(
    new Set(productIds.filter((value) => isObjectId(value))),
  ).map((value) => new Types.ObjectId(value));

  if (productOids.length === 0) {
    return { error: "Add at least one inventory item to the receipt." };
  }

  const productDocs = await Product.find({ _id: { $in: productOids } }).lean();
  const productMap = new Map<string, any>(
    (productDocs as any[]).map((doc) => [String(doc._id), doc]),
  );

  const colorDocs = await ProductColor.find({ product_id: { $in: productOids } })
    .sort({ position: 1, _id: 1 })
    .lean();
  const colorsByProduct = new Map<string, any[]>();
  for (const color of colorDocs as any[]) {
    const key = String(color.product_id);
    const list = colorsByProduct.get(key) ?? [];
    list.push(color);
    colorsByProduct.set(key, list);
  }

  type ReceiptLine = {
    description: string;
    qty: number;
    amount: number;
    productId: string;
    colorId: string | null;
    colorName: string | null;
    size: string | null;
    unitPrice: number;
    stockRef: StockRef;
  };

  const lines: ReceiptLine[] = [];
  // Running totals per stock target, so two rows for the same variant cannot
  // each pass validation while together asking for more than is on hand.
  const needed = new Map<string, number>();

  const redirectWithError = (message: string): never =>
    redirect(`/admin/receipts/new?error=${encodeURIComponent(message)}`);

  for (let index = 0; index < rowCount; index += 1) {
    const productId = productIds[index] ?? "";
    if (!productId) continue;

    if (!isObjectId(productId)) {
      return { error: "Choose a valid inventory item for every row." };
    }

    const product = productMap.get(productId);
    if (!product) {
      return { error: "One of the selected items no longer exists." };
    }

    const qty = Math.trunc(qtys[index] ?? 0);
    if (!Number.isFinite(qty) || qty < 1 || qty > 9999) {
      return { error: "Each item quantity must be between 1 and 9999." };
    }

    const rawColor = colorIds[index] ?? "";
    if (rawColor && !isObjectId(rawColor)) {
      return { error: "The selected colour is no longer available." };
    }
    const colorId = rawColor || null;
    const size = sizeValues[index] || null;
    const productColors = colorsByProduct.get(productId) ?? [];
    const ref: StockRef = { productId, colorId, size };
    const resolved = await readStock(ref);

    let colorName: string | null = null;
    let storedColorId: string | null = colorId;
    let storedSize: string | null = null;

    if (resolved.mode === "variant") {
      // Variant products must be sold against an exact size × colour row.
      if (resolved.missing) {
        redirectWithError(`Choose a valid size and colour for “${product.name}”.`);
      }

      const key = `variant:${productId}:${colorId ?? ""}:${size ?? ""}`;
      const used = needed.get(key) ?? 0;
      const left = Math.max(0, resolved.before - used);
      if (left < qty) {
        const where = [
          resolved.colorName ? ` in ${resolved.colorName}` : "",
          size ? ` in size ${size}` : "",
        ].join("");
        redirectWithError(`Only ${left} of “${product.name}”${where} on hand.`);
      }
      needed.set(key, used + qty);

      colorName =
        resolved.colorName ??
        productColors.find((entry) => String(entry._id) === colorId)?.name ??
        null;
      storedSize = resolved.size ?? size;
    } else if (productColors.length > 0) {
      // Legacy product that still keeps its stock per colour.
      if (!colorId) {
        return { error: "Choose a colour for every item that has colour options." };
      }
      const color = productColors.find((entry) => String(entry._id) === colorId);
      if (!color || resolved.missing) {
        return { error: "The selected colour is no longer available." };
      }

      const key = `color:${productId}:${colorId}`;
      const used = needed.get(key) ?? 0;
      const left = Math.max(0, resolved.before - used);
      if (left < qty) {
        return { error: `Only ${left} of “${product.name}” in ${color.name} on hand.` };
      }
      needed.set(key, used + qty);

      colorName = color.name;
      storedColorId = colorId;
    } else {
      // Legacy product with a single stock count.
      storedColorId = null;
      const key = `product:${productId}`;
      const used = needed.get(key) ?? 0;
      const left = Math.max(0, resolved.before - used);
      if (left < qty) {
        return { error: `Only ${left} of “${product.name}” on hand.` };
      }
      needed.set(key, used + qty);
    }

    const unitPrice = Number(product.price) || 0;
    const amount = Math.round(unitPrice * qty * 100) / 100;
    const variantLabel = [colorName, storedSize].filter(Boolean).join(" · ");

    lines.push({
      description: `${product.name}${variantLabel ? ` — ${variantLabel}` : ""}`.slice(0, 200),
      qty,
      amount,
      productId,
      colorId: storedColorId,
      colorName,
      size: storedSize,
      unitPrice,
      stockRef: { productId, colorId: storedColorId, size: storedSize },
    });
  }

  if (lines.length === 0) {
    return { error: "Add at least one inventory item to the receipt." };
  }

  const items = lines.map((line) => ({
    description: line.description,
    qty: line.qty,
    amount: line.amount,
    product_id: new Types.ObjectId(line.productId),
    color_id: line.colorId ? new Types.ObjectId(line.colorId) : null,
    color_name: line.colorName,
    unit_price: line.unitPrice,
    size: line.size,
  }));

  const subtotal = Math.round(items.reduce((sum, item) => sum + item.amount, 0) * 100) / 100;
  const fees = deliveryFees(settings);
  const rawDeliveryZone = String(formData.get("delivery_zone") ?? "dhaka");
  const deliveryZone =
    rawDeliveryZone === "free"
      ? "free"
      : rawDeliveryZone === "outside"
        ? "outside"
        : "dhaka";
  const deliveryFee =
    deliveryZone === "free" ? 0 : shippingForZone(fees, deliveryZone, subtotal);
  const total = Math.round((subtotal + deliveryFee) * 100) / 100;

  const now = new Date();
  const createdAt = now.toISOString();

  let receiptId: string;
  try {
    receiptId = await withTransaction(async (session) => {
      const day = storeDayKey(now);
      const counter = await Counter.findOneAndUpdate(
        { _id: `receipt-day:${day}` },
        { $inc: { last_value: 1 } },
        { upsert: true, returnDocument: "after", session },
      ).lean();
      const sequence = Number(counter?.last_value ?? 1) || 1;
      const receiptNo = buildReceiptCode(now, sequence);
      const id = new Types.ObjectId();

      // 1. Take the exact variant/colour/product stock for every line and log
      //    the movement. A failed guard throws and rolls the receipt back.
      for (const line of lines) {
        await applyStockDelta(line.stockRef, -line.qty, session);

        await StockMove.create(
          [
            {
              product_id: toObjectId(line.productId),
              delta: -line.qty,
              reason: "receipt-sale",
              note: `Receipt ${receiptNo}`,
              color: line.colorName,
              size: line.size,
              order_id: null,
              created_at: createdAt,
            },
          ],
          { session },
        );
      }

      // 2. The receipt itself.
      await ManualReceipt.create(
        [
          {
            _id: id,
            receipt_no: receiptNo,
            tracking_no: trackingNo,
            courier,
            customer_name: customerName,
            phone,
            items,
            subtotal,
            delivery_zone: deliveryZone,
            delivery_fee: deliveryFee,
            delivery_address: deliveryAddress,
            entry_date: entryDate,
            total,
            created_at: createdAt,
          },
        ],
        { session },
      );

      // 3. One income entry for the whole receipt, owned by the receipt.
      await LedgerEntry.create(
        [
          {
            kind: "income",
            category: "offline-sale",
            title: `Receipt ${receiptNo}`,
            amount: total,
            note: customerName ? `${customerName} · manual receipt` : "Manual receipt",
            entry_date: entryDate,
            receipt_id: id,
            product_id: null,
            color_id: null,
            size: null,
            qty: null,
            product_name: null,
            color_name: null,
            created_at: createdAt,
          },
        ],
        { session },
      );

      return id.toString();
    });
  } catch (error) {
    console.error("Could not save manual receipt", error);
    const message =
      error instanceof Error && error.message === "STOCK_CHANGED"
        ? "That stock changed while saving the receipt. Check the stock and try again."
        : "Could not save the receipt. Please try again.";
    return redirect(`/admin/receipts/new?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/admin");
  revalidatePath("/admin/receipts");
  revalidatePath("/admin/accounts");
  revalidatePath("/admin/stock");
  revalidatePath("/", "layout");
  redirect(`/admin/receipts/${receiptId}?saved=1`);
}

/** A rejected receipt edit: the message is safe to show to the user. */
class ReceiptEditRejected extends Error {}

export async function updateManualReceipt(
  _prev: AdminState,
  formData: FormData,
): Promise<AdminState> {
  await requireAdmin();
  await ready();

  const receiptId = idFrom(formData.get("receipt_id"));
  if (!receiptId) return { error: "Receipt not found." };

  const receipt = await ManualReceipt.findOne({
    _id: new Types.ObjectId(receiptId),
  }).lean();
  if (!receipt) return { error: "Receipt not found." };

  // Only a receipts page may be returned to; success always lands on this
  // receipt so the owner sees the saved result.
  const returnTo = receiptsReturnTo(formData);
  const detailTarget = `/admin/receipts/${receiptId}`;
  const successTarget = returnTo === detailTarget ? returnTo : detailTarget;

  const customerName = String(formData.get("customer_name") ?? "").trim().slice(0, 120);
  const phone = String(formData.get("phone") ?? "").trim().slice(0, 40);
  const trackingNo = String(formData.get("tracking_no") ?? "").trim().slice(0, 80);
  const deliveryAddress = String(formData.get("delivery_address") ?? "")
    .trim()
    .slice(0, 300);
  const entryDate = String(formData.get("entry_date") ?? "").trim();
  const courierRaw = String(formData.get("courier") ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
  const courier = courierRaw || null;

  if (!trackingNo) return { error: "Enter the tracking number." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate)) {
    return { error: "Choose the date shown on the receipt." };
  }

  const settings = await getSettings();
  const currentCourier = String(receipt.courier ?? "").trim();
  if (
    courier &&
    courier !== currentCourier &&
    !parseCourierCompanies(settings).includes(courier)
  ) {
    return { error: "Choose a courier company from Settings." };
  }

  const productIds = formData
    .getAll("item_product_id")
    .map((value) => String(value ?? "").trim());
  const sizeValues = formData.getAll("item_size").map((value) =>
    String(value ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 40),
  );
  const colorIds = formData
    .getAll("item_color_id")
    .map((value) => String(value ?? "").trim());
  const qtys = formData.getAll("item_qty").map((value) => Number(value));

  if (
    productIds.length !== sizeValues.length ||
    productIds.length !== colorIds.length ||
    productIds.length !== qtys.length
  ) {
    return { error: "Could not read the item rows. Please reload and try again." };
  }

  const rowCount = productIds.length;

  const productOids = Array.from(
    new Set(productIds.filter((value) => isObjectId(value))),
  ).map((value) => new Types.ObjectId(value));

  if (productOids.length === 0) {
    return { error: "Add at least one inventory item to the receipt." };
  }

  const productDocs = await Product.find({ _id: { $in: productOids } }).lean();
  const productMap = new Map<string, any>(
    (productDocs as any[]).map((doc) => [String(doc._id), doc]),
  );

  const colorDocs = await ProductColor.find({ product_id: { $in: productOids } })
    .sort({ position: 1, _id: 1 })
    .lean();
  const colorsByProduct = new Map<string, any[]>();
  for (const color of colorDocs as any[]) {
    const key = String(color.product_id);
    const list = colorsByProduct.get(key) ?? [];
    list.push(color);
    colorsByProduct.set(key, list);
  }

  type ReceiptLine = {
    qty: number;
    amount: number;
    productId: string;
    productName: string;
    hasColors: boolean;
    colorId: string | null;
    colorName: string | null;
    size: string | null;
    unitPrice: number;
    stockRef: StockRef;
  };

  const lines: ReceiptLine[] = [];

  for (let index = 0; index < rowCount; index += 1) {
    const productId = productIds[index] ?? "";
    if (!productId) continue;

    if (!isObjectId(productId)) {
      return { error: "Choose a valid inventory item for every row." };
    }

    const product = productMap.get(productId);
    if (!product) {
      return { error: "One of the selected items no longer exists." };
    }

    const qty = Math.trunc(qtys[index] ?? 0);
    if (!Number.isFinite(qty) || qty < 1 || qty > 9999) {
      return { error: "Each item quantity must be between 1 and 9999." };
    }

    const rawColor = colorIds[index] ?? "";
    if (rawColor && !isObjectId(rawColor)) {
      return { error: "The selected colour is no longer available." };
    }
    const colorId = rawColor || null;
    const size = sizeValues[index] || null;
    const productColors = colorsByProduct.get(productId) ?? [];
    const colorName =
      (colorId
        ? productColors.find((entry) => String(entry._id) === colorId)?.name ?? null
        : null);

    const unitPrice = Number(product.price) || 0;
    const amount = Math.round(unitPrice * qty * 100) / 100;

    lines.push({
      qty,
      amount,
      productId,
      productName: String(product.name ?? ""),
      hasColors: productColors.length > 0,
      colorId,
      colorName,
      size,
      unitPrice,
      stockRef: { productId, colorId, size },
    });
  }

  if (lines.length === 0) {
    return { error: "Add at least one inventory item to the receipt." };
  }

  const subtotal = Math.round(lines.reduce((sum, line) => sum + line.amount, 0) * 100) / 100;
  const fees = deliveryFees(settings);
  const rawDeliveryZone = String(formData.get("delivery_zone") ?? "dhaka");
  const deliveryZone =
    rawDeliveryZone === "free"
      ? "free"
      : rawDeliveryZone === "outside"
        ? "outside"
        : "dhaka";
  const deliveryFee =
    deliveryZone === "free" ? 0 : shippingForZone(fees, deliveryZone, subtotal);
  const total = Math.round((subtotal + deliveryFee) * 100) / 100;

  const now = new Date().toISOString();
  const receiptNo = String(receipt.receipt_no ?? "");
  const oldItems: any[] = Array.isArray(receipt.items) ? receipt.items : [];

  try {
    await withTransaction(async (session) => {
      // 1. Put the receipt's current items back on the exact variant/colour
      //    they were sold from, logging each return. Items whose product or
      //    variant no longer exists are skipped.
      for (const item of oldItems) {
        const productId = item.product_id ? String(item.product_id) : null;
        const qty = Math.trunc(Number(item.qty) || 0);
        if (!productId || !isObjectId(productId) || qty <= 0) continue;

        const ref: StockRef = {
          productId,
          colorId: item.color_id ? String(item.color_id) : null,
          size: item.size ?? null,
        };

        try {
          await applyStockDelta(ref, qty, session);
        } catch (error) {
          if (error instanceof Error && error.message === "STOCK_CHANGED") continue;
          throw error;
        }

        await StockMove.create(
          [
            {
              product_id: toObjectId(productId),
              delta: qty,
              reason: "receipt-return",
              note: `Receipt edited ${receiptNo}`,
              color: item.color_name ?? null,
              size: item.size ?? null,
              order_id: null,
              created_at: now,
            },
          ],
          { session },
        );
      }

      // 2. Validate the replacement lines against live stock, after the
      //    restore. Cumulative counters keep two rows for one target from
      //    together asking for more than is on hand.
      const needed = new Map<string, number>();

      for (const line of lines) {
        const resolved = await readStock(line.stockRef, session);

        if (resolved.mode === "variant") {
          if (resolved.missing) {
            throw new ReceiptEditRejected(
              `Choose a valid size and colour for “${line.productName}”.`,
            );
          }

          const key = `variant:${line.productId}:${line.colorId ?? ""}:${line.size ?? ""}`;
          const used = needed.get(key) ?? 0;
          const left = Math.max(0, resolved.before - used);
          if (left < line.qty) {
            const where = [
              resolved.colorName ? ` in ${resolved.colorName}` : "",
              line.size ? ` in size ${line.size}` : "",
            ].join("");
            throw new ReceiptEditRejected(
              `Only ${left} of “${line.productName}”${where} on hand.`,
            );
          }
          needed.set(key, used + line.qty);

          line.colorName = resolved.colorName ?? line.colorName;
          line.size = resolved.size ?? line.size;
          line.stockRef = {
            productId: line.productId,
            colorId: line.colorId,
            size: line.size,
          };
          continue;
        }

        if (line.hasColors) {
          if (!line.colorId) {
            throw new ReceiptEditRejected(
              "Choose a colour for every item that has colour options.",
            );
          }
          if (resolved.missing || !line.colorName) {
            throw new ReceiptEditRejected("The selected colour is no longer available.");
          }

          const key = `color:${line.productId}:${line.colorId}`;
          const used = needed.get(key) ?? 0;
          const left = Math.max(0, resolved.before - used);
          if (left < line.qty) {
            throw new ReceiptEditRejected(
              `Only ${left} of “${line.productName}” in ${line.colorName} on hand.`,
            );
          }
          needed.set(key, used + line.qty);

          line.size = null;
          line.stockRef = {
            productId: line.productId,
            colorId: line.colorId,
            size: null,
          };
          continue;
        }

        line.colorId = null;
        line.colorName = null;
        line.size = null;
        line.stockRef = { productId: line.productId, colorId: null, size: null };

        const key = `product:${line.productId}`;
        const used = needed.get(key) ?? 0;
        const left = Math.max(0, resolved.before - used);
        if (left < line.qty) {
          throw new ReceiptEditRejected(
            `Only ${left} of “${line.productName}” on hand.`,
          );
        }
        needed.set(key, used + line.qty);
      }

      const items = lines.map((line) => {
        const variantLabel = [line.colorName, line.size].filter(Boolean).join(" · ");
        return {
          description: `${line.productName}${variantLabel ? ` — ${variantLabel}` : ""}`.slice(
            0,
            200,
          ),
          qty: line.qty,
          amount: line.amount,
          product_id: new Types.ObjectId(line.productId),
          color_id: line.colorId ? new Types.ObjectId(line.colorId) : null,
          color_name: line.colorName,
          unit_price: line.unitPrice,
          size: line.size,
        };
      });

      // 3. Take the new stock and log one sale movement per line.
      for (const line of lines) {
        await applyStockDelta(line.stockRef, -line.qty, session);

        await StockMove.create(
          [
            {
              product_id: toObjectId(line.productId),
              delta: -line.qty,
              reason: "receipt-sale",
              note: `Receipt edited ${receiptNo}`,
              color: line.colorName,
              size: line.size,
              order_id: null,
              created_at: now,
            },
          ],
          { session },
        );
      }

      // 4. Update the same receipt. The number and created date are immutable.
      await ManualReceipt.updateOne(
        { _id: receipt._id },
        {
          $set: {
            tracking_no: trackingNo,
            courier,
            customer_name: customerName,
            phone,
            items,
            subtotal,
            delivery_zone: deliveryZone,
            delivery_fee: deliveryFee,
            delivery_address: deliveryAddress,
            entry_date: entryDate,
            total,
          },
        },
        { session },
      );

      // 5. Keep the linked income entry in step; recreate it if it went missing.
      const ledgerNote = customerName ? `${customerName} · manual receipt` : "Manual receipt";
      const ledger = await LedgerEntry.findOne({ receipt_id: receipt._id })
        .session(session)
        .lean();

      if (ledger) {
        await LedgerEntry.updateOne(
          { _id: ledger._id },
          {
            $set: {
              amount: total,
              entry_date: entryDate,
              note: ledgerNote,
            },
          },
          { session },
        );
      } else {
        await LedgerEntry.create(
          [
            {
              kind: "income",
              category: "offline-sale",
              title: `Receipt ${receiptNo}`,
              amount: total,
              note: ledgerNote,
              entry_date: entryDate,
              receipt_id: receipt._id,
              product_id: null,
              color_id: null,
              size: null,
              qty: null,
              product_name: null,
              color_name: null,
              created_at: now,
            },
          ],
          { session },
        );
      }
    });
  } catch (error) {
    console.error("Could not update manual receipt", error);
    if (error instanceof ReceiptEditRejected) return { error: error.message };

    const message =
      error instanceof Error && error.message === "STOCK_CHANGED"
        ? "That stock changed while saving the receipt. Check the stock and try again."
        : "Could not update the receipt. Please try again.";
    return { error: message };
  }

  revalidatePath("/admin/receipts");
  revalidatePath("/admin/accounts");
  revalidatePath("/admin");
  revalidatePath("/admin/stock");
  revalidatePath("/", "layout");

  const sep = successTarget.includes("?") ? "&" : "?";
  redirect(`${successTarget}${sep}saved=1`);
}

/** Only the receipts section (or the dashboard) may be returned to. */
function receiptsReturnTo(formData: FormData): string {
  const raw = String(formData.get("return_to") ?? "/admin/receipts");

  let target: URL;
  try {
    target = new URL(raw, "http://admin.local");
  } catch {
    return "/admin/receipts";
  }
  if (target.origin !== "http://admin.local") return "/admin/receipts";

  const path = target.pathname;
  const allowed =
    path === "/admin" || path === "/admin/receipts" || path.startsWith("/admin/receipts/");
  return allowed ? `${path}${target.search}` : "/admin/receipts";
}

export async function deleteManualReceipt(formData: FormData): Promise<void> {
  await requireAdmin();
  await ready();

  const rawId = String(formData.get("id") ?? "").trim();
  const target = receiptsReturnTo(formData);
  const sep = target.includes("?") ? "&" : "?";

  if (!isObjectId(rawId)) redirect(target);

  const receipt = await ManualReceipt.findOne({ _id: new Types.ObjectId(rawId) }).lean();
  if (!receipt) redirect(target);

  const receiptNo = String(receipt.receipt_no ?? "");
  const items: any[] = Array.isArray(receipt.items) ? receipt.items : [];
  const now = new Date().toISOString();

  try {
    await withTransaction(async (session) => {
      // Put every item back on the exact variant/colour it was sold from and
      // log the return. Items whose product or variant was removed are skipped.
      for (const item of items) {
        const productId = item.product_id ? String(item.product_id) : null;
        const qty = Math.trunc(Number(item.qty) || 0);
        if (!productId || !isObjectId(productId) || qty <= 0) continue;

        const ref: StockRef = {
          productId,
          colorId: item.color_id ? String(item.color_id) : null,
          size: item.size ?? null,
        };

        try {
          await applyStockDelta(ref, qty, session);
        } catch (error) {
          if (error instanceof Error && error.message === "STOCK_CHANGED") continue;
          throw error;
        }

        await StockMove.create(
          [
            {
              product_id: toObjectId(productId),
              delta: qty,
              reason: "receipt-return",
              note: `Receipt deleted ${receiptNo}`,
              color: item.color_name ?? null,
              size: item.size ?? null,
              order_id: null,
              created_at: now,
            },
          ],
          { session },
        );
      }

      // The receipt owns its ledger entry: remove both together.
      await LedgerEntry.deleteOne({ receipt_id: receipt._id }, { session });
      await ManualReceipt.deleteOne({ _id: receipt._id }, { session });
    });
  } catch (error) {
    console.error("Could not delete manual receipt", error);
    redirect(`${target}${sep}error=1`);
  }

  revalidatePath("/admin/receipts");
  revalidatePath("/admin/accounts");
  revalidatePath("/admin");
  revalidatePath("/admin/stock");
  revalidatePath("/", "layout");
  redirect(`${target}${sep}deleted=1`);
}
