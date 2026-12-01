"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { saveAdminProfile, type AdminState } from "@/app/admin/actions";
import { AdminImage } from "@/components/admin/AdminImage";
import { ImagePicker } from "@/components/admin/ImagePicker";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Save profile"}
    </button>
  );
}

export function AdminProfileForm({
  adminName,
  adminAvatar,
}: {
  adminName: string;
  adminAvatar: string;
}) {
  const [state, formAction] = useActionState<AdminState, FormData>(
    saveAdminProfile,
    {},
  );
  const [name, setName] = useState(adminName);
  const [avatar, setAvatar] = useState(adminAvatar);

  const initial = (name.trim() || adminName.trim()).slice(0, 1).toUpperCase() || "O";

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <div className="rounded-[6px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {state.error}
        </div>
      )}

      {state.ok && (
        <div className="rounded-[6px] border border-success/25 bg-success-soft px-4 py-3 text-[13px] text-success">
          {state.ok}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-4 rounded-[12px] border border-line bg-raised/60 p-4">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink font-display text-[22px] font-semibold text-white ring-2 ring-brand-soft">
          <AdminImage
            src={avatar}
            alt={name.trim() || "Admin profile picture"}
            className="h-full w-full object-cover"
            fallback={initial}
          />
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-ink">Profile preview</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
            This is how you appear in the owner console and on the dashboard.
          </p>
        </div>
      </div>

      <div>
        <label htmlFor="admin_name" className="label">
          Your name
        </label>
        <input
          id="admin_name"
          name="admin_name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="input"
          placeholder="e.g. Ayesha"
          autoComplete="name"
          required
        />
        <p className="mt-1 text-[11px] text-muted">
          Shown as the greeting on the dashboard and in the top bar.
        </p>
      </div>

      <div>
        <ImagePicker
          id="admin_avatar"
          label="Profile picture"
          value={avatar}
          onChange={setAvatar}
          hint="Upload a photo or paste an image URL."
        />
        <input type="hidden" name="admin_avatar" value={avatar} />
      </div>

      <Submit />
    </form>
  );
}
