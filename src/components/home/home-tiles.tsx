'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { NavIcon, type NavIconName } from '@/components/ui/nav-icon';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { homeMessages } from '@/i18n/messages/home';
import { unitDashboardMessages } from '@/i18n/messages/unit-dashboard';
import { cn } from '@/lib/cn';
import { formatMonthName, formatNumber } from '@/lib/format';
import type { HomeSplit, HomeView } from '@/lib/home';

/** Where *Jadwal hari ini* and *Aksi hari ini*'s *Semua ›* go: Calendar, on today, in Agenda (UI-100, the owner). */
export const calendarToday = (today: string) => `/calendar?view=agenda&date=${today}`;

/** The tiles by role (P19.36-T1 AC-2; UI-240 (24 Nov)), each by its key. */
export type HomeTileKey =
  | 'activity' | 'schedule' | 'activeAgent' | 'coached' | 'leads' | 'newHires' | 'activation' | 'goal';

/**
 * **Home's tiles** (P19.36-T1 AC-2; UI-240 (24 Nov), *"tidier tiles"*; stop motion P, R): **all 84px, an icon chip and
 * the title on one row, the number right under it, a small grey › at the bottom right, the whole tile one tap target.**
 * Six for a leader, four for an agent — **by role, never by data** (ADR-0189):
 *
 * | Tile | Who | Number | Opens |
 * |---|---|---|---|
 * | *Aktivitas saya* | everybody | *2 hari ini*, or the orange *＋ Log* across the tile when today is 0 (no ›) | Log Activity, today |
 * | *Jadwal hari ini* | everybody | *2 meeting* (*· 3 tugas* while today holds open ones) | Calendar, Agenda, today |
 * | *Active Agent* | a leader | *1 dari 14 · Nov*; *–* while the month is not uploaded; *0 dari –* with nobody | Unit Dashboard |
 * | *Coaching 7 hari* | a leader | *3 dari 14* | Coaching |
 * | *Leads* | everybody | every open lead the reader owns | Leads |
 * | *New hires* | a leader | this year's | New Hires |
 * | *90 hari* | a new agent whose 90-Day Activation runs | *14 / 15* | their 90-Day Activation |
 * | *Goal tahun ini* | a senior agent (≥ 1 year at the insurer), or one with no activation running (OD-542) | *42% dari target*, *–* with no goal | Personal Summary, *Tahunan* |
 *
 * The order is the brief's: an agent's *Aktivitas saya · Jadwal hari ini · Leads · 90 hari / Goal tahun ini*; a leader's
 * *Aktivitas saya · Jadwal hari ini · Active Agent · Coaching 7 hari · Leads · New hires*. Two by two on a phone; on a
 * tablet four in a row for an agent and three for a leader; on a laptop three in a row for a leader, two for an agent
 * (OD-545). Every figure is the server's (`GET /home`).
 *
 * *Changed 2026-11-30 (P19.36-T1 AC-2; ADR-0295 §3):* the Unit Dashboard's `StatTile` — its chip row, its ring and the
 * *Unit · AAB* split — gives way to the brief's 84px tile, which has room for none of them; the split and the ring stay
 * on the Unit Dashboard the tile opens. An agent's *New hires* (OD-284) gives way to *90 hari* / *Goal tahun ini*.
 */
