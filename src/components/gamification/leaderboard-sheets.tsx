'use client';

import { useEffect, useState } from 'react';
import { Button, ErrorBanner } from '@/components/ui/field';
import { LineIcon } from '@/components/ui/line-icon';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { gamificationMessages } from '@/i18n/messages/gamification';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import {
  downloadLeaderboard, leaderboardFileName, readLeaderboardBreakdown,
  type Leaderboard, type LeaderboardBreakdown, type LeaderboardFormat, type LeaderboardRow,
} from '@/lib/gamification';
import { saveFile } from '@/lib/save-file';
import { GameAvatar, GameName } from './game-person';
import { PeriodPill, periodName } from './leaderboard-period';

/** ***Rincian poin*** (UI-302): one person's points in the period, an action a line, adding up to their total. */
export function BreakdownSheet({ board, row, onClose }: { board: Leaderboard; row: LeaderboardRow | null; onClose: () => void }) {
  const t = useMessages(gamificationMessages);
  const figures = useFigureLanguage();
  const [data, setData] = useState<LeaderboardBreakdown | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const id = row?.membershipId;

  useEffect(() => {
    if (!id) return;
    let live = true;
    setData(null);
    setError(null);
    readLeaderboardBreakdown(board.period, board.from, id)
      .then((next) => { if (live) setData(next); })
      .catch((err) => { if (live) setError(toDisplayError(err)); });
    return () => { live = false; };
  }, [id, board.period, board.from]);

  return (
    <ResponsiveSheet
      open={row !== null}
      title={row?.me ? t.history.breakdownMine : t.history.breakdown}
      onClose={onClose}
      footer={<Button variant="secondary" className="w-full" onClick={onClose}>{t.close}</Button>}
    >
      {row && (
        <>
          <div className="mb-3 flex items-center gap-2.5">
            <GameAvatar person={row} size={40} />
            <div className="min-w-0 flex-1">
              <GameName person={row} className="text-md text-ink" />
              <p className="text-sm text-muted">{t.history.placeIn({ period: periodName(board, figures), n: row.rank })}</p>
            </div>
            <p className="shrink-0 text-right">
              <b className="block text-2xl font-extrabold leading-none text-secondary-ink">{formatNumber(data?.person.points ?? row.points, {}, figures)}</b>
              <span className="text-sm text-muted">{t.points}</span>
            </p>
          </div>
          {error ? <ErrorBanner {...error} /> : !data ? (
            <Skeleton label={t.history.breakdown}><SkeletonBar className="h-40 w-full rounded-2xl" /></Skeleton>
          ) : (
            <ul data-breakdown="" className="rounded-2xl bg-base px-3.5">
              {data.lines.map((line) => (
                <li key={line.source} className="flex items-center justify-between gap-3 border-b border-hairline py-2.5 last:border-b-0">
                  <span className="min-w-0">
                    <span className="block text-md text-ink">{t.source[line.source]}</span>
                    <span className="block text-sm text-muted">{t.history.times({ n: line.count, each: line.each })}</span>
                  </span>
                  <b className="text-row font-bold text-secondary-ink">{formatNumber(line.points, {}, figures)}</b>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2.5 text-sm text-muted">{t.history.closingNote}</p>
        </>
      )}
    </ResponsiveSheet>
  );
}

/** ***Cara peringkat*** (the spec's §6): the order when points are the same, and when a result is final. */
export function RulesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useMessages(gamificationMessages).history;
  const heading = 'mb-1.5 text-sm font-bold text-muted';
  return (
    <ResponsiveSheet open={open} title={t.rules.title} onClose={onClose} footer={<Button variant="secondary" className="w-full" onClick={onClose}>{t.rules.understood}</Button>}>
      <h3 className={heading}>{t.rules.order}</h3>
      <ol className="mb-4 list-decimal space-y-1 pl-5 text-md text-ink">
        {([t.rules.steps.points, t.rules.steps.closings, t.rules.steps.recruits, t.rules.steps.first]).map((step) => <li key={step}>{step}</li>)}
      </ol>
      <h3 className={heading}>{t.rules.when}</h3>
      <ul>
        {(['running', 'provisional', 'final'] as const).map((status) => (
          <li key={status} className="flex items-center gap-3 border-b border-divider py-2.5 last:border-b-0">
            <span className="w-24 shrink-0"><PeriodPill status={status}>{t.status[status]}</PeriodPill></span>
            <span className="text-sm text-muted">{t.rules.statusLine[status]}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 rounded-xl bg-base px-3 py-2.5 text-sm text-ink">{t.rules.late}</p>
      <p className="mt-2.5 text-sm text-muted">{t.rules.notRanked}</p>
    </ResponsiveSheet>
  );
}

/** ***Unduh*** (UI-303): the PDF to share or the Excel to check, for the Owner and the Admins. */
export function DownloadSheet({ board, open, onClose, onSaved }: {
  board: Leaderboard; open: boolean; onClose: () => void; onSaved: (file: string) => void;
}) {
  const t = useMessages(gamificationMessages).history;
  const figures = useFigureLanguage();
  const [format, setFormat] = useState<LeaderboardFormat>('pdf');
  const [stars, setStars] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  useEffect(() => { if (open) setError(null); }, [open]);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const name = leaderboardFileName(board, format);
      saveFile(await downloadLeaderboard(board.period, board.from, format, stars), name);
      onSaved(name);
    } catch (err) {
      setError(toDisplayError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      title={t.downloadTitle({ period: periodName(board, figures) })}
      onClose={onClose}
      footer={(
        <Button className="w-full gap-1.5" disabled={busy} onClick={() => void save()}>
          <LineIcon name="download" className="h-[18px] w-[18px]" />
          {busy ? t.downloading : t.downloadAs[format]}
        </Button>
      )}
    >
      {error && <div className="mb-3"><ErrorBanner {...error} /></div>}
      {board.status !== 'final' && <p className="mb-2.5 rounded-xl bg-pill-amber px-3 py-2.5 text-sm text-pill-amber-ink">{t.notFinal}</p>}
      <fieldset className="space-y-2">
        <legend className="sr-only">{t.format}</legend>
        {(['pdf', 'xlsx'] as const).map((id) => (
          <label
            key={id}
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-[14px] border p-3',
              format === id ? 'border-secondary ring-1 ring-secondary' : 'border-hairline',
            )}
          >
            <input type="radio" name="leaderboard-format" checked={format === id} onChange={() => setFormat(id)} className="mt-0.5 h-5 w-5 shrink-0 accent-secondary" />
            <span>
              <b className="block text-row font-bold text-ink">{t.formats[id].name}</b>
              <span className="block text-sm text-muted">{t.formats[id].line}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {board.period === 'month' && (
        <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-3 px-3 text-md text-ink">
          <input type="checkbox" checked={stars} onChange={(e) => setStars(e.target.checked)} className="h-5 w-5 shrink-0 accent-success" />
          {t.withStars}
        </label>
      )}
    </ResponsiveSheet>
  );
}
