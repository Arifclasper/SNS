/**
 * Uploads pictures and audio picked from the admin's device. Runs in the
 * browser.
 *
 * Files go straight to Cloudinary with a short-lived signature from
 * `/api/admin/upload-signature`, so phone photos and music tracks are not
 * limited by Vercel's ~4.5 MB function request limit. The existing
 * `/api/admin/media` multipart endpoint remains as a fallback for images.
 */

import {
  AUDIO_ACCEPT as CONFIG_AUDIO_ACCEPT,
  DIRECT_IMAGE_MAX_BYTES,
  DIRECT_IMAGE_MAX_MB,
  MAX_AUDIO_UPLOAD_BYTES,
  MAX_AUDIO_UPLOAD_MB,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_MB,
  UPLOAD_ACCEPT,
} from "./config";

export { MAX_UPLOAD_BYTES };

export type UploadedImage = {
  id?: string;
  url: string;
  filename: string;
};

/**
 * The deployed env may still override `NEXT_PUBLIC_UPLOAD_ACCEPT` with the old
 * list, so HEIC/HEIF are added explicitly. iPhone photos are the main reason
 * direct uploads exist.
 */
function withHeicAccept(value: string): string {
  const types = value
    .split(",")
    .map((type) => type.trim())
    .filter(Boolean);
  for (const type of ["image/heic", "image/heif"]) {
    if (!types.some((entry) => entry.toLowerCase() === type)) types.push(type);
  }
  return types.join(",");
}

export const IMAGE_ACCEPT = withHeicAccept(UPLOAD_ACCEPT);
export const AUDIO_ACCEPT = CONFIG_AUDIO_ACCEPT;

type UploadKind = "image" | "audio";

type UploadSignature = {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  allowedFormats: string;
  resourceType: "image" | "video";
};

type CloudinaryAsset = {
  public_id: string;
  secure_url: string;
  url?: string;
  resource_type?: string;
  format?: string;
  bytes?: number;
  width?: number;
  height?: number;
  original_filename?: string;
};

type DirectStage = "signature" | "cloudinary" | "metadata";

class DirectUploadError extends Error {
  readonly stage: DirectStage;

  constructor(message: string, stage: DirectStage) {
    super(message);
    this.name = "DirectUploadError";
    this.stage = stage;
  }
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

async function readJsonObject(response: Response): Promise<Record<string, unknown>> {
  try {
    const value: unknown = await response.json();
    return typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/** Pulls a human-readable message out of Cloudinary's `{ error: { message } }`. */
function messageOf(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "object" && value !== null && "message" in value) {
    return text((value as { message?: unknown }).message);
  }
  return "";
}

/* ------------------------------ image resizing ----------------------------- */

const SHRINK_THRESHOLD_BYTES = 1.5 * 1024 * 1024;
const MAX_IMAGE_EDGE = 2000;

type DecodedImage = {
  source: CanvasImageSource;
  width: number;
  height: number;
  dispose: () => void;
};

/**
 * Decodes the picked file without uploading it. `createImageBitmap` is faster
 * and handles EXIF rotation, but Safari and some in-app browsers only decode
 * camera photos through an `<img>` element.
 */
async function decodeImage(file: File): Promise<DecodedImage | null> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        dispose: () => bitmap.close?.(),
      };
    } catch {
      // Fall through to the <img> decoder below.
    }
  }

  if (typeof document === "undefined" || typeof URL.createObjectURL !== "function") {
    return null;
  }

  return new Promise<DecodedImage | null>((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const image = document.createElement("img");
    let settled = false;

    const finish = (decoded: DecodedImage | null) => {
      if (settled) return;
      settled = true;
      image.onload = null;
      image.onerror = null;
      if (decoded) {
        resolve(decoded);
      } else {
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      }
    };

    image.onload = () => {
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      if (!width || !height) {
        finish(null);
        return;
      }
      finish({
        source: image,
        width,
        height,
        dispose: () => URL.revokeObjectURL(objectUrl),
      });
    };
    image.onerror = () => finish(null);
    image.src = objectUrl;
  });
}

/**
 * Large camera photos are downscaled in the browser before they are uploaded.
 * That keeps direct uploads quick and lets the multipart fallback stay under
 * the 4 MB server (and Vercel) request limit. GIFs keep their animation.
 */
