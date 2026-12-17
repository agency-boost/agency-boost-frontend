'use client';

import { useState, type ReactNode } from 'react';
import { NavIcon } from '@/components/ui/nav-icon';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { gamificationMessages } from '@/i18n/messages/gamification';
import { cn } from '@/lib/cn';
import { formatMonthLong } from '@/lib/format';
import { byNewTier, RECOGNITION_ORDER, type Recognitions } from '@/lib/gamification';
import { GameAvatar, GameName } from './game-person';
import { TierMedal } from './tier-medal';

/** How many people the *Naik tier* card shows before *Semua ({n})* (R8: *"Show 4"*). */
export const NAIK_TIER_PREVIEW = 4;

/**
 * ***Bintang KPM · {month}*** (P19.35-T1 AC-4; R8; UI-243 (24 Nov); stop motion P, R): **six navy tiles**, three by two
 * — six in a row on a tablet (`wide`; a laptop's column keeps three by two, section R) — each the recognition's name in light orange, the winner's photo, NAME and their
 * number. The running month, the 1st to today; a recognition nobody has won yet says *Belum ada*. Home places it (19.36).
 */
export function BintangKpm({ data, wide = false, status, className }: {
  data: Pick<Recognitions, 'month' | 'recognitions'>; wide?: boolean; status?: ReactNode; className?: string;
}) {
  const t = useMessages(gamificationMessages);
  const figures = useFigureLanguage();
  const byCode = new Map(data.recognitions.map((r) => [r.code, r]));
  const title = t.stars({ month: formatMonthLong(data.month, figures) });
  return (
    <section aria-label={title} className={className}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-row font-bold text-ink">{title}</h2>
        {status}
      </div>
      {/* P19.36-T1 AC-4 (UI-243, section R): six in a row on a tablet only — a laptop's right column keeps three by two. */}
      <ul className={cn('grid grid-cols-3 gap-2', wide && 'md:max-lg:grid-cols-6')}>
        {RECOGNITION_ORDER.map((code) => {
          const r = byCode.get(code);
          return (
            <li
              key={code}
              data-recognition={code}
              className="flex min-w-0 flex-col items-center rounded-2xl bg-gradient-to-b from-secondary to-secondary-hover px-2 pb-3 pt-2.5 text-center text-secondary-contrast"
            >
              <span className="flex min-h-[26px] items-center text-2xs font-bold leading-tight text-on-secondary-accent">{t.recognition[code]}</span>
              {r?.winner ? (
                <>
                  <GameAvatar person={r.winner} size={42} onNavy className="my-1.5 ring-2 ring-on-secondary-accent" />
                  <span className="min-h-[28px] w-full text-2xs leading-tight"><GameName person={r.winner} clamp onNavy /></span>
                  <b className="mt-1 text-row font-extrabold">{t.value[code]({ n: r.value })}</b>
                </>
              ) : (
                <span className="my-auto py-6 text-sm text-secondary-muted">{t.nobodyYet}</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * ***Naik tier · {month}*** (R8; UI-243 (24 Nov)): one navy card, four people in a row — the photo with the new tier's
 * medal pinned on it, the NAME, the tier in light orange — and *Semua ({n}) ›*, which opens **the sheet grouped by new
 * tier**. Home places it (19.36).
 */
export function NaikTierCard({ data, className }: { data: Recognitions; className?: string }) {
  const t = useMessages(gamificationMessages);
  const figures = useFigureLanguage();
  const [all, setAll] = useState(false);
  const month = formatMonthLong(data.month, figures);
  const title = t.naikTier({ month });
  const people = data.naikTier.people;
  return (
    <section aria-label={title} className={className}>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-row font-bold text-ink">{title}</h2>
        {data.naikTier.total > 0 && (
          <button
            type="button"
            onClick={() => setAll(true)}
            aria-haspopup="dialog"
            className="flex min-h-11 items-center gap-0.5 text-md font-semibold text-primary-ink"
          >
            {t.naikAll({ n: data.naikTier.total })}
            <NavIcon name="ti-chevron-down" className="h-4 w-4 -rotate-90" />
          </button>
        )}
      </div>
      {people.length === 0 ? (
        <p className="rounded-2xl bg-gradient-to-b from-secondary to-secondary-hover px-3 py-4 text-center text-base text-secondary-muted">{t.naikEmpty}</p>
      ) : (
        <ul className="grid grid-cols-4 gap-1.5 rounded-2xl bg-gradient-to-b from-secondary to-secondary-hover px-2.5 py-3">
          {people.slice(0, NAIK_TIER_PREVIEW).map((p) => (
            <li key={p.membershipId} data-raised={p.tier.code} className="flex min-w-0 flex-col items-center text-center">
              <span className="relative">
                <GameAvatar person={p} size={40} onNavy className="ring-2 ring-on-secondary-accent" />
                <span className="absolute -bottom-1 -right-1.5 flex"><TierMedal tier={p.tier.code} size={20} /></span>
              </span>
              <span className="mt-1.5 min-h-[25px] w-full text-2xs leading-tight text-secondary-contrast"><GameName person={p} clamp onNavy /></span>
              <span className="text-2xs font-bold text-on-secondary-accent">{p.tier.name}</span>
            </li>
          ))}
        </ul>
      )}
      <ResponsiveSheet open={all} title={title} onClose={() => setAll(false)}>
        {byNewTier(people).map((group) => (
          <section key={group.tier.code} aria-label={group.tier.name} className="mb-2">
            <h3 className="mb-1 mt-2.5 flex items-center gap-2 text-md font-bold text-ink">
              <TierMedal tier={group.tier.code} size={22} />
              {t.naikGroup({ tier: group.tier.name, n: group.people.length })}
            </h3>
            <ul>
              {group.people.map((p) => (
                <li key={p.membershipId} className="flex min-h-12 items-center gap-2.5 border-b border-divider py-1.5 last:border-b-0">
                  <GameAvatar person={p} size={36} />
                  <GameName person={p} className="text-md text-ink" />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </ResponsiveSheet>
    </section>
  );
}
