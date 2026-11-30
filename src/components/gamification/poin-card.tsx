'use client';

import Link from 'next/link';
import { NavIcon } from '@/components/ui/nav-icon';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { gamificationMessages } from '@/i18n/messages/gamification';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import { trackFill, type MyPoints } from '@/lib/gamification';
import { TierMedal } from './tier-medal';
import { isDarkTier, TIER_CARD, TIER_FILL, TierSheen } from './tier-style';

/** *Pencapaian*'s address, where the Home card leads (UI-240: *"Poin card → Pencapaian"*). */
export const ACHIEVEMENTS_HREF = '/achievements';

/**
 * **The Poin card** (P19.35-T2 AC-1; UI-240, UI-241 (24 Nov); stop motion P, Q): the tier's colour, its medal and name
 * with *· Poin {year}*, the year's points, and how far to the next tier. **One component**, in two sizes:
 *
 * - `home` — Home's (19.36): a thin bar and *{n} poin lagi ke {next}* with a ›, **the whole card a link to Pencapaian**.
 * - `large` — Pencapaian's: the bigger number and **the five-step tier track** with the medal on the current tier.
 *
 * Every number is the server's (`GET /gamification/me`); the track's thresholds come with them.
 */
export function PoinCard({ view, variant = 'home', className }: { view: MyPoints; variant?: 'home' | 'large'; className?: string }) {
  const t = useMessages(gamificationMessages);
  const figures = useFigureLanguage();
  const n = (value: number) => formatNumber(value, {}, figures);
  const tier = view.tier.code;
  const line = view.next && view.toNext !== null
    ? <>{t.toNextBefore({ n: n(view.toNext) })} <b>{view.next.name}</b></>
    : t.topTier;
  const body = (
    <>
      <TierSheen tier={tier} />
      <span className="relative flex items-center gap-2">
        <TierMedal tier={tier} size={variant === 'large' ? 28 : 26} />
        <b className="text-row font-extrabold">{view.tier.name}</b>
        <span className="text-base opacity-75">{t.pointsYear({ year: view.year })}</span>
      </span>
      <span className="relative mt-0.5 flex items-baseline gap-1.5">
        <span data-points="" className={cn('font-extrabold leading-tight', variant === 'large' ? 'text-[2.375rem]' : 'text-[1.75rem]')}>
          {n(view.points)}
        </span>
        <span className="text-base opacity-85">{t.points}</span>
      </span>
      {variant === 'home' ? (
        <>
          <span aria-hidden="true" className={cn('relative my-2 block h-1.5 overflow-hidden rounded-full', isDarkTier(tier) ? 'bg-card/30' : 'bg-card/60')}>
            <span className={cn('block h-full rounded-full', TIER_FILL[tier])} style={{ width: `${view.percent}%` }} />
          </span>
          <span className="relative flex items-center justify-between text-base opacity-85">
            <span>{line}</span>
            <NavIcon name="ti-chevron-down" className="h-4 w-4 -rotate-90" />
          </span>
        </>
      ) : (
        <>
          <span className="relative text-base opacity-85">{line}</span>
          <TierTrack view={view} />
        </>
      )}
    </>
  );
  const frame = cn(
    'relative block overflow-hidden rounded-[20px] px-4 pb-3 pt-3.5 shadow-sm',
    TIER_CARD[tier],
    className,
  );
  if (variant === 'home') {
    return (
      <Link
        href={ACHIEVEMENTS_HREF}
        data-poin-card={tier}
        aria-label={t.cardLink({ tier: view.tier.name, points: n(view.points) })}
        className={cn(frame, 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus-ring')}
      >
        {body}
      </Link>
    );
  }
  return <section data-poin-card={tier} aria-label={t.cardLink({ tier: view.tier.name, points: n(view.points) })} className={frame}>{body}</section>;
}

/**
 * **The five-step tier track** (UI-241: *"5-step tier track with the medal on the current tier"*): Bronze · Silver · Gold ·
 * Platinum · Diamond with their thresholds, the line filled to the year's points, the medal on the tier held.
 */
export function TierTrack({ view }: { view: Pick<MyPoints, 'tiers' | 'percent' | 'tier'> }) {
  const t = useMessages(gamificationMessages);
  const figures = useFigureLanguage();
  const tier = view.tier.code;
  const fill = trackFill(view);
  return (
    <span className="relative mx-6 mb-1 mt-4 block h-[58px]">
      <span aria-hidden="true" className={cn('absolute inset-x-0 top-[9px] h-1 rounded-full', isDarkTier(tier) ? 'bg-card/30' : 'bg-card/70')} />
      <span aria-hidden="true" className={cn('absolute left-0 top-[9px] h-1 rounded-full', TIER_FILL[tier])} style={{ width: `${fill}%` }} />
      <ol aria-label={t.trackLabel} className="contents">
        {view.tiers.map((step, i) => (
          <li
            key={step.code}
            data-track-step={step.status}
            aria-current={step.status === 'current' ? 'step' : undefined}
            className="absolute top-0 flex w-[58px] -translate-x-1/2 flex-col items-center text-center"
            style={{ left: `${(i / (view.tiers.length - 1)) * 100}%` }}
          >
            {step.status === 'current' ? (
              <TierMedal tier={step.code} size={26} className="-mt-1.5" />
            ) : (
              <span
                aria-hidden="true"
                className={cn(
                  'mt-1 block h-2.5 w-2.5 rounded-full',
                  step.status === 'open' ? TIER_FILL[tier] : isDarkTier(tier) ? 'bg-card/50' : 'bg-card/80',
                )}
              />
            )}
            <b className={cn('mt-1 text-2xs', step.status === 'current' ? 'font-extrabold' : 'font-semibold opacity-80')}>{step.name}</b>
            <span className="text-2xs opacity-75">{formatNumber(step.min, {}, figures)}</span>
          </li>
        ))}
      </ol>
    </span>
  );
}
