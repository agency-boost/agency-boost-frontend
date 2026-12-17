'use client';

import { useEffect, useState } from 'react';
import { ErrorBanner } from '@/components/ui/field';
import { NavIcon } from '@/components/ui/nav-icon';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { Toast, useToast } from '@/components/ui/toast';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { gamificationMessages } from '@/i18n/messages/gamification';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatShortDay } from '@/lib/format';
import {
  readLeaderboard, readMonthStars, type Leaderboard, type LeaderboardPeriod, type LeaderboardRow, type MonthStars,
} from '@/lib/gamification';
import { useMediaQuery } from '@/lib/use-media-query';
import { useQuery } from '@/lib/use-query';
import { PeriodPill, PeriodRow } from './leaderboard-period';
import { BreakdownSheet, DownloadSheet, RulesSheet } from './leaderboard-sheets';
import { LeaderboardRows, Podium } from './podium';
import { BintangKpm } from './recognitions';

const PERIODS: readonly LeaderboardPeriod[] = ['week', 'month', 'year'];

/**
 * ***Leaderboard*** (`/leaderboard`; P19.35-T3 AC-1; UI-242 (24 Nov); R7; its history, UI-300 to UI-304, 2026-12-17). The
 * title and *Unduh* are the page's; **Minggu ini · Bulan ini · Tahun ini**; **‹ the period ›** with its status — *Berjalan*, *Sementara*,
 * *Final*; the podium, the list from #4, and a month's *Bintang KPM*. Laptop: a 720px reading column, the larger podium.
 *
 * - **Who opens whose points** is the server's answer (`breakdown`): their own, or everybody's for the Owner and the Admins.
 * - `?on=2026-11-01` opens that month and `&unduh=1` the download over it: the Overview's *Juara bulan lalu*.
 */
export function LeaderboardScreen({ downloading, onDownloading, onCanDownload }: {
  downloading: boolean; onDownloading: (open: boolean) => void;
  /** Whether the period shown has a file this reader may have: the page draws *Unduh* on its title row. */
  onCanDownload: (can: boolean) => void;
}) {
  const t = useMessages(gamificationMessages);
  const figures = useFigureLanguage();
  const query = useQuery();
  const [asked, setAsked] = useState<{ period: LeaderboardPeriod; on: string | null }>(
    () => ({ period: 'month', on: typeof query.on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(query.on) ? query.on : null }),
  );
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [stars, setStars] = useState<MonthStars | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(true);
  const [reload, setReload] = useState(0);
  const [person, setPerson] = useState<LeaderboardRow | null>(null);
  const [rules, setRules] = useState(false);
  const { toast, show } = useToast();
  const wide = useMediaQuery('desktop');

  useEffect(() => {
    let live = true;
    setBusy(true);
    setError(null);
    readLeaderboard(asked.period, asked.on)
      .then((next) => { if (live) setBoard(next); })
      .catch((err) => { if (live) setError(toDisplayError(err)); })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [asked, reload]);

  // The month's *Bintang KPM*, under its own ranking; a read that fails leaves the ranking as it is.
  const month = board?.period === 'month' && board.status !== 'empty' ? board.from.slice(0, 7) : null;
  useEffect(() => {
    setStars(null);
    if (!month) return;
    let live = true;
    readMonthStars(month).then((next) => { if (live) setStars(next); }).catch(() => undefined);
    return () => { live = false; };
  }, [month]);

  const canDownload = board?.canExport === true && board.rows.length > 0;
  useEffect(() => { onCanDownload(canDownload); }, [canDownload, onCanDownload]);

  const canOpen = (row: LeaderboardRow) => board?.breakdown === 'all' || row.me;
  const open = { canOpen, onOpen: setPerson };

  return (
    <>
      <div data-leaderboard={asked.period} className="lg:max-w-form">
        <Segmented
          label={t.periodsLabel}
          tabs={PERIODS.map((id) => ({ id, label: t.periods[id] }))}
          active={asked.period}
          onSelect={(id) => setAsked({ period: id as LeaderboardPeriod, on: null })}
          phoneLayout="wrap"
          panelClassName="mt-0"
        >
          {() => (error ? (
            <div className="mt-3 flex flex-col gap-3">
              <ErrorBanner {...error} />
              <button type="button" onClick={() => setReload((n) => n + 1)} className="min-h-11 self-start text-md font-bold text-primary-ink">{t.tryAgain}</button>
            </div>
          ) : !board ? (
            <Skeleton label={t.leaderboard} className="mt-3 flex flex-col gap-3">
              <SkeletonBar className="mx-auto h-11 w-48 rounded-pill" />
              <SkeletonBar className="h-[190px] w-full rounded-[18px]" />
              <SkeletonBar className="h-52 w-full rounded-2xl" />
            </Skeleton>
          ) : (
            <div aria-busy={busy} className={cn('transition-opacity', busy && 'opacity-50')}>
              <PeriodRow board={board} busy={busy} onGo={(on) => setAsked({ period: board.period, on })} onInfo={() => setRules(true)} />
              {board.rows.length === 0 ? (
                <div data-empty="" className="mt-3 rounded-[18px] bg-card px-5 py-7 text-center">
                  <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-base text-muted"><NavIcon name="ti-trophy" className="h-6 w-6" /></span>
                  <p className="text-lg font-bold text-navy">{board.status === 'empty' ? t.history.noData : t.leaderboardEmpty}</p>
                  {board.status === 'empty' && board.startedOn && (
                    <p className="mt-1 text-sm text-muted">{t.history.startedOn({ day: formatShortDay(board.startedOn, { year: true }, figures) })}</p>
                  )}
                </div>
              ) : (
                <div className="mt-2 flex flex-col gap-3">
                  <Podium rows={board.rows} size={wide ? 'wide' : 'page'} {...open} />
                  <LeaderboardRows rows={board.rows} me={board.me} {...open} />
                </div>
              )}
              {stars && stars.month === month && (
                <BintangKpm data={stars} wide className="mt-5" status={<PeriodPill status={stars.status}>{t.history.status[stars.status]}</PeriodPill>} />
              )}
            </div>
          ))}
        </Segmented>
      </div>
      {board && <BreakdownSheet board={board} row={person} onClose={() => setPerson(null)} />}
      <RulesSheet open={rules} onClose={() => setRules(false)} />
      {board && canDownload && (
        <DownloadSheet
          board={board}
          open={downloading}
          onClose={() => onDownloading(false)}
          onSaved={(file) => { onDownloading(false); show(t.history.saved({ file })); }}
        />
      )}
      <Toast toast={toast} />
    </>
  );
}
