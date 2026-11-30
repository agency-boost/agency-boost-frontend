'use client';

import { useCallback, useEffect, useState } from 'react';
import { ErrorBanner } from '@/components/ui/field';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { gamificationMessages, type GamificationWords } from '@/i18n/messages/gamification';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatCalendarDay, formatNumber } from '@/lib/format';
import {
  readPointRules, readPointsHistory, type HistoryDay, type HistoryRow, type MyPoints, type PointRules,
} from '@/lib/gamification';
import { TierMedal } from './tier-medal';
import { TIER_CARD, TierSheen } from './tier-style';

/**
 * ***Tier*** (P19.35-T2 AC-1; R6; UI-241 (24 Nov); stop motion Q, R): the five tier cards in their colours — *TIER n · {min}
 * POIN*, the name, the status (*Terbuka* · *Anda di sini* · *{n} poin lagi*), the perks — the current one ringed. **The
 * perks are the stop motion's examples** (OD-489), and the line under the cards says so. Two per row on a laptop.
 */
export function TierCards({ view }: { view: MyPoints }) {
  const t = useMessages(gamificationMessages);
  const figures = useFigureLanguage();
  const n = (v: number) => formatNumber(v, {}, figures);
  return (
    <div data-tier-cards="">
      <ul className="grid gap-2.5 lg:grid-cols-2">
        {view.tiers.map((tier, i) => (
          <li
            key={tier.code}
            data-tier-card={tier.status}
            aria-current={tier.status === 'current' ? 'true' : undefined}
            className={cn(
              'relative overflow-hidden rounded-[18px] p-3.5 shadow-sm',
              TIER_CARD[tier.code],
              tier.status === 'current' && 'ring-2 ring-primary ring-offset-2 ring-offset-base',
            )}
          >
            <TierSheen tier={tier.code} />
            <div className="relative flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <TierMedal tier={tier.code} size={32} />
                <div>
                  <p className="text-2xs font-bold tracking-[0.5px] opacity-75">{t.tierLine({ n: i + 1, min: n(tier.min) })}</p>
                  <h2 className="text-[1.3125rem] font-extrabold leading-tight">{tier.name}</h2>
                </div>
              </div>
              <span className="whitespace-nowrap rounded-[10px] bg-ink/10 px-2.5 py-1 text-sm font-bold">
                {tier.status === 'open' ? t.tierOpen : tier.status === 'current' ? t.tierHere : t.tierToReach({ n: n(tier.toReach ?? 0) })}
              </span>
            </div>
            <ul className="relative mt-1.5 list-disc pl-5 text-md marker:opacity-60">
              {Object.values(t.perks[tier.code] as Record<string, string>).map((perk) => <li key={perk}>{perk}</li>)}
            </ul>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-center text-base text-muted">{t.perksNote}</p>
    </div>
  );
}

/** A row's words: what earned it, and what it was for when there is a name. */
function rowWords(row: HistoryRow, t: GamificationWords): string {
  if (row.source === 'coaching' && row.subject) {
    return row.detail === 'held' ? t.coachingOf({ name: row.subject.toUpperCase() }) : t.coachingWith({ name: row.subject.toUpperCase() });
  }
  const base = t.source[row.source];
  const named = row.subject ? `${base} · ${row.source === 'recruit' || row.source === 'lead' ? row.subject.toUpperCase() : row.subject}` : base;
  return row.count > 1 ? `${named} ${t.times({ n: row.count })}` : named;
}

/**
 * ***Riwayat*** (UI-241: *"points per day, grouped by date with the day total"*): fourteen days with points at a time,
 * newest first, *Hari sebelumnya* for the next fourteen (`GET /gamification/me/history?before=`).
 */
export function PointsHistoryList() {
  const t = useMessages(gamificationMessages);
  const figures = useFigureLanguage();
  const [days, setDays] = useState<HistoryDay[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback((before: string | null) => {
    setLoading(true);
    readPointsHistory(before)
      .then((page) => {
        setDays((was) => [...(before ? was ?? [] : []), ...page.days]);
        setNext(page.nextBefore);
        setError(null);
      })
      .catch((err) => setError(toDisplayError(err)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(null); }, [load]);

  if (error && !days) return <ErrorBanner {...error} />;
  if (!days) {
    return (
      <Skeleton className="flex flex-col gap-2">
        <SkeletonBar className="h-4 w-24" />
        <SkeletonBar className="h-28 w-full" />
        <SkeletonBar className="h-4 w-24" />
        <SkeletonBar className="h-28 w-full" />
      </Skeleton>
    );
  }
  if (days.length === 0) return <p className="py-8 text-center text-md text-muted">{t.historyEmpty}</p>;
  return (
    <div data-points-history="">
      {days.map((day) => (
        <section key={day.date} aria-label={formatCalendarDay(day.date, figures)}>
          <h2 className="mx-0.5 mb-1 mt-3 flex justify-between text-sm font-bold uppercase tracking-[0.5px] text-muted">
            <span>{formatCalendarDay(day.date, figures)}</span>
            <span className="text-success">{t.plus({ n: day.total })}</span>
          </h2>
          <ul className="rounded-2xl bg-card px-3.5 py-0.5">
            {day.rows.map((row, i) => (
              <li key={`${row.source}-${i}`} className="flex min-h-11 items-center justify-between gap-2.5 border-b border-divider text-md last:border-b-0">
                <span className="min-w-0">{rowWords(row, t)}</span>
                <b className="shrink-0 text-success">{t.plus({ n: row.points })}</b>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {error && <div className="mt-3"><ErrorBanner {...error} /></div>}
      {next && (
        <button
          type="button"
          onClick={() => load(next)}
          disabled={loading}
          aria-busy={loading || undefined}
          className="mx-auto mt-4 flex min-h-11 items-center rounded-pill border border-line bg-card px-5 text-md font-bold text-secondary-ink disabled:opacity-60"
        >
          {t.moreDays}
        </button>
      )}
    </div>
  );
}

/**
 * ***Cara*** (UI-241: *"each action from R5 with {n}× tahun ini · {points} poin and +{x} per …"*): the fixed table, the
 * same for every KPM, with the reader's count this year (`GET /gamification/me/rules`).
 */
export function EarnRules() {
  const t = useMessages(gamificationMessages);
  const figures = useFigureLanguage();
  const [rules, setRules] = useState<PointRules | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    let live = true;
    readPointRules()
      .then((next) => { if (live) setRules(next); })
      .catch((err) => { if (live) setError(toDisplayError(err)); });
    return () => { live = false; };
  }, []);

  if (error) return <ErrorBanner {...error} />;
  if (!rules) {
    return <Skeleton><SkeletonBar className="h-[448px] w-full" /></Skeleton>;
  }
  return (
    <div data-earn-rules="">
      <ul className="rounded-2xl bg-card px-3.5">
        {rules.rules.map((rule) => (
          <li key={rule.source} className="flex min-h-14 items-center gap-2.5 border-b border-divider last:border-b-0">
            <span className="min-w-0 flex-1">
              <span className="block text-md font-semibold text-ink">{t.source[rule.source]}</span>
              <span className="block text-base text-muted">
                {t.countThisYear({ n: rule.count, points: formatNumber(rule.earned, {}, figures) })}
              </span>
            </span>
            <span className="whitespace-nowrap text-right">
              <b className="text-row text-success">{t.plus({ n: rule.points })}</b>{' '}
              <span className="text-sm text-muted">{t.per[rule.per] ?? rule.per}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-center text-base text-muted">{t.sameForEveryKpm}</p>
    </div>
  );
}
