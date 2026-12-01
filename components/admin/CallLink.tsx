import { normalizePhone } from "@/lib/settings";

/**
 * Click-to-call link for admin tables and detail pages. Renders nothing when
 * the stored phone number has no digits, so it can sit beside optional phones.
 */
export function CallLink({
  phone,
  compact = false,
  className = "",
}: {
  phone: string;
  compact?: boolean;
  className?: string;
}) {
  const digits = normalizePhone(phone);
  if (!digits) return null;

  const href = `tel:+${digits}`;
  const label = `Call ${phone}`;
  const icon = (
    <svg
      width={compact ? 14 : 13}
      height={compact ? 14 : 13}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.08 4.18 2 2 0 0 1 4.06 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z" />
    </svg>
  );

  if (compact) {
    return (
      <a
        href={href}
        aria-label={label}
        title={label}
        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-muted transition-colors hover:bg-raised hover:text-ink ${className}`.trim()}
      >
        {icon}
      </a>
    );
  }

  return (
    <a
      href={href}
      aria-label={label}
      title={label}
      className={`btn btn-secondary btn-sm ${className}`.trim()}
    >
      {icon}
      <span className="tabular-nums">{phone}</span>
    </a>
  );
}
