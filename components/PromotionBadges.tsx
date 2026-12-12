import type { PromotionBadge, PromotionTone } from "@/lib/promotions";

const TONE_CLASSES: Record<PromotionTone, string> = {
  pink: "bg-gradient-to-r from-[#ff7aa8] to-[#e11d48] text-white",
  red: "bg-gradient-to-r from-[#ff8a3d] via-[#ff5a4f] to-[#ff2e63] text-white",
  green: "bg-gradient-to-r from-[#22c55e] to-[#15803d] text-white",
  amber: "bg-gradient-to-r from-[#f59e0b] to-[#b45309] text-white",
  dark: "bg-gradient-to-r from-[#4a1730] to-[#2b1622] text-white",
};

/**
 * Server-rendered promotion badges. Badges stack in the order the promotions
 * helper produced; no client JavaScript is involved.
 */
export function PromotionBadges({
  badges,
  className = "",
}: {
  badges: PromotionBadge[];
  className?: string;
}) {
  if (badges.length === 0) return null;

  return (
    <div
      className={`flex max-w-full flex-col items-end gap-1 ${className}`.trim()}
    >
      {badges.map((badge) => (
        <span
          key={badge.key}
          className={`inline-flex max-w-full items-center gap-1 overflow-hidden rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm ${TONE_CLASSES[badge.tone]}`}
        >
          {badge.emoji && <span aria-hidden="true">{badge.emoji}</span>}
          {badge.label && <span className="min-w-0 truncate">{badge.label}</span>}
        </span>
      ))}
    </div>
  );
}
