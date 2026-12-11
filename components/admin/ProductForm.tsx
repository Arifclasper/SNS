"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  createSubcategory,
  saveProduct,
  type AdminState,
  type SubcategoryState,
} from "@/app/admin/actions";
import { ImagePicker } from "@/components/admin/ImagePicker";
import { ProductArt } from "@/components/ProductArt";
import { ProductVideoPlayer } from "@/components/ProductVideoPlayer";
import { needsFacebookResolve, resolveVideoSource } from "@/lib/video";
import {
  cleanColorName,
  colorNameFromFilename,
  MAX_COLORS,
  MAX_COLOR_NAME_LENGTH,
  normalizeSizes,
  parseSizes,
} from "@/lib/utils";
import { IMAGE_ACCEPT, uploadImageFile } from "@/lib/upload-image";
import type { Product, ProductColor, ProductVariant } from "@/lib/types";

type CategoryOption = { id: string; name: string; parent_id: string | null };

type ColorDraft = {
  /** Stable local key so matrix cells survive reordering and renaming. */
  key: string;
  id?: string;
  name: string;
  image: string;
};

type VariantPayload = {
  color: number | null;
  size: string | null;
  stock: number;
};

const NO_COLOR_KEY = "__no_colour__";

function cellKey(colorKey: string, size: string) {
  return `${colorKey}|${size}`;
}

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Save product"}
    </button>
  );
}

