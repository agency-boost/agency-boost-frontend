'use client';

import { useEffect, useState } from 'react';
import { ErrorBanner } from '@/components/ui/field';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { useMessages } from '@/i18n/language-provider';
import { gamificationMessages } from '@/i18n/messages/gamification';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { readLeaderboard, type Leaderboard, type LeaderboardPeriod } from '@/lib/gamification';
import { useMediaQuery } from '@/lib/use-media-query';
import { LeaderboardRows, Podium } from './podium';

/**
 * ***Leaderboard*** (`/leaderboard`; P19.35-T3 AC-1; UI-242 (24 Nov); R7; stop motion Q, R): *Lainnya › Saya ›
 * Leaderboard* — never in the bottom bar. The title, **Bulan ini · Minggu ini**, **the podium** (#1 raised, with the
 * crown), **the list from #4**, the reader's own row highlighted and always shown. KPM-wide; test accounts and staff
 * admins never appear (the server's). **Laptop**: a 720px reading column, the larger podium.
 */
export function LeaderboardScreen() {
  const t = useMessages(gamificationMessages);
  const [period, setPeriod] = useState<LeaderboardPeriod>('month');
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [reload, setReload] = useState(0);
  const wide = useMediaQuery('desktop');

  useEffect(() => {
    let live = true;
    setBoard(null);
    readLeaderboard(period)
      .then((next) => { if (live) { setBoard(next); setError(null); } })
      .catch((err) => { if (live) setError(toDisplayError(err)); });
    return () => { live = false; };
  }, [period, reload]);

  const tabs = [{ id: 'month', label: t.periods.month }, { id: 'week', label: t.periods.week }];

  return (
    <>
      <div data-leaderboard={period} className="lg:max-w-form">
        <Segmented label={t.periodsLabel} tabs={tabs} active={period} onSelect={(id) => setPeriod(id as LeaderboardPeriod)} phoneLayout="wrap" className="lg:max-w-[360px]">
          {() => (
            <div className="mt-3">
              {error ? (
                <div className="flex flex-col gap-3">
                  <ErrorBanner {...error} />
                  <button type="button" onClick={() => setReload((n) => n + 1)} className="self-start text-md font-bold text-primary-ink">{t.tryAgain}</button>
                </div>
              ) : !board ? (
                <Skeleton label={t.leaderboard} className="flex flex-col gap-3">
                  <SkeletonBar className="h-[190px] w-full rounded-[18px]" />
                  <SkeletonBar className="h-52 w-full rounded-2xl" />
                </Skeleton>
              ) : board.rows.every((r) => r.points === 0) ? (
                <>
                  <p className="py-6 text-center text-md text-muted">{t.leaderboardEmpty}</p>
                  <LeaderboardRows rows={board.rows} me={board.me} from={0} />
                </>
              ) : (
                <div className="flex flex-col gap-3">
                  <Podium rows={board.rows} size={wide ? 'wide' : 'page'} />
                  <LeaderboardRows rows={board.rows} me={board.me} />
                </div>
              )}
            </div>
          )}
        </Segmented>
      </div>
    </>
  );
}