async function shrinkForUpload(file: File): Promise<File> {
  if (file.type === "image/gif" || file.size <= SHRINK_THRESHOLD_BYTES) return file;
  if (typeof document === "undefined") return file;

  const decoded = await decodeImage(file);
  if (!decoded) return file;

  try {
    const largest = Math.max(decoded.width, decoded.height);
    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(1, largest));
    const width = Math.max(1, Math.round(decoded.width * scale));
    const height = Math.max(1, Math.round(decoded.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return file;

    context.drawImage(decoded.source, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", 0.85);
    });

    if (!blob || blob.size >= file.size) return file;

    const name = `${file.name.replace(/\.[^.]+$/, "") || "photo"}.jpg`;
    return new File([blob], name, { type: "image/jpeg" });
  } catch {
    // Some formats (or older browsers) cannot be re-encoded here. The original
    // file is still uploaded and Cloudinary decides whether it is acceptable.
    return file;
  } finally {
    decoded.dispose();
  }
}

/* ----------------------------- direct Cloudinary ---------------------------- */

async function requestSignature(kind: UploadKind): Promise<UploadSignature> {
  let response: Response;
  try {
    response = await fetch("/api/admin/upload-signature", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind }),
    });
  } catch {
    throw new DirectUploadError(
      "Could not reach the upload service. Check your connection and try again.",
      "signature",
    );
  }

  const data = await readJsonObject(response);

  if (response.status === 401) {
    throw new DirectUploadError("Your admin session has expired. Sign in again.", "signature");
  }

  if (!response.ok) {
    throw new DirectUploadError(
      text(data.error) || "The upload could not be authorised. Please try again.",
      "signature",
    );
  }

  const cloudName = text(data.cloudName);
  const apiKey = text(data.apiKey);
  const signature = text(data.signature);
  const folder = text(data.folder);
  const allowedFormats = text(data.allowedFormats);
  const resourceType = data.resourceType;
  const timestamp = typeof data.timestamp === "number" ? data.timestamp : Number.NaN;

  if (
    !cloudName ||
    !apiKey ||
    !signature ||
    !folder ||
    !allowedFormats ||
    (resourceType !== "image" && resourceType !== "video") ||
    !Number.isFinite(timestamp)
  ) {
    throw new DirectUploadError(
      "The upload service returned an incomplete signature. Please try again.",
      "signature",
    );
  }

  return { cloudName, apiKey, timestamp, signature, folder, allowedFormats, resourceType };
}

