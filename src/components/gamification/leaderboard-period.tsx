'use client';

import { LineIcon } from '@/components/ui/line-icon';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { gamificationMessages } from '@/i18n/messages/gamification';
import { cn } from '@/lib/cn';
import { formatDayRange, formatMonthLong, formatShortDay } from '@/lib/format';
import type { Leaderboard, LeaderboardStatus, PeriodSpan } from '@/lib/gamification';
import type { Language } from '@/i18n/language';

/** *November 2026* · *23 – 29 Nov 2026* · *2026*. */
export function periodName(span: Pick<PeriodSpan, 'period' | 'from' | 'to'>, language: Language): string {
  const year = span.from.slice(0, 4);
  if (span.period === 'year') return year;
  if (span.period === 'month') return `${formatMonthLong(span.from.slice(0, 7), language)} ${year}`;
  return formatDayRange(span.from, span.to, language);
}

const TONE: Record<LeaderboardStatus, string> = {
  running: 'bg-pill-blue text-pill-blue-ink',
  provisional: 'bg-pill-amber text-pill-amber-ink',
  final: 'bg-pill-green text-pill-green-ink',
  empty: 'bg-pill-grey text-pill-grey-ink',
};

/** A period's status in one word, or — `long` — with its dates (UI-301). */
export function PeriodPill({ status, children }: { status: LeaderboardStatus; children: React.ReactNode }) {
  return (
    <span data-period-status={status} className={cn('inline-flex min-h-[22px] items-center gap-1 whitespace-nowrap rounded-pill px-2.5 text-2xs font-bold', TONE[status])}>
      {status === 'final' && <LineIcon name="check" className="h-3 w-3 stroke-[3]" />}
      {children}
    </span>
  );
}

/**
 * **The period row** (UI-300; the mockup's `.per`): ‹ · the period's name and ⓘ, its status under it · ›. No card around it.
 * An arrow is 44px to tap and 34px to see, and faint at the oldest and the running period.
 */
export function PeriodRow({ board, busy, onGo, onInfo }: {
  board: Leaderboard; busy: boolean; onGo: (on: string) => void; onInfo: () => void;
}) {
  const t = useMessages(gamificationMessages);
  const figures = useFigureLanguage();
  const day = (d: string) => formatShortDay(d, {}, figures);
  const status = {
    running: t.history.running[board.period]({ from: Number(board.from.slice(8)), to: day(board.today) }),
    provisional: t.history.provisionalUntil({ day: day(board.finalOn) }),
    final: t.history.finalSince({ day: day(board.finalOn) }),
    empty: t.history.noData,
  }[board.status];
  const arrow = (to: string | null, label: string, icon: 'chevronLeft' | 'chevronRight') => (
    <button
      type="button"
      aria-label={label}
      disabled={to === null || busy}
      onClick={() => to && onGo(to)}
      className={cn('group flex h-11 w-11 shrink-0 items-center justify-center text-navy', to === null && 'opacity-30')}
    >
      <span className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-card group-enabled:group-hover:bg-hover-row">
        <LineIcon name={icon} className="h-[18px] w-[18px]" />
      </span>
    </button>
  );
  return (
    <div data-period-row="" className="-mx-1.5 mt-2 flex items-center gap-1">
      {arrow(board.previous, t.history.previous, 'chevronLeft')}
      <div className="flex min-w-0 flex-1 flex-col items-center">
        <div className="flex items-center">
          {/* As wide as ⓘ's button, so the name stays in the middle. */}
          <span aria-hidden="true" className="w-7 shrink-0" />
          <h2 aria-live="polite" className="text-lg font-extrabold leading-tight text-navy">{periodName(board, figures)}</h2>
          <button
            type="button"
            onClick={onInfo}
            aria-haspopup="dialog"
            aria-label={t.history.rules.title}
            className="relative flex h-7 w-7 shrink-0 items-center justify-center text-muted before:absolute before:-inset-2 before:content-['']"
          >
            <LineIcon name="info" className="h-4 w-4" />
          </button>
        </div>
        <PeriodPill status={board.status}>{status}</PeriodPill>
      </div>
      {arrow(board.next, t.history.next, 'chevronRight')}
    </div>
  );
}
