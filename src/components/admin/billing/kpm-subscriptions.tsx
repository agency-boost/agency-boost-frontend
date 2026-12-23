'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { Button, ErrorBanner } from '@/components/ui/field';
import { NavIcon } from '@/components/ui/nav-icon';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { billingMessages } from '@/i18n/messages/billing';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import {
  discountPct, listBillingKpms, type BillingAttention, type BillingKpmFilter, type BillingKpmList, type BillingKpmRow,
  type BillingPrices,
} from '@/lib/billing';
import { cn } from '@/lib/cn';
import { formatCalendarDay, formatNumber, formatRupiah } from '@/lib/format';
import { useMediaQuery } from '@/lib/use-media-query';
import { CalculatorDialog } from './calculator-dialog';

/** The pill's tone: red for what is wrong now, amber for what is coming, grey for a KPM already suspended. */
const PILL: Record<BillingAttention, string> = {
  over: 'bg-alert/10 text-alert',
  ended: 'bg-alert/10 text-alert',
  ending_soon: 'bg-primary-50 text-primary-ink',
  trial: 'bg-primary-50 text-primary-ink',
  suspended: 'bg-base text-muted',
};

/**
 * ***Langganan per KPM*** (P19.23-T5 AC-4; ADR-0279 §6; *Pricing Simple*, 17 Dec 2026): the navy summary —
 * *Pendapatan per bulan* (*setelah semua diskon*, the tab's only monthly revenue), *Leader ditagih*, *Berakhir ≤ 30
 * hari*, *Perlu tindakan* — *Semua / Perlu tindakan*, and **one compact row per KPM, three short lines**:
 *
 * 1. the name · company, and the one pill on the right;
 * 2. *11 / 10 leader* with a small bar (red when over) · the bill per period on the right;
 * 3. grey: *Diskon 5% · s/d 15 Mar 2027* (*Trial gratis s/d …*, *Langganan dihentikan*) · **the button named after the
 *    action**: *Tambah leader*, *Perpanjang*, *Aktifkan*, *Aktifkan lagi*, else *Atur* — each opens the calculator.
 *
 * The rows come from the server, those that need an action first. No *Total* row any more. One list at every width.
 */
