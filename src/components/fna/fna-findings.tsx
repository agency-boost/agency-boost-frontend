'use client';

import type { ReactNode } from 'react';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { cn } from '@/lib/cn';
import { formatCalendarDay } from '@/lib/format';
import { TANGGA, type FnaAnalysis, type FnaClient, type FnaPatokan, type FnaWhy, type LadderKey, type LayerKey, type Tone } from '@/lib/fna';
import { goalNameOf } from './fna-next';
import { ROW_COLOUR, ROW_LABEL, ROW_MARK, ROW_SUB, RowButton, SectionLabel, Staircase, useFnaFigures } from './fna-parts';
import { InfoTip } from './info-tip';

/**
 * **The header card of ③** (R8 *Update 27 Nov (5)*; P0-4): *LAPORAN · date* — with ***Ubah prioritas*** at its right
 * (UI-289, 14 Dec) — the NAME, age · status · children, *Tangga n dari 5* with *Prioritas diubah* when the order is the
 * client's own — or, when money runs short, the red *Fokus sekarang: 0 · Alur uang* — the staircase and its base strip.
 */
export function FnaHero({ name, day, client: c, analysis: a, patokan, action }: {
  name: string; day: string; client: FnaClient; analysis: Pick<FnaAnalysis, 'cashflow' | 'ladder'> & { priorityChanged?: boolean }; patokan: FnaPatokan; action?: ReactNode;
}) {
  const t = useMessages(fnaMessages);
  const figures = useFigureLanguage();
  const f = useFnaFigures();
  const cf = a.cashflow;
  // `done` and `focus` name the tangga 1–5; the staircase shows them at their place in the lead's order (R11).
  const order = a.ladder.order ?? TANGGA;
  const done = order.map((key) => a.ladder.done[TANGGA.indexOf(key)]);
  const focus = a.ladder.focus === null ? null : order.indexOf(TANGGA[a.ladder.focus - 1]) + 1;
  // The base strip (P0-4): never *Perlu dicek*.
  const strip = !cf.fix ? { kind: 'safe' as const }
    : cf.spareJt < 0 ? { kind: 'minus' as const, words: t.result.minus({ amount: f.rp(-cf.spareJt) }) }
      : cf.spareJt === 0 ? { kind: 'zero' as const, words: t.result.zero({ amount: f.rp(0) }) }
        : { kind: 'installment' as const, words: t.result.installmentHigh({ pct: cf.installmentPct, max: patokan.installmentMaxPct }) };
  return (
    <header className="rounded-lg bg-gradient-to-b from-primary-100 via-primary-50 to-card px-3.5 py-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold uppercase tracking-wider text-primary-ink">{t.result.report({ date: formatCalendarDay(day, figures) })}</p>
        {action}
      </div>
      <h2 className="mt-1.5 text-lg font-extrabold uppercase text-navy">{name}</h2>
      <p className="text-base text-muted">{t.result.meta({ age: c.age, status: (c.married ? t.about.married : t.about.single).toLowerCase(), children: t.about.children({ n: c.children }) })}</p>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 [&>span]:whitespace-nowrap" data-fna-focus={cf.fix ? '0' : String(focus ?? '')}>
        {cf.fix ? (
          <><span className="text-base text-muted">{t.result.focusNow}</span><span className="text-xl font-extrabold text-alert">{t.result.focusZero}</span></>
        ) : focus === null ? <span className="text-xl font-extrabold text-navy">{t.result.allDone}</span> : (
          <><span className="text-2xl font-extrabold text-navy">{t.result.tangga({ n: focus })}</span><span className="text-base text-muted">{t.result.of5}</span></>
        )}
        {a.priorityChanged && <span data-fna-priority-changed="" className="self-center whitespace-nowrap rounded-pill border border-hairline bg-card px-2 py-0.5 text-sm font-semibold text-muted">{t.priority.changed}</span>}
      </p>
      <div className="mt-3"><Staircase done={done} focus={cf.fix ? null : focus} strip={strip} order={order} /></div>
    </header>
  );
}

/** Where *Pakai saran ini* sends the emergency fund's extra: *dana DP rumah*, *dana pensiun*, *premi proteksi*. */
export function useMoveTo(a: FnaAnalysis) {
  const t = useMessages(fnaMessages);
  return (o: NonNullable<FnaAnalysis['move']>['options'][number]) => (o.to === 'goals' && o.goal !== null
    ? t.next.extraTo.goal({ name: goalNameOf(a.goals.goals, t.goalTypes)(o.goal) }) : o.to === 'pension' ? t.next.extraTo.pension : t.next.extraTo.protection);
}

/**
 * ***Temuan***: one row per section — *0 Alur uang* and the five tangga in the lead's order (R11) — its badge, its line, its
 * gap with an ⓘ. A tap opens its sheet; with no `onOpen` (a report of the old rules) the rows only read.
 */
