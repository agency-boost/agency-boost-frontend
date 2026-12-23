'use client';

import dynamic from 'next/dynamic';
import { useState, type ReactNode } from 'react';
import { CoachingStatusTile } from '@/components/unit/coaching-status-tile';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { DEFAULT_SYSTEM_NAME, useSystemName } from '@/i18n/system-name';
import { kpmOverviewMessages } from '@/i18n/messages/kpm-overview';
import { cn } from '@/lib/cn';
import { formatNumber, formatPercent } from '@/lib/format';
import {
  barWidth, visibleRows, BUCKET_TONE, POWER_BUCKETS, POWER_TONE, STATUS_BUCKETS, type KpmOverviewView, type OverviewGroupRef,
  type OverviewPerson, type UsageCount,
} from '@/lib/kpm-overview';
import { FilterTiles, NewTag, PeopleTree, PowerTile, TONE_CLASS, UsageTile } from './people-tree';
import type { SectionInfoKey } from './section-info';

/** A section's heading: *"1 · Pemakaian AgencyBoost"*, small and bold, as the mockup draws it. */
/** The ⓘ's words load after the page draws (the 200 kB first-load budget); its 28px place is held meanwhile. */
export const SectionInfo = dynamic(() => import('./section-info').then((m) => m.SectionInfo), {
  ssr: false, loading: () => <span aria-hidden className="inline-block size-7" />,
});

export function SectionHeading({
  id, children, aside, info,
}: { id: string; children: string; aside?: ReactNode; info?: SectionInfoKey }) {
  return (
    <div className="mb-2 flex min-h-9 items-center justify-between gap-2">
      {/* The ⓘ sits beside the heading, not in it, so the heading's name stays its title alone. */}
      <div className="flex items-center gap-1">
        <h2 id={id} className="text-md font-bold text-navy">{children}</h2>
        {info && <SectionInfo section={info} about={children} />}
      </div>
      {aside}
    </div>
  );
}

/**
 * **1 · Pemakaian AgencyBoost** (P19.19-T1 AC-2; the brief's §1; `APP_USE_IN_PERIOD` over the last 30 days): the orange
 * panel — *"Sudah pakai AgencyBoost"*, *"26 dari 30 anggota"* with its % and bar, and two navy tiles *Leader 8/9* and
 * *Agent 18/21* — then **one row per informal group** (*Leader x/y · Agent x/y* and its %), each of which **filters the
 * whole page to it**. A KPM's own system name stands for *AgencyBoost*.
 */
