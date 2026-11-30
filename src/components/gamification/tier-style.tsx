import { cn } from '@/lib/cn';
import type { TierCode } from '@/lib/gamification';

/**
 * **A tier's look** (P19.35; R6): Bronze flat beige; Silver and Gold a simple two-colour gradient with black words;
 * **Platinum dark graphite** and **Diamond deep blue** with white words — the two with a soft diagonal sheen, Diamond's
 * with a light sparkle. Tokens only (`tokens.md`, *Gamification tokens*); whole class names, for the compiler.
 */
export const TIER_CARD: Record<TierCode, string> = {
  BRONZE: 'bg-gradient-to-br from-tier-bronze-from to-tier-bronze-to text-ink',
  SILVER: 'bg-gradient-to-br from-tier-silver-from to-tier-silver-to text-ink',
  GOLD: 'bg-gradient-to-br from-tier-gold-from to-tier-gold-to text-ink',
  PLATINUM: 'bg-gradient-to-br from-tier-platinum-from to-tier-platinum-to text-card',
  DIAMOND: 'bg-gradient-to-br from-tier-diamond-from via-tier-diamond-to to-tier-diamond-from text-card',
};

/** The bar, the track's fill and its passed dots: the medal's rim on the light tiers, its face on the dark ones. */
export const TIER_FILL: Record<TierCode, string> = {
  BRONZE: 'bg-tier-bronze-medal-dark',
  SILVER: 'bg-tier-silver-medal-dark',
  GOLD: 'bg-tier-gold-medal-dark',
  PLATINUM: 'bg-tier-platinum-medal',
  DIAMOND: 'bg-tier-diamond-medal',
};

/** The celebration's ground, the tier's colours from light to deep (R6: *"tier-coloured background"*). */
export const TIER_GROUND: Record<TierCode, string> = {
  BRONZE: 'bg-gradient-to-b from-tier-bronze-from via-tier-bronze-medal to-tier-bronze-medal-dark text-ink',
  SILVER: 'bg-gradient-to-b from-tier-silver-from via-tier-silver-to to-tier-silver-medal-dark text-ink',
  GOLD: 'bg-gradient-to-b from-tier-gold-from via-tier-gold-medal to-tier-gold-medal-dark text-ink',
  PLATINUM: 'bg-gradient-to-b from-tier-platinum-medal via-tier-platinum-from to-tier-platinum-to text-card',
  DIAMOND: 'bg-gradient-to-b from-tier-diamond-medal via-tier-diamond-to to-tier-diamond-from text-card',
};

export const isDarkTier = (tier: TierCode) => tier === 'PLATINUM' || tier === 'DIAMOND';

/** The sheen of Platinum and Diamond, and Diamond's sparkle: drawn over the card, never read. */
export function TierSheen({ tier }: { tier: TierCode }) {
  if (!isDarkTier(tier)) return null;
  return (
    <>
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-br from-transparent via-card/20 to-transparent" />
      {tier === 'DIAMOND' && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-0">
          {['right-[18%] top-[22%]', 'right-[30%] top-[66%]', 'right-[8%] top-[55%]', 'right-[40%] top-[14%]'].map((at) => (
            <span key={at} className={cn('absolute h-[3px] w-[3px] rounded-full bg-card/90', at)} />
          ))}
        </span>
      )}
    </>
  );
}
