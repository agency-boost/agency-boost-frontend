'use client';

import { useState } from 'react';
import { LineIcon } from '@/components/ui/line-icon';
import { useFigureLanguage, useLanguage, useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { cn } from '@/lib/cn';
import { formatCalendarDay } from '@/lib/format';
import { jtToMinor, type FnaAnalysis, type FnaAnswers, type FnaPatokan, type FnaPlan, type Tone } from '@/lib/fna';
import { FnaAllocationCalculator, StepBox } from './fna-allocation';
import { ROW_COLOUR, SectionLabel, Staircase, ToneBadge, useFnaFigures } from './fna-parts';
import { BreakdownSheet, FindingSheet, StepSheet, type FindingKey, type StepKind } from './fna-sheets';

/**
 * **③ Hasil — the final storyline** (P19.39-T2 AC-1; R8 *Update 27 Nov (5)* and the *Order of Hasil*): the header card
 * (*LAPORAN · date*, the NAME, age · status · children, *Tangga n dari 5*, the staircase) → **Temuan** (one tappable row
 * per section, the questions' order and badges, a detail sheet each) → **Sudah baik** → **Alur uang · sekarang vs
 * ideal** (two bars, one table, ▲▼) → **Strategi personal finance** → **Langkah berikutnya** (≤ 4 rows → option sheets)
 * → **Kalkulator alokasi**. *Celah terbesar* and *Per tangga* are gone (covered by Temuan). Every figure is the server's.
 */
export function FnaResult({
  name, day, analysis, patokan, answers, plan, onPlan, readOnly,
}: {
  name: string; day: string; analysis: FnaAnalysis; patokan: FnaPatokan; answers: FnaAnswers; plan: FnaPlan;
  onPlan: (plan: FnaPlan) => void; readOnly: boolean;
}) {
  const t = useMessages(fnaMessages);
  const language = useLanguage();
  const figures = useFigureLanguage();
  const f = useFnaFigures();
  const [finding, setFinding] = useState<FindingKey | null>(null);
  const [step, setStep] = useState<StepKind | null>(null);
  const [breakdown, setBreakdown] = useState(false);
  const [fill, setFill] = useState(analysis.emergency.fillMonths);
  const a = analysis;
  const c = answers.client;
  const st = a.strategy;
  const status = c.married ? t.about.married.toLowerCase() : t.about.single.toLowerCase();

  // ---- Temuan: one row per section, the questions' order and badges.
  const missingLayers = a.protection.layers.filter((l) => !l.has).map((l) => ({ health: t.q2.health, income: t.q2.income, life: t.q2.life }[l.key].replace(/^[abc] · /, '')));
  const cashTone: Tone = a.cashflow.safe && a.cashflow.spareTone === 'ok' ? 'ok' : a.cashflow.spareJt > 0 ? 'warn' : 'bad';
  const rows: { key: FindingKey; n: string; name: string; tone: Tone; sub: string; gap: string; ok: boolean }[] = [
    {
      key: 'cashflow', n: '0', name: t.findings.cashflow, tone: cashTone, ok: cashTone === 'ok',
      sub: a.cashflow.safe ? t.findings.sub.cashflowSafe : t.findings.sub.cashflowCheck,
      gap: a.cashflow.spareJt > 0 ? t.findings.gap.spare({ amount: f.rp(a.cashflow.spareJt) }) : t.findings.gap.shortMonthly({ amount: f.rp(-a.cashflow.spareJt) }),
    },
    {
      key: 'emergency', n: '1', name: t.tangga.emergency, tone: a.emergency.tone, ok: a.emergency.done,
      sub: t.findings.sub.emergency({ n: f.num(Math.floor(a.emergency.months)), target: a.emergency.targetMonths }),
      gap: a.emergency.done ? t.findings.gap.enough : t.findings.gap.short({ amount: f.rp(a.emergency.gapJt) }),
    },
    {
      key: 'protection', n: '2', name: t.tangga.protection, tone: a.protection.tone, ok: a.protection.done,
      sub: a.protection.done ? t.findings.sub.protectionAll : t.findings.sub.protectionMissing({ names: missingLayers.join(' & ') }),
      gap: a.protection.done ? t.findings.gap.complete : t.findings.gap.none,
    },
    {
      key: 'goals', n: '3', name: t.tangga.goals, tone: a.goals.tone, ok: a.goals.done,
      sub: a.goals.goals.length === 0 ? t.findings.sub.noGoals : t.findings.sub.goals({ amount: f.rp(a.goals.ableJt) }),
      gap: a.goals.goals.length === 0 ? t.findings.gap.dash : a.goals.done ? t.findings.gap.fits : t.findings.gap.shortMonthly({ amount: f.rp(a.goals.gapJt) }),
    },
    {
      key: 'pension', n: '4', name: t.tangga.pension, tone: a.pension.tone, ok: a.pension.done,
      sub: t.findings.sub.pension({ amount: f.rp(a.pension.fundJt) }),
      gap: a.pension.done ? t.findings.gap.enough : t.findings.gap.shortPension({ amount: f.rpM(a.pension.gapJt) }),
    },
    {
      key: 'legacy', n: '5', name: t.tangga.legacy, tone: a.legacy.tone, ok: a.legacy.prepared,
      sub: a.legacy.prepared ? t.findings.sub.legacyYes : t.findings.sub.legacyNo,
      gap: a.legacy.prepared ? t.findings.gap.ready : t.findings.gap.none,
    },
  ];

  // ---- Sudah baik.
  const good = a.good.map((g) => (g === 'assets'
    ? t.good.assets({ names: listOf(a.assets.items.map((x) => t.assetTypes[x.type].toLowerCase()), language) })
    : t.good[g]));

  // ---- Alur uang.
  const rowName = (key: string) => (key === 'living' ? t.flow.living : key === 'installment' ? t.flow.installment : t.tangga[key as keyof typeof t.tangga]);
  const rowNo = (key: string) => (key === 'living' || key === 'installment' ? '0' : String(['emergency', 'protection', 'goals', 'pension', 'legacy'].indexOf(key) + 1));
  const note = (key: string): string => {
    if (key === 'living') return a.flow.savingJt > 0 ? t.flow.notes.livingCut({ amount: f.jt(a.flow.savingJt), pct: patokan.livingMaxPct }) : t.flow.notes.livingOk({ pct: patokan.livingMaxPct });
    if (key === 'installment') return a.cashflow.installmentOver ? t.flow.notes.installmentOver({ pct: patokan.installmentMaxPct }) : t.flow.notes.installmentOk({ pct: patokan.installmentMaxPct });
    if (key === 'emergency') return a.emergency.done ? t.flow.notes.emergencyDone : t.flow.notes.emergency({ amount: f.jt(a.emergency.gapJt), months: a.emergency.fillMonths });
    if (key === 'protection') return a.protection.done ? t.flow.notes.protectionDone : t.flow.notes.protection({ pct: patokan.premiumBudgetPct, income: f.jt(a.cashflow.incomeJt), amount: f.jt(a.protection.budgetJt) });
    if (key === 'goals') return t.flow.notes.need({ amount: f.jt(a.goals.monthlyJt) });
    if (key === 'pension') return t.flow.notes.need({ amount: f.jt(a.pension.monthlyJt) });
    return t.flow.notes.legacy;
  };
  const bar = (side: 'nowJt' | 'idealJt') => a.flow.rows.filter((r) => r[side] > 0);

  // ---- Langkah berikutnya.
  const stepRow = (kind: StepKind): [string, string] => {
    if (kind === 'emergency') return [t.next.emergency, a.emergency.depositCovers ? t.next.emergencyMove({ amount: f.rp(a.emergency.gapJt) }) : t.next.emergencySave({ amount: f.rp(a.emergency.monthlyJt) })];
    if (kind === 'protection') return [t.next.protection, t.next.protectionLine({ amount: f.rp(a.protection.budgetJt) })];
    if (kind === 'goals') return [t.next.goals, t.next.goalsLine];
    return [t.next.pension, t.next.pensionLine];
  };

  const setStrategy = (patch: Partial<FnaPlan['strategy']>) => onPlan({ ...plan, strategy: { ...plan.strategy, ...patch } });
  const targetName = { 2: t.tangga.protection, 3: t.tangga.goals, 4: t.tangga.pension } as const;

  return (
    <div data-fna-result="" className="flex flex-col">
      <header className="rounded-[20px] bg-gradient-to-b from-primary-100 via-primary-50 to-card px-4 pb-3.5 pt-4">
        <p className="text-sm font-extrabold uppercase tracking-wide text-primary-ink">{t.result.report({ date: formatCalendarDay(day, figures) })}</p>
        <h2 className="mt-1.5 text-row font-bold uppercase text-ink">{name}</h2>
        <p className="text-md text-muted">{t.result.meta({ age: c.age, status, children: t.about.children({ n: c.children }) })}</p>
        <p className="mt-3 flex items-baseline gap-2">
          {a.ladder.focus === null ? <span className="text-2xl font-extrabold text-navy">{t.result.allDone}</span> : (
            <><span className="text-2xl font-extrabold text-navy">{t.result.tangga({ n: a.ladder.focus })}</span><span className="text-md text-muted">{t.result.of5}</span></>
          )}
        </p>
        <div className="mt-3"><Staircase done={a.ladder.done} focus={a.ladder.focus} safe={a.cashflow.safe} /></div>
      </header>

      <SectionLabel id="fna-findings">{t.findings.title}</SectionLabel>
      <ul aria-labelledby="fna-findings" className="rounded-lg bg-card px-3.5 py-0.5">
        {rows.map((r, i) => (
          <li key={r.key} className={cn(i > 0 && 'border-t border-divider')}>
            <button type="button" onClick={() => setFinding(r.key)} aria-label={t.findings.open({ name: r.name })} data-fna-finding-row={r.key}
              className="flex min-h-[56px] w-full items-center gap-2.5 py-2.5 text-left">
              <ToneBadge n={r.n} tone={r.tone} />
              <span className="min-w-0 flex-1"><span className="block text-row font-bold text-ink">{r.name}</span><span className="block truncate text-sm text-muted">{r.sub}</span></span>
              <b className={cn('whitespace-nowrap text-md', r.ok ? 'text-success' : 'text-alert')}>{r.gap}</b>
            </button>
          </li>
        ))}
      </ul>

      {good.length > 0 && (
        <>
          <SectionLabel id="fna-good">{t.good.title}</SectionLabel>
          <ul aria-labelledby="fna-good" className="flex flex-wrap gap-1.5">
            {good.map((g) => (
              <li key={g} className="inline-flex min-h-[30px] items-center gap-1 rounded-pill bg-pill-green px-2.5 text-base font-semibold text-pill-green-ink">
                <LineIcon name="check" className="h-3.5 w-3.5" />{g}
              </li>
            ))}
          </ul>
        </>
      )}

      <SectionLabel id="fna-flow">{t.flow.title}</SectionLabel>
      <div className="rounded-lg bg-card p-3.5">
        {(['nowJt', 'idealJt'] as const).map((side) => (
          <div key={side} className={side === 'idealJt' ? 'mt-2.5' : ''}>
            <p className="mb-1 text-base text-muted">{side === 'nowJt' ? t.flow.now : t.flow.ideal}</p>
            <div aria-hidden="true" className="flex h-[22px] gap-0.5 overflow-hidden rounded-md">
              {bar(side).map((r) => (
                <span key={r.key} className={cn('flex items-center justify-center text-sm font-bold text-card', ROW_COLOUR[r.key])} style={{ flex: r[side] }}>
                  {a.flow.incomeJt > 0 && r[side] / a.flow.incomeJt >= 0.08 ? `${Math.round((r[side] / a.flow.incomeJt) * 100)}%` : ''}
                </span>
              ))}
            </div>
          </div>
        ))}
        <table className="relative mt-4 w-full text-md">
          <thead>
            <tr className="border-b border-divider text-sm font-extrabold uppercase tracking-wide text-muted">
              <th className="pb-1.5 text-left font-extrabold">{t.flow.perMonth}</th>
              <th className="w-16 pb-1.5 text-right font-extrabold">{t.flow.now}</th>
              <th className="w-20 pb-1.5 text-right font-extrabold">{t.flow.ideal}</th>
            </tr>
          </thead>
          <tbody>
            {a.flow.rows.map((r) => {
              const diff = Math.round((r.idealJt - r.nowJt) * 10) / 10;
              return (
                <tr key={r.key} className="border-b border-divider">
                  <td className="py-2">
                    <span className="flex items-start gap-2">
                      <i aria-hidden="true" className={cn('mt-1.5 h-2.5 w-2.5 shrink-0 rounded-sm', ROW_COLOUR[r.key])} />
                      <span className="min-w-0"><span className="block"><b className="mr-1 text-sm text-muted">{rowNo(r.key)}</b>{rowName(r.key)}</span>
                        <span className="block text-sm text-muted">{note(r.key)}</span></span>
                    </span>
                  </td>
                  <td className={cn('text-right font-bold', r.nowJt > 0 ? 'text-navy' : 'text-muted')}>{r.nowJt > 0 ? f.jt(r.nowJt) : '—'}</td>
                  <td className={cn('whitespace-nowrap text-right font-bold', r.idealJt > 0 ? 'text-navy' : 'text-muted')}>
                    {diff !== 0 && (
                      <span className={cn('mr-0.5 text-base', diff > 0 ? 'text-signal-green' : 'text-signal-red')}>
                        <span aria-hidden="true">{diff > 0 ? '▲' : '▼'}</span><span className="sr-only">{diff > 0 ? t.flow.up : t.flow.down} </span>
                      </span>
                    )}
                    {r.idealJt > 0 ? f.jt(r.idealJt) : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="font-extrabold"><td className="pt-2">{t.flow.income}</td><td className="pt-2 text-right">{f.jt(a.flow.incomeJt)}</td><td className="pt-2 text-right">{f.jt(a.flow.incomeJt)}</td></tr>
          </tfoot>
        </table>
      </div>

      <SectionLabel id="fna-strategy">{t.strategy.title}</SectionLabel>
      <div className="rounded-lg bg-card p-3.5">
        <p className="mb-2 text-row font-bold">{t.strategy.which}</p>
        <div role="group" aria-label={t.strategy.which} className="flex gap-1.5">
          {([2, 3, 4] as const).map((n) => (
            <button key={n} type="button" aria-pressed={st.target === n} disabled={readOnly} onClick={() => setStrategy({ target: n })}
              className={cn('flex min-h-11 flex-1 flex-col items-center justify-center rounded-row py-1 text-md font-bold', st.target === n ? 'bg-primary text-primary-contrast' : 'bg-hover-row text-navy')}>
              <span className="text-sm opacity-80">{t.strategy.target({ n })}</span>{targetName[n]}
            </button>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2 py-2">
          <span className="min-w-0 flex-1"><span className="block text-row font-bold">{t.strategy.living}</span><span className="block text-sm text-muted">{t.strategy.livingNow({ amount: f.jt(a.cashflow.livingJt) })}</span></span>
          {readOnly ? <b className="text-lg text-navy">{f.jt(st.livingJt)}</b>
            : <StepBox label={t.strategy.living} value={st.livingJt} step={1} onChange={(v) => setStrategy({ livingMinor: jtToMinor(v) })} />}
        </div>
        {st.target === 4 && (
          <div className="flex items-center gap-2 border-t border-divider py-2">
            <span className="min-w-0 flex-1"><span className="block text-row font-bold">{t.strategy.retire}</span><span className="block text-sm text-muted">{t.strategy.retireNow({ age: c.age })}</span></span>
            {readOnly ? <b className="text-lg text-navy">{st.retireAge}</b>
              : <StepBox label={t.strategy.retire} value={st.retireAge} step={1} unit="th" decimals={false} min={c.age + 1} max={75} onChange={(v) => setStrategy({ retireAge: Math.round(v) })} />}
          </div>
        )}
        <button type="button" onClick={() => setBreakdown(true)} aria-label={`${t.strategy.reach({ name: targetName[st.target] })} ${st.addJt > 0 ? f.rp(st.addJt) : t.strategy.enough} — ${t.strategy.open}`}
          className="mt-2 block w-full rounded-lg bg-primary-50 px-3.5 py-3 text-left" data-fna-strategy-card="">
          <span className="block text-base text-muted">{t.strategy.reach({ name: targetName[st.target] })}</span>
          <span className="mt-0.5 block" aria-live="polite">
            {st.addJt > 0
              ? <><span className="text-figure font-extrabold text-alert">+{f.rp(st.addJt)}</span> <span className="text-md text-muted">{t.strategy.perMonth}</span></>
              : <span className="text-2xl font-extrabold text-success">{t.strategy.enough}</span>}
          </span>
        </button>
        {st.addJt > 0 && (
          <p className="mt-2 text-base text-muted">
            {st.saveTo === null ? t.strategy.saveNot : t.strategy.save({ cut: f.rp(Math.round((st.livingJt - st.saveTo) * 10) / 10), to: f.rp(st.saveTo) })}
          </p>
        )}
      </div>

      {a.steps.length > 0 && (
        <>
          <SectionLabel id="fna-next">{t.next.title}</SectionLabel>
          <ul aria-labelledby="fna-next" className="rounded-lg bg-card px-3.5 py-0.5">
            {a.steps.map((s, i) => {
              const [title, line] = stepRow(s.kind);
              return (
                <li key={s.kind} className={cn(i > 0 && 'border-t border-divider')}>
                  <button type="button" onClick={() => setStep(s.kind)} aria-label={t.next.open({ name: title })} data-fna-step-row={s.kind}
                    className="flex min-h-[60px] w-full items-center gap-3 py-3 text-left">
                    <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary-50 text-base font-extrabold text-primary-ink">{s.tangga}</span>
                    <span className="min-w-0 flex-1"><span className="block text-row font-bold">{title}</span><span className="block text-base text-muted">{line}</span></span>
                    <LineIcon name="chevronRight" className="h-5 w-5 text-primary-ink" />
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <SectionLabel id="fna-calc">{t.calc.title}</SectionLabel>
      <FnaAllocationCalculator allocation={a.allocation} input={plan.allocation} patokan={patokan} readOnly={readOnly}
        onChange={(allocation) => onPlan({ ...plan, allocation })} />

      <FindingSheet open={finding !== null} which={finding} analysis={a} answers={answers} patokan={patokan} onClose={() => setFinding(null)} />
      <StepSheet open={step !== null} kind={step} analysis={a} answers={answers} patokan={patokan} fill={fill} onFill={setFill} onClose={() => setStep(null)} />
      <BreakdownSheet open={breakdown} analysis={a} patokan={patokan} onClose={() => setBreakdown(false)} />
    </div>
  );
}

/** `deposito & emas`, `a, b & c` — `and` in English. */
function listOf(items: string[], language: string): string {
  if (items.length <= 1) return items.join('');
  const and = language === 'id' ? '&' : 'and';
  return `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1]}`;
}
