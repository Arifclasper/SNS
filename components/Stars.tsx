export function Stars({
  rating,
  className = "text-[13px]",
}: {
  rating: number;
  className?: string;
}) {
  const value = Math.min(5, Math.max(0, Math.round(Number(rating) || 0)));

  return (
    <span
      className={`inline-flex items-center gap-0.5 ${className}`}
      aria-label={`${value} out of 5 stars`}
    >
      {Array.from({ length: 5 }, (_, index) => (
        <span
          key={index}
          aria-hidden="true"
          className={index < value ? "text-warning" : "text-line-strong"}
        >
          ★
        </span>
      ))}
    </span>
  );
}
