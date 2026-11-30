'use client';

import Link from 'next/link';
import { NavIcon } from '@/components/ui/nav-icon';
import { useMessages } from '@/i18n/language-provider';
import { gamificationMessages } from '@/i18n/messages/gamification';
import { cn } from '@/lib/cn';
import type { StreakStrip as Strip } from '@/lib/gamification';
import { StreakFlame } from './streak-flame';

/** Log Activity, today: where *Log* goes (UI-240: *"Log → Log Activity today"*). */
export const LOG_TODAY_HREF = '/activity/log';

/** Each state's look (R4's table): ground, edge, and the left edge that says it at a glance. Whole class names. */
const LOOK = {
  none: 'border border-line border-l-[5px] border-l-flame-grey bg-card',
  at_risk: 'border-[1.5px] border-streak-risk-edge border-l-[5px] border-l-signal-red bg-streak-risk',
  safe: 'border-[1.5px] border-streak-safe-edge border-l-[5px] border-l-success bg-streak-safe',
  broken: 'border-[1.5px] border-dashed border-streak-off-edge bg-streak-off',
} as const;

/**
 * **The streak strip** (P19.35-T2 AC-2; R4; UI-240, UI-241 (24 Nov); stop motion P, Q). **One component, four states**,
 * on Home (19.36) and Pencapaian:
 *
 * | State | Look | Words |
 * |---|---|---|
 * | `none` | white, grey edge, one row | *Mulai streak hari ini* + *Log* |
 * | `at_risk` | warm orange, red left edge | *{n} hari streak* · ***Belum aman*** *· sisa {h} jam* + *Log* |
 * | `safe` | soft green, green edge | *{n} hari streak* · *✓ Aman hari ini · lanjut besok* (Pencapaian: *· rekor {r} hari*) |
 * | `broken` | grey-blue, dashed | *Yah, streak terhenti* · *Rekor {r} hari · catat hari ini untuk mulai lagi* |
 *
 * **Log** goes to Log Activity, today; **the rest of the strip opens the Streak sheet** (`onOpen`). Two targets side by
 * side, never one inside the other. Every word and number is the server's state (`GET /gamification/me`).
 */
export function StreakStrip({
  streak, onOpen, variant = 'home', className,
}: { streak: Strip; onOpen: () => void; variant?: 'home' | 'achievements'; className?: string }) {
  const t = useMessages(gamificationMessages);
  const w = t.streak;
  const title = streak.state === 'none' ? w.start : streak.state === 'broken' ? w.broken : w.days({ n: streak.current });
  const line = streak.state === 'at_risk'
    ? <><b className="font-bold text-signal-red">{w.atRisk}</b> · {w.hoursLeft({ h: streak.hoursLeft ?? 0 })}</>
    : streak.state === 'safe'
      ? (variant === 'achievements' ? w.safeRecord({ r: streak.record }) : w.safe)
      : streak.state === 'broken' ? w.brokenLine({ r: streak.record }) : null;
  // *Log* where R4's table draws it — no streak yet, and not logged today; a broken streak's strip opens the sheet alone.
  const logs = streak.state === 'none' || streak.state === 'at_risk';
  return (
    <div data-streak-strip={streak.state} className={cn('flex min-h-[60px] items-center gap-3 rounded-2xl px-3 py-2.5', LOOK[streak.state], className)}>
      <button
        type="button"
        onClick={onOpen}
        aria-haspopup="dialog"
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus-ring"
      >
        <StreakFlame band={streak.flame} size={34} label={t.flameName[streak.flame]} />
        <span className="min-w-0 flex-1">
          <b className={cn('block text-row font-bold', streak.state === 'broken' ? 'text-streak-off-ink' : 'text-ink')}>{title}</b>
          {line && (
            <span
              className={cn(
                'block text-base',
                streak.state === 'safe' && 'font-semibold text-success',
                streak.state === 'at_risk' && 'text-streak-risk-ink',
                streak.state === 'broken' && 'text-streak-off-ink',
              )}
            >
              {line}
            </span>
          )}
          <span className="sr-only">. {w.open}</span>
        </span>
      </button>
      {logs && (
        <Link
          href={LOG_TODAY_HREF}
          data-streak-log=""
          aria-label={w.logToday}
          className="flex h-[34px] w-[78px] shrink-0 items-center justify-center gap-1 rounded-pill bg-primary text-md font-bold text-primary-contrast"
        >
          <NavIcon name="ti-plus" className="h-4 w-4" />
          <span>{w.log}</span>
        </Link>
      )}
    </div>
  );
}
