'use client';

import type { ReactNode } from 'react';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { LineIcon } from '@/components/ui/line-icon';
import { useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { cn } from '@/lib/cn';
import type { FnaAnalysis, FnaAnswers, FnaPatokan, LayerKey, Tone } from '@/lib/fna';
import { Bar, useFnaFigures } from './fna-parts';

export type FindingKey = 'cashflow' | 'emergency' | 'protection' | 'goals' | 'pension' | 'legacy';
export type StepKind = FnaAnalysis['steps'][number]['kind'];

const TONE_TEXT: Record<Tone, string> = { ok: 'text-success', warn: 'text-pill-amber-ink', bad: 'text-alert', none: 'text-muted' };

/** The green *SARAN* box, short, with the key numbers bold where the words pass them. */
function Advice({ children }: { children: ReactNode }) {
  const t = useMessages(fnaMessages).sheets;
  return (
    <div className="mt-3 rounded-row bg-pill-green px-3 py-2.5">
      <p className="text-sm font-extrabold tracking-wide text-pill-green-ink">{t.advice}</p>
      <p className="mt-0.5 text-row font-semibold text-ink">{children}</p>
    </div>
  );
}

/** *KENAPA* in dark ink — never grey body text (R8 *Temuan rows are tappable*). */
function Why({ children }: { children: ReactNode }) {
  const t = useMessages(fnaMessages).sheets;
  return (
    <>
      <p className="mb-0.5 mt-3 text-sm font-extrabold tracking-wide text-muted">{t.why}</p>
      <p className="text-md text-ink">{children}</p>
    </>
  );
}

/** Two tiles: *Sekarang* (orange tint) and *Target* (grey), then the bar with its %, then the gap in its colour. */
function Tiles({ now, target, pct, tone, gap }: {
  now: [string, string, string]; target: [string, string, string]; pct: number; tone: Tone; gap: string;
}) {
  const tile = (x: [string, string, string], cls: string) => (
    <div className={cn('rounded-lg px-3 py-2.5', cls)}>
      <p className="text-sm font-bold uppercase tracking-wide text-muted">{x[0]}</p>
      <p className="whitespace-nowrap text-xl font-extrabold text-navy">{x[1]}</p>
      <p className="text-base text-ink">{x[2]}</p>
    </div>
  );
  return (
    <>
      <div className="grid grid-cols-2 gap-2">{tile(now, 'bg-primary-50')}{tile(target, 'bg-hover-row')}</div>
      <div className="mt-3 flex items-center gap-2">
        <Bar pct={pct} tone={tone === 'ok' ? 'ok' : tone === 'warn' ? 'warn' : tone === 'bad' ? 'bad' : 'none'} className="h-2.5" />
        <span className={cn('text-base font-bold', TONE_TEXT[tone])}>{pct}%</span>
      </div>
      <p className={cn('mt-2 text-lg font-extrabold', TONE_TEXT[tone])}>{gap}</p>
    </>
  );
}

/**
 * **The segitiga asuransi** (R8 *2 Proteksi*): a Kesehatan the base, b Penghasilan, c Jiwa the top; green with ✓ when
 * in place, red when missing; the labels inside. Drawn with the tokens' fills; the words are the layer names.
 */
function Triangle({ layers }: { layers: FnaAnalysis['protection']['layers'] }) {
  const t = useMessages(fnaMessages);
  const has = (key: LayerKey) => layers.find((l) => l.key === key)?.has ?? false;
  const band = (key: LayerKey, label: string, shape: string) => (
    <div className={cn('flex h-9 items-center justify-center text-base font-extrabold', shape, has(key) ? 'bg-pill-green text-pill-green-ink' : 'bg-pill-red text-pill-red-ink')}>
      {label}{has(key) ? <LineIcon name="check" className="ml-1 h-4 w-4" /> : null}
    </div>
  );
  return (
    <div role="img" aria-label={layers.map((l) => `${{ health: 'a', income: 'b', life: 'c' }[l.key]} ${l.has ? t.sheets.protection.has : t.sheets.protection.missing}`).join(', ')}
      className="mx-auto flex w-full max-w-[320px] flex-col items-center gap-1">
      <div className="w-[40%]">{band('life', t.q2.life.replace(' · ', ' '), '[clip-path:polygon(50%_0,100%_100%,0_100%)] h-10 pt-3')}</div>
      <div className="w-[70%]">{band('income', t.q2.income.replace(' · ', ' '), '[clip-path:polygon(12%_0,88%_0,100%_100%,0_100%)]')}</div>
      <div className="w-full">{band('health', t.q2.health.replace(' · ', ' '), '[clip-path:polygon(7%_0,93%_0,100%_100%,0_100%)]')}</div>
    </div>
  );
}

/**
 * **A finding's detail** (R8 *Temuan rows are tappable*): two tiles, the bar with %, the gap in its colour, *KENAPA*
 * in dark ink, the green *SARAN*; **2 Proteksi** the segitiga and one block per layer; **4 Pensiun** a receipt. Each fits
 * the sheet at 375 × 812 and never scrolls (R8 *Detail sheets never scroll*).
 */
export function FindingSheet({ open, which, analysis, answers, patokan, onClose }: {
  open: boolean; which: FindingKey | null; analysis: FnaAnalysis; answers: FnaAnswers; patokan: FnaPatokan; onClose: () => void;
}) {
  const t = useMessages(fnaMessages);
  const f = useFnaFigures();
  const s = t.sheets;
  if (!which) return null;
  const a = analysis;
  let title = '';
  let body: ReactNode = null;
  if (which === 'cashflow') {
    const cf = a.cashflow;
    title = `0 · ${t.findings.cashflow}`;
    const ok = cf.spareTone === 'ok' && cf.safe;
    body = (
      <>
        <Tiles now={[s.setAside, `${cf.sparePct}%`, s.pension.perMonth({ amount: f.rp(cf.spareJt) })]}
          target={[s.rule, `${patokan.savingMinPct}–${patokan.savingMaxPct}%`, t.q0.income]}
          pct={ok ? 100 : Math.max(0, cf.sparePct)} tone={ok ? 'ok' : cf.spareJt > 0 ? 'warn' : 'bad'}
          gap={ok ? s.cashflow.ok : s.cashflow.under} />
        <Why>{s.cashflow.why({ income: f.rp(cf.incomeJt), living: f.rp(cf.livingJt), installment: f.rp(cf.installmentJt) })}</Why>
        <Advice>{ok ? s.cashflow.adviceOk({ pct: patokan.savingMaxPct }) : s.cashflow.adviceUnder({ pct: patokan.savingMinPct })}</Advice>
      </>
    );
  }
  if (which === 'emergency') {
    const e = a.emergency;
    const who = answers.client.selfEmployed ? s.emergency.selfEmployed : answers.client.married || answers.client.children > 0 ? s.emergency.family : s.emergency.single;
    title = `1 · ${t.tangga.emergency}`;
    body = (
      <>
        <Tiles now={[s.now, s.months({ n: f.num(Math.floor(e.months)) }), f.rp(e.savedJt)]} target={[s.target, s.months({ n: String(e.targetMonths) }), f.rp(e.targetJt)]}
          pct={e.progressPct} tone={e.tone} gap={e.done ? s.emergency.done : t.findings.gap.short({ amount: f.rp(e.gapJt) })} />
        <Why>{s.emergency.why({ cost: f.rp(e.monthlyCostJt), living: f.num(a.cashflow.livingJt), installment: f.num(a.cashflow.installmentJt), months: e.targetMonths, who })}</Why>
        <Advice>{e.done ? s.emergency.done : e.depositCovers
          ? s.emergency.adviceMove({ amount: f.rp(e.gapJt), deposit: f.rp(e.depositJt) })
          : s.emergency.adviceSave({ amount: f.rp(e.monthlyJt), months: e.fillMonths })}</Advice>
      </>
    );
  }
  if (which === 'protection') {
    const pr = a.protection;
    const p = patokan;
    const missing = pr.layers.filter((l) => !l.has);
    const names = (k: LayerKey) => ({ health: t.q2.health, income: t.q2.income, life: t.q2.life }[k].replace(' · ', ' '));
    title = `2 · ${t.tangga.protection}`;
    body = (
      <>
        <p className="mb-1 text-sm font-extrabold tracking-wide text-muted">{s.protection.triangle}</p>
        <Triangle layers={pr.layers} />
        <ul className="mt-1">
          {pr.layers.map((l, i) => (
            <li key={l.key} className={cn('py-2', i > 0 && 'border-t border-divider')}>
              <div className="flex items-center gap-2.5">
                <span aria-hidden="true" className={cn('flex h-[26px] w-[26px] items-center justify-center rounded-md text-base font-extrabold', l.has ? 'bg-success text-card' : 'bg-pill-red text-pill-red-ink')}>
                  {l.has ? <LineIcon name="check" className="h-3.5 w-3.5" /> : { health: 'a', income: 'b', life: 'c' }[l.key]}
                </span>
                <b className="flex-1 text-row">{names(l.key).replace(/^[abc] /, '')}</b>
                <span className={cn('rounded-pill px-2 py-0.5 text-sm font-bold', l.has ? 'bg-pill-green text-pill-green-ink' : 'bg-pill-red text-pill-red-ink')}>{l.has ? s.protection.has : s.protection.missing}</span>
              </div>
              <p className="ml-9 mt-1 text-md"><span className="text-muted">{s.protection.target}</span>{' '}
                <b className="text-navy">{l.key === 'health' ? s.protection.healthTarget : l.key === 'income'
                  ? s.protection.incomeTarget({ from: f.rp(l.coverJt ?? 0), to: f.jt(l.coverMaxJt ?? 0) }) : `±${f.rpM(l.coverJt ?? 0)}`}</b></p>
              {l.key !== 'health' && (
                <p className="ml-9 text-base"><span className="text-muted">{s.protection.count}</span>{' '}
                  {l.key === 'income' ? s.protection.incomeCount({ yearly: f.rp(pr.yearlyIncomeJt), from: p.ciCoverYears, to: p.ciCoverYearsMax })
                    : s.protection.lifeCount({ yearly: f.rp(pr.yearlyIncomeJt), n: p.lifeCoverYears })}</p>
              )}
              <p className="ml-9 text-base"><span className="text-muted">{s.protection.reason}</span>{' '}
                {l.key === 'health' ? s.protection.healthReason : l.key === 'income' ? s.protection.incomeReason({ from: p.ciCoverYears, to: p.ciCoverYearsMax }) : s.protection.lifeReason({ n: p.lifeCoverYears })}</p>
            </li>
          ))}
        </ul>
        <Advice>{missing.length === 0 ? s.protection.adviceDone : s.protection.advice({ first: names(missing[0].key), then: missing[1] ? names(missing[1].key) : '' })}</Advice>
      </>
    );
  }
  if (which === 'goals') {
    const g = a.goals;
    title = `3 · ${t.tangga.goals}`;
    const parts = g.goals.map((x) => `${x.label?.trim() || t.goalTypes[x.type]} ${f.rp(x.monthlyJt)}`).join(' + ');
    const first = g.options.find((o) => o.kind === 'first');
    const later = g.options.find((o) => o.kind === 'later');
    const nameOf = (i: number) => (g.goals[i].label?.trim() || t.goalTypes[g.goals[i].type]);
    body = g.goals.length === 0 ? <p className="text-md">{t.findings.sub.noGoals}</p> : (
      <>
        <Tiles now={[s.can, f.rp(g.ableJt), s.perMonth]} target={[s.needs, f.rp(g.monthlyJt), s.perMonth]} pct={g.progressPct} tone={g.tone}
          gap={g.done ? t.findings.gap.fits : t.findings.gap.shortMonthly({ amount: f.rp(g.gapJt) })} />
        <Why>{s.goals.why({ parts })}</Why>
        {later && <Advice>{first ? s.goals.advice({ first: nameOf(first.goal), later: nameOf(later.goal).toLowerCase(), years: later.years })
          : s.goals.adviceOne({ later: nameOf(later.goal).toLowerCase(), years: later.years })}</Advice>}
      </>
    );
  }
  if (which === 'pension') {
    const pe = a.pension;
    title = `4 · ${t.tangga.pension} · ${s.pension.sub({ age: pe.retireAge, n: pe.yearsLeft })}`;
    const R = ({ n, label, value, last }: { n: string; label: ReactNode; value: string; last?: boolean }) => (
      <div className={cn('flex items-center gap-2 py-1.5', !last && 'border-b border-divider')}>
        <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-hover-row text-sm font-extrabold text-navy">{n}</span>
        <span className="flex-1 text-md">{label}</span><b className="whitespace-nowrap text-md text-navy">{value}</b>
      </div>
    );
    body = (
      <>
        <div className="rounded-lg border-[1.5px] border-hairline px-3">
          <R n="1" label={s.pension.income} value={s.pension.perMonth({ amount: f.rp(pe.incomeJt) })} />
          <R n="2" label={s.pension.need({ pct: patokan.pensionIncomePct })} value={s.pension.perMonth({ amount: f.rp(pe.needMonthlyJt) })} />
          <R n="3" label={s.pension.year} value={f.rp(pe.yearlyJt)} />
          <R n="4" label={s.pension.fund({ n: patokan.pensionYears })} value={`±${f.rpM(pe.fundNeededJt)}`} />
          <R n="5" label={s.pension.has} value={`− ${f.rp(pe.fundJt)}`} last />
          <div className="flex items-center gap-2 border-t-[1.5px] border-ink py-2">
            <span aria-hidden="true" className="w-5 text-center font-extrabold">=</span>
            <b className="flex-1 text-md">{s.pension.short}</b><b className="text-row text-alert">±{f.rpM(pe.gapJt)}</b>
          </div>
          <R n="6" label={s.pension.time} value={s.pension.monthsValue({ n: Math.max(12, pe.months) })} />
          <R n="7" label={s.pension.flat({ n: Math.max(12, pe.months) })} value={s.pension.perMonth({ amount: `±${f.rp(pe.flatMonthlyJt)}` })} last />
          <div className="-mx-3 mb-2 mt-1 flex items-center gap-2 rounded-row bg-primary-50 px-3 py-2">
            <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center rounded-md bg-primary text-sm font-extrabold text-primary-contrast">8</span>
            <span className="flex-1"><span className="block text-md font-bold">{s.pension.invest}</span>
              <span className="block text-sm text-muted">{s.pension.investSub({ pct: f.num(patokan.investReturnPct) })}</span></span>
            <b className="whitespace-nowrap text-row text-navy">{s.pension.perMonth({ amount: `±${f.rp(pe.monthlyJt)}` })}</b>
          </div>
        </div>
        <Advice>{pe.done ? s.pension.adviceDone : <>
          {s.pension.advice({ amount: f.rp(pe.monthlyJt), years: pe.yearsLeft, pct: f.num(patokan.investReturnPct) })}
          {pe.later ? s.pension.adviceLater({ age: pe.later.retireAge, amount: f.rp(pe.later.monthlyJt) }) : null}
        </>}</Advice>
        <p className="mt-1.5 text-sm text-muted"><b>{s.note}</b> {s.pension.note({ n: patokan.pensionYears, pct: f.num(100 / patokan.pensionYears) })}</p>
      </>
    );
  }
  if (which === 'legacy') {
    const done = a.legacy.prepared;
    title = `5 · ${t.tangga.legacy}`;
    body = (
      <>
        <Tiles now={[s.now, done ? s.legacy.done : s.legacy.now, done ? s.legacy.targetSub : '—']} target={[s.target, s.legacy.target, s.legacy.targetSub]}
          pct={done ? 100 : 0} tone={done ? 'ok' : 'none'} gap={done ? s.legacy.done : s.legacy.gap} />
        <Why>{s.legacy.why}</Why>
        <Advice>{done ? s.legacy.adviceDone : s.legacy.advice}</Advice>
      </>
    );
  }
  return (
    <ResponsiveSheet open={open} title={title} onClose={onClose}>
      <div data-fna-finding={which}>{body}</div>
    </ResponsiveSheet>
  );
}

/** An option row: its name and result, one *+* line and one *−* line. */
function Option({ name, value, plus, minus, first }: { name: string; value: string; plus: string; minus: string; first: boolean }) {
  return (
    <div className={cn('py-2', !first && 'border-t border-divider')}>
      <div className="flex items-baseline gap-2"><b className="flex-1 text-row">{name}</b><b className="whitespace-nowrap text-md text-navy">{value}</b></div>
      <p className="mt-0.5 text-base text-success">+ {plus}</p>
      <p className="text-base text-alert">− {minus}</p>
    </div>
  );
}

/** One line on grey: *Anggaran* or *Muat* vs *butuh*. */
function Basis({ label, value, right }: { label: string; value: string; right: string }) {
  return (
    <div className="flex items-baseline gap-2 rounded-row bg-hover-row px-3 py-2.5">
      <span className="text-base text-muted">{label}</span><b className="text-lg text-navy">{value}</b>
      <span className="ml-auto text-base text-muted">{right}</span>
    </div>
  );
}

/**
 * **A langkah's options** (R8 *(5)* item 5 and *Update 27 Nov (simplified)*): one line (*Anggaran* / *Muat* vs *butuh*),
 * three options each with a result and one + and one −, and a tip; no product names, no simulasi, no scroll. **1 Dana
 * darurat** keeps its own version (owner 27 Nov): the bar, *Tercepat*, 12 · 18 · 24, where to keep it. **2 Proteksi** is
 * *target santunan → perkiraan premi* from the company's tables, within the 10% budget, b → c.
 */
export function StepSheet({ open, kind, analysis, answers, patokan, fill, onFill, onClose }: {
  open: boolean; kind: StepKind | null; analysis: FnaAnalysis; answers: FnaAnswers; patokan: FnaPatokan;
  fill: number; onFill: (months: number) => void; onClose: () => void;
}) {
  const t = useMessages(fnaMessages);
  const f = useFnaFigures();
  const s = t.sheets;
  if (!kind) return null;
  const a = analysis;
  let title = '';
  let body: ReactNode = null;
  if (kind === 'emergency') {
    const e = a.emergency;
    const chosen = e.options.find((o) => o.months === fill) ?? e.options[0];
    title = s.emergency.title;
    body = (
      <>
        <div className="flex justify-between text-base text-muted"><span>{s.emergency.nowAmount({ amount: f.rp(e.savedJt) })}</span><span>{s.emergency.targetAmount({ amount: f.rp(e.targetJt) })}</span></div>
        <Bar pct={e.progressPct} className="my-1.5 h-3" />
        <p className="text-row font-bold">{t.findings.gap.short({ amount: f.rp(e.gapJt) })}</p>
        <p className="text-base text-muted">{s.emergency.basis({ months: e.targetMonths, cost: f.rp(e.monthlyCostJt), living: f.num(a.cashflow.livingJt), installment: f.num(a.cashflow.installmentJt) })}</p>
        {e.depositCovers && (
          <div className="mt-2.5 flex items-center gap-2.5 rounded-row bg-pill-green px-3 py-2.5 text-md">
            <LineIcon name="check" className="h-5 w-5 text-success" /><b>{s.emergency.fastest({ amount: f.rp(e.gapJt) })}</b>
          </div>
        )}
        <p className="mb-1 mt-3 text-sm font-extrabold uppercase tracking-wide text-muted">{s.emergency.orSave}</p>
        <div role="group" aria-label={s.emergency.orSave} className="flex gap-1 rounded-row bg-hover-row p-0.5">
          {e.options.map((o) => (
            <button key={o.months} type="button" aria-pressed={o.months === chosen.months} onClick={() => onFill(o.months)}
              className={cn('min-h-11 flex-1 rounded-md text-base font-bold', o.months === chosen.months ? 'bg-secondary text-secondary-contrast' : 'text-navy')}>
              {s.monthsShort({ n: o.months })}
            </button>
          ))}
        </div>
        <p className="mt-2 rounded-row bg-primary-50 px-3 py-2.5 text-row" aria-live="polite">
          {s.emergency.setAside({ amount: f.rp(chosen.monthlyJt) })}{' '}
          <span className={cn('text-base', chosen.monthlyJt > a.cashflow.spareJt ? 'text-alert' : 'text-success')}>
            {chosen.monthlyJt > a.cashflow.spareJt ? s.emergency.over({ amount: f.rp(Math.max(0, a.cashflow.spareJt)) }) : s.emergency.fits({ amount: f.rp(a.cashflow.spareJt) })}
          </span>
        </p>
        <p className="mb-0.5 mt-3 text-sm font-extrabold uppercase tracking-wide text-muted">{s.emergency.where}</p>
        {[s.emergency.places.savings, s.emergency.places.moneyMarket, s.emergency.places.deposit].map(({ name, plus, minus }, i) => (
          <div key={name} className={cn('flex items-center gap-2.5 py-1.5', i > 0 && 'border-t border-divider')}>
            <b className="flex-1 text-row">{name}</b>
            <span className="text-right text-base"><span className="block text-success">+ {plus}</span><span className="block text-alert">− {minus}</span></span>
          </div>
        ))}
        <p className="mt-2 text-base text-muted">{s.emergency.tip}</p>
      </>
    );
  }
  if (kind === 'protection') {
    const pr = a.protection;
    const c = answers.client;
    title = s.protection.title;
    const sub = { health: s.protection.healthSub, income: s.protection.incomeSub, life: s.protection.lifeSub };
    const name = { health: t.q2.health, income: t.q2.income, life: t.q2.life };
    const fitWords = pr.fits.map((x) => `${name[x.key].replace(' · ', ' ')}${x.coverJt !== null ? ` ${f.rpM(x.coverJt)}` : ''} (±${f.rp(x.premiumJt)})`).join(', ');
    const later = pr.later.map((k) => name[k].replace(' · ', ' ')).join(', ');
    body = (
      <>
        <Basis label={s.protection.budget} value={s.protection.budgetValue({ amount: f.rp(pr.budgetJt) })} right={s.protection.budgetBasis({ pct: patokan.premiumBudgetPct, income: f.jt(a.cashflow.incomeJt) })} />
        <table className="relative mt-3 w-full text-md">
          <thead><tr className="border-b border-divider text-sm font-extrabold tracking-wide text-muted">
            <th className="pb-1.5 text-left font-extrabold">{s.protection.headTarget}</th><th className="pb-1.5 text-right font-extrabold">{s.protection.headCover}</th><th className="pb-1.5 text-right font-extrabold">{s.protection.headPremium}</th>
          </tr></thead>
          <tbody>
            {pr.missing.map((m) => (
              <tr key={m.key} className="border-b border-divider">
                <td className="py-2"><b className="mr-2 text-primary-ink">{{ health: 'a', income: 'b', life: 'c' }[m.key]}</b><span className="font-semibold">{name[m.key].replace(/^[abc] · /, '')}</span><span className="block pl-5 text-sm text-muted">{sub[m.key]}</span></td>
                <td className="text-right font-bold text-navy">{m.coverJt === null ? '—' : f.rpM(m.coverJt)}</td>
                <td className="text-right font-bold text-navy">{m.premiumJt === null ? s.protection.noTable : `±${f.rp(m.premiumJt)}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {pr.totalJt !== null && <p className="flex justify-between pt-2 text-md font-extrabold"><span>{s.protection.total}</span><span>±{f.rp(pr.totalJt)}</span></p>}
        {pr.overJt > 0 && <p className="flex justify-between pt-1 text-md font-extrabold text-alert"><span>{s.protection.over}</span><span>{f.rp(pr.overJt)}</span></p>}
        <div className="mt-3 rounded-row bg-pill-green px-3 py-2.5 text-md">
          {pr.fits.length > 0 ? <><b className="text-pill-green-ink">{s.protection.fits({ amount: f.rp(pr.budgetJt) })}</b> <b>{fitWords}</b>.{later ? ` ${s.protection.later({ names: later })}` : ''}</> : s.protection.none}
        </div>
        <p className="mt-1.5 text-sm text-muted">{s.protection.estimate({ gender: c.gender === 'female' ? s.protection.female : s.protection.male, age: c.age, smoker: c.smoker ? s.protection.smoker : s.protection.nonSmoker })}</p>
      </>
    );
  }
  if (kind === 'goals') {
    const g = a.goals;
    title = s.goals.title;
    const nameOf = (i: number) => g.goals[i].label?.trim() || t.goalTypes[g.goals[i].type];
    body = (
      <>
        <Basis label={s.goals.fits} value={s.goals.fitsValue({ amount: f.rp(a.steps.find((x) => x.kind === 'goals')?.fitsJt ?? 0) })} right={s.goals.needs({ amount: f.rp(g.monthlyJt) })} />
        <p className="mb-0.5 mt-3 text-sm font-extrabold uppercase tracking-wide text-muted">{s.options}</p>
        {g.options.map((o, i) => (o.kind === 'first'
          ? <Option key={o.kind} first={i === 0} name={s.goals.first({ goal: nameOf(o.goal) })} value={s.goals.perMonth({ amount: f.rp(o.monthlyJt) })} plus={s.goals.firstPlus({ goal: nameOf(o.goal) })} minus={s.goals.firstMinus} />
          : o.kind === 'later'
            ? <Option key={o.kind} first={i === 0} name={s.goals.later({ goal: nameOf(o.goal).toLowerCase(), years: o.years })} value={s.goals.perMonth({ amount: f.rp(o.monthlyJt) })} plus={s.goals.laterPlus} minus={s.goals.laterMinus({ goal: nameOf(o.goal) })} />
            : <Option key={o.kind} first={i === 0} name={s.goals.smaller({ goal: nameOf(o.goal), amount: f.rp(o.targetJt) })} value={s.goals.perMonth({ amount: f.rp(o.monthlyJt) })} plus={s.goals.smallerPlus({ years: o.years })} minus={s.goals.smallerMinus({ goal: nameOf(o.goal) })} />))}
        <p className="mt-2.5 rounded-row bg-pill-green px-3 py-2.5 text-md"><b className="text-pill-green-ink">{s.tips}</b> {s.goals.tip}</p>
      </>
    );
  }
  if (kind === 'pension') {
    const pe = a.pension;
    title = s.pension.title;
    const l = pe.later;
    body = (
      <>
        <Basis label={s.pension.fits} value={s.goals.fitsValue({ amount: f.rp(a.steps.find((x) => x.kind === 'pension')?.fitsJt ?? 0) })} right={s.pension.needs({ amount: f.rp(pe.monthlyJt) })} />
        <p className="mb-0.5 mt-3 text-sm font-extrabold uppercase tracking-wide text-muted">{s.options}</p>
        {l && <Option first name={s.pension.laterOption({ age: l.retireAge })} value={s.pension.perMonth({ amount: `±${f.rp(l.monthlyJt)}` })} plus={s.pension.laterPlus({ n: l.retireAge - pe.retireAge })} minus={s.pension.laterMinus} />}
        {l && <Option first={false} name={s.pension.leanerOption({ age: l.retireAge, pct: l.leanerPct })} value={s.pension.perMonth({ amount: `±${f.rp(l.leanerMonthlyJt)}` })} plus={s.pension.leanerPlus} minus={s.pension.leanerMinus} />}
        <Option first={!l} name={s.pension.moreOption} value={s.pension.perMonth({ amount: `+${f.rp(pe.monthlyJt)}` })} plus={s.pension.morePlus} minus={s.pension.moreMinus} />
        {l && <p className="mt-2.5 rounded-row bg-pill-green px-3 py-2.5 text-md"><b className="text-pill-green-ink">{s.tips}</b> {s.pension.tip({ age: l.retireAge, pct: l.leanerPct, amount: f.rp(l.leanerMonthlyJt) })}</p>}
      </>
    );
  }
  return (
    <ResponsiveSheet open={open} title={title} onClose={onClose}>
      <div data-fna-step={kind}>{body}</div>
    </ResponsiveSheet>
  );
}

/**
 * **Rincian sampai tangga n** (R8 *4b* (3)): *PER BULAN* — biaya hidup, cicilan and each tangga's need up to the chosen
 * one, each with its source in grey; *Diperlukan*, *− Penghasilan sekarang*, the highlighted *Tambahan diperlukan*. Uses
 * the current *Ubah biaya hidup* and *Pensiun di usia*. No scroll.
 */
export function BreakdownSheet({ open, analysis, patokan, onClose }: { open: boolean; analysis: FnaAnalysis; patokan: FnaPatokan; onClose: () => void }) {
  const t = useMessages(fnaMessages);
  const f = useFnaFigures();
  const st = analysis.strategy;
  const b = t.breakdown;
  const source = (key: string): string | null => {
    if (key === 'emergency') return b.emergency({ amount: f.jt(analysis.emergency.gapJt), months: analysis.emergency.fillMonths });
    if (key === 'protection') return b.protection({ pct: patokan.premiumBudgetPct, income: f.jt(analysis.cashflow.incomeJt) });
    if (key === 'goals') return b.goals({ parts: analysis.goals.goals.map((g) => `${(g.label?.trim() || t.goalTypes[g.type]).toLowerCase()} ${f.num(g.monthlyJt)}`).join(' + ') + ' jt' });
    if (key === 'pension') return b.pension({ age: st.retireAge });
    return null;
  };
  const label = (key: string, i: number) => (key === 'living' ? b.living : key === 'installment' ? b.installment
    : `${i - 1} ${t.tangga[key as keyof typeof t.tangga]}`);
  return (
    <ResponsiveSheet open={open} title={b.title({ n: st.target })} onClose={onClose}>
      <p className="mb-0.5 text-sm font-extrabold tracking-wide text-muted">{b.perMonth}</p>
      <div className="rounded-lg border-[1.5px] border-hairline px-3">
        {st.rows.map((r, i) => (
          <div key={r.key} className={cn('flex justify-between gap-2 py-2 text-md', i > 0 && 'border-t border-divider')}>
            <span>{label(r.key, i)}{source(r.key) && <span className="block text-sm text-muted">{source(r.key)}</span>}</span>
            <b className="whitespace-nowrap text-navy">{f.rp(r.jt)}</b>
          </div>
        ))}
        <div className="flex justify-between border-t-[1.5px] border-ink py-2 text-md font-extrabold"><span>{b.needed}</span><span className="text-navy">{f.rp(st.requiredJt)}</span></div>
        <div className="flex justify-between border-t border-divider py-2 text-md"><span>{b.current}</span><b className="text-navy">− {f.rp(analysis.cashflow.incomeJt)}</b></div>
        <div className="-mx-2.5 mb-2.5 flex items-center justify-between rounded-row bg-primary-50 px-2.5 py-2.5 text-row font-extrabold">
          <span>{b.extra}</span><span className={st.addJt > 0 ? 'text-alert' : 'text-success'}>{st.addJt > 0 ? f.rp(st.addJt) : t.strategy.enough}</span>
        </div>
      </div>
      <p className="mt-2 text-sm text-muted">{b.note}</p>
    </ResponsiveSheet>
  );
}