export function KpmSubscriptions({ prices }: { prices: BillingPrices }) {
  const T = useMessages(billingMessages);
  const K = T.kpms;
  const fig = useFigureLanguage();
  const phone = useMediaQuery('phone');
  const [filter, setFilter] = useState<BillingKpmFilter>('all');
  const [list, setList] = useState<BillingKpmList | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [managing, setManaging] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    setList(null);
    listBillingKpms(filter).then(setList).catch((err) => setError(toDisplayError(err)));
  }, [filter]);
  useEffect(load, [load]);

  const n = (value: number) => formatNumber(value, {}, fig);
  const money = (minor: number) => formatRupiah(minor, fig);
  const summary = list?.summary;

  const filterRow = (
    <div role="group" aria-label={K.filterLabel} className={cn('inline-flex rounded-pill border border-hairline bg-card p-[3px]', phone && 'grid w-full grid-cols-2')}>
      {(['all', 'needs_action'] as const).map((key) => (
        <button
          key={key}
          type="button"
          aria-pressed={filter === key}
          onClick={() => setFilter(key)}
          className={cn(
            'inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-pill px-3.5 text-sm font-semibold',
            filter === key ? 'bg-secondary text-secondary-contrast' : 'text-muted hover:text-navy',
          )}
        >
          {key === 'all' ? K.all({ n: summary ? n(summary.kpms) : '…' }) : K.needsAction({ n: summary ? n(summary.needsAction) : '…' })}
        </button>
      ))}
    </div>
  );

  const used = (r: BillingKpmRow) => {
    if (r.maxLeaders === null) return <span className="text-sm text-navy">{K.usedNoLimit({ used: n(r.leadersUsed) })}</span>;
    const over = r.leadersUsed > r.maxLeaders;
    return (
      <span className="flex min-w-0 items-center gap-2 text-sm text-navy">
        <span className="whitespace-nowrap">
          <b className={cn(over && 'text-alert')}>{n(r.leadersUsed)}</b>
          {' '}{K.paid({ max: n(r.maxLeaders) })}
        </span>
        <span
          role="img"
          aria-label={K.usedLabel({ used: n(r.leadersUsed), max: n(r.maxLeaders) })}
          className="block h-1.5 w-12 shrink-0 overflow-hidden rounded-pill bg-base"
        >
          <span
            className={cn('block h-full rounded-pill', over ? 'bg-alert' : 'bg-secondary')}
            style={{ width: `${Math.min(100, (r.leadersUsed / Math.max(r.maxLeaders, 1)) * 100)}%` }}
          />
        </span>
      </span>
    );
  };

  const bill = (r: BillingKpmRow): ReactNode => (r.trial || r.kpmStatus === 'suspended' || r.periodTotalMinor === null ? (
    <span className="text-sm font-bold text-navy">–</span>
  ) : (
    <span className="whitespace-nowrap text-sm text-navy">
      <b>{money(r.periodTotalMinor)}</b>{' '}
      <span className="text-xs text-muted">{r.plan === 'six_months' ? K.perSix : K.perYear}</span>
    </span>
  ));

  const detail = (r: BillingKpmRow): string => {
    if (r.kpmStatus === 'suspended') return K.stopped;
    if (r.trial) return r.endDate ? K.trialUntil({ date: formatCalendarDay(r.endDate, fig) }) : K.none;
    if (!r.endDate) return K.none;
    const until = K.until({ date: formatCalendarDay(r.endDate, fig) });
    return r.discountTenths !== null ? `${K.discount({ pct: discountPct(r.discountTenths, fig) })} · ${until}` : until;
  };

  const action = (r: BillingKpmRow) => {
    const words = K.buttons[r.attention ?? 'none'];
    return (
      <button
        type="button"
        onClick={() => setManaging(r.kpmId)}
        aria-label={K.buttonOf({ action: words, branch: r.branch })}
        className="inline-flex min-h-10 shrink-0 items-center gap-0.5 rounded-md pl-1.5 text-sm font-bold text-primary-ink"
      >
        {words}
        <NavIcon name="ti-chevron-down" className="h-4 w-4 -rotate-90" />
      </button>
    );
  };

  let body: ReactNode;
  if (error) {
    body = (
      <div>
        <ErrorBanner code={error.code} message={T.failed} requestId={error.requestId} />
        <Button variant="secondary" className="mt-3" onClick={load}>{T.retry}</Button>
      </div>
    );
  } else if (!list) {
    body = (
      <Skeleton label={T.loading}>
        <div className="space-y-2 rounded-2xl bg-card p-4">
          {Array.from({ length: 5 }, (_, i) => <SkeletonBar key={i} className="h-16 w-full" />)}
        </div>
      </Skeleton>
    );
  } else if (list.rows.length === 0) {
    body = (
      <div className="rounded-2xl bg-card">
        <EmptyState title={filter === 'all' ? K.empty : K.emptyAction} variant={filter === 'all' ? 'empty' : 'filtered'} />
      </div>
    );
  } else {
    body = (
      <ul aria-label={K.caption} className="divide-y divide-hairline rounded-2xl bg-card px-4">
        {list.rows.map((r) => (
          <li key={r.kpmId} data-row={r.kpmId} className="py-3">
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 truncate text-md">
                <b className="text-navy">{r.branch}</b>{' '}
                <span className="text-sm text-muted">{r.company.name}</span>
              </p>
              {r.attention && (
                <span className={cn('shrink-0 whitespace-nowrap rounded-pill px-2 py-0.5 text-xs font-bold', PILL[r.attention])}>
                  {K.pills[r.attention]}
                </span>
              )}
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              {used(r)}
              {bill(r)}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-sm text-muted">{detail(r)}</span>
              {action(r)}
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div>
      <div className={cn('mb-3', !phone && 'flex justify-end')}>{filterRow}</div>
      {summary && (
        <section aria-label={K.summaryLabel} className="mb-3 rounded-[20px] bg-secondary p-3 text-secondary-contrast md:p-4">
          <dl className="grid grid-cols-3 gap-2 lg:grid-cols-4">
            {([
              [K.revenue, money(summary.monthlyRevenueMinor), K.revenueSub],
              [K.billed, n(summary.leadersBilled), K.billedSub],
              [K.soon, n(summary.endingSoon), K.soonSub],
              [K.action, n(summary.needsAction), K.actionSub],
            ] as [string, string, string][]).map(([label, value, sub], i) => (
              <div key={label} className={cn('min-w-0 rounded-xl bg-secondary-contrast/[0.08] px-3 py-2', i === 0 && 'col-span-3 lg:col-span-1')}>
                <dt className="text-sm font-semibold">{label}</dt>
                <dd>
                  <b className="block text-[1.625rem] font-extrabold leading-tight text-primary [overflow-wrap:anywhere]">{value}</b>
                  <span className="block text-xs text-secondary-contrast/75">{sub}</span>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {body}
      <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
        <span>{K.ownersNote}</span>
        <span>{K.lapseNote({ days: n(prices.graceDays) })}</span>
      </div>
      {managing && (
        <CalculatorDialog
          kpmId={managing}
          known={list ? { prices, rows: list.rows } : undefined}
          onClose={() => setManaging(null)}
          onConfirmed={() => { setManaging(null); load(); }}
        />
      )}
    </div>
  );
}