export function UsageSection({
  view, onGroup,
}: { view: KpmOverviewView; onGroup: (group: OverviewGroupRef) => void }) {
  const t = useMessages(kpmOverviewMessages);
  const figures = useFigureLanguage();
  const system = useSystemName() ?? DEFAULT_SYSTEM_NAME;
  const number = (n: number) => formatNumber(n, {}, figures);
  const pct = (count: UsageCount) => (count.pct === null ? '–' : formatPercent(count.pct, {}, figures));
  const { total, leaders, agents } = view.usage;
  return (
    <section aria-labelledby="overview-usage" data-section="usage">
      <SectionHeading id="overview-usage" info="usage">{t.usageTitle({ system })}</SectionHeading>
      <div
        data-usage-panel=""
        aria-label={t.usedName({ used: number(total.used), of: number(total.of), pct: pct(total), system })}
        role="group"
        className="rounded-[20px] bg-primary p-3.5 text-primary-contrast"
      >
        <div className="flex items-center gap-2">
          <p className="text-[0.9375rem] font-bold">{t.usedHeadline({ system })}</p>
          <span className="ml-auto rounded-pill bg-secondary px-2.5 py-1 text-base font-bold leading-none text-secondary-contrast">{pct(total)}</span>
        </div>
        <p className="mt-1 flex items-baseline gap-1.5">
          <b className="text-[1.625rem] font-extrabold leading-tight">{number(total.used)}</b>
          <span className="text-base font-semibold">{t.usedOf({ of: number(total.of) })}</span>
        </p>
        <span aria-hidden="true" className="mt-2 block h-2 overflow-hidden rounded bg-card/55">
          <span className="block h-full rounded bg-secondary" style={{ width: `${barWidth(total.used, total.of)}%` }} />
        </span>
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          {([[t.leader, leaders], [t.agent, agents]] as const).map(([label, count]) => (
            <div key={label} className="rounded-xl bg-secondary px-3 py-2 text-secondary-contrast">
              <div className="flex items-baseline gap-1">
                <b className="text-2xl font-extrabold text-primary-on-secondary">{number(count.used)}</b>
                <span className="text-sm">/{number(count.of)}</span>
                <span className="ml-auto text-xs font-bold text-secondary-muted">{pct(count)}</span>
              </div>
              <p className="text-sm font-bold">{label}</p>
            </div>
          ))}
        </div>
      </div>
      {view.usage.byGroup.length > 0 && (
        <ul className="mt-3 overflow-hidden rounded-lg bg-card">
          {view.usage.byGroup.map((group) => {
            const name = group.name ?? t.noGroup;
            return (
              <li key={group.groupId ?? 'none'} className="border-t border-divider first:border-t-0">
                <button
                  type="button"
                  data-group-row={group.groupId ?? 'none'}
                  aria-label={t.filterTo({ name })}
                  aria-pressed={view.group !== null && view.group.groupId === group.groupId}
                  onClick={() => onGroup({ groupId: group.groupId, name: group.name })}
                  className="block w-full px-3.5 py-2.5 text-left lg:hover:bg-hover-row"
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-md font-bold text-ink">{name}</span>
                    <span className="text-sm font-bold text-navy">{pct(group.total)}</span>
                  </span>
                  <span className="block text-sm text-muted">
                    {t.groupRow({
                      leaders: `${number(group.leaders.used)}/${number(group.leaders.of)}`,
                      agents: `${number(group.agents.used)}/${number(group.agents.of)}`,
                    })}
                  </span>
                  <span aria-hidden="true" className="mt-1.5 block h-1.5 overflow-hidden rounded bg-divider">
                    <span className="block h-full rounded bg-secondary" style={{ width: `${barWidth(group.total.used, group.total.of)}%` }} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** One section's list: its tiles, what each person counts under, and the tile on their row. */
interface PeopleList<K extends string> {
  id: string;
  /** Its `data-section`, and the ⓘ beside the title: what the section counts. */
  section: SectionInfoKey;
  title: string;
  aside?: ReactNode;
  keys: readonly K[];
  labels: Record<K, string>;
  tones: Record<K, 'red' | 'amber' | 'green'>;
  keyOf: (person: OverviewPerson) => K;
  tile: (person: OverviewPerson) => ReactNode;
  isNew?: boolean;
  /** Somebody the section does not count under any tile — *Coaching*'s top of the office, whom nobody coaches. */
  uncounted?: (person: OverviewPerson) => boolean;
}

/**
 * **2 · Pemakaian per orang**, **3 · Power user** (UI-304) and **4 · Coaching**: three tiles with their counts — red,
 * chosen first; yellow; green — and the tree of whoever matches, their leaders greyed where they do not.
 */
function PeopleListSection<K extends string>({ view, list }: { view: KpmOverviewView; list: PeopleList<K> }) {
  const [chosen, setChosen] = useState<K>(list.keys[0]);
  const groups = view.groups.filter((g) => view.group === null || g.groupId === view.group.groupId);
  const counts = (p: OverviewPerson, key: K) => !list.uncounted?.(p) && list.keyOf(p) === key;
  const tree = visibleRows(view.people, groups, (p) => counts(p, chosen));
  return (
    <section aria-labelledby={list.id} data-section={list.section}>
      <SectionHeading id={list.id} aside={list.aside} info={list.section}>{list.title}</SectionHeading>
      <div className="relative">
        {list.isNew && <NewTag today={view.today} />}
        <div className="overflow-hidden rounded-lg bg-card">
          <FilterTiles
            label={list.title}
            value={chosen}
            onChange={setChosen}
            tiles={list.keys.map((key) => ({
              key, label: list.labels[key], tone: list.tones[key], count: view.people.filter((p) => counts(p, key)).length,
            }))}
          />
          <PeopleTree key={chosen} label={list.labels[chosen]} tree={tree} tile={list.tile} />
        </div>
      </div>
    </section>
  );
}

/** Section 2, 3 or 4. */
export function PeopleSection({ view, kind }: { view: KpmOverviewView; kind: 'usage' | 'power' | 'coaching' }) {
  const t = useMessages(kpmOverviewMessages);
  if (kind === 'power') {
    return (
      <PeopleListSection
        view={view}
        list={{
          id: 'overview-power', section: 'power', title: t.powerTitle, keys: POWER_BUCKETS, tones: POWER_TONE, isNew: true,
          aside: <span className="text-sm font-semibold text-muted">{t.powerRule}</span>,
          labels: { never: t.powerNever, past: t.powerPast, now: t.powerNow },
          keyOf: (p) => p.power.status,
          tile: (p) => <PowerTile person={p} today={view.today} />,
        }}
      />
    );
  }
  return (
    <PeopleListSection
      view={view}
      list={kind === 'usage' ? {
        id: 'overview-people', section: 'people', title: t.peopleTitle, keys: STATUS_BUCKETS, tones: BUCKET_TONE,
        labels: { never: t.usageNever, lapsed: t.usageLapsed, recent: t.usageRecent },
        keyOf: (p) => p.usage.status,
        tile: (p) => <UsageTile person={p} />,
      } : {
        id: 'overview-coaching', section: 'coaching', title: t.coachingTitle, keys: STATUS_BUCKETS, tones: BUCKET_TONE,
        labels: { never: t.coachingNever, lapsed: t.coachingLapsed, recent: t.coachingRecent },
        keyOf: (p) => p.coaching.status,
        uncounted: (p) => p.hasCoach === false,
        tile: (p) => (p.hasCoach !== false
          ? <CoachingStatusTile status={p.coaching.status} days={p.coaching.days} />
          : <span className={cn('inline-flex whitespace-nowrap rounded-[6px] px-2 py-0.5 text-sm font-bold leading-5', TONE_CLASS.grey)}>{t.noCoach}</span>),
      }}
    />
  );
}
