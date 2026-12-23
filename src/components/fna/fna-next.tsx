'use client';

import { useState } from 'react';
import { LineIcon } from '@/components/ui/line-icon';
import { useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { cn } from '@/lib/cn';
import type { FnaAnalysis, FnaNextRow, FnaPatokan, NextKind } from '@/lib/fna';
import { FnaIcon, GOAL_ICON, type FnaIconName } from './fna-icon';
import { inSentence, ROW_LABEL, ROW_SUB, RowButton, useFnaFigures } from './fna-parts';

/** Each langkah's icon, Ko Stefan's prototype's (14 Dec); a goal's is its kind's. */
const ICON: Record<Exclude<NextKind, 'goal'>, FnaIconName> = {
  cashflow: 'ti-scale', starter: 'ti-umbrella', emergency: 'ti-umbrella', extra: 'arrowsRight', health: 'ti-first-aid-kit', income: 'ti-briefcase', life: 'ti-users',
  pension: 'ti-beach', legacy: 'ti-file-certificate',
};
const GROUP = { foundation: 'bg-primary-50 text-primary-ink', growth: 'bg-pill-amber text-pill-amber-ink', safe: 'bg-pill-green text-pill-green-ink' } as const;
/** How many langkah show before *Lihat semua* (UI-290). */
const FIRST = 5;

/**
 * ***Langkah berikutnya*** (UI-290, R10, 14 Dec): the server's rows in the lead's order — the first five, *Lihat semua* for
 * the rest — with the product and its premium where the langkah has one, each opening its sheet. The colour is the kind of
 * langkah (*Prioritas 1* foundation, *Prioritas 2* growth), never its place. Nothing left: *Semua aman* and two habits.
 */
export function FnaNext({ analysis, patokan, companyName, goalName, moveTo, onOpen }: {
  analysis: FnaAnalysis; patokan: FnaPatokan; companyName: string | null;
  goalName: (i: number) => string; moveTo: () => string; onOpen: (row: FnaNextRow) => void;
}) {
  const t = useMessages(fnaMessages);
  const w = t.next;
  const f = useFnaFigures();
  const [all, setAll] = useState(false);
  const a = analysis;
  const rows = a.next;
  const monthly = (jt: number | null) => (jt === null ? '—' : w.perMonth({ amount: f.jt(jt) }));
  const words = (r: FnaNextRow): [string, string, string] => {
    const cf = a.cashflow;
    const em = a.emergency;
    switch (r.kind) {
      case 'cashflow': return [cf.installmentOver ? w.installment : w.spending, w.cashflowLine({ living: cf.livingPct, installment: cf.installmentPct }),
        cf.installmentOver ? w.max({ pct: patokan.installmentMaxPct }) : cf.livingOver ? w.max({ pct: patokan.livingMaxPct }) : t.calc.left({ amount: f.jt(cf.spareJt) })];
      case 'starter': return [w.starter({ n: em.starter?.months ?? patokan.emergencyStarterMonths }), w.starterLine({ target: f.rp(em.starter?.targetJt ?? 0), gap: f.rp(em.starter?.gapJt ?? 0) }), monthly(r.monthlyJt)];
      case 'emergency': return [w.emergency, w.emergencyLine({ n: em.targetMonths, amount: f.jt(em.targetJt) }), monthly(r.monthlyJt)];
      case 'extra': return [w.extra, moveTo(), f.jt(em.extraJt)];
      case 'health': case 'income': case 'life': {
        const l = a.protection.layers.find((x) => x.key === r.kind)!;
        return [w.layer[r.kind], l.premiumJt === null ? w.noProduct({ company: companyName ?? '' }) : w.product({ name: l.rate?.productName ?? '', amount: f.jt(l.premiumJt) }),
          r.kind === 'health' ? t.calc.inpatientShort : `${r.kind === 'life' ? '± ' : ''}${f.jt(l.coverJt ?? 0)}`];
      }
      case 'goal': {
        const g = a.goals.goals[r.goal ?? 0];
        // UI-273, as for the pension: a goal the split already covers says *aman* and what to keep setting aside.
        return r.safe ? [w.goalSafe({ name: goalName(r.goal ?? 0) }), w.goalSafeLine({ amount: f.rp(r.monthlyJt ?? 0) }), '']
          : [w.goal({ name: goalName(r.goal ?? 0) }), w.goalLine({ amount: f.jt(g.targetJt), years: g.years }), monthly(r.monthlyJt)];
      }
      // UI-273: covered by the split above, so it says *aman* and what to keep investing.
      case 'pension': return r.safe ? [w.pensionSafe({ age: a.pension.retireAge }), w.pensionSafeLine({ amount: f.rp(a.pension.monthlyJt) }), '']
        : [w.pension, w.pensionLine({ age: a.pension.retireAge, pct: f.num(patokan.inflationPct) }), monthly(r.monthlyJt)];
      default: return [w.legacy, w.legacyLine, '—'];
    }
  };
  const chip = (kind: keyof typeof GROUP, label: string) => (
    <span data-fna-priority-chip={kind} className={cn('ml-auto rounded-pill px-2.5 py-0.5 text-sm font-semibold', GROUP[kind])}>{label}</span>
  );
  const icon = (name: FnaIconName, kind: keyof typeof GROUP) => (
    <span aria-hidden="true" className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-row', GROUP[kind])}><FnaIcon name={name} className="h-[18px] w-[18px]" /></span>
  );
  const text = (title: string, line: string) => (
    <span className="min-w-0 flex-1"><span className={ROW_LABEL}>{title}</span><span className={ROW_SUB}>{line}</span></span>
  );

  if (rows.length === 0) {
    return (
      <div className="rounded-lg bg-card px-3.5 py-3" data-fna-next="safe">
        <div className="flex items-center">{chip('safe', w.allSafe)}</div>
        <ul aria-labelledby="fna-next" className="mt-1">
          {[['refresh', w.recheck, ''], ['ti-chart-line', w.raise, w.raiseLine({ pct: f.num(patokan.inflationPct) })]].map(([name, title, line]) => (
            <li key={title} className="flex min-h-14 items-center gap-2.5 border-t border-divider py-2 first:border-t-0">{icon(name as FnaIconName, 'safe')}{text(title, line)}</li>
          ))}
        </ul>
      </div>
    );
  }
  const shown = all ? rows : rows.slice(0, FIRST);
  return (
    <div className="rounded-lg bg-card px-3.5 py-3" data-fna-next="">
      <div className="flex items-center pb-2">
        <span className="text-sm text-muted">{w.count({ n: shown.length, total: rows.length })}</span>
        {chip(rows[0].group, w.priority[rows[0].group])}
      </div>
      <ul aria-labelledby="fna-next">
        {shown.map((r) => {
          const [title, line, value] = words(r);
          return (
            <li key={`${r.kind}-${r.goal}`} className="border-t border-divider first:border-t-0">
              <RowButton label={`${title} — ${[line, value].filter((x) => x && x !== '—').join(' · ')}`} onClick={() => onOpen(r)} data={{ 'data-fna-next-row': r.kind }}
                className="hover:bg-hover-row">
                <span className="flex min-h-[60px] w-full items-center gap-2.5 py-2">
                  {icon(r.kind === 'goal' ? GOAL_ICON[a.goals.goals[r.goal ?? 0].type] : ICON[r.kind], r.safe && (r.kind === 'pension' || r.kind === 'goal') ? 'safe' : 'foundation')}
                  {text(title, line)}
                  <b className="shrink-0 whitespace-nowrap text-base font-bold text-navy">{value}</b>
                  <LineIcon name="chevronRight" className="h-5 w-5 shrink-0 text-primary-ink" />
                </span>
              </RowButton>
            </li>
          );
        })}
      </ul>
      {rows.length > FIRST && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="-mb-1.5 mt-1 min-h-11 w-full text-center text-base font-semibold text-primary-ink">
          {all ? w.fewer({ n: FIRST }) : w.seeAll({ total: rows.length })}
        </button>
      )}
    </div>
  );
}

/** A goal's own label, else its kind, as it stands inside a sentence. */
export const goalNameOf = (goals: FnaAnalysis['goals']['goals'], types: Record<string, string>) => (i: number): string =>
  goals[i].label?.trim() || inSentence(types[goals[i].type]);