export function FnaFindings({ analysis: a, why, onOpen }: { analysis: FnaAnalysis; why: Record<string, FnaWhy>; onOpen?: (key: LadderKey) => void }) {
  const t = useMessages(fnaMessages);
  const f = useFnaFigures();
  const moveTo = useMoveTo(a);
  const g = t.findings.gap;
  const sub = t.findings.sub;
  const cf = a.cashflow;
  const em = a.emergency;
  const pe = a.pension;
  const rv = pe.retiredView;
  const moved = a.move?.chosen ? a.move.options.find((o) => o.to === a.move!.chosen) ?? null : null;
  const layerName = (k: LayerKey) => ({ health: t.q2.health, income: t.q2.income, life: t.q2.life }[k].replace(/^[abc] · /, ''));
  const missing = a.protection.layers.filter((l) => l.state === 'missing').map((l) => layerName(l.key));
  // Money left but the cicilan above its limit is a warning (amber, as the staircase's strip), not a shortfall (owner, 16 Dec).
  const cashTone: Tone = cf.fix ? (cf.spareJt > 0 ? 'warn' : 'bad') : cf.spareTone === 'ok' ? 'ok' : 'warn';
  const rows: Record<LadderKey, { tone: Tone; ok: boolean; sub: string; gap: string; wrap?: boolean }> = {
    cashflow: {
      tone: cashTone, ok: cashTone === 'ok',
      sub: !cf.fix ? sub.cashflowSafe : cf.installmentOver ? sub.cashflowInstallment({ pct: cf.installmentPct }) : sub.cashflowShort,
      gap: cf.spareJt >= 0 ? g.spare({ amount: f.rp(cf.spareJt) }) : g.shortMonthly({ amount: f.rp(-cf.spareJt) }),
    },
    emergency: {
      tone: em.tone, ok: em.done, wrap: moved !== null, sub: sub.emergency({ n: f.num(Math.floor(em.months)), target: em.targetMonths }),
      // P0-5: above the target, *Lebih Rp y jt* in green. UI-274: once *Pakai saran ini* moved it, where it went.
      gap: moved ? g.moved({ amount: f.rp(moved.amountJt), to: moveTo(moved) })
        : em.extraJt > 0 ? g.over({ amount: f.rp(em.extraJt) }) : em.done ? g.enough : g.short({ amount: f.rp(em.gapJt) }),
    },
    protection: {
      tone: a.protection.tone, ok: a.protection.done,
      sub: !a.protection.done ? sub.protectionMissing({ names: missing.join(' & ') })
        : a.protection.layers.some((l) => l.reason === 'no_dependants') ? sub.protectionNotNeeded
          : a.protection.layers.some((l) => l.reason === 'retired') ? t.sheets.protection.noWork : sub.protectionAll,
      gap: a.protection.done ? g.complete : g.none,
    },
    goals: {
      tone: a.goals.tone, ok: a.goals.done, sub: a.goals.goals.length === 0 ? sub.noGoals : sub.goals({ amount: f.rp(a.goals.monthlyJt) }),
      gap: a.goals.goals.length === 0 ? g.dash : a.goals.done ? g.fits : g.shortMonthly({ amount: f.rp(a.goals.gapJt) }),
    },
    // P0-3, the retired path: covered, or *Cukup sampai usia ±n* — never a saving a month.
    pension: {
      tone: pe.tone, ok: pe.done, wrap: true, sub: rv ? sub.pensionRetired({ amount: f.rp(rv.incomeJt) }) : sub.pension({ amount: f.rp(pe.hasJt) }),
      gap: rv ? (rv.covered ? g.pensionCovered : g.lastsTo({ age: rv.lastsToAge ?? 0 })) : pe.done ? g.enough : g.shortPension({ amount: f.rp(pe.gapJt) }),
    },
    legacy: { tone: a.legacy.tone, ok: a.legacy.prepared, sub: a.legacy.prepared ? sub.legacyYes : sub.legacyNo, gap: a.legacy.prepared ? g.ready : g.none },
  };
  return (
    <>
      <SectionLabel id="fna-findings">{t.findings.title}</SectionLabel>
      <ul aria-labelledby="fna-findings" className="rounded-lg bg-card px-3.5 py-1">
        {(['cashflow', ...(a.ladder.order ?? TANGGA)] as LadderKey[]).map((key, i) => {
          const r = rows[key];
          const name = key === 'cashflow' ? t.findings.cashflow : t.tangga[key];
          const body = (
            <span className="flex w-full items-center gap-2.5">
              <span aria-hidden="true" className={cn(ROW_MARK, 'text-card', key === 'cashflow' ? 'bg-success' : ROW_COLOUR[key])}>{i}</span>
              <span className="min-w-0 flex-1"><span className={cn(ROW_LABEL, 'whitespace-nowrap')}>{name}</span><span className={ROW_SUB}>{r.sub}</span></span>
              <b className={cn('flex max-w-[52%] items-center text-right text-base font-semibold', r.ok ? 'text-success' : r.tone === 'warn' ? 'text-pill-amber-ink' : 'text-alert', !r.wrap && 'whitespace-nowrap')} data-fna-gap={key}>
                {r.gap}{onOpen && key !== 'legacy' && <InfoTip text={why[`finding.${key}`]} name={name} />}
              </b>
            </span>
          );
          return (
            <li key={key} className={cn(i > 0 && 'border-t border-divider')}>
              {onOpen
                ? <RowButton label={`${t.findings.open({ name })} — ${r.gap}`} onClick={() => onOpen(key)} data={{ 'data-fna-finding-row': key }} className="flex min-h-14 items-center py-2">{body}</RowButton>
                : <div data-fna-finding-row={key} className="flex min-h-14 items-center py-2">{body}</div>}
            </li>
          );
        })}
      </ul>
    </>
  );
}
