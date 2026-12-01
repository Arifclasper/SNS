export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-brand/80">
          Owner console
        </p>
        <h1 className="mt-1 font-display text-[26px] font-semibold tracking-tight text-ink">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-[70ch] text-[13px] leading-relaxed text-muted">
            {description}
          </p>
        )}
        <span className="mt-3 block h-[3px] w-12 rounded-full bg-gradient-to-r from-brand to-brand-soft" />
      </div>
      {action}
    </div>
  );
}
