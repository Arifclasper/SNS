"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { saveReview, type AdminState } from "@/app/admin/actions";
import { ImagePicker } from "@/components/admin/ImagePicker";
import type { Review } from "@/lib/types";

const MAX_REVIEW_PHOTOS = 4;

function initials(name: string) {
  return name
    .replace(/[^a-zA-Z0-9 ]/g, "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

function Submit({ editing }: { editing: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>
      {pending ? "Saving…" : editing ? "Save changes" : "Add review"}
    </button>
  );
}

export function ReviewForm({ review }: { review?: Review }) {
  const [state, formAction] = useActionState<AdminState, FormData>(saveReview, {});
  const [rating, setRating] = useState(review?.rating ?? 5);
  const [name, setName] = useState(review?.name ?? "");
  const [image, setImage] = useState(review?.image ?? "");
  const [photos, setPhotos] = useState<string[]>(review?.images ?? []);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageError(false);
  }, [image]);

  function addPhoto() {
    setPhotos((current) =>
      current.length >= MAX_REVIEW_PHOTOS ? current : [...current, ""],
    );
  }

  function updatePhoto(index: number, value: string) {
    setPhotos((current) =>
      current.map((photo, photoIndex) => (photoIndex === index ? value : photo)),
    );
  }

  function removePhoto(index: number) {
    setPhotos((current) => current.filter((_, photoIndex) => photoIndex !== index));
  }

  const trimmedImage = image.trim();
  const showPreviewImage = trimmedImage.length > 0 && !imageError;
  const initialsText = initials(name) || "?";

  return (
    <form action={formAction} className="space-y-4">
      {review && <input type="hidden" name="id" value={review.id} />}
      <input type="hidden" name="image" value={image} />
      <input type="hidden" name="rating" value={rating} />

      {state.error && (
        <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-3 py-2 text-[12px] text-danger">
          {state.error}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="review_name" className="label">
            Customer name
          </label>
          <input
            id="review_name"
            name="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="input text-[13px]"
            placeholder="e.g. Ayesha R."
            autoComplete="off"
            required
          />
        </div>

        <div>
          <span className="label">Rating</span>
          <div className="flex h-10 items-center gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                className={`text-[24px] leading-none transition-transform hover:scale-110 ${
                  star <= rating ? "text-warning" : "text-line-strong"
                }`}
                aria-label={`${star} star${star === 1 ? "" : "s"}`}
              >
                ★
              </button>
            ))}
            <span className="ml-2 text-[11px] text-muted">{rating} / 5</span>
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="review_text" className="label">
          Review text
        </label>
        <textarea
          id="review_text"
          name="text"
          rows={4}
          defaultValue={review?.text ?? ""}
          className="input text-[13px]"
          placeholder="What did the customer say?"
          required
        />
      </div>

      <ImagePicker
        id="review_image"
        label="Customer photo (optional)"
        value={image}
        onChange={setImage}
        hint="Upload a photo or paste an image URL. Leave blank to show initials."
      />

      <div className="flex items-center gap-3 rounded-[10px] border border-line bg-raised/70 p-3">
        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border border-line bg-brand-soft">
          {showPreviewImage ? (
            <img
              src={trimmedImage}
              alt=""
              className="h-full w-full object-cover"
              onError={() => setImageError(true)}
            />
          ) : (
            <span
              aria-hidden="true"
              className="flex h-full w-full items-center justify-center text-[15px] font-semibold text-brand"
            >
              {initialsText}
            </span>
          )}
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
            Reviewer photo preview
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">
            {showPreviewImage
              ? "Shown as a round avatar beside the review."
              : trimmedImage
                ? "That image could not be loaded — the reviewer's initials will be shown instead."
                : "Your photo preview appears here. Without a photo we show the reviewer's initials."}
          </p>
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="label">Review photos (optional)</span>
            <p className="text-[11px] leading-relaxed text-muted">
              Add up to {MAX_REVIEW_PHOTOS} photos for the review gallery.
            </p>
          </div>
          <button
            type="button"
            onClick={addPhoto}
            disabled={photos.length >= MAX_REVIEW_PHOTOS}
            className="btn btn-secondary btn-sm disabled:opacity-50"
          >
            + Add photo
          </button>
        </div>

        {photos.length > 0 ? (
          <div className="mt-3 space-y-3">
            {photos.map((photo, index) => (
              <div
                key={index}
                className="rounded-[10px] border border-line bg-raised/50 p-3"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                    Photo {index + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removePhoto(index)}
                    className="text-[11px] font-medium text-danger hover:underline"
                  >
                    Remove
                  </button>
                </div>
                <ImagePicker
                  id={`review_photo_${index}`}
                  label={`Review photo ${index + 1}`}
                  value={photo}
                  onChange={(value) => updatePhoto(index, value)}
                  compact
                  hint="Shown in the homepage review gallery."
                />
                {photo.trim() && <input type="hidden" name="images" value={photo} />}
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-[12px] text-muted">
            No photos added. The review will show just the avatar and text.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Link href="/admin/reviews" className="btn btn-secondary btn-sm">
          Cancel
        </Link>
        <Submit editing={Boolean(review)} />
      </div>
    </form>
  );
}