function ErrorText({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1 text-[12px] text-danger">{message}</p>;
}

export function ProductForm({
  product,
  initialColors = [],
  initialVariants = [],
  categories,
}: {
  product?: Product | null;
  initialColors?: ProductColor[];
  initialVariants?: ProductVariant[];
  categories: CategoryOption[];
}) {
  const [state, formAction] = useActionState<AdminState, FormData>(saveProduct, {});
  const [name, setName] = useState(product?.name ?? "");
  const [image, setImage] = useState(product?.image ?? "");
  const initialVideos = (
    product?.video_urls?.length
      ? product.video_urls
      : product?.video_url
        ? [product.video_url]
        : []
  ).filter(Boolean);

  const [videos, setVideos] = useState<string[]>(
    initialVideos.length ? initialVideos : [""],
  );
  const [previewIndex, setPreviewIndex] = useState(0);

  const router = useRouter();
  const [categoryList, setCategoryList] = useState<CategoryOption[]>(categories);
  const [categoryId, setCategoryId] = useState(
    product?.category_id ? String(product.category_id) : "",
  );
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickName, setQuickName] = useState("");
  const [quickParent, setQuickParent] = useState("");
  const [quickState, quickAction, quickPending] = useActionState<
    SubcategoryState,
    FormData
  >(createSubcategory, {});
  const handledQuickId = useRef<string | null>(null);
  const [sizes, setSizes] = useState<string[]>(() => parseSizes(product?.sizes));
  const [colors, setColors] = useState<ColorDraft[]>(() =>
    initialColors.map((color) => ({
      key: `id:${color.id}`,
      id: color.id,
      name: color.name,
      image: color.image ?? "",
    })),
  );
  const [cells, setCells] = useState<Record<string, string>>(() => {
    const colorKeys = new Map<string, string>();
    for (const color of initialColors) {
      colorKeys.set(`id:${color.id}`, `id:${color.id}`);
      colorKeys.set(cleanColorName(color.name).toLowerCase(), `id:${color.id}`);
    }

    const next: Record<string, string> = {};
    for (const variant of initialVariants) {
      const size = (variant.size ?? "").trim();
      const colorKey = variant.color_id
        ? (colorKeys.get(variant.color_id) ?? `id:${variant.color_id}`)
        : variant.color_name
          ? (colorKeys.get(cleanColorName(variant.color_name).toLowerCase()) ?? NO_COLOR_KEY)
          : NO_COLOR_KEY;
      next[cellKey(colorKey, size)] = String(
        Math.max(0, Math.trunc(Number(variant.stock) || 0)),
      );
    }
    return next;
  });
  const colorSeed = useRef(0);
  const nextColorKey = () => {
    colorSeed.current += 1;
    return `new:${colorSeed.current}`;
  };

  const bulkInputRef = useRef<HTMLInputElement>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ done: 0, total: 0 });
  const [bulkError, setBulkError] = useState("");

  const roots = categoryList.filter((c) => c.parent_id === null);
  const previewVideo = videos[previewIndex] ?? "";
  const videoSource = resolveVideoSource(previewVideo);

  useEffect(() => {
    if (!quickState.id || !quickState.name) return;
    if (handledQuickId.current === quickState.id) return;
    handledQuickId.current = quickState.id;

    setCategoryList((current) =>
      current.some((entry) => entry.id === quickState.id)
        ? current
        : [
            ...current,
            {
              id: quickState.id!,
              name: quickState.name!,
              parent_id: quickState.parentId ?? null,
            },
          ],
    );
    setCategoryId(quickState.id);
    setQuickName("");
    setQuickOpen(false);
    router.refresh();
  }, [quickState, router]);

  function openQuickCreate() {
    const selected = categoryList.find((entry) => entry.id === categoryId) ?? null;
    const parent = selected ? (selected.parent_id ?? selected.id) : "";
    setQuickParent(
      roots.some((root) => root.id === parent) ? parent : (roots[0]?.id ?? ""),
    );
    setQuickOpen(true);
  }
  const cleanSizes = normalizeSizes(sizes);
  const cleanColors = colors
    .map((color) => ({
      key: color.key,
      id: color.id,
      name: cleanColorName(color.name),
      image: color.image.trim(),
    }))
    .filter((color) => color.name);
  const hasColors = cleanColors.length > 0;
  const hasSizes = cleanSizes.length > 0;
  const hasMatrix = hasColors || hasSizes;

  const cellStock = (colorKey: string, size: string) =>
    Math.max(0, Math.trunc(Number(cells[cellKey(colorKey, size)] ?? 0) || 0));

  const cleanVariants: VariantPayload[] = !hasMatrix
    ? []
    : hasColors
      ? cleanColors.flatMap((color, colorIndex) =>
          hasSizes
            ? cleanSizes.map((size) => ({
                color: colorIndex,
                size,
                stock: cellStock(color.key, size),
              }) as VariantPayload)
            : [
                {
                  color: colorIndex,
                  size: null,
                  stock: cellStock(color.key, ""),
                } as VariantPayload,
              ],
        )
      : cleanSizes.map((size) => ({
          color: null,
          size,
          stock: cellStock(NO_COLOR_KEY, size),
        }) as VariantPayload);

  const totalVariantStock = cleanVariants.reduce((sum, variant) => sum + variant.stock, 0);

  const cleanColorPayload = cleanColors.map((color) =>
    color.id
      ? { id: color.id, name: color.name, image: color.image }
      : { name: color.name, image: color.image },
  );

  function addSize() {
    setSizes((current) => [...current, ""]);
  }

  function updateSize(index: number, value: string) {
    setSizes((current) => current.map((size, i) => (i === index ? value : size)));
  }

  function removeSize(index: number) {
    setSizes((current) => current.filter((_, i) => i !== index));
  }

  function updateCell(colorKey: string, size: string, value: string) {
    setCells((current) => ({ ...current, [cellKey(colorKey, size)]: value }));
  }

  function addColor() {
    if (colors.length >= MAX_COLORS) {
      setBulkError(`A product can have at most ${MAX_COLORS} colours.`);
      return;
    }
    setBulkError("");
    const key = nextColorKey();
    setColors((current) => [...current, { key, name: "", image: "" }]);
  }

  function updateColor(index: number, patch: Partial<ColorDraft>) {
    setColors((current) => current.map((color, i) => (i === index ? { ...color, ...patch } : color)));
  }

  function removeColor(index: number) {
    setColors((current) => current.filter((_, i) => i !== index));
  }

  function moveColor(index: number, direction: -1 | 1) {
    setColors((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function addColorsFromPhotos(files: FileList | null) {
    if (!files || files.length === 0) return;

    setBulkError("");
    const room = MAX_COLORS - colors.length;
    const picked = Array.from(files).slice(0, Math.max(0, room));
    if (picked.length < files.length) {
      setBulkError(`Only ${MAX_COLORS} colours can be added to one product.`);
    }
    if (picked.length === 0) {
      if (bulkInputRef.current) bulkInputRef.current.value = "";
      return;
    }

    setBulkBusy(true);
    setBulkProgress({ done: 0, total: picked.length });

    const failures: string[] = [];
    let done = 0;

    for (const file of picked) {
      try {
        const uploaded = await uploadImageFile(file);
        const key = nextColorKey();
        setColors((current) => [
          ...current,
          {
            key,
            name: colorNameFromFilename(file.name),
            image: uploaded.url,
          },
        ]);
      } catch (uploadError) {
        failures.push(
          `${file.name}: ${uploadError instanceof Error ? uploadError.message : "upload failed"}`,
        );
      }
      done += 1;
      setBulkProgress({ done, total: picked.length });
    }

    if (failures.length > 0) {
      setBulkError(failures.slice(0, 2).join(" "));
    }
    setBulkBusy(false);
    if (bulkInputRef.current) bulkInputRef.current.value = "";
  }

  return (
    <form action={formAction} className="grid gap-6 xl:grid-cols-[1.55fr_1fr]">
      {product && <input type="hidden" name="id" value={product.id} />}
      <input type="hidden" name="colors" value={JSON.stringify(cleanColorPayload)} />
      <input type="hidden" name="variants" value={JSON.stringify(cleanVariants)} />

      <div className="space-y-6">
        {state.error && (
          <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
            {state.error}
          </div>
        )}

        <section className="card p-5">
          <h2 className="text-[13px] font-semibold text-ink">Basics</h2>

          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="name" className="label">
                Product name
              </label>
              <input
                id="name"
                name="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="input"
                placeholder="e.g. Aurora Chronograph"
                aria-invalid={state.fields?.name ? "true" : undefined}
                required
              />
              <ErrorText message={state.fields?.name} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="sku" className="label">
                  SKU
                </label>
                <input
                  id="sku"
                  name="sku"
                  defaultValue={product?.sku ?? ""}
                  className="input font-mono text-[13px]"
                  placeholder="SNS-W-101"
                  aria-invalid={state.fields?.sku ? "true" : undefined}
                  required
                />
                <ErrorText message={state.fields?.sku} />
              </div>
              <div>
                <label htmlFor="category_id" className="label">
                  Category
                </label>
                <select
                  id="category_id"
                  name="category_id"
                  value={categoryId}
                  onChange={(event) => setCategoryId(event.target.value)}
                  className="input"
                  aria-invalid={state.fields?.category_id ? "true" : undefined}
                  required
                >
                  <option value="">Choose…</option>
                  {roots.map((root) => (
                    <Fragment key={root.id}>
                      <option value={root.id}>{root.name}</option>
                      {categoryList
                        .filter((c) => c.parent_id === root.id)
                        .map((child) => (
                          <option key={child.id} value={child.id}>
                            &nbsp;&nbsp;— {child.name}
                          </option>
                        ))}
                    </Fragment>
                  ))}
                </select>
                <ErrorText message={state.fields?.category_id} />

                {!quickOpen ? (
                  roots.length > 0 ? (
                    <button
                      type="button"
                      onClick={openQuickCreate}
                      className="mt-2 text-[12px] font-medium text-brand hover:underline"
                    >
                      + Add subcategory
                    </button>
                  ) : (
                    <p className="mt-2 text-[11px] text-muted">
                      Create a top-level category first in{" "}
                      <Link href="/admin/categories" className="text-brand hover:underline">
                        Categories
                      </Link>
                      .
                    </p>
                  )
                ) : (
                  <form
                    action={quickAction}
                    className="mt-2 space-y-2 rounded-[6px] border border-line bg-raised p-3"
                  >
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        name="name"
                        value={quickName}
                        onChange={(event) => setQuickName(event.target.value)}
                        className="input h-8 text-[12px]"
                        placeholder="New subcategory name"
                        aria-label="New subcategory name"
                        required
                      />
                      <select
                        name="parent_id"
                        value={quickParent}
                        onChange={(event) => setQuickParent(event.target.value)}
                        className="input h-8 text-[12px]"
                        aria-label="Parent category"
                        required
                      >
                        <option value="">Choose parent…</option>
                        {roots.map((root) => (
                          <option key={root.id} value={root.id}>
                            Under {root.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {quickState.error && (
                      <p className="text-[11px] text-danger">{quickState.error}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="submit"
                        className="btn btn-primary btn-sm"
                        disabled={quickPending}
                      >
                        {quickPending ? "Creating…" : "Create subcategory"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickOpen(false)}
                        className="btn btn-ghost btn-sm"
                      >
                        Cancel
                      </button>
                      <Link
                        href="/admin/categories"
                        className="ml-auto text-[11px] text-muted hover:text-ink"
                      >
                        All categories →
                      </Link>
                    </div>
                  </form>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="description" className="label">
                Description
              </label>
              <textarea
                id="description"
                name="description"
                rows={5}
                defaultValue={product?.description ?? ""}
                className="input"
                placeholder="A short, honest description. What it is, what it is made of, why it lasts."
              />
            </div>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-[13px] font-semibold text-ink">Pricing</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="price" className="label">
                Price (৳)
              </label>
              <input
                id="price"
                name="price"
                type="number"
                min="1"
                step="1"
                defaultValue={product?.price ?? ""}
                className="input tabular-nums"
                placeholder="1690"
                aria-invalid={state.fields?.price ? "true" : undefined}
                required
              />
              <ErrorText message={state.fields?.price} />
            </div>
            <div>
              <label htmlFor="compare_at_price" className="label">
                Compare-at price <span className="font-normal text-muted">(optional)</span>
              </label>
              <input
                id="compare_at_price"
                name="compare_at_price"
                type="number"
                min="1"
                step="1"
                defaultValue={product?.compare_at_price ?? ""}
                className="input tabular-nums"
                placeholder="2890"
              />
              <p className="mt-1 text-[11px] text-muted">
                Shown struck through. Leave blank if there is no discount.
              </p>
            </div>
          </div>

          <div className="mt-4">
            <label htmlFor="notice" className="label">
              Product note <span className="font-normal text-muted">(optional)</span>
            </label>
            <textarea
              id="notice"
              name="notice"
              rows={2}
              maxLength={200}
              defaultValue={product?.notice ?? ""}
              className="input"
              placeholder="e.g. This product has a special 2-year warranty."
              aria-invalid={state.fields?.notice ? "true" : undefined}
            />
            <ErrorText message={state.fields?.notice} />

            <label className="mt-3 flex items-start gap-2 text-[12px] text-ink-soft">
              <input
                type="checkbox"
                name="notice_enabled"
                defaultChecked={product ? product.notice_enabled : true}
                className="h-4 w-4 accent-brand"
              />
              <span>Show this note under the price on the product page.</span>
            </label>

            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Two short lines at most. The note appears only when this box is ticked and the field
              has text.
            </p>
          </div>
        </section>

        <section className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-ink">
              Sizes <span className="font-normal text-muted">(optional)</span>
            </h2>
            <button type="button" onClick={addSize} className="btn btn-secondary btn-sm">
              + Add size
            </button>
          </div>

          <input type="hidden" name="sizes" value={JSON.stringify(cleanSizes)} />

          {sizes.length === 0 ? (
            <p className="mt-3 text-[12px] leading-relaxed text-muted">
              No sizes added — customers order this as a single, one-size product. Add sizes for
              shoes, clothing, rings or anything else that comes in variants.
            </p>
          ) : (
            <>
              <div className="mt-4 space-y-2">
                {sizes.map((size, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <input
                      value={size}
                      onChange={(event) => updateSize(index, event.target.value)}
                      className="input"
                      placeholder={`Size ${index + 1} — e.g. 40, M, 7.5`}
                      aria-label={`Size ${index + 1}`}
                      maxLength={20}
                    />
                    <button
                      type="button"
                      onClick={() => removeSize(index)}
                      className="btn btn-ghost btn-sm shrink-0 text-danger"
                      aria-label={`Remove size ${index + 1}`}
                    >
                      − Remove
                    </button>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-muted">
                Customers must pick one of these before they can add the product to the cart.
                Blank rows are ignored. {cleanSizes.length} size
                {cleanSizes.length === 1 ? "" : "s"} will be saved.
              </p>
            </>
          )}
        </section>

        <section className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-ink">
              Colours <span className="font-normal text-muted">(optional)</span>
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => bulkInputRef.current?.click()}
                disabled={bulkBusy}
                className="btn btn-secondary btn-sm"
              >
                {bulkBusy
                  ? `Uploading ${bulkProgress.done}/${bulkProgress.total}…`
                  : "Add colours from photos"}
              </button>
              <button
                type="button"
                onClick={addColor}
                disabled={bulkBusy}
                className="btn btn-secondary btn-sm"
              >
                + Add colour
              </button>
            </div>
          </div>

          <input
            ref={bulkInputRef}
            type="file"
            accept={IMAGE_ACCEPT}
            multiple
            className="hidden"
            onChange={(event) => void addColorsFromPhotos(event.target.files)}
          />

          {bulkError && (
            <p className="mt-3 rounded-[6px] border border-danger/25 bg-danger-soft px-3 py-2 text-[12px] text-danger">
              {bulkError}
            </p>
          )}

          {colors.length === 0 ? (
            <p className="mt-3 text-[12px] leading-relaxed text-muted">
              No colours yet — customers see one picture. Add a colour for each version of this
              product: upload or paste a photo and name it. Stock is set per colour and size in the
              stock section. Customers click a colour to switch the picture.
            </p>
          ) : (
            <>
              <div className="mt-4 space-y-3">
                {colors.map((color, index) => (
                  <div key={color.key} className="rounded-[8px] border border-line p-3">
                    <div className="flex flex-wrap items-start gap-3">
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-[6px] border border-line bg-raised">
                        <ProductArt name={color.name || "Colour"} image={color.image || null} />
                      </div>

                      <div className="min-w-[220px] flex-1">
                        <label htmlFor={`color-name-${index}`} className="sr-only">
                          Colour {index + 1} name
                        </label>
                        <input
                          id={`color-name-${index}`}
                          value={color.name}
                          onChange={(event) => updateColor(index, { name: event.target.value })}
                          className="input"
                          placeholder="Colour name — e.g. Rose Gold"
                          maxLength={MAX_COLOR_NAME_LENGTH}
                        />
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveColor(index, -1)}
                          disabled={index === 0}
                          className="btn btn-ghost btn-sm px-2"
                          aria-label={`Move colour ${index + 1} up`}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => moveColor(index, 1)}
                          disabled={index === colors.length - 1}
                          className="btn btn-ghost btn-sm px-2"
                          aria-label={`Move colour ${index + 1} down`}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() => removeColor(index)}
                          className="btn btn-ghost btn-sm shrink-0 text-danger"
                          aria-label={`Remove colour ${index + 1}`}
                        >
                          − Remove
                        </button>
                      </div>
                    </div>

                    <div className="mt-3">
                      <ImagePicker
                        id={`color-image-${index}`}
                        label={`Photo for ${color.name || `colour ${index + 1}`}`}
                        value={color.image}
                        onChange={(value) => updateColor(index, { image: value })}
                        compact
                        hint="Upload from this device or paste an image URL."
                      />
                    </div>
                  </div>
                ))}
              </div>

              <p className="mt-3 text-[11px] leading-relaxed text-muted">
                Each colour has its own picture. The first colour is the default shown to
                customers. Blank colour names are ignored. {cleanColors.length} colour
                {cleanColors.length === 1 ? "" : "s"} will be saved.
              </p>
              <ErrorText message={state.fields?.colors} />
            </>
          )}
        </section>

        {hasMatrix && (
          <section className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-ink">
                Stock by{" "}
                {hasColors && hasSizes ? "size and colour" : hasSizes ? "size" : "colour"}
              </h2>
              <span className="text-[12px] font-semibold tabular-nums text-ink">
                {totalVariantStock} total
              </span>
            </div>

            {hasColors && hasSizes ? (
              <div className="mt-4 space-y-4">
                {cleanSizes.map((size) => {
                  const sizeTotal = cleanColors.reduce(
                    (sum, color) => sum + cellStock(color.key, size),
                    0,
                  );
                  return (
                    <div key={size} className="rounded-[8px] border border-line p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[12px] font-semibold text-ink">{size}</p>
                        <span className="text-[11px] tabular-nums text-muted">
                          {sizeTotal} total
                        </span>
                      </div>
                      <div className="mt-2 space-y-1.5">
                        {cleanColors.map((color) => (
                          <label key={color.key} className="flex items-center gap-3">
                            <span
                              className="w-32 truncate text-[12px] text-ink-soft"
                              title={color.name}
                            >
                              {color.name}
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={cells[cellKey(color.key, size)] ?? "0"}
                              onChange={(event) =>
                                updateCell(color.key, size, event.target.value)
                              }
                              className="input h-8 w-24 px-2 text-[12px] tabular-nums"
                              aria-label={`Stock for ${color.name} in size ${size}`}
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : hasColors ? (
              <div className="mt-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12px] font-semibold text-ink">Stock</p>
                  <span className="text-[11px] tabular-nums text-muted">
                    {totalVariantStock} total
                  </span>
                </div>
                <div className="mt-2 space-y-1.5">
                  {cleanColors.map((color) => (
                    <label key={color.key} className="flex items-center gap-3">
                      <span
                        className="w-32 truncate text-[12px] text-ink-soft"
                        title={color.name}
                      >
                        {color.name}
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={cells[cellKey(color.key, "")] ?? "0"}
                        onChange={(event) => updateCell(color.key, "", event.target.value)}
                        className="input h-8 w-24 px-2 text-[12px] tabular-nums"
                        aria-label={`Stock for ${color.name}`}
                      />
                    </label>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-1.5">
                {cleanSizes.map((size) => (
                  <label key={size} className="flex items-center gap-3">
                    <span className="w-32 truncate text-[12px] text-ink-soft">{size}</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={cells[cellKey(NO_COLOR_KEY, size)] ?? "0"}
                      onChange={(event) => updateCell(NO_COLOR_KEY, size, event.target.value)}
                      className="input h-8 w-24 px-2 text-[12px] tabular-nums"
                      aria-label={`Stock for size ${size}`}
                    />
                  </label>
                ))}
              </div>
            )}

            <p className="mt-3 text-[11px] leading-relaxed text-muted">
              Each colour and size pair is saved separately. Cells left at 0 are saved as out of
              stock.
            </p>
          </section>
        )}

        <section className="card p-5">
          <h2 className="text-[13px] font-semibold text-ink">Main picture</h2>
          <div className="mt-4 flex flex-col gap-4 sm:flex-row">
            <div className="h-28 w-28 shrink-0 overflow-hidden border border-line bg-raised">
              <ProductArt name={name || "New product"} image={image || null} />
            </div>
            <div className="flex-1">
              <ImagePicker
                id="image"
                label="Picture"
                value={image}
                onChange={setImage}
                hint="Upload from this device or paste a URL. If left blank, the first colour photo is used as the cover."
              />
              <input type="hidden" name="image" value={image} />
            </div>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-[13px] font-semibold text-ink">
            Videos <span className="font-normal text-muted">(optional, up to 8)</span>
          </h2>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">
            Paste public video links. They are saved with the product in the database — no
            Cloudinary upload.
          </p>

          <div className="mt-4 space-y-3">
            {videos.map((value, index) => (
              <div key={index}>
                <div className="flex gap-2">
                  <input
                    id={`video_url_${index}`}
                    name="video_url"
                    value={value}
                    onChange={(event) =>
                      setVideos((current) =>
                        current.map((entry, i) => (i === index ? event.target.value : entry)),
                      )
                    }
                    onFocus={() => setPreviewIndex(index)}
                    className="input text-[13px]"
                    placeholder="https://www.youtube.com/watch?v=…"
                    aria-label={`Video link ${index + 1}`}
                    aria-invalid={state.fields?.video_url ? "true" : undefined}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setVideos((current) => {
                        const next = current.filter((_, i) => i !== index);
                        return next.length ? next : [""];
                      });
                      setPreviewIndex(0);
                    }}
                    className="btn btn-ghost btn-sm shrink-0 text-danger"
                    aria-label={`Remove video ${index + 1}`}
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (videos.length >= 8) return;
                  setVideos((current) => [...current, ""]);
                  setPreviewIndex(videos.length);
                }}
                disabled={videos.length >= 8}
                className="btn btn-secondary btn-sm"
              >
                + Add another video
              </button>
              <span className="text-[11px] text-muted">
                {videos.filter((entry) => entry.trim()).length}/8
              </span>
            </div>

            <ErrorText message={state.fields?.video_url} />

            <p className="text-[11px] leading-relaxed text-muted">
              YouTube, Facebook, Vimeo, Google Drive (shared as “Anyone with the link”), or a
              direct .mp4 / .webm / .mov link.
            </p>

            {previewVideo &&
              (needsFacebookResolve(previewVideo) ? (
                <p className="rounded-[6px] border border-line bg-raised px-3 py-2 text-[12px] text-muted">
                  Facebook share link — it is converted to the video&apos;s direct link when you
                  save.
                </p>
              ) : videoSource ? (
                <div className="aspect-video overflow-hidden rounded-[6px] border border-line bg-black">
                  <ProductVideoPlayer
                    key={previewVideo}
                    source={videoSource}
                    title={`${name || "Product"} video preview`}
                    poster={image || null}
                    autoStart={false}
                  />
                </div>
              ) : (
                <p className="rounded-[6px] border border-danger/25 bg-danger-soft px-3 py-2 text-[12px] text-danger">
                  That link is not a supported video URL.
                </p>
              ))}
          </div>
        </section>
      </div>

      <aside className="space-y-4 xl:sticky xl:top-20 xl:self-start">
        <section className="card p-5">
          <h2 className="text-[13px] font-semibold text-ink">Visibility</h2>
          <div className="mt-3">
            <label htmlFor="status" className="label">
              Status
            </label>
            <select
              id="status"
              name="status"
              defaultValue={product?.status ?? "active"}
              className="input"
            >
              <option value="active">Active — visible in store</option>
              <option value="draft">Inactive — hidden from store</option>
            </select>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-[13px] font-semibold text-ink">Stock</h2>
          <div className="mt-3 space-y-3">
            {hasMatrix ? (
              <div>
                <p className="label">Quantity on hand</p>
                <div className="input flex items-center justify-between bg-raised tabular-nums text-muted">
                  <span>{totalVariantStock} total</span>
                  <span className="text-[11px]">
                    across {cleanVariants.length} variant
                    {cleanVariants.length === 1 ? "" : "s"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                  Set each quantity in the Stock by{" "}
                  {hasColors && hasSizes ? "size and colour" : hasSizes ? "size" : "colour"}{" "}
                  section. This total is saved automatically.
                </p>
              </div>
            ) : (
              <div>
                <label htmlFor="stock" className="label">
                  Quantity on hand
                </label>
                <input
                  id="stock"
                  name="stock"
                  type="number"
                  min="0"
                  step="1"
                  defaultValue={product?.stock ?? 0}
                  className="input tabular-nums"
                />
              </div>
            )}
            <div>
              <label htmlFor="low_stock_threshold" className="label">
                Low-stock threshold
              </label>
              <input
                id="low_stock_threshold"
                name="low_stock_threshold"
                type="number"
                min="0"
                step="1"
                defaultValue={product?.low_stock_threshold ?? 5}
                className="input tabular-nums"
              />
              <p className="mt-1 text-[11px] text-muted">
                Warn when the total stock falls to this number.
              </p>
            </div>
          </div>
        </section>

        <div className="flex items-center gap-2">
          <Submit />
          <Link href="/admin/products" className="btn btn-ghost">
            Cancel
          </Link>
        </div>

        <p className="text-[11px] leading-relaxed text-muted">
          Changes to stock here are recorded in the stock history as a “correction”.
        </p>
      </aside>
    </form>
  );
}
