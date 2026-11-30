'use client';

import { useEffect, useState } from 'react';
import { ErrorBanner } from '@/components/ui/field';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { gamificationMessages } from '@/i18n/messages/gamification';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatMonthLong, formatNumber, weekdayHeadings } from '@/lib/format';
import { readStreakSheet, type StreakDay, type StreakPerson, type StreakSheet as Sheet } from '@/lib/gamification';
import { GameName } from './game-person';
import { StreakFlame } from './streak-flame';

type Tab = 'me' | 'team' | 'kpm';

/** A day's look on *Saya*'s month (R4: *"this month's calendar (logged / missed)"*). Whole class names. */
const DAY: Record<StreakDay['state'], string> = {
  logged: 'bg-primary-50 font-bold text-primary-ink',
  missed: 'bg-streak-off text-streak-off-ink line-through',
  today: 'border border-dashed border-line bg-card text-ink',
  future: 'bg-pill-grey text-muted',
};

/**
 * **The Streak sheet** (P19.35-T2 AC-2; R4; UI-240 (24 Nov); stop motion P): tabs **Saya · Tim saya · KPM**, **the same
 * height on every tab**.
 *
 * - *Saya*: the big flame and the days, the record, this month's calendar (logged / missed) and the flame's colours.
 * - *Tim saya* (somebody who leads people; the server answers `team: null` for anybody else, and the tab is not drawn):
 *   each downline person's flame and days, **not logged today first** with a red *Belum aman*; a broken streak blue.
 * - *KPM*: the longest current streaks in the KPM.
 *
 * One read when it opens (`GET /gamification/streak`); the tabs switch without another.
 */
export function StreakSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useMessages(gamificationMessages);
  const s = t.sheet;
  const [tab, setTab] = useState<Tab>('me');
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    setError(null);
    readStreakSheet()
      .then((next) => { if (live) setSheet(next); })
      .catch((err) => { if (live) setError(toDisplayError(err)); });
    return () => { live = false; };
  }, [open, reload]);

  const tabs = [
    { id: 'me', label: s.tabs.me },
    ...(sheet?.team ? [{ id: 'team', label: s.tabs.team }] : []),
    { id: 'kpm', label: s.tabs.kpm },
  ];

  return (
    <ResponsiveSheet open={open} title={s.title} onClose={onClose}>
      <div data-streak-sheet="" className="flex flex-col">
        {error ? (
          <div className="flex flex-col gap-3">
            <ErrorBanner {...error} />
            <button type="button" onClick={() => setReload((n) => n + 1)} className="self-start text-md font-bold text-primary-ink">
              {t.tryAgain}
            </button>
          </div>
        ) : !sheet ? (
          <Skeleton label={s.title} className="flex h-[460px] flex-col gap-3">
            <SkeletonBar className="h-11 w-full" />
            <SkeletonBar className="h-16 w-1/2" />
            <SkeletonBar className="h-48 w-full" />
          </Skeleton>
        ) : (
          <Segmented label={s.tabsLabel} tabs={tabs} active={tabs.some((x) => x.id === tab) ? tab : 'me'} onSelect={(id) => setTab(id as Tab)} phoneLayout="wrap">
            {(active) => (
              // The same height on every tab (R4): the panel is fixed, its rows scroll inside it.
              <div data-streak-panel={active} className="mt-3 h-[460px] overflow-y-auto">
                {active === 'me' && <Mine sheet={sheet} />}
                {active === 'team' && sheet.team && (
                  <>
                    <p className="text-base text-muted">{s.safeOf({ safe: sheet.team.safeToday, total: sheet.team.total })}</p>
                    <People people={sheet.team.people} team empty={s.nobodyTeam} />
                  </>
                )}
                {active === 'kpm' && (
                  <>
                    <p className="text-base text-muted">{s.longest}</p>
                    <People people={sheet.kpm} empty={s.nobodyKpm} />
                  </>
                )}
              </div>
            )}
          </Segmented>
        )}
      </div>
    </ResponsiveSheet>
  );
}

/** *Saya*: the flame, the days and the record, the month, and the colours' key. */
function Mine({ sheet }: { sheet: Sheet }) {
  const t = useMessages(gamificationMessages);
  const s = t.sheet;
  const figures = useFigureLanguage();
  const lead = (new Date(`${sheet.month}-01T00:00:00Z`).getUTCDay() + 6) % 7;
  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-3.5">
        <StreakFlame band={sheet.me.flame} size={56} label={t.flameName[sheet.me.flame]} />
        <div>
          <p className="text-figure font-extrabold text-secondary-ink">{s.days({ n: sheet.me.current })}</p>
          <p className="text-base text-muted">{s.record({ r: sheet.me.record })}</p>
        </div>
      </div>
      <h3 className="mt-4 text-sm font-bold uppercase tracking-[0.03em] text-muted">{formatMonthLong(sheet.month, figures)}</h3>
      <div role="grid" aria-label={formatMonthLong(sheet.month, figures)} className="mt-2 grid grid-cols-7 gap-1.5 text-center">
        {weekdayHeadings(figures).map((d) => <span key={d} role="columnheader" className="text-2xs text-muted">{d}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`lead-${i}`} aria-hidden="true" />)}
        {sheet.days.map((day) => (
          <span
            key={day.date}
            role="gridcell"
            data-day={day.state}
            aria-label={`${Number(day.date.slice(8))}${day.state === 'future' ? '' : `, ${s.dayState[day.state]}`}`}
            className={cn('flex h-8 items-center justify-center rounded-[9px] text-sm', DAY[day.state])}
          >
            {formatNumber(Number(day.date.slice(8)), {}, figures)}
          </span>
        ))}
      </div>
      <p className="mt-2 flex gap-3.5 text-sm text-muted">
        <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-3 w-3 rounded bg-primary-50" />{s.logged}</span>
        <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-3 w-3 rounded bg-streak-off" />{s.missed}</span>
      </p>
      <h3 className="mt-4 text-sm font-bold uppercase tracking-[0.03em] text-muted">{s.flameColours}</h3>
      <ul className="mt-2 flex justify-between">
        {sheet.bands.map((band, i) => (
          <li key={band.band} className="flex flex-col items-center gap-1 text-sm text-muted">
            <StreakFlame band={band.band} size={28} />
            {s.band({ from: band.from, first: i === 0 })}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** *Tim saya* and *KPM*'s rows: the flame, the NAME, (the team's) today, and the days. */
function People({ people, team = false, empty }: { people: StreakPerson[]; team?: boolean; empty: string }) {
  const t = useMessages(gamificationMessages);
  const s = t.sheet;
  if (people.length === 0) return <p className="mt-6 text-center text-base text-muted">{empty}</p>;
  return (
    <ul className="mt-1">
      {people.map((p) => (
        <li key={p.membershipId} data-streak-person={p.state} className="flex min-h-[52px] items-center gap-2.5 border-b border-divider py-2 last:border-b-0">
          <StreakFlame band={p.flame} size={28} label={t.flameName[p.flame]} />
          <span className="min-w-0 flex-1">
            <GameName person={p} className="text-md text-ink" />
            {team && (
              <span className="block text-base text-muted">
                {p.state === 'broken' ? s.personBroken : p.loggedToday ? s.personSafe : (
                  <><b className="font-bold text-signal-red">{s.personAtRisk}</b>{s.personAtRiskTail}</>
                )}
              </span>
            )}
          </span>
          <b className="text-row font-bold text-ink">{p.state === 'broken' || p.current === 0 ? '–' : s.days({ n: p.current })}</b>
        </li>
      ))}
    </ul>
  );
}
