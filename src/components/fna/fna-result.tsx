'use client';

import { useState } from 'react';
import { LineIcon } from '@/components/ui/line-icon';
import { useFigureLanguage, useLanguage, useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { cn } from '@/lib/cn';
import { formatCalendarDay } from '@/lib/format';
import {
  jtToMinor, type FnaAnalysis, type FnaAnswers, type FnaLimits, type FnaPatokan, type FnaPlan, type FnaWhy, type LayerKey, type Tone,
} from '@/lib/fna';
import { FnaAllocationCalculator, StepBox } from './fna-allocation';
import { inSentence, ROW_COLOUR, RowButton, SectionLabel, Staircase, ToneBadge, useFnaFigures } from './fna-parts';
import { BreakdownSheet, FindingSheet, StepSheet, type FindingKey, type StepKind } from './fna-sheets';
import { InfoTip } from './info-tip';

const LETTER: Record<LayerKey, string> = { health: 'a', income: 'b', life: 'c' };

/**
 * **③ Hasil — the final storyline** (P19.39-T2 AC-1; R8 *Update 27 Nov (5)*; *since P19.44*, the P0 spec of 2 Dec): the
 * header card (*LAPORAN · date*, the NAME, age · status · children, *Tangga n dari 5* — or, when money runs short, the
 * red ***Fokus sekarang: 0 · Alur uang***, P0-4 — the staircase and its base strip) → **Temuan** → **Sudah baik** →
 * **Alur uang · sekarang vs ideal** (Proteksi's ideal *up to* its need, *"Butuh x jt · dapat y jt dari sisa"*, P0-6) →
 * **Strategi personal finance** → **Langkah berikutnya** (0 *Atur ulang cicilan & pengeluaran*; 1 the dana darurat, its
 * *awal 1 bulan* or *Pindahkan kelebihan dana darurat*; 2 Proteksi; 3 Tujuan; 4 *Atur rencana pensiun*) → **Kalkulator
 * alokasi**. **An ⓘ after every number the analysis works out** (P0-8), its words the server's (`why`). Every figure is
 * the server's.
 */
export function FnaResult({
  name, day, analysis, patokan, why, limits, answers, plan, onPlan, readOnly,
}: {
  name: string; day: string; analysis: FnaAnalysis; patokan: FnaPatokan; why: Record<string, FnaWhy>; answers: FnaAnswers; plan: FnaPlan;
  /** *Pensiun di usia*'s top and the Kalkulator's bounds — the server's `limits` (invariant §7). */
  limits: FnaLimits;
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
  const cf = a.cashflow;
  const status = c.married ? t.about.married.toLowerCase() : t.about.single.toLowerCase();
  const layerName = (k: LayerKey) => ({ health: t.q2.health, income: t.q2.income, life: t.q2.life }[k].replace(/^[abc] · /, ''));

  // ---- The base strip (P0-4): never *Perlu dicek*.
  const strip = !cf.fix ? { kind: 'safe' as const }
    : cf.spareJt < 0 ? { kind: 'minus' as const, words: t.result.minus({ amount: f.rp(-cf.spareJt) }) }
      : cf.spareJt === 0 ? { kind: 'zero' as const, words: t.result.zero({ amount: f.rp(0) }) }
        : { kind: 'installment' as const, words: t.result.installmentHigh({ pct: cf.installmentPct, max: patokan.installmentMaxPct }) };

  // ---- *Pindahkan kelebihan dana darurat* (P0-5): the option in use, else the first.
  const move = a.move;
  const moveOption = move ? move.options.find((o) => o.to === move.chosen) ?? move.options[0] ?? null : null;
  const moveTo = (o: NonNullable<typeof moveOption>) => (o.to === 'goals' && o.goal !== null
    ? t.next.extraTo.goal({ name: inSentence(a.goals.goals[o.goal].label?.trim() || t.goalTypes[a.goals.goals[o.goal].type]) })
    : o.to === 'pension' ? t.next.extraTo.pension : t.next.extraTo.protection);
  const moved = move?.chosen ? move.options.find((o) => o.to === move.chosen) ?? null : null;

  // ---- Temuan: one row per section, the questions' order and badges.
  const missingLayers = a.protection.layers.filter((l) => l.state === 'missing').map((l) => layerName(l.key));
  const cashTone: Tone = cf.fix ? 'bad' : cf.spareTone === 'ok' ? 'ok' : 'warn';
  const em = a.emergency;
  const pe = a.pension;
  const rv = pe.retiredView;
  const rows: { key: FindingKey; n: string; name: string; tone: Tone; sub: string; gap: string; ok: boolean; why: string }[] = [
    {
      key: 'cashflow', n: '0', name: t.findings.cashflow, tone: cashTone, ok: cashTone === 'ok', why: 'finding.cashflow',
      sub: !cf.fix ? t.findings.sub.cashflowSafe : cf.installmentOver ? t.findings.sub.cashflowInstallment({ pct: cf.installmentPct }) : t.findings.sub.cashflowShort,
      gap: cf.spareJt >= 0 ? t.findings.gap.spare({ amount: f.rp(cf.spareJt) }) : t.findings.gap.shortMonthly({ amount: f.rp(-cf.spareJt) }),
    },
    {
      key: 'emergency', n: '1', name: t.tangga.emergency, tone: em.tone, ok: em.done, why: 'finding.emergency',
      sub: t.findings.sub.emergency({ n: f.num(Math.floor(em.months)), target: em.targetMonths }),
      // P0-5: above the target, *Lebih Rp y jt* in green — never *Kurang Rp −y*.
      // UI-274: once *Pakai saran ini* moved the extra, where it went.
      gap: moved ? t.findings.gap.moved({ amount: f.rp(moved.amountJt), to: moveTo(moved) })
        : em.extraJt > 0 ? t.findings.gap.over({ amount: f.rp(em.extraJt) }) : em.done ? t.findings.gap.enough : t.findings.gap.short({ amount: f.rp(em.gapJt) }),
    },
    {
      key: 'protection', n: '2', name: t.tangga.protection, tone: a.protection.tone, ok: a.protection.done, why: 'finding.protection',
      sub: !a.protection.done ? t.findings.sub.protectionMissing({ names: missingLayers.join(' & ') })
        : a.protection.layers.some((l) => l.reason === 'no_dependants') ? t.findings.sub.protectionNotNeeded
          : a.protection.layers.some((l) => l.reason === 'retired') ? t.sheets.protection.noWork : t.findings.sub.protectionAll,
      gap: a.protection.done ? t.findings.gap.complete : t.findings.gap.none,
    },
    {
      key: 'goals', n: '3', name: t.tangga.goals, tone: a.goals.tone, ok: a.goals.done, why: 'finding.goals',
      sub: a.goals.goals.length === 0 ? t.findings.sub.noGoals : t.findings.sub.goals({ amount: f.rp(a.goals.monthlyJt) }),
      gap: a.goals.goals.length === 0 ? t.findings.gap.dash : a.goals.done ? t.findings.gap.fits : t.findings.gap.shortMonthly({ amount: f.rp(a.goals.gapJt) }),
    },
    rv ? {
      // P0-3, the retired path: covered, or *Cukup sampai usia ±n* — never a saving a month.
      key: 'pension' as const, n: '4', name: t.tangga.pension, tone: pe.tone, ok: pe.done, why: 'finding.pension',
      sub: t.findings.sub.pensionRetired({ amount: f.rp(rv.incomeJt) }),
      gap: rv.covered ? t.findings.gap.pensionCovered : t.findings.gap.lastsTo({ age: rv.lastsToAge ?? c.age }),
    } : {
      key: 'pension' as const, n: '4', name: t.tangga.pension, tone: pe.tone, ok: pe.done, why: 'finding.pension',
      sub: t.findings.sub.pension({ amount: f.rp(pe.hasJt) }),
      gap: pe.done ? t.findings.gap.enough : t.findings.gap.shortPension({ amount: f.rp(pe.gapJt) }),
    },
    {
      key: 'legacy', n: '5', name: t.tangga.legacy, tone: a.legacy.tone, ok: a.legacy.prepared, why: '',
      sub: a.legacy.prepared ? t.findings.sub.legacyYes : t.findings.sub.legacyNo,
      gap: a.legacy.prepared ? t.findings.gap.ready : t.findings.gap.none,
    },
  ];

  // ---- Sudah baik.
  const good = a.good.map((g) => (g === 'assets'
    ? t.good.assets({ names: listOf(a.assets.items.map((x) => inSentence(t.assetTypes[x.type])), language) })
    : t.good[g]));

  // ---- Alur uang.
  const rowName = (key: string) => (key === 'living' ? t.flow.living : key === 'installment' ? t.flow.installment : t.tangga[key as keyof typeof t.tangga]);
  const rowNo = (key: string) => (key === 'living' || key === 'installment' ? '0' : String(['emergency', 'protection', 'goals', 'pension', 'legacy'].indexOf(key) + 1));
  const ideal = (key: string) => a.flow.rows.find((r) => r.key === key)!;
  const note = (key: string): string => {
    if (key === 'living') {
      if (pe.retired) return t.flow.notes.livingRetired;
      return a.flow.savingJt > 0 ? t.flow.notes.livingCut({ amount: f.jt(a.flow.savingJt), pct: patokan.livingMaxPct }) : t.flow.notes.livingOk({ pct: patokan.livingMaxPct });
    }
    if (key === 'installment') return cf.installmentOver ? t.flow.notes.installmentOver({ pct: patokan.installmentMaxPct }) : t.flow.notes.installmentOk({ pct: patokan.installmentMaxPct });
    if (key === 'emergency') return em.done ? t.flow.notes.emergencyDone : t.flow.notes.emergency({ amount: f.jt(em.gapJt), months: em.fillMonths });
    if (key === 'protection') {
      return a.protection.done ? t.flow.notes.protectionDone
        : t.flow.notes.protection({ need: f.jt(a.flow.needsJt[1]), got: f.jt(ideal('protection').idealJt) });
    }
    if (key === 'goals') return t.flow.notes.need({ amount: f.jt(a.goals.monthlyJt) });
    if (key === 'pension') return t.flow.notes.need({ amount: f.jt(pe.monthlyJt) });
    return t.flow.notes.legacy;
  };
  const flowWhy: Record<string, FnaWhy | undefined> = {
    living: why['flow.living'], emergency: why['flow.emergency'], protection: why['flow.protection'], goals: why['flow.goals'], pension: why['flow.pension'],
  };
  const bar = (side: 'nowJt' | 'idealJt') => a.flow.rows.filter((r) => r[side] > 0);

  // ---- Langkah berikutnya.
  const missing = a.protection.missing;
  const stepRow = (kind: StepKind): [string, string, FnaWhy | undefined] => {
    if (kind === 'cashflow') {
      const fix = cf.fix!;
      return [t.next.cashflow, cf.installmentOver
        ? t.next.cashflowLine({ pct: cf.installmentPct, max: patokan.installmentMaxPct, amount: f.rp(fix.maxInstallmentJt) })
        : t.next.minusLine({ spare: f.rp(cf.spareJt), pct: patokan.savingMinPct, amount: f.rp(fix.minSpareJt) }), why['step.cashflow']];
    }
    if (kind === 'starter') return [t.next.starter({ n: em.starter!.months }), t.next.starterLine({ target: f.rp(em.starter!.targetJt), gap: f.rp(em.starter!.gapJt) }), why['step.starter']];
    if (kind === 'emergency') {
      return [t.next.emergency, em.depositCovers ? t.next.emergencyMove({ amount: f.rp(em.gapJt) }) : t.next.emergencySave({ amount: f.rp(em.monthlyJt) }), why['step.emergency']];
    }
    if (kind === 'extra') {
      const line = moveOption
        ? t.next.extraLine({ amount: f.rp(moveOption.amountJt), to: moveTo(moveOption), before: f.rp(moveOption.beforeJt), after: f.rp(moveOption.afterJt) })
        : '';
      return [t.next.extra, move?.chosen ? `${line} · ${t.next.used}` : line, why['step.extra']];
    }
    if (kind === 'protection') {
      const names = missing.map((m) => layerName(m.key).toLowerCase()).join(' & ');
      const first = missing[0];
      const line = !first || first.premiumJt === null ? t.next.protectionNoProduct
        : missing.length > 1
          ? t.next.protectionLine({ first: LETTER[first.key], amount: f.rp(first.premiumJt), letters: missing.map((m) => LETTER[m.key]).join(' + '), total: f.rp(a.protection.needJt) })
          : t.next.protectionOne({ first: LETTER[first.key], amount: f.rp(first.premiumJt) });
      return [t.next.protection({ names }), line, why['step.protection']];
    }
    if (kind === 'goals') return [t.next.goals, t.next.goalsLine, why['finding.goals']];
    return [t.next.pension, pe.later ? t.next.pensionLine({ age: pe.later.retireAge, amount: f.rp(pe.later.monthlyJt) }) : t.next.pensionPlain({ amount: f.rp(pe.monthlyJt) }),
      why['step.pension'] ?? why['finding.pension']];
  };

  const setStrategy = (patch: Partial<FnaPlan['strategy']>) =>
    onPlan({ ...plan, strategy: { ...plan.strategy, ...patch } });
  const targetName = { 2: t.tangga.protection, 3: t.tangga.goals, 4: t.tangga.pension, 5: t.tangga.legacy } as const;

  return (
    <div data-fna-result="" className="flex flex-col">
      <header className="rounded-[20px] bg-gradient-to-b from-primary-100 via-primary-50 to-card px-4 pb-3.5 pt-4">
        <p className="text-sm font-extrabold uppercase tracking-wide text-primary-ink">{t.result.report({ date: formatCalendarDay(day, figures) })}</p>
        <h2 className="mt-1.5 text-row font-bold uppercase text-ink">{name}</h2>
        <p className="text-md text-muted">{t.result.meta({ age: c.age, status, children: t.about.children({ n: c.children }) })}</p>
        <p className="mt-3 flex items-baseline gap-2" data-fna-focus={cf.fix ? '0' : String(a.ladder.focus ?? '')}>
          {cf.fix ? (
            // P0-4: *"Fokus sekarang: 0 · Alur uang"* in red while money runs short.
            <><span className="text-md text-muted">{t.result.focusNow}</span><span className="text-2xl font-extrabold text-alert">{t.result.focusZero}</span></>
          ) : a.ladder.focus === null ? <span className="text-2xl font-extrabold text-navy">{t.result.allDone}</span> : (
            <><span className="text-2xl font-extrabold text-navy">{t.result.tangga({ n: a.ladder.focus })}</span><span className="text-md text-muted">{t.result.of5}</span></>
          )}
        </p>
        <div className="mt-3"><Staircase done={a.ladder.done} focus={cf.fix ? null : a.ladder.focus} strip={strip} /></div>
      </header>

      <SectionLabel id="fna-findings">{t.findings.title}</SectionLabel>
      <ul aria-labelledby="fna-findings" className="rounded-lg bg-card px-3.5 py-0.5">
        {rows.map((r, i) => (
          <li key={r.key} className={cn(i > 0 && 'border-t border-divider')}>
            <RowButton label={`${t.findings.open({ name: r.name })} — ${r.gap}`} onClick={() => setFinding(r.key)} data={{ 'data-fna-finding-row': r.key }}
              className="min-h-[56px] py-2.5">
              <span className="flex w-full items-center gap-2.5">
                <ToneBadge n={r.n} tone={r.tone} />
                <span className="min-w-0 flex-1"><span className="block text-row font-bold text-ink">{r.name}</span><span className="block truncate text-sm text-muted">{r.sub}</span></span>
                <b className={cn('flex max-w-[55%] items-center text-right text-md', r.ok ? 'text-success' : 'text-alert', r.key !== 'pension' && !(r.key === 'emergency' && moved) && 'whitespace-nowrap')} data-fna-gap={r.key}>
                  {r.gap}
                  {r.why && <InfoTip text={why[r.why]} name={r.name} />}
                </b>
              </span>
            </RowButton>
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
        <table className="relative mt-4 w-full text-md" data-fna-flow-table="">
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
                <tr key={r.key} className="border-b border-divider" data-fna-flow-row={r.key}>
                  <td className="py-2">
                    <span className="flex items-start gap-2">
                      <i aria-hidden="true" className={cn('mt-1.5 h-2.5 w-2.5 shrink-0 rounded-sm', ROW_COLOUR[r.key])} />
                      <span className="min-w-0">
                        <span className="block"><b className="mr-1 text-sm text-muted">{rowNo(r.key)}</b>{rowName(r.key)}
                          <InfoTip text={flowWhy[r.key]} name={rowName(r.key)} />
                        </span>
                        <span className="block text-sm text-muted">{note(r.key)}</span>
                      </span>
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
          {limits.strategyTargets.map((n) => (
            <button key={n} type="button" aria-pressed={st.target === n} disabled={readOnly} onClick={() => setStrategy({ target: n })}
              className={cn('flex min-h-11 flex-1 flex-col items-center justify-center rounded-row py-1 text-md font-bold', st.target === n ? 'bg-primary text-primary-contrast' : 'bg-hover-row text-navy')}>
              <span className="text-sm opacity-80">{t.strategy.target({ n })}</span>{targetName[n]}
            </button>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2 py-2">
          <span className="min-w-0 flex-1"><span className="block text-row font-bold">{t.strategy.living}</span><span className="block text-sm text-muted">{t.strategy.livingNow({ amount: f.jt(cf.livingJt) })}</span></span>
          {readOnly ? <b className="text-lg text-navy">{f.jt(st.livingJt)}</b>
            : <StepBox label={t.strategy.living} value={st.livingJt} step={1} onChange={(v) => setStrategy({ livingMinor: jtToMinor(v) })} />}
        </div>
        {st.target === 4 && !pe.retired && (
          <div className="flex items-center gap-2 border-t border-divider py-2">
            <span className="min-w-0 flex-1"><span className="block text-row font-bold">{t.strategy.retire}</span><span className="block text-sm text-muted">{t.strategy.retireNow({ age: c.age })}</span></span>
            {readOnly ? <b className="text-lg text-navy">{st.retireAge}</b>
              : <StepBox label={t.strategy.retire} value={st.retireAge} step={1} unit="th" decimals={false} min={c.age} max={limits.retireAgeMax} onChange={(v) => setStrategy({ retireAge: Math.round(v) })} />}
          </div>
        )}
        <RowButton label={`${t.strategy.reach({ name: targetName[st.target] })} ${st.addJt > 0 ? f.rp(st.addJt) : t.strategy.enough} — ${t.strategy.open}`}
          onClick={() => setBreakdown(true)} data={{ 'data-fna-strategy-card': '' }} className="mt-2 block w-full rounded-lg bg-primary-50 px-3.5 py-3 text-left">
          <span className="block w-full">
            <span className="block text-base text-muted">{t.strategy.reach({ name: targetName[st.target] })}</span>
            <span className="mt-0.5 flex items-center" aria-live="polite">
              {st.addJt > 0
                ? <><span className="text-figure font-extrabold text-alert">+{f.rp(st.addJt)}</span>&nbsp;<span className="text-md text-muted">{t.strategy.perMonth}</span></>
                : <span className="text-2xl font-extrabold text-success">{t.strategy.enough}</span>}
              <InfoTip text={why.strategy} name={t.strategy.title} />
            </span>
          </span>
        </RowButton>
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
              const [title, line, tip] = stepRow(s.kind);
              return (
                <li key={s.kind} className={cn(i > 0 && 'border-t border-divider')}>
                  <RowButton label={`${t.next.open({ name: title })} — ${line}`} onClick={() => setStep(s.kind)} data={{ 'data-fna-step-row': s.kind }} className="min-h-[60px] py-3">
                    <span className="flex w-full items-center gap-3">
                      <span aria-hidden="true" className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-base font-extrabold',
                        s.tangga === 0 ? 'bg-pill-red text-pill-red-ink' : 'bg-primary-50 text-primary-ink')}>{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-row font-bold">{title}</span>
                        <span className="block text-base text-muted">{line}<InfoTip text={tip} name={title} /></span>
                      </span>
                      <LineIcon name="chevronRight" className="h-5 w-5 shrink-0 text-primary-ink" />
                    </span>
                  </RowButton>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <SectionLabel id="fna-calc">{t.calc.title}</SectionLabel>
      <FnaAllocationCalculator allocation={a.allocation} input={plan.allocation} patokan={patokan} why={why} limits={limits} readOnly={readOnly}
        onChange={(allocation) => onPlan({ ...plan, allocation })} />

      <FindingSheet open={finding !== null} which={finding} analysis={a} answers={answers} patokan={patokan} why={why} onClose={() => setFinding(null)} />
      <StepSheet open={step !== null} kind={step} analysis={a} answers={answers} patokan={patokan} why={why} fill={fill} onFill={setFill}
        readOnly={readOnly} onMove={(emergencyMove) => onPlan({ ...plan, emergencyMove })} onClose={() => setStep(null)} />
      <BreakdownSheet open={breakdown} analysis={a} patokan={patokan} why={why} onClose={() => setBreakdown(false)} />
    </div>
  );
}

/** `deposito & emas`, `a, b & c` — `and` in English. */
function listOf(items: string[], language: string): string {
  if (items.length <= 1) return items.join('');
  const and = language === 'id' ? '&' : 'and';
  return `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1]}`;
}
