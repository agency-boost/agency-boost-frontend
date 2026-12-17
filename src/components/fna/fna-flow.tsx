'use client';

import type { ReactNode } from 'react';
import { useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { cn } from '@/lib/cn';
import {
  INSTALLMENT_TYPES, jtToMinor, NO_OVERRIDES, type FnaAnalysis, type FnaAnswers, type FnaInstallment, type FnaPatokan, type FnaPlan, type FnaWhy,
  type InstallmentType, type Tangga,
} from '@/lib/fna';
import { PencilBox } from './fna-amount';
import { FnaIcon } from './fna-icon';
import { ROW_COLOUR, ROW_LABEL, ROW_MARK, useFnaFigures } from './fna-parts';
import { InfoTip } from './info-tip';

/**
 * **A new *Cicilan* total over its rows** (UI-293): the rows of *Pertanyaan* keep their shares; with none yet, the amount
 * is the *Lainnya* row's.
 */
export function withInstallmentTotal(rows: Record<InstallmentType, FnaInstallment>, totalMinor: number): Record<InstallmentType, FnaInstallment> {
  const filled = INSTALLMENT_TYPES.filter((k) => (rows[k].amountMinor ?? 0) > 0);
  const before = filled.reduce((sum, k) => sum + rows[k].amountMinor!, 0);
  if (before === 0) return { ...rows, other: { ...rows.other, amountMinor: totalMinor } };
  const next = { ...rows };
  let left = totalMinor;
  filled.forEach((k, i) => {
    const part = i === filled.length - 1 ? left : Math.round((rows[k].amountMinor! / before) * totalMinor);
    left -= part;
    next[k] = { ...rows[k], amountMinor: part };
  });
  return next;
}

/**
 * ***Alur uang · ideal per bulan*** (R12, UI-293, 14 Dec): one thin bar, then one row of the same height per line —
 * *Penghasilan*, *Hidup*, *Cicilan*, the five tangga in the lead's order, *Sisa* — with its share of the income and a
 * value with a pencil. *Penghasilan*, *Hidup* and *Cicilan* are *Pertanyaan*'s own answers; a tangga's amount is the
 * agent's own until *Reset*, and the server splits what is left below it. More than there is to set aside is said in
 * words, never only as a minus.
 */
export function FnaFlow({ analysis, answers, patokan, plan, why, readOnly, onChange }: {
  analysis: FnaAnalysis; answers: FnaAnswers; patokan: FnaPatokan; plan: FnaPlan; why: Record<string, FnaWhy>; readOnly: boolean;
  onChange: (next: { answers: FnaAnswers; plan: FnaPlan }) => void;
}) {
  const t = useMessages(fnaMessages);
  const w = t.flow;
  const f = useFnaFigures();
  const x = analysis.ideal;
  const share = (jt: number) => f.pct(x.incomeJt > 0 ? Math.round((jt / x.incomeJt) * 100) : 0);
  const money = (patch: Partial<FnaAnswers['cashflow']>) => onChange({ answers: { ...answers, cashflow: { ...answers.cashflow, ...patch } }, plan });
  const override = (key: Tangga, minor: number | null) => onChange({ answers, plan: { ...plan, overrides: { ...plan.overrides, [key]: minor } } });
  const bar = [
    { key: 'living' as const, jt: x.livingJt }, { key: 'installment' as const, jt: x.installmentJt },
    ...x.rows.map((r) => ({ key: r.key, jt: r.amountJt })), { key: 'rest' as const, jt: Math.max(0, x.leftJt) },
  ].filter((s) => s.jt > 0);
  // What the costs alone take beyond the income, and what the pencils take beyond what is left.
  const overCosts = x.spareJt < 0 ? -x.spareJt : 0;
  const overPencils = Math.round((-x.leftJt - overCosts) * 10) / 10;

  const row = (o: {
    key: string; badge: ReactNode; colour: string; name: string; label?: string; bad?: boolean; pct: string; jt: number; tip?: FnaWhy;
    save?: (jt: number) => void; reset?: () => void; tone?: string;
  }) => {
    const tone = o.bad ? 'text-alert' : o.tone;
    return (
      <li key={o.key} data-fna-flow-row={o.key} className="flex min-h-14 items-center gap-2 border-t border-divider py-1.5 first:border-t-0">
        <span aria-hidden="true" className={cn(ROW_MARK, 'mr-0.5 text-card', o.colour)}>{o.badge}</span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className={cn(ROW_LABEL, 'flex items-center whitespace-nowrap')}>{o.name}<InfoTip text={o.tip} name={o.name} /></span>
          {(o.label || o.reset) && (
            <span className={cn('flex items-center gap-1.5 whitespace-nowrap text-sm', o.bad ? 'font-semibold text-alert' : 'text-muted')}>
              {o.label}
              {o.reset && (
                <button type="button" onClick={o.reset} aria-label={w.resetOne({ name: o.name })} data-fna-flow-reset={o.key}
                  className="relative font-semibold text-primary-ink underline before:absolute before:-inset-x-2 before:-inset-y-3">{w.reset}</button>
              )}
            </span>
          )}
        </span>
        <span className={cn('w-8 shrink-0 text-right text-sm', o.bad ? 'font-semibold text-alert' : o.tone ?? 'text-muted')}>{o.pct}</span>
        {o.save ? <PencilBox name={o.name} value={o.jt} tone={tone} readOnly={readOnly} onSave={o.save} />
          : <b className={cn('w-[104px] shrink-0 px-2 text-right text-row', tone ?? 'text-navy')}>{f.jt(o.jt)}</b>}
      </li>
    );
  };
  const stepLabel = (r: (typeof x.rows)[number]): { label?: string; bad?: boolean } => {
    if (r.key === 'legacy') return {};
    if (r.shortJt > 0) return { label: w.short({ amount: f.jt(r.shortJt) }), bad: true };
    if (r.idealJt > 0) return { label: w.idealOf({ amount: f.jt(r.idealJt) }) };
    return { label: r.key === 'protection' ? w.complete : w.enough };
  };

  return (
    <div className="rounded-lg bg-card px-3.5 py-3">
      <div aria-hidden="true" data-fna-flow-bar="" className="mb-1.5 flex h-2.5 gap-0.5 overflow-hidden rounded-pill bg-hover-row">
        {bar.map((s) => <span key={s.key} className={ROW_COLOUR[s.key]} style={{ flexGrow: s.jt, flexBasis: 0 }} />)}
      </div>
      <ul aria-labelledby="fna-flow">
        {row({ key: 'income', badge: <FnaIcon name="ti-cash" className="h-4 w-4" />, colour: 'bg-ink', name: w.income, pct: '100%', jt: x.incomeJt, save: (v) => { if (v > 0) money({ incomeMinor: jtToMinor(v) }); } })}
        {row({
          key: 'living', badge: '0', colour: ROW_COLOUR.living, name: w.living, label: w.max({ pct: patokan.livingMaxPct, amount: f.jt(x.livingMaxJt) }), bad: x.livingOver,
          pct: f.pct(x.livingPct), jt: x.livingJt, tip: why['flow.living'], save: (v) => { if (v > 0) money({ livingMinor: jtToMinor(v) }); },
        })}
        {row({
          key: 'installment', badge: '0', colour: ROW_COLOUR.installment, name: w.installment, label: w.max({ pct: patokan.installmentMaxPct, amount: f.jt(x.installmentMaxJt) }),
          bad: x.installmentOver, pct: f.pct(x.installmentPct), jt: x.installmentJt, tip: why['flow.installment'],
          save: (v) => money({ installments: withInstallmentTotal(answers.cashflow.installments, jtToMinor(v)) }),
        })}
        {x.rows.map((r, i) => row({
          key: r.key, badge: String(i + 1), colour: ROW_COLOUR[r.key], name: t.tangga[r.key], ...stepLabel(r), pct: share(r.amountJt), jt: r.amountJt,
          tip: why[`flow.${r.key}`], save: (v) => override(r.key, jtToMinor(v)), reset: r.manual && !readOnly ? () => override(r.key, null) : undefined,
        }))}
        {row({ key: 'left', badge: '=', colour: 'bg-signal-grey', name: w.left, pct: f.pct(x.leftPct), jt: x.leftJt, bad: x.leftJt < 0, tone: x.leftJt > 0 ? 'text-success' : 'text-muted' })}
      </ul>
      {(overCosts > 0 || overPencils > 0) && (
        <p role="status" data-fna-flow-over="" className="mt-2 rounded-row bg-pill-red px-3 py-2 text-base font-semibold text-pill-red-ink">
          {overCosts > 0 && <span className="block">{w.overIncome({ amount: f.rp(overCosts) })}</span>}
          {overPencils > 0 && <span className="block">{w.overSpare({ amount: f.rp(overPencils) })}</span>}
        </p>
      )}
      {!readOnly && x.rows.some((r) => r.manual) && (
        <button type="button" data-fna-flow-reset-all="" onClick={() => onChange({ answers, plan: { ...plan, overrides: NO_OVERRIDES } })}
          className="mt-1 min-h-11 text-base font-semibold text-primary-ink underline">{w.resetAll}</button>
      )}
    </div>
  );
}
