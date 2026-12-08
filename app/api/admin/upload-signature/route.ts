import { NextResponse } from "next/server";
import { isAuthed } from "@/lib/auth";
import { cloudinary, cloudinaryUploadCredentials } from "@/lib/cloudinary";
import { CLOUDINARY_FOLDER } from "@/lib/config";

export const dynamic = "force-dynamic";

/**
 * Signed direct-to-Cloudinary uploads.
 *
 * The browser posts the file straight to Cloudinary, avoiding the ~4.5 MB
 * request limit of a serverless function. Only the signature (and public
 * cloud name / API key) is handed to the admin; the API secret stays here.
 */
const SIGNATURE_KINDS = {
  image: {
    allowedFormats: "jpg,jpeg,png,webp,gif,avif,heic,heif",
    resourceType: "image",
  },
  audio: {
    allowedFormats: "mp3,m4a,aac,ogg,wav,webm",
    resourceType: "video",
  },
} as const;

type SignatureKind = keyof typeof SIGNATURE_KINDS;

function isSignatureKind(value: unknown): value is SignatureKind {
  return value === "image" || value === "audio";
}

export async function POST(request: Request) {
  if (!(await isAuthed())) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Could not read the upload request." },
      { status: 400 },
    );
  }

  const kind =
    typeof body === "object" && body !== null && "kind" in body
      ? (body as { kind?: unknown }).kind
      : undefined;

  if (!isSignatureKind(kind)) {
    return NextResponse.json(
      { error: 'Choose an upload kind of "image" or "audio".' },
      { status: 400 },
    );
  }

  const { cloudName, apiKey, apiSecret } = cloudinaryUploadCredentials();
  if (!cloudName || !apiKey || !apiSecret) {
    return NextResponse.json(
      { error: "Cloudinary is not configured on the server." },
      { status: 500 },
    );
  }

  const { allowedFormats, resourceType } = SIGNATURE_KINDS[kind];
  const timestamp = Math.floor(Date.now() / 1000);

  // `resource_type` is deliberately not signed: it selects the Cloudinary
  // endpoint (/image/upload or /video/upload) instead of an upload parameter.
  const params = {
    timestamp,
    folder: CLOUDINARY_FOLDER,
    allowed_formats: allowedFormats,
    use_filename: true,
    unique_filename: true,
    overwrite: false,
  };

  const signature = cloudinary.utils.api_sign_request(params, apiSecret);

  return NextResponse.json({
    cloudName,
    apiKey,
    timestamp,
    signature,
    folder: CLOUDINARY_FOLDER,
    allowedFormats,
    resourceType,
  });
}
