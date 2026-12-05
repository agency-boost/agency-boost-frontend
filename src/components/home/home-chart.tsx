'use client';

import Link from 'next/link';
import { NavIcon } from '@/components/ui/nav-icon';
import { SectionHead } from '@/components/ui/section-title';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { homeMessages } from '@/i18n/messages/home';
import { cn } from '@/lib/cn';
import { formatCalendarDayLong, formatNumber, formatWeekday } from '@/lib/format';
import { logActivityOn, type HomeActivity } from '@/lib/home';

/** The tallest bar, in px (the stop motion's `84`): the columns are ~130px, the value above each bar, the day under it. */
const TALLEST = 84;
/** A day with something logged is never shorter than this (the stop motion's `Math.max(8, …)`). */
const SHORTEST = 8;
/** A day with nothing: the ✕ box's height (UI-240: *"30px tall"*). */
const NOTHING = 30;
/** The bars' baseline from the column's bottom: the day's name under it (16px) and the 4px between. */
const BASELINE = 20;

/** Where the header's *n aktivitas ›* goes (UI-240: *"→ Activity › Dashboard"*). */
export const ACTIVITY_DASHBOARD_HREF = '/activity/dashboard';

/**
 * ***Aktivitas 7 hari terakhir*** (P19.36-T1 AC-3; UI-240 (24 Nov), *"today's chart with small changes"*; stop motion P,
 * R): the reader's saved total per day for **the seven office days ending today**, rolling.
 *
 * - **The title above the card, on one line, and *{n} aktivitas ›* on the right** — a link to the Activity dashboard.
 * - **Solid orange bars spread across the card**, the value on top of each, *Hari ini* last in bold orange — **8px corners
 *   on top, 3px at the foot** (`.c7b`'s `8px 8px 3px 3px`), so a short bar stays a bar.
 * - **A dashed horizontal line at the 7-day average** (`HOME_ACTIVITY_AVERAGE_7D`, the server's), **with its key in the
 *   chart's top-left corner**: *┄ rata-rata 2,9*. None when nothing was saved — an average of 0 says nothing.
 * - **A day with nothing reported is a small box in the navy secondary colour** — a bar's width, 30px, a light navy fill
 *   and a dashed navy border, 8px corners, a ✕ centred inside — on the same baseline, **never "0"**.
 *
 * *Changed 2026-11-30 (the browser walk of Phases 19.32–19.41, finding C):* the corners were the card's radius (16px), so
 * a short bar was a dome and the ✕ box a circle; the stop motion's are 8px.
 * - **Every day's column, the chart's full height, is a button to Log Activity on that date** (`/activity/log?date=`):
 *   tap the ✕ on Sab and Log Activity opens on *Sab, 22 Nov*, ready to fill.
 *
 * A screen reader hears each column as its day, its count — *belum dilaporkan* for nothing — and where it goes.
 *
 * *Changed 2026-11-30 (P19.36-T1 AC-3; ADR-0295 §4):* the grey bars, the one link around the card and UI-102's sleeping
 * Boost for a week of nothing give way to seven buttons (OD-546): an empty week is seven ✕, each its day's way in.
 */
export function HomeChart({ activity, className }: { activity: HomeActivity; className?: string }) {
  const t = useMessages(homeMessages).chart;
  const figures = useFigureLanguage();
  const highest = Math.max(...activity.days.map((d) => d.count), 1);
  const last = activity.days.length - 1;
  const dayName = (date: string, at: number) => (at === last ? t.today : formatWeekday(date, figures));
  const height = (count: number) => Math.max(SHORTEST, Math.round((count / highest) * TALLEST));
  const average = activity.average > 0 ? formatNumber(activity.average, { decimals: 1 }, figures) : null;

  return (
    <section data-home-chart="" aria-labelledby="home-chart" className={className}>
      <SectionHead id="home-chart" title={t.heading} className="mb-0 min-h-11">
        <Link
          href={ACTIVITY_DASHBOARD_HREF}
          data-chart-total=""
          aria-label={t.dashboard({ n: activity.total })}
          className="flex min-h-11 items-center gap-0.5 whitespace-nowrap text-md text-muted hover:text-ink"
        >
          {t.total({ n: activity.total })}
          <NavIcon name="ti-chevron-down" className="h-4 w-4 -rotate-90" />
        </Link>
      </SectionHead>
      <div className="relative mt-1 h-[156px] rounded-lg bg-card px-2 pb-2.5 pt-4 lg:flex-1">
        {average !== null && (
          <>
            <span data-chart-key="" className="absolute left-3 top-2 z-[2] flex items-center gap-1.5 text-xs font-semibold text-primary-ink">
              <i aria-hidden="true" className="block w-4 border-t-[1.5px] border-dashed border-primary-ink" />
              {t.average({ n: average })}
            </span>
            <span
              data-chart-average=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-2.5 z-[2] border-t-[1.5px] border-dashed border-primary-ink/50"
              style={{ bottom: 10 + BASELINE + Math.round((activity.average / highest) * TALLEST) }}
            />
          </>
        )}
        <ol className="grid h-full grid-cols-7 gap-1.5">
          {activity.days.map((day, at) => {
            const today = at === last;
            const name = dayName(day.date, at);
            const count = day.count > 0 ? formatNumber(day.count, {}, figures) : t.nothing;
            return (
              <li key={day.date} className="min-w-0">
                <Link
                  href={logActivityOn(day.date)}
                  data-chart-day={day.date}
                  data-today={today ? 'true' : undefined}
                  aria-label={t.logDay({ day: today ? `${t.today}, ${formatCalendarDayLong(day.date, figures)}` : formatCalendarDayLong(day.date, figures), n: count })}
                  className="relative z-[1] flex h-full min-h-11 flex-col items-center justify-end gap-1 rounded-md hover:bg-hover-row focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus-ring"
                >
                  {day.count > 0 ? (
                    <>
                      <span aria-hidden="true" className={cn('text-xs font-bold', today ? 'text-primary-ink' : 'text-navy')}>
                        {formatNumber(day.count, {}, figures)}
                      </span>
                      <span
                        aria-hidden="true"
                        data-chart-bar=""
                        className="block w-full max-w-8 rounded-b-[3px] rounded-t-md bg-primary"
                        style={{ height: height(day.count) }}
                      />
                    </>
                  ) : (
                    <span
                      aria-hidden="true"
                      data-chart-nothing=""
                      className={cn(
                        'flex w-full max-w-8 items-center justify-center rounded-md border-[1.5px] border-dashed text-navy',
                        today ? 'border-secondary bg-secondary-100' : 'border-secondary/50 bg-secondary-50',
                      )}
                      style={{ height: NOTHING }}
                    >
                      <NavIcon name="ti-x" className="h-3.5 w-3.5" />
                    </span>
                  )}
                  <span aria-hidden="true" className={cn('h-4 whitespace-nowrap text-xs leading-4', today ? 'font-bold text-primary-ink' : 'text-muted')}>
                    {name}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
