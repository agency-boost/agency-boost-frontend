import { cn } from '@/lib/cn';
import type { TierCode } from '@/lib/gamification';

/** Each tier's medal: its face and its rim (`tokens.md`, *Gamification tokens*). Whole class names, for the compiler. */
const MEDAL: Record<TierCode, { face: string; rim: string }> = {
  BRONZE: { face: 'fill-tier-bronze-medal', rim: 'fill-tier-bronze-medal-dark' },
  SILVER: { face: 'fill-tier-silver-medal', rim: 'fill-tier-silver-medal-dark' },
  GOLD: { face: 'fill-tier-gold-medal', rim: 'fill-tier-gold-medal-dark' },
  PLATINUM: { face: 'fill-tier-platinum-medal', rim: 'fill-tier-platinum-medal-dark' },
  DIAMOND: { face: 'fill-tier-diamond-medal', rim: 'fill-tier-diamond-medal-dark' },
};

/**
 * **The tier medal** (P19.35; R6: *"ribbon medal in the tier colour"*; stop motion P, Q): two ribbon tails, a rim, a
 * face and a star, drawn in the tier's two tokens. Shared by the Poin card, the tier track and cards, *Naik tier* and the
 * celebration. Decorative unless given a `label`: every place that draws one also writes the tier's name.
 */
export function TierMedal({
  tier, size = 26, label, className,
}: { tier: TierCode; size?: number; label?: string; className?: string }) {
  const { face, rim } = MEDAL[tier];
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-tier-medal={tier}
      className={cn('shrink-0 drop-shadow-sm', className)}
    >
      <path d="M10 2h5l-2 10h-5z" className={rim} />
      <path d="M17 2h5l2 10h-5z" className={rim} opacity=".8" />
      <circle cx="16" cy="20" r="10" className={rim} />
      <circle cx="16" cy="20" r="7.5" className={face} />
      <path d="M16 15.2l1.4 2.9 3.2.4-2.3 2.2.6 3.1-2.9-1.5-2.9 1.5.6-3.1-2.3-2.2 3.2-.4z" className={rim} opacity=".85" />
    </svg>
  );
}
