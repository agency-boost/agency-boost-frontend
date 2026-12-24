'use client';

import { useCallback, useEffect, useState } from 'react';
import { OfficeEntryCard } from '@/components/office-game/office-entry-lazy';
import { ErrorBanner } from '@/components/ui/field';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { useMessages } from '@/i18n/language-provider';
import { gamificationMessages } from '@/i18n/messages/gamification';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { readMyPoints, type MyPoints } from '@/lib/gamification';
import { EarnRules, PointsHistoryList, TierCards } from './achievement-tabs';
import { PoinCard } from './poin-card';
import { StreakSheet } from './streak-sheet';
import { StreakStrip } from './streak-strip';

type Tab = 'history' | 'tiers' | 'how';

/**
 * ***Pencapaian*** (`/achievements`; P19.35-T2; UI-241 (24 Nov); R4–R6; stop motion Q, R): *Lainnya › Saya ›
 * Pencapaian*, and where Home's Poin card leads.
 *
 * - **The Poin card**, large — the five-step tier track with the medal on the current tier — and **the streak strip**,
 *   the same component as Home's (its sheet opens from it); then **Riwayat · Tier · Cara**.
 * - **Phone**: one column. **Tablet** (768–1023): the card and the strip side by side on top. **Laptop** (≥ 1024): the
 *   card and the strip in a left column that stays in place, the tabs and their content on the right; the tier cards
 *   two per row.
 *
 * Everybody with a membership (`gamification:read`); the server answers the reader's own.
 */
export function AchievementsScreen() {
  const t = useMessages(gamificationMessages);
  const [view, setView] = useState<MyPoints | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [reload, setReload] = useState(0);
  const [tab, setTab] = useState<Tab>('history');
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    let live = true;
    readMyPoints()
      .then((next) => { if (live) { setView(next); setError(null); } })
      .catch((err) => { if (live) setError(toDisplayError(err)); });
    return () => { live = false; };
  }, [reload]);
  const again = useCallback(() => setReload((n) => n + 1), []);

  const tabs = [
    { id: 'history', label: t.tabs.history },
    { id: 'tiers', label: t.tabs.tiers },
    { id: 'how', label: t.tabs.how },
  ];

  return (
    <>
      {error && !view ? (
        <div className="flex flex-col gap-3">
          <ErrorBanner {...error} />
          <button type="button" onClick={again} className="self-start text-md font-bold text-primary-ink">{t.tryAgain}</button>
        </div>
      ) : !view ? (
        <Skeleton label={t.achievements} className="flex flex-col gap-2 lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-5">
          <div className="flex flex-col gap-2 md:max-lg:grid md:max-lg:grid-cols-2">
            <SkeletonBar className="h-[190px] w-full rounded-[20px]" />
            <SkeletonBar className="h-[60px] w-full rounded-2xl" />
          </div>
          <div className="flex flex-col gap-3">
            <SkeletonBar className="h-11 w-full" />
            <SkeletonBar className="h-48 w-full" />
          </div>
        </Skeleton>
      ) : (
        <div data-achievements="" className="flex flex-col gap-3 lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start lg:gap-5">
          <div className="flex flex-col gap-2 md:max-lg:grid md:max-lg:grid-cols-2 md:max-lg:items-stretch lg:sticky lg:top-4">
            <PoinCard view={view} variant="large" />
            <StreakStrip streak={view.streak} variant="achievements" onOpen={() => setSheet(true)} className="md:max-lg:h-full" />
            <OfficeEntryCard points={view} className="md:max-lg:col-span-2" />
          </div>
          <div className="min-w-0">
            <Segmented label={t.tabsLabel} tabs={tabs} active={tab} onSelect={(id) => setTab(id as Tab)} phoneLayout="wrap">
              {(active) => (
                <div className="mt-3">
                  {active === 'history' && <PointsHistoryList />}
                  {active === 'tiers' && <TierCards view={view} />}
                  {active === 'how' && <EarnRules />}
                </div>
              )}
            </Segmented>
          </div>
        </div>
      )}
      <StreakSheet open={sheet} onClose={() => setSheet(false)} />
    </>
  );
}
