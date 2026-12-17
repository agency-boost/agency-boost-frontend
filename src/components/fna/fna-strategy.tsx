'use client';

import { LineIcon } from '@/components/ui/line-icon';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { cn } from '@/lib/cn';
import { jtToMinor, type ConclusionPart, type FnaAnalysis, type FnaAnswers, type FnaLimits, type FnaPatokan, type FnaPlan, type FnaWhy, type LadderKey } from '@/lib/fna';
import { PencilBox } from './fna-amount';
import { FnaIcon, type FnaIconName } from './fna-icon';
import { ROW_COLOUR, ROW_LABEL, ROW_MARK, ROW_SUB, useFnaFigures } from './fna-parts';
import { InfoTip } from './info-tip';

/**
 * ***Strategi personal finance*** (UI-294, UI-295, 14 Dec): the tangga to reach, what it takes more a month — or that it is
 * enough — the income each tangga needs in the lead's order, *Penghasilan* and *Usia pensiun* with their pencils
 * (*Pertanyaan*'s own answers), the living costs that would close the gap, and ***Kesimpulan*** in the server's words.
 */
export function FnaStrategy({ analysis, answers, plan, limits, why, conclusion, readOnly, onChange }: {
  analysis: FnaAnalysis; answers: FnaAnswers; plan: FnaPlan; limits: FnaLimits; why: Record<string, FnaWhy>; conclusion: ConclusionPart[][];
  readOnly: boolean; onChange: (next: { answers: FnaAnswers; plan: FnaPlan }) => void;
}) {
  const t = useMessages(fnaMessages);
  const w = t.strategy;
  const f = useFnaFigures();
  const st = analysis.strategy;
  const order = analysis.ladder.order;
  const nameOf = (key: LadderKey) => (key === 'cashflow' ? t.findings.cashflow : t.tangga[key]);
  const pencil = (icon: FnaIconName, colour: string, name: string, line: string, box: React.ReactNode) => (
    <li className="flex min-h-14 items-center gap-2.5 border-t border-divider py-1.5 first:border-t-0">
      <span aria-hidden="true" className={cn(ROW_MARK, 'text-card', colour)}><FnaIcon name={icon} className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1 leading-tight"><span className={ROW_LABEL}>{name}</span><span className={ROW_SUB}>{line}</span></span>
      {box}
    </li>
  );
  return (
    <div className="rounded-lg bg-card px-3.5 py-3">
      <div role="group" aria-label={w.which} className="flex flex-wrap gap-1.5">
        {limits.strategyTargets.map((n) => (
          <button key={n} type="button" aria-pressed={st.target === n} disabled={readOnly} onClick={() => onChange({ answers, plan: { ...plan, strategy: { ...plan.strategy, target: n } } })}
            className={cn('inline-flex min-h-10 items-center whitespace-nowrap rounded-pill border px-3.5 text-sm font-bold',
              st.target === n ? 'border-secondary bg-secondary text-secondary-contrast' : 'border-line bg-card text-navy hover:bg-hover-row')}>
            {w.target({ n })} · {nameOf(order[n - 1])}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3" data-fna-strategy-result="" aria-live="polite">
        <span className="flex items-center">
          {st.addJt > 0 ? <b className="text-2xl font-extrabold text-alert">{w.add({ amount: f.rp(st.addJt) })}</b>
            : <b className="flex items-center gap-1 text-2xl font-extrabold text-success">{w.enough}<LineIcon name="check" className="h-5 w-5" /></b>}
          <InfoTip text={why.strategy} name={w.title} />
        </span>
        <span className="text-sm text-muted">{w.upTo({ n: st.target, name: nameOf(st.targetKey) })}</span>
      </div>
      <ul className="mt-1">
        {st.ladder.map((r, i) => (
          <li key={r.key} data-fna-strategy-row={r.key} data-beyond={i > st.target || undefined}
            className={cn('flex min-h-14 items-center gap-2.5 py-1.5', i > 0 && 'border-t border-divider', i > st.target && 'opacity-40')}>
            <span aria-hidden="true" className={cn(ROW_MARK, 'text-card', r.key === 'cashflow' ? 'bg-success' : ROW_COLOUR[r.key])}>{i}</span>
            <span className="min-w-0 flex-1 leading-tight"><span className={ROW_LABEL}>{nameOf(r.key)}</span><span className={ROW_SUB}>{w.needs({ amount: f.jt(r.incomeJt) })}</span></span>
            {r.ok ? <span className="text-success"><LineIcon name="check" className="h-5 w-5" /><span className="sr-only">{t.findings.gap.enough}</span></span>
              : <b className="text-base font-semibold text-alert">+{f.jt(r.addJt)}</b>}
          </li>
        ))}
      </ul>
      {/* What the agent can change, apart from the tangga it moves: the prototype's firmer line, not the one between rows. */}
      <ul data-fna-levers="" className="mt-2 border-t border-line pt-2">
        {pencil('ti-cash', 'bg-ink', t.flow.income, w.follows, <PencilBox name={t.flow.income} value={analysis.cashflow.incomeJt} readOnly={readOnly}
          onSave={(v) => { if (v > 0) onChange({ answers: { ...answers, cashflow: { ...answers.cashflow, incomeMinor: jtToMinor(v) } }, plan }); }} />)}
        {!analysis.pension.retired && pencil('ti-beach', ROW_COLOUR.pension, w.retire, w.retireLine({ amount: f.jt(st.pensionMonthlyJt) }),
          <PencilBox name={w.retire} value={st.retireAge} unit="th" decimals={false} min={answers.client.age} max={limits.retireAgeMax} readOnly={readOnly}
            onSave={(v) => onChange({ answers: { ...answers, pension: { ...answers.pension, retireAge: v } }, plan: { ...plan, strategy: { ...plan.strategy, retireAge: null } } })} />)}
      </ul>
      {st.addJt > 0 && (
        <p className="border-t border-divider pt-2 text-base text-muted">
          {st.saveTo === null ? w.saveNot : w.save({ cut: f.rp(Math.round((st.livingJt - st.saveTo) * 10) / 10), to: f.rp(st.saveTo) })}
        </p>
      )}
      {conclusion.length > 0 && (
        <section aria-labelledby="fna-conclusion" data-fna-conclusion="" className="mt-3 rounded-row bg-hover-row p-3">
          <h3 id="fna-conclusion" className="mb-1.5 text-sm font-bold uppercase tracking-wider text-muted">✦ {w.conclusion}</h3>
          {conclusion.map((line, i) => (
            <p key={i} className={cn('text-base leading-relaxed text-ink', i > 0 && 'mt-1.5')}>
              {line.map((part, j) => (part.strong ? <b key={j} className={cn(part.bad && 'text-alert')}>{part.text}</b> : <span key={j}>{part.text}</span>))}
            </p>
          ))}
        </section>
      )}
    </div>
  );
}

/** ***Asumsi*** (R8, UI-297, 14 Dec): the five patokan behind every figure, read only, *Dana hidup* explained in rupiah. */
export function AssumptionsSheet({ open, patokan: p, onClose }: { open: boolean; patokan: FnaPatokan; onClose: () => void }) {
  const t = useMessages(fnaMessages).assumptions;
  const f = useFnaFigures();
  // The example's 100 jt, its return and what inflation takes back: the two patokan read on a round amount.
  const fund = 100;
  const rows: [string, string, React.ReactNode][] = [
    [t.returnRate, t.perYear({ pct: f.num(p.investReturnPct) }), t.returnLine],
    [t.inflation, t.perYear({ pct: f.num(p.inflationPct) }), t.inflationLine],
    [t.fund, t.fundValue({ n: p.pensionYears }), (
      <>{t.fundStart({ fund: f.rp(fund), gain: f.jt(p.investReturnPct) })}<b className="text-alert">{t.fundBack({ amount: f.jt(p.inflationPct) })}</b>,{' '}
        <b className="text-success">{t.fundLive({ amount: f.jt(p.investReturnPct - p.inflationPct) })}</b>. {t.fundEnd}</>
    )],
    [t.emergency, t.emergencyValue({ n: p.emergencyMonths }), t.emergencyLine],
    [t.income, t.incomeValue({ n: p.ciCoverYears }), t.incomeLine],
  ];
  return (
    <ResponsiveSheet open={open} title={t.title} description={t.sub} onClose={onClose}>
      <dl data-fna-assumptions="">
        {rows.map(([name, value, line], i) => (
          <div key={name} className={cn('py-2.5', i > 0 && 'border-t border-divider')}>
            <div className="flex items-baseline justify-between gap-3"><dt className="text-md text-ink">{name}</dt><dd className="text-right text-md font-bold text-navy">{value}</dd></div>
            <dd className="mt-0.5 text-base text-muted">{line}</dd>
          </div>
        ))}
      </dl>
      <p className="border-t border-divider pt-2.5 text-base text-muted">{t.foot}</p>
    </ResponsiveSheet>
  );
}