async function uploadToCloudinary(file: File, kind: UploadKind): Promise<CloudinaryAsset> {
  const signature = await requestSignature(kind);

  const form = new FormData();
  form.append("file", file);
  form.append("api_key", signature.apiKey);
  form.append("timestamp", String(signature.timestamp));
  form.append("signature", signature.signature);
  form.append("folder", signature.folder);
  form.append("allowed_formats", signature.allowedFormats);
  form.append("use_filename", "true");
  form.append("unique_filename", "true");
  form.append("overwrite", "false");

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(
    signature.cloudName,
  )}/${signature.resourceType}/upload`;

  let response: Response;
  try {
    response = await fetch(endpoint, { method: "POST", body: form });
  } catch {
    throw new DirectUploadError(
      "Could not reach Cloudinary. Check your connection and try again.",
      "cloudinary",
    );
  }

  const data = await readJsonObject(response);

  if (!response.ok) {
    const detail = messageOf(data.error);
    throw new DirectUploadError(
      detail
        ? `Cloudinary could not accept that file. ${detail}`
        : "Cloudinary could not accept that file. Please try again.",
      "cloudinary",
    );
  }

  const publicId = text(data.public_id);
  const secureUrl = text(data.secure_url);
  if (!publicId || !secureUrl) {
    throw new DirectUploadError(
      "Cloudinary did not return a usable file. Please try again.",
      "cloudinary",
    );
  }

  return {
    public_id: publicId,
    secure_url: secureUrl,
    url: text(data.url) || undefined,
    resource_type: text(data.resource_type) || undefined,
    format: text(data.format) || undefined,
    bytes: typeof data.bytes === "number" ? data.bytes : undefined,
    width: typeof data.width === "number" ? data.width : undefined,
    height: typeof data.height === "number" ? data.height : undefined,
    original_filename: text(data.original_filename) || undefined,
  };
}

async function saveMediaRecord(
  file: File,
  asset: CloudinaryAsset,
  kind: UploadKind,
): Promise<UploadedImage> {
  let response: Response;
  try {
    response = await fetch("/api/admin/media", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        public_id: asset.public_id,
        secure_url: asset.secure_url,
        url: asset.url,
        resource_type: asset.resource_type ?? (kind === "audio" ? "video" : "image"),
        format: asset.format ?? null,
        bytes: asset.bytes ?? file.size,
        width: asset.width ?? 0,
        height: asset.height ?? 0,
        original_filename: asset.original_filename || file.name,
      }),
    });
  } catch {
    throw new DirectUploadError(
      "The file reached Cloudinary but its record could not be saved. Please try again.",
      "metadata",
    );
  }

  const data = await readJsonObject(response);

  if (response.status === 401) {
    throw new DirectUploadError("Your admin session has expired. Sign in again.", "metadata");
  }

  if (!response.ok) {
    throw new DirectUploadError(
      text(data.error) || "The upload record could not be saved. Please try again.",
      "metadata",
    );
  }

  return {
    id: text(data.id) || undefined,
    url: text(data.url) || asset.secure_url,
    filename: text(data.filename) || asset.original_filename || file.name,
  };
}

async function uploadDirect(file: File, kind: UploadKind): Promise<UploadedImage> {
  const asset = await uploadToCloudinary(file, kind);
  return saveMediaRecord(file, asset, kind);
}

/* ------------------------------ legacy fallback ----------------------------- */

async function uploadViaServer(file: File): Promise<UploadedImage> {
  const body = new FormData();
  body.append("file", file);

  let response: Response;
  try {
    response = await fetch("/api/admin/media", { method: "POST", body });
  } catch {
    throw new Error("Could not reach the server. Check your connection and try again.");
  }

  const result = await readJsonObject(response);
  const url = text(result.url);

  if (!response.ok || !url) {
    throw new Error(text(result.error) || "Upload failed. Please try again.");
  }

  return {
    id: text(result.id) || undefined,
    url,
    filename: text(result.filename) || file.name,
  };
}

/* --------------------------------- exports --------------------------------- */

export async function uploadImageFile(file: File): Promise<UploadedImage> {
  if (file.size === 0) {
    throw new Error("That photo is empty. Choose another picture.");
  }

  if (file.size > DIRECT_IMAGE_MAX_BYTES) {
    throw new Error(
      `That photo is larger than ${DIRECT_IMAGE_MAX_MB} MB. ` +
        "Choose a smaller picture or export it as JPG first.",
    );
  }

  const prepared = await shrinkForUpload(file);

  try {
    return await uploadDirect(prepared, "image");
  } catch (error) {
    const message = errorMessage(
      error,
      "That photo could not be uploaded. Please try again.",
    );

    // The asset already exists in Cloudinary; retrying through the legacy
    // endpoint would upload a duplicate, so surface the save error instead.
    if (error instanceof DirectUploadError && error.stage === "metadata") {
      throw new Error(message);
    }

    if (prepared.size > MAX_UPLOAD_BYTES) {
      throw new Error(
        `${message} It is also too large for the backup uploader ` +
          `(${MAX_UPLOAD_MB} MB), so try a smaller picture.`,
      );
    }

    try {
      return await uploadViaServer(prepared);
    } catch {
      throw new Error(message);
    }
  }
}

export async function uploadAudioFile(file: File): Promise<UploadedImage> {
  if (file.size === 0) {
    throw new Error("That audio file is empty. Choose another track.");
  }

  if (file.size > MAX_AUDIO_UPLOAD_BYTES) {
    throw new Error(
      `That audio file is larger than ${MAX_AUDIO_UPLOAD_MB} MB. ` +
        "Choose a shorter track or compress it to MP3 first.",
    );
  }

  try {
    return await uploadDirect(file, "audio");
  } catch (error) {
    throw new Error(
      errorMessage(error, "That audio file could not be uploaded. Please try again."),
    );
  }
}
