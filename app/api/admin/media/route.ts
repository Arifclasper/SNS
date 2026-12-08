import { NextResponse } from "next/server";
import { isAuthed } from "@/lib/auth";
import { uploadImage } from "@/lib/cloudinary";
import { Media } from "@/lib/models";
import { ready } from "@/lib/mongoose";
import {
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_MB,
  UPLOAD_ALLOWED_MIME_TYPES,
} from "@/lib/config";

export const dynamic = "force-dynamic";

// The deployed env file still lists only the original formats, so HEIC/HEIF
// (the default iPhone camera format) is added here explicitly.
const ALLOWED_TYPES = new Set(
  [...UPLOAD_ALLOWED_MIME_TYPES, "image/heic", "image/heif"].map((type) =>
    type.toLowerCase(),
  ),
);

function cleanFilename(name: string, fallback = "image") {
  const base = name.replace(/[^a-zA-Z0-9._ -]+/g, "").trim().slice(0, 120);
  return base || fallback;
}

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function textValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function numberValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

/** Only Cloudinary's own HTTPS delivery URLs may be stored. */
function isCloudinarySecureUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const hostname = url.hostname.toLowerCase();
    return hostname === "res.cloudinary.com" || hostname.endsWith(".cloudinary.com");
  } catch {
    return false;
  }
}

function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

/**
 * Saves the Media row for an asset the browser uploaded straight to
 * Cloudinary. The request must reference a Cloudinary asset, so an arbitrary
 * remote URL cannot be smuggled into the media library.
 */
async function handleDirectUpload(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Could not read the upload details.", 400);
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return jsonError("Could not read the upload details.", 400);
  }

  const payload = body as Record<string, unknown>;
  const publicId = textValue(payload.public_id);
  const secureUrl = textValue(payload.secure_url);
  const resourceType = textValue(payload.resource_type);

  if (
    !publicId ||
    publicId.length > 300 ||
    /[\u0000-\u001f\u007f]/.test(publicId)
  ) {
    return jsonError("The upload is missing a valid public_id.", 400);
  }

  if (!secureUrl || secureUrl.length > 2048 || !isCloudinarySecureUrl(secureUrl)) {
    return jsonError("The upload is missing a valid Cloudinary URL.", 400);
  }

  if (resourceType !== "image" && resourceType !== "video") {
    return jsonError("Unsupported media type.", 415);
  }

  // A supplied delivery URL is only kept when it is also a Cloudinary URL;
  // everything else falls back to the verified secure_url.
  const suppliedUrl = textValue(payload.url);
  const url =
    suppliedUrl && suppliedUrl.length <= 2048 && isCloudinarySecureUrl(suppliedUrl)
      ? suppliedUrl
      : secureUrl;

  const rawFormat = textValue(payload.format).toLowerCase();
  const format = /^[a-z0-9]{1,16}$/.test(rawFormat) ? rawFormat : null;
  const bytes = numberValue(payload.bytes);
  const width = numberValue(payload.width);
  const height = numberValue(payload.height);
  const fallbackName = resourceType === "video" ? "audio" : "image";
  const filename = cleanFilename(
    textValue(payload.original_filename) || publicId.split("/").pop() || fallbackName,
    fallbackName,
  );

  try {
    await ready();
    const media = await Media.create({
      public_id: publicId,
      secure_url: secureUrl,
      url,
      resource_type: resourceType,
      format,
      bytes: bytes ?? 0,
      width: width ?? 0,
      height: height ?? 0,
      original_filename: filename,
      created_at: new Date().toISOString(),
    });

    return NextResponse.json({
      id: String(media._id),
      url: secureUrl,
      filename,
    });
  } catch (error) {
    // A lost response can make the browser retry the metadata save. The
    // public_id is unique, so return the existing row instead of failing.
    if (isDuplicateKey(error)) {
      try {
        const existing = await Media.findOne({ public_id: publicId }).lean();
        if (existing?._id) {
          return NextResponse.json({
            id: String(existing._id),
            url: existing.secure_url || secureUrl,
            filename: existing.original_filename || filename,
          });
        }
      } catch {
        /* Fall through to the generic message. */
      }
    }

    return jsonError("That upload could not be saved. Please try again.", 500);
  }
}

export async function POST(request: Request) {
  if (!(await isAuthed())) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (contentType.startsWith("application/json")) {
    return handleDirectUpload(request);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError("Could not read the upload.", 400);
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return jsonError("Choose an image file.", 400);
  }

  if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
    return jsonError(
      "Use a JPG, PNG, WebP, GIF, AVIF, HEIC or HEIF image.",
      415,
    );
  }

  if (file.size === 0) {
    return jsonError("That file is empty.", 400);
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return jsonError(`Pictures must be ${MAX_UPLOAD_MB} MB or smaller.`, 413);
  }

  const filename = cleanFilename(file.name);
  const buffer = Buffer.from(await file.arrayBuffer());

  let uploaded: Awaited<ReturnType<typeof uploadImage>>;
  try {
    uploaded = await uploadImage(buffer, { filename });
  } catch {
    return jsonError("That picture could not be uploaded. Please try again.", 502);
  }

  try {
    await ready();
    const media = await Media.create({
      public_id: uploaded.public_id,
      secure_url: uploaded.secure_url,
      url: uploaded.url,
      resource_type: uploaded.resource_type ?? "image",
      format: uploaded.format ?? null,
      bytes: uploaded.bytes ?? buffer.byteLength,
      width: uploaded.width ?? 0,
      height: uploaded.height ?? 0,
      original_filename: filename,
      created_at: new Date().toISOString(),
    });

    return NextResponse.json({
      id: String(media._id),
      url: uploaded.secure_url,
      filename,
    });
  } catch {
    return jsonError("That picture could not be saved. Please try again.", 500);
  }
}