export function HomeTiles({ view, className }: { view: HomeView; className?: string }) {
  const t = useMessages(homeMessages).tiles;
  const unit = useMessages(unitDashboardMessages).v1;
  const figures = useFigureLanguage();
  const number = (n: number) => formatNumber(n, {}, figures);
  const { activity, schedule, leader, agentTile } = view;
  const of = (split: HomeSplit) => unit.of({ of: split.of > 0 ? number(split.of) : '–' });
  // ADR-0267 §2: *Active Agent* is the upload's — `–` while the month is not uploaded; with nobody, *0 dari –* (MOB UI-166).
  const held = (leader?.activeAgent.held ?? false) || (leader?.activeAgent.of ?? 0) === 0;

  const tiles: ReactNode[] = [
    <HomeTile key="activity" tile="activity" href="/activity/log" icon="ti-list-check" label={t.myActivity} chevron={activity.today > 0}>
      {activity.today > 0 ? <Figure value={number(activity.today)} small={t.today} /> : <LogPill label={t.log} />}
    </HomeTile>,
    <HomeTile key="schedule" tile="schedule" href={calendarToday(view.today)} icon="ti-calendar" label={t.schedule}>
      <Figure
        value={number(schedule.meetings)}
        small={`${t.meetings({ n: schedule.meetings })}${schedule.tasks > 0 ? ` ${t.tasksSmall({ n: number(schedule.tasks) })}` : ''}`}
      />
    </HomeTile>,
  ];
  if (leader !== null) {
    tiles.push(
      <HomeTile key="activeAgent" tile="activeAgent" href="/unit/dashboard" icon="ti-users" label={t.activeAgent}>
        <Figure
          value={held ? number(leader.activeAgent.count) : '–'}
          small={`${of(leader.activeAgent)} ${t.monthSmall({ month: formatMonthName(view.month, figures) })}`}
        />
      </HomeTile>,
      <HomeTile key="coached" tile="coached" href="/coaching" icon="ti-messages" label={t.coached}>
        <Figure value={number(leader.coached7d.count)} small={of(leader.coached7d)} />
      </HomeTile>,
      <HomeTile key="leads" tile="leads" href="/leads" icon="ti-target" label={t.leads}>
        <Figure value={number(view.leads)} />
      </HomeTile>,
      <HomeTile key="newHires" tile="newHires" href="/new-hires" icon="ti-user-plus" label={t.newHires}>
        <Figure value={number(view.newHires)} />
      </HomeTile>,
    );
  } else {
    tiles.push(
      <HomeTile key="leads" tile="leads" href="/leads" icon="ti-target" label={t.leads}>
        <Figure value={number(view.leads)} />
      </HomeTile>,
    );
    if (agentTile?.kind === 'activation') {
      tiles.push(
        <HomeTile key="activation" tile="activation" href="/activation" icon="ti-clipboard-check" label={t.ninetyDays}>
          <Figure value={number(agentTile.done)} small={t.outOf({ n: number(agentTile.total) })} />
        </HomeTile>,
      );
    } else {
      const percent = agentTile?.percent ?? null;
      tiles.push(
        <HomeTile key="goal" tile="goal" href="/summary" icon="ti-flag" label={t.goalYear}>
          <Figure value={percent === null ? '–' : `${number(percent)}%`} small={percent === null ? undefined : t.ofTarget} />
        </HomeTile>,
      );
    }
  }

  return (
    <div
      data-home-tiles=""
      className={cn(
        'grid grid-cols-2 gap-2',
        leader !== null ? 'md:max-lg:grid-cols-3 lg:grid-cols-3' : 'md:max-lg:grid-cols-4',
        className,
      )}
    >
      {tiles}
    </div>
  );
}

/** One 84px tile: the whole of it a link, the icon chip and the title, the figure under them, the grey › (UI-240). */
function HomeTile({
  tile, href, icon, label, chevron = true, children,
}: { tile: HomeTileKey; href: string; icon: NavIconName; label: string; chevron?: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      data-home-tile={tile}
      className="relative flex h-[84px] min-w-0 flex-col rounded-2xl bg-card px-3 pb-2.5 pt-2.5 hover:bg-hover-row focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus-ring"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] bg-secondary-50 text-navy">
          <NavIcon name={icon} className="h-[17px] w-[17px]" />
        </span>
        <span data-tile-label="" className="min-w-0 flex-1 truncate text-sm text-muted">{label}</span>
      </span>
      {children}
      {chevron && (
        <span aria-hidden="true" className="absolute bottom-3 right-2.5 flex text-muted">
          <NavIcon name="ti-chevron-down" className="h-[18px] w-[18px] -rotate-90" />
        </span>
      )}
    </Link>
  );
}

/**
 * The number, 24px / 800, with its unit small and grey after it (UI-240's `.t2n`). **The small line wraps between words,
 * two lines at most, never cut mid-word** (the browser walk of 2026-11-30, finding D: *7 meeting · 2 t…* and *dari 13 ·…*
 * in the three-a-row tiles at 1024 and 1280). The row is the number's 24px, bottom-aligned, the small line's leading set
 * so its baseline is the number's; a second line grows up into the 8px above, so the tile stays 84px and every number
 * in a row stays level.
 */
function Figure({ value, small }: { value: string; small?: string }) {
  return (
    <span data-tile-figure="" className="mt-2 flex h-6 min-w-0 items-end gap-1 pr-5 text-[1.5rem] font-extrabold leading-none text-ink">
      <span className="shrink-0">{value}</span>
      {small && (
        <small className="line-clamp-2 min-w-0 text-sm font-medium leading-[15px] text-muted">
          {/* A count is never parted from its word: *2 tugas* wraps whole (U+00A0), *·* is where a line may break. */}
          {small.replace(/(\d) (?=\p{L})/gu, '$1 ')}
        </small>
      )}
    </span>
  );
}

/**
 * ***＋ Log*** (UI-240: *"in 'Aktivitas saya' the orange '＋ Log' button logs, the rest of the tile opens Activity"* —
 * both Log Activity, today): the orange pill, 30px, across the tile in the number's place when nothing is logged today.
 * Not a control of its own: the whole tile is the link, and this is what it says.
 */
function LogPill({ label }: { label: string }) {
  return (
    <span
      data-log-pill=""
      className="mt-2 flex h-[30px] items-center justify-center gap-1.5 rounded-pill bg-primary text-md font-bold leading-none text-primary-contrast"
    >
      <NavIcon name="ti-plus" className="h-4 w-4" />
      {label}
    </span>
  );
}
