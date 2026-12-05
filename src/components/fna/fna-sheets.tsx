'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { LineIcon } from '@/components/ui/line-icon';
import { useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { cn } from '@/lib/cn';
import type { FnaAnalysis, FnaAnswers, FnaPatokan, LayerKey, MoveTarget, StepKind as Kind, Tone } from '@/lib/fna';
import { Bar, useFnaFigures } from './fna-parts';
import { InfoTip } from './info-tip';
import { Segitiga } from './segitiga';

export type FindingKey = 'cashflow' | 'emergency' | 'protection' | 'goals' | 'pension' | 'legacy';
export type StepKind = Kind;

const TONE_TEXT: Record<Tone, string> = { ok: 'text-success', warn: 'text-pill-amber-ink', bad: 'text-alert', none: 'text-muted' };
const LETTER: Record<LayerKey, string> = { health: 'a', income: 'b', life: 'c' };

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

/**
 * Two tiles: *Sekarang* (orange tint) and *Target* (grey) — the target's figure with its ⓘ — then the bar with its %
 * (**capped at 100%**, P0-5; above the target a small *"+z% di atas target"*), then the gap in its colour.
 */
function Tiles({ now, target, pct, tone, gap, above, tip, tipName }: {
  now: [string, string, string]; target: [string, string, string]; pct: number; tone: Tone; gap: ReactNode;
  above?: string | null; tip?: string; tipName?: string;
}) {
  const tile = (x: [string, string, string], cls: string, withTip: boolean) => (
    <div className={cn('rounded-lg px-3 py-2.5', cls)}>
      <p className="text-sm font-bold uppercase tracking-wide text-muted">{x[0]}</p>
      <p className="flex items-center whitespace-nowrap text-xl font-extrabold text-navy">{x[1]}{withTip && <InfoTip text={tip} name={tipName ?? x[0]} />}</p>
      <p className="text-base text-ink">{x[2]}</p>
    </div>
  );
  const shown = Math.max(0, Math.min(100, pct));
  return (
    <>
      <div className="grid grid-cols-2 gap-2">{tile(now, 'bg-primary-50', false)}{tile(target, 'bg-hover-row', true)}</div>
      <div className="mt-3 flex items-center gap-2">
        <Bar pct={shown} tone={tone === 'ok' ? 'ok' : tone === 'warn' ? 'warn' : tone === 'bad' ? 'bad' : 'none'} className="h-2.5" />
        <span className={cn('text-base font-bold', TONE_TEXT[tone])}>{shown}%</span>
      </div>
      {above && <p className="mt-0.5 text-right text-sm font-semibold text-success" data-fna-above="">{above}</p>}
      <p className={cn('mt-2 text-lg font-extrabold', TONE_TEXT[tone])}>{gap}</p>
    </>
  );
}

/** A layer's words by its state (P0-2): *Sudah* · *Belum* · *Belum perlu* · *Tidak perlu — sudah tidak bekerja* · *Opsional*. */
function useLayerWords() {
  const t = useMessages(fnaMessages);
  const s = t.sheets.protection;
  return (l: FnaAnalysis['protection']['layers'][number]) => (l.state === 'covered' ? s.has : l.state === 'missing' ? s.missing
    : l.state === 'optional' ? s.optional : l.reason === 'retired' ? s.noWork : s.notNeeded);
}

/**
 * **A finding's detail** (R8 *Temuan rows are tappable*; *since P19.44*, P0-2, P0-3, P0-5, P0-9): two tiles, the bar
 * (capped at 100%), the gap, *KENAPA*, the green *SARAN*; **1 Dana darurat** above its target *Lebih Rp y jt* with the
 * advice to move the extra; **2 Proteksi** the segitiga — one triangle, each layer coloured by its state — and one block
 * per layer; **4 Pensiun** P0's receipt (biaya hidup, maks 70% gaji, × 12 × 25, dana pensiun + aset investasi), or the
 * retired path's two tiles. Each calculated tile and line has its ⓘ.
 */
export function FindingSheet({ open, which, analysis, answers, patokan, why, onClose }: {
  open: boolean; which: FindingKey | null; analysis: FnaAnalysis; answers: FnaAnswers; patokan: FnaPatokan; why: Record<string, string>; onClose: () => void;
}) {
  const t = useMessages(fnaMessages);
  const f = useFnaFigures();
  const layerWords = useLayerWords();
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
          gap={ok ? s.cashflow.ok : s.cashflow.under} tip={why['finding.cashflow']} tipName={t.findings.cashflow} />
        <Why>{s.cashflow.why({ income: f.rp(cf.incomeJt), living: f.rp(cf.livingJt), installment: f.rp(cf.installmentJt) })}</Why>
        <Advice>{ok ? s.cashflow.adviceOk({ pct: patokan.savingMaxPct }) : s.cashflow.adviceUnder({ pct: patokan.savingMinPct })}</Advice>
      </>
    );
  }
  if (which === 'emergency') {
    const e = a.emergency;
    const who = { self_employed: s.emergency.selfEmployed, retired: t.about.retired, family: s.emergency.family, single: s.emergency.single }[e.basis];
    title = `1 · ${t.tangga.emergency}`;
    const move = a.move;
    const firstGoal = move?.options.find((o) => o.to === 'goals');
    const to = firstGoal && firstGoal.goal !== null
      ? t.next.extraTo.goal({ name: (a.goals.goals[firstGoal.goal].label?.trim() || t.goalTypes[a.goals.goals[firstGoal.goal].type]).toLowerCase() })
      : t.next.extraTo.pension;
    body = (
      <>
        <Tiles now={[s.now, s.months({ n: f.num(Math.floor(e.months)) }), f.rp(e.savedJt)]} target={[s.target, s.months({ n: String(e.targetMonths) }), f.rp(e.targetJt)]}
          pct={e.progressPct} tone={e.tone} tip={why['finding.emergency']} tipName={t.tangga.emergency}
          above={e.extraJt > 0 ? s.emergency.above({ pct: e.abovePct }) : null}
          gap={e.extraJt > 0 ? s.emergency.overTarget({ amount: f.rp(e.extraJt) }) : e.done ? s.emergency.done : t.findings.gap.short({ amount: f.rp(e.gapJt) })} />
        {e.extraJt > 0 ? (
          <>
            <Why>{s.emergency.whyOver}</Why>
            <Advice>{s.emergency.adviceOver({ target: f.rp(e.targetJt), amount: f.rp(e.extraJt), to })}</Advice>
          </>
        ) : (
          <>
            <Why>{s.emergency.why({ cost: f.rp(e.monthlyCostJt), living: f.num(a.cashflow.livingJt), installment: f.num(a.cashflow.installmentJt), months: e.targetMonths, who })}</Why>
            <Advice>{e.done ? s.emergency.done : e.depositCovers
              ? s.emergency.adviceMove({ amount: f.rp(e.gapJt), deposit: f.rp(e.depositJt) })
              : s.emergency.adviceSave({ amount: f.rp(e.monthlyJt), months: e.fillMonths })}</Advice>
          </>
        )}
      </>
    );
  }
  if (which === 'protection') {
    const pr = a.protection;
    const p = patokan;
    const missing = pr.layers.filter((l) => l.state === 'missing');
    const names = (k: LayerKey) => s.protection.layerName[k];
    title = `2 · ${t.tangga.protection}`;
    body = (
      <>
        <p className="mb-1 text-sm font-extrabold tracking-wide text-muted">{s.protection.triangle}</p>
        <Segitiga layers={pr.layers} names={s.protection.layerName} suffix={s.protection.labelSuffix}
          label={pr.layers.map((l) => `${names(l.key)}: ${layerWords(l)}`).join(', ')} />
        <ul className="mt-1">
          {pr.layers.map((l, i) => {
            const grey = l.state === 'not_needed' || l.state === 'optional';
            return (
              <li key={l.key} className={cn('py-2', i > 0 && 'border-t border-divider')} data-fna-layer={l.key} data-state={l.state}>
                <div className="flex items-center gap-2.5">
                  <span aria-hidden="true" className={cn('flex h-[26px] w-[26px] items-center justify-center rounded-md text-base font-extrabold',
                    l.state === 'covered' ? 'bg-success text-card' : grey ? 'bg-pill-grey text-muted' : 'bg-pill-red text-pill-red-ink')}>
                    {l.state === 'covered' ? <LineIcon name="check" className="h-3.5 w-3.5" /> : LETTER[l.key]}
                  </span>
                  <b className={cn('flex-1 text-row', grey && 'text-muted')}>{names(l.key).replace(/^[abc] /, '')}</b>
                  <span className={cn('rounded-pill px-2 py-0.5 text-sm font-bold',
                    l.state === 'covered' ? 'bg-pill-green text-pill-green-ink' : grey ? 'bg-pill-grey text-pill-grey-ink' : 'bg-pill-red text-pill-red-ink')}>{layerWords(l)}</span>
                </div>
                {grey ? (
                  <p className="ml-9 mt-1 text-base text-muted">{l.reason === 'no_dependants' ? s.protection.notNeededSub : s.protection.noWork}</p>
                ) : (
                  <>
                    <p className="ml-9 mt-1 flex items-center text-md"><span className="mr-1 text-muted">{s.protection.target}</span>
                      <b className="text-navy">{l.key === 'health' ? s.protection.healthTarget : l.key === 'income'
                        ? s.protection.incomeTarget({ from: f.rp(l.coverJt ?? 0), to: f.jt(l.coverMaxJt ?? 0) }) : `±${f.rpM(l.coverJt ?? 0)}`}</b>
                      {l.key !== 'health' && <InfoTip text={why[`cover.${l.key}`]} name={names(l.key)} />}
                    </p>
                    {l.key !== 'health' && (
                      <p className="ml-9 text-base"><span className="text-muted">{s.protection.count}</span>{' '}
                        {l.key === 'income' ? s.protection.incomeCount({ yearly: f.rp(pr.yearlyIncomeJt), from: p.ciCoverYears, to: p.ciCoverYearsMax })
                          : s.protection.lifeCount({ yearly: f.rp(pr.yearlyIncomeJt), n: p.lifeCoverYears })}</p>
                    )}
                    <p className="ml-9 text-base"><span className="text-muted">{s.protection.reason}</span>{' '}
                      {l.key === 'health' ? s.protection.healthReason : l.key === 'income' ? s.protection.incomeReason({ from: p.ciCoverYears, to: p.ciCoverYearsMax }) : s.protection.lifeReason({ n: p.lifeCoverYears })}</p>
                  </>
                )}
              </li>
            );
          })}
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
          gap={g.done ? t.findings.gap.fits : t.findings.gap.shortMonthly({ amount: f.rp(g.gapJt) })} tip={why['finding.goals']} tipName={t.tangga.goals} />
        <Why>{s.goals.why({ parts })}</Why>
        {later && <Advice>{first ? s.goals.advice({ first: nameOf(first.goal), later: nameOf(later.goal).toLowerCase(), years: later.years })
          : s.goals.adviceOne({ later: nameOf(later.goal).toLowerCase(), years: later.years })}</Advice>}
      </>
    );
  }
  if (which === 'pension') {
    const pe = a.pension;
    const rv = pe.retiredView;
    if (rv) {
      title = `4 · ${s.pension.retiredTitle}`;
      body = (
        <>
          <Tiles now={[s.pension.retiredIncome, f.rp(rv.incomeJt), s.perMonth]} target={[s.pension.livingCost, f.rp(rv.livingJt), s.perMonth]}
            pct={rv.covered ? 100 : rv.livingJt > 0 ? Math.round((rv.incomeJt / rv.livingJt) * 100) : 0} tone={rv.covered ? 'ok' : 'warn'}
            gap={rv.covered ? s.pension.retiredCovered : s.pension.retiredShort({ age: rv.lastsToAge ?? answers.client.age })}
            tip={why['finding.pension']} tipName={t.tangga.pension} />
          <Why>{s.pension.retiredWhy}</Why>
          <Advice>{rv.covered ? s.pension.retiredAdviceCovered : s.pension.retiredAdviceShort}</Advice>
        </>
      );
    } else {
      title = `4 · ${t.tangga.pension} · ${s.pension.sub({ age: pe.retireAge, n: pe.yearsLeft })}`;
      const R = ({ n, label, value, last, tip, tipName }: { n: string; label: ReactNode; value: string; last?: boolean; tip?: string; tipName?: string }) => (
        <div className={cn('flex items-center gap-2 py-1.5', !last && 'border-b border-divider')}>
          <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-hover-row text-sm font-extrabold text-navy">{n}</span>
          <span className="flex-1 text-md">{label}</span>
          <b className="flex items-center whitespace-nowrap text-md text-navy">{value}{tip !== undefined && <InfoTip text={tip} name={tipName ?? String(label)} />}</b>
        </div>
      );
      body = (
        <>
          <div className="rounded-lg border-[1.5px] border-hairline px-3" data-fna-receipt="">
            <R n="1" label={s.pension.livingNow} value={s.pension.perMonth({ amount: f.rp(pe.livingJt) })} />
            <R n="2" label={s.pension.need({ pct: patokan.pensionIncomePct })} value={s.pension.perMonth({ amount: f.rp(pe.needMonthlyJt) })} tip={why['pension.need']} tipName={s.pension.need({ pct: patokan.pensionIncomePct })} />
            <R n="3" label={s.pension.year} value={f.rp(pe.yearlyJt)} />
            <R n="4" label={s.pension.fund({ n: patokan.pensionYears })} value={`±${f.rpM(pe.fundNeededJt)}`} tip={why['pension.fund']} tipName={s.pension.fund({ n: patokan.pensionYears })} />
            <R n="5" label={s.pension.has} value={`− ${f.rpM(pe.hasJt)}`} tip={why['pension.has']} tipName={s.pension.has} last />
            <div className="flex items-center gap-2 border-t-[1.5px] border-ink py-2">
              <span aria-hidden="true" className="w-5 text-center font-extrabold">=</span>
              <b className="flex-1 text-md">{s.pension.short}</b><b className="text-row text-alert">±{f.rpM(pe.gapJt)}</b>
            </div>
            <R n="6" label={s.pension.time} value={s.pension.monthsValue({ n: pe.months })} />
            <R n="7" label={s.pension.flat({ n: pe.months })} value={s.pension.perMonth({ amount: `±${f.rp(pe.flatMonthlyJt)}` })} last />
            <div className="-mx-3 mb-2 mt-1 flex items-center gap-2 rounded-row bg-primary-50 px-3 py-2">
              <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center rounded-md bg-primary text-sm font-extrabold text-primary-contrast">8</span>
              <span className="flex-1"><span className="block text-md font-bold">{s.pension.invest}</span>
                <span className="block text-sm text-muted">{s.pension.investSub({ pct: f.num(patokan.investReturnPct) })}</span></span>
              <b className="flex items-center whitespace-nowrap text-row text-navy" data-fna-receipt-8="">{s.pension.perMonth({ amount: `±${f.rp(pe.monthlyJt)}` })}
                <InfoTip text={why['pension.invest']} name={s.pension.invest} /></b>
            </div>
          </div>
          <Advice>{pe.done ? s.pension.adviceDone : <>
            {s.pension.advice({ amount: f.rp(pe.monthlyJt), years: pe.yearsLeft, pct: f.num(patokan.investReturnPct) })}
            {pe.later ? s.pension.adviceLater({ age: pe.later.retireAge, amount: f.rp(pe.later.monthlyJt) }) : null}
          </>}</Advice>
          <p className="mt-1.5 text-sm text-muted"><b>{s.note}</b> {s.pension.noteP0({ pct: patokan.pensionIncomePct, n: patokan.pensionYears, draw: f.num(100 / patokan.pensionYears) })}</p>
        </>
      );
    }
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
function Option({ name, value, plus, minus, first, chosen, onPick, tag }: {
  name: string; value: string; plus: string; minus: string; first: boolean; chosen?: boolean; onPick?: () => void; tag?: string;
}) {
  const head = (
    <span className="flex w-full items-baseline gap-2">
      <b className="flex-1 text-row">{name}{tag ? <span className="ml-1.5 rounded-pill bg-pill-green px-2 py-0.5 text-sm text-pill-green-ink">{tag}</span> : null}</b>
      <b className="whitespace-nowrap text-md text-navy">{value}</b>
    </span>
  );
  return (
    <div className={cn('py-2', !first && 'border-t border-divider', onPick && chosen && '-mx-2 rounded-row bg-primary-50 px-2')} data-fna-option="">
      {onPick ? (
        <button type="button" role="radio" aria-checked={!!chosen} onClick={onPick} className="flex min-h-11 w-full items-baseline text-left">{head}</button>
      ) : head}
      <p className="mt-0.5 text-base text-success">+ {plus}</p>
      <p className="text-base text-alert">− {minus}</p>
    </div>
  );
}

/** One line on grey: *Butuh*, *Muat*, *Cicilan* or *Lebih* against its basis. */
function Basis({ label, value, right, tip, tipName }: { label: string; value: string; right: string; tip?: string; tipName?: string }) {
  return (
    <div className="flex items-baseline gap-2 rounded-row bg-hover-row px-3 py-2.5" data-fna-basis="">
      <span className="text-base text-muted">{label}</span><b className="flex items-center text-lg text-navy">{value}{tip !== undefined && <InfoTip text={tip} name={tipName ?? label} />}</b>
      <span className="ml-auto text-right text-base text-muted">{right}</span>
    </div>
  );
}

/**
 * **A langkah's options** (R8 *(5)* item 5; *since P19.44*, P0-3 – P0-6): one basis line, the options each with its result
 * and one + and one −, a tip.
 *
 * - **0 *Atur ulang cicilan & pengeluaran*** (P0-4, P0-10 point 1): by the cicilan's type — kartu kredit & paylater first,
 *   the smallest other, the KPR's tenor, then one or two costs cut — each with its effect on *sisa* a month; *"Target:
 *   cicilan ≤ 30% dan sisa ≥ 10%."*
 * - **1** the dana darurat (its own layout, owner 27 Nov); its *awal 1 bulan* while 0 is shown; ***Pindahkan kelebihan
 *   dana darurat*** — *Ke tujuan [name]*, *Ke dana pensiun*, *Sebagian ke premi proteksi tahun pertama*, each with its new
 *   per-month figure; **nothing moves until *Pakai saran ini***, which the lead's result keeps.
 * - **2 Proteksi** — ***Butuh ±Rp x jt · b … + c …*** (no *anggaran*, no *Lebih dari anggaran*, P0-6), per layer the santunan
 *   and the premium each with ⓘ (*Tidak ada produk untuk usia ini*; *± perkiraan · di atas tabel*), *Total premi*, and
 *   *"Mulai dari b Penghasilan (±Rp x jt), lalu c Jiwa. Cukup atau tidak, lihat Kalkulator."*
 * - **4 *Atur rencana pensiun*** — *Pensiun lebih lambat*, *Hidup pensiun lebih hemat*, *Pakai aset*, *Tambah penghasilan* last.
 */
export function StepSheet({ open, kind, analysis, answers, patokan, why, fill, onFill, onMove, readOnly, onClose }: {
  open: boolean; kind: StepKind | null; analysis: FnaAnalysis; answers: FnaAnswers; patokan: FnaPatokan; why: Record<string, string>;
  fill: number; onFill: (months: number) => void; onMove: (to: MoveTarget | null) => void; readOnly: boolean; onClose: () => void;
}) {
  const t = useMessages(fnaMessages);
  const f = useFnaFigures();
  const s = t.sheets;
  const a = analysis;
  const [pick, setPick] = useState<MoveTarget | null>(null);
  useEffect(() => { if (open) setPick(a.move?.chosen ?? a.move?.options[0]?.to ?? null); }, [open, a.move]);
  if (!kind) return null;
  let title = '';
  let body: ReactNode = null;
  if (kind === 'cashflow') {
    const cf = a.cashflow;
    const fix = cf.fix!;
    const o = s.cashflow0;
    title = o.title;
    body = (
      <>
        {cf.installmentOver
          ? <Basis label={o.basis} value={`${cf.installmentPct}%`} right={o.basisRight({ max: patokan.installmentMaxPct, amount: f.rp(fix.maxInstallmentJt) })} tip={why['step.cashflow']} tipName={o.title} />
          : <Basis label={o.basisMinus} value={f.rp(cf.spareJt)} right={o.basisMinusRight({ pct: patokan.savingMinPct, amount: f.rp(fix.minSpareJt) })} tip={why['step.cashflow']} tipName={o.title} />}
        <p className="mb-0.5 mt-3 text-sm font-extrabold uppercase tracking-wide text-muted">{s.options}</p>
        {fix.options.map((x, i) => {
          const words = o.options[x.kind];
          const of = x.type ? t.q0.installmentTypes[x.type] : null;
          return <Option key={`${x.kind}-${x.type}`} first={i === 0} name={of && x.kind !== 'pay_card' ? `${words.name} · ${of}` : words.name}
            value={o.effect({ amount: f.rp(x.effectJt) })} plus={words.plus} minus={words.minus} />;
        })}
        <p className="mt-2.5 rounded-row bg-pill-green px-3 py-2.5 text-md"><b className="text-pill-green-ink">{s.tips}</b> {o.tip({ max: patokan.installmentMaxPct, min: patokan.savingMinPct })}</p>
      </>
    );
  }
  if (kind === 'emergency' || kind === 'starter') {
    const e = a.emergency;
    const starter = kind === 'starter' ? e.starter : null;
    const chosen = e.options.find((o) => o.months === fill) ?? e.options[0];
    title = starter ? s.emergency.starterTitle({ n: starter.months }) : s.emergency.title;
    const target = starter ? starter.targetJt : e.targetJt;
    const gap = starter ? starter.gapJt : e.gapJt;
    body = (
      <>
        <div className="flex justify-between text-base text-muted"><span>{s.emergency.nowAmount({ amount: f.rp(e.savedJt) })}</span>
          <span className="flex items-center">{s.emergency.targetAmount({ amount: f.rp(target) })}<InfoTip text={why[starter ? 'step.starter' : 'finding.emergency']} name={title} /></span></div>
        <Bar pct={target > 0 ? Math.min(100, (e.savedJt / target) * 100) : 100} className="my-1.5 h-3" />
        <p className="text-row font-bold">{t.findings.gap.short({ amount: f.rp(gap) })}</p>
        <p className="text-base text-muted">{starter
          ? s.emergency.starterBasis({ months: starter.months, cost: f.rp(e.monthlyCostJt) })
          : s.emergency.basis({ months: e.targetMonths, cost: f.rp(e.monthlyCostJt), living: f.num(a.cashflow.livingJt), installment: f.num(a.cashflow.installmentJt) })}</p>
        {!starter && e.depositCovers && (
          <div className="mt-2.5 flex items-center gap-2.5 rounded-row bg-pill-green px-3 py-2.5 text-md">
            <LineIcon name="check" className="h-5 w-5 text-success" /><b>{s.emergency.fastest({ amount: f.rp(e.gapJt) })}</b>
          </div>
        )}
        {!starter && (
          <>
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
          </>
        )}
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
  if (kind === 'extra' && a.move) {
    const m = a.move;
    const x = s.extra;
    title = x.title;
    const goalName = (i: number) => (a.goals.goals[i].label?.trim() || t.goalTypes[a.goals.goals[i].type]).toLowerCase();
    body = (
      <>
        <Basis label={x.basis} value={f.rp(m.amountJt)} right={x.basisRight({ amount: f.rp(a.emergency.targetJt) })} tip={why['step.extra']} tipName={x.title} />
        <p className="mb-0.5 mt-3 text-sm font-extrabold uppercase tracking-wide text-muted">{s.options}</p>
        <div role="radiogroup" aria-label={x.title}>
          {m.options.map((o, i) => (
            <Option key={o.to} first={i === 0} chosen={pick === o.to} onPick={readOnly ? undefined : () => setPick(o.to)}
              tag={m.chosen === o.to ? x.used : undefined}
              name={o.to === 'goals' && o.goal !== null ? x.options.goals({ name: goalName(o.goal) }) : o.to === 'pension' ? x.options.pension : x.options.protection}
              value={x.figure({ before: f.jt(o.beforeJt), after: f.jt(o.afterJt) })} plus={x.plus[o.to]} minus={x.minus[o.to]} />
          ))}
        </div>
        <p className="mt-2.5 rounded-row bg-pill-green px-3 py-2.5 text-md"><b className="text-pill-green-ink">{s.tips}</b> {x.tip}</p>
        {!readOnly && (
          <div className="mt-3 flex gap-2">
            {m.chosen && (
              <button type="button" onClick={() => onMove(null)} className="min-h-11 flex-1 rounded-pill bg-hover-row px-4 text-md font-bold text-navy">{x.undo}</button>
            )}
            <button type="button" disabled={!pick || pick === m.chosen} onClick={() => pick && onMove(pick)} data-fna-move-use=""
              className="min-h-11 flex-1 rounded-pill bg-primary px-4 text-md font-bold text-primary-contrast disabled:opacity-40">
              {pick && pick === m.chosen ? x.used : x.use}
            </button>
          </div>
        )}
      </>
    );
  }
  if (kind === 'protection') {
    const pr = a.protection;
    const c = answers.client;
    const missing = pr.layers.filter((l) => l.state === 'missing');
    const names = (k: LayerKey) => s.protection.layerName[k];
    title = s.protection.title({ names: missing.map((l) => names(l.key).replace(/^[abc] /, '').toLowerCase()).join(' & ') });
    const sub = { health: s.protection.healthSub, income: s.protection.incomeSub, life: s.protection.lifeSub };
    const parts = missing.map((l) => `${LETTER[l.key]} ${l.premiumJt === null ? '—' : f.num(l.premiumJt)}`).join(' + ');
    const first = missing[0];
    body = (
      <>
        <Basis label={s.protection.need} value={s.protection.needValue({ amount: f.rp(pr.needJt) })} right={parts} tip={why['step.protection']} tipName={s.protection.need} />
        <table className="relative mt-3 w-full table-fixed text-md" data-fna-protection-table="">
          <thead><tr className="border-b border-divider text-sm font-extrabold tracking-wide text-muted">
            <th className="pb-1.5 text-left font-extrabold">{s.protection.headTarget}</th>
            <th className="w-[96px] pb-1.5 text-right font-extrabold">{s.protection.headCover}</th>
            <th className="w-[104px] pb-1.5 text-right font-extrabold">{s.protection.headPremium}</th>
          </tr></thead>
          <tbody>
            {missing.map((l) => (
              <tr key={l.key} className="border-b border-divider align-top" data-fna-protection-row={l.key}>
                <td className="py-2"><b className="mr-2 text-primary-ink">{LETTER[l.key]}</b><span className="font-semibold">{names(l.key).replace(/^[abc] /, '')}</span>
                  <span className="block pl-5 text-sm text-muted">{sub[l.key]}</span></td>
                <td className="py-2 text-right font-bold text-navy">
                  <span className="inline-flex items-center justify-end">{l.coverJt === null ? s.protection.healthSub : f.rpM(l.coverJt)}
                    {l.coverJt !== null && <InfoTip text={why[`cover.${l.key}`]} name={`${names(l.key)} · ${s.protection.headCover}`} />}</span>
                  {l.cappedFromJt !== null && <span className="block text-sm font-normal text-muted">{s.protection.capped({ amount: f.rpM(l.coverJt ?? 0) })}</span>}
                </td>
                <td className="py-2 text-right font-bold text-navy">
                  {l.premiumJt === null
                    ? <span className="inline-flex items-center justify-end text-sm font-semibold text-alert" data-fna-no-product="">{s.protection.noProduct}<InfoTip text={why[`premium.${l.key}`]} name={names(l.key)} /></span>
                    : <span className="inline-flex items-center justify-end">±{f.rp(l.premiumJt)}<InfoTip text={why[`premium.${l.key}`]} name={`${names(l.key)} · ${s.protection.headPremium}`} /></span>}
                  {l.aboveTable && <span className="block text-sm font-normal text-muted" data-fna-above-table="">{s.protection.above}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="flex justify-between pt-2 text-md font-extrabold"><span>{s.protection.total}</span><span>±{f.rp(pr.needJt)}</span></p>
        {first && (
          <div className="mt-3 rounded-row bg-pill-green px-3 py-2.5 text-md" data-fna-protection-line="">
            <b className="text-pill-green-ink">{s.protection.start({ first: names(first.key) })}</b>
            {first.premiumJt !== null ? s.protection.startAmount({ amount: f.rp(first.premiumJt) }) : ''}
            {missing.length > 1 ? <>{s.protection.then({ names: '' }).replace(/\s*$/, ' ')}<b>{missing.slice(1).map((l) => names(l.key)).join(', ')}</b>.</> : '.'}
            {s.protection.enoughCheck}
          </div>
        )}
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
    const { later, leaner, useAssets } = pe;
    // P0-3 (L9): the options in this order — later, leaner, the assets, more income last.
    const options: [string, string, string, string][] = [
      ...(later ? [[s.pension.laterOption({ age: later.retireAge }), s.pension.perMonth({ amount: `±${f.rp(later.monthlyJt)}` }), s.pension.laterPlus({ n: later.retireAge - pe.retireAge }), s.pension.laterMinus] as [string, string, string, string]] : []),
      ...(leaner ? [[s.pension.leanerOption({ amount: f.rp(leaner.livingJt) }), s.pension.perMonth({ amount: `±${f.rp(leaner.monthlyJt)}` }), s.pension.leanerPlus, s.pension.leanerMinus] as [string, string, string, string]] : []),
      ...(useAssets ? [[s.pension.assetsOption({ amount: f.rpM(useAssets.assetsJt) }), s.pension.perMonth({ amount: `±${f.rp(useAssets.monthlyJt)}` }), s.pension.assetsPlus, s.pension.assetsMinus] as [string, string, string, string]] : []),
      [s.pension.moreOption, s.pension.perMonth({ amount: `+${f.rp(pe.monthlyJt)}` }), s.pension.morePlus, s.pension.moreMinus],
    ];
    body = (
      <>
        <Basis label={s.pension.fits} value={s.goals.fitsValue({ amount: f.rp(a.steps.find((x) => x.kind === 'pension')?.fitsJt ?? 0) })} right={s.pension.needs({ amount: f.rp(pe.monthlyJt) })}
          tip={why['finding.pension']} tipName={s.pension.title} />
        <p className="mb-0.5 mt-3 text-sm font-extrabold uppercase tracking-wide text-muted">{s.options}</p>
        {options.map(([name, value, plus, minus], i) => <Option key={name} first={i === 0} name={name} value={value} plus={plus} minus={minus} />)}
        <p className="mt-2.5 rounded-row bg-pill-green px-3 py-2.5 text-md"><b className="text-pill-green-ink">{s.tips}</b>{' '}
          {later && leaner?.laterMonthlyJt != null ? s.pension.tip({ age: later.retireAge, living: f.rp(leaner.livingJt), amount: f.rp(leaner.laterMonthlyJt) }) : s.pension.tipPlain}</p>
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
 * **Rincian sampai tangga n** (R8 *4b* (3); *since P19.44*, P0-6): *PER BULAN* — biaya hidup, cicilan and each tangga's
 * need up to the chosen one, each with its source in grey (Proteksi *"premi lapisan yang belum ada: b 1,3 + c 2,2 jt"*) and
 * its ⓘ; *Diperlukan*, *− Penghasilan sekarang*, the highlighted *Tambahan diperlukan*. Uses the current *Ubah biaya hidup*
 * and *Pensiun di usia*. No scroll.
 */
export function BreakdownSheet({ open, analysis, patokan, why, onClose }: { open: boolean; analysis: FnaAnalysis; patokan: FnaPatokan; why: Record<string, string>; onClose: () => void }) {
  const t = useMessages(fnaMessages);
  const f = useFnaFigures();
  const st = analysis.strategy;
  const b = t.breakdown;
  const missing = analysis.protection.layers.filter((l) => l.state === 'missing');
  const source = (key: string): string | null => {
    if (key === 'emergency') return b.emergency({ amount: f.jt(analysis.emergency.gapJt), months: analysis.emergency.fillMonths });
    if (key === 'protection') return b.protection({ parts: `${missing.map((l) => `${LETTER[l.key]} ${l.premiumJt === null ? '—' : f.num(l.premiumJt)}`).join(' + ')} jt` });
    if (key === 'goals') return b.goals({ parts: analysis.goals.goals.map((g) => `${(g.label?.trim() || t.goalTypes[g.type]).toLowerCase()} ${f.num(g.monthlyJt)}`).join(' + ') + ' jt' });
    if (key === 'pension') return b.pension({ age: st.retireAge, living: f.jt(st.livingJt), n: patokan.pensionYears });
    return null;
  };
  const tip = (key: string) => ({ emergency: why['flow.emergency'], protection: why['flow.protection'], goals: why['flow.goals'], pension: why['strategy.pension'] }[key]);
  const label = (key: string, i: number) => (key === 'living' ? b.living : key === 'installment' ? b.installment
    : `${i - 1} ${t.tangga[key as keyof typeof t.tangga]}`);
  return (
    <ResponsiveSheet open={open} title={b.title({ n: st.target })} onClose={onClose}>
      <p className="mb-0.5 text-sm font-extrabold tracking-wide text-muted">{b.perMonth}</p>
      <div className="rounded-lg border-[1.5px] border-hairline px-3" data-fna-breakdown="">
        {st.rows.map((r, i) => (
          <div key={r.key} className={cn('flex justify-between gap-2 py-2 text-md', i > 0 && 'border-t border-divider')}>
            <span>{label(r.key, i)}{source(r.key) && <span className="block text-sm text-muted">{source(r.key)}</span>}</span>
            <b className="flex items-start whitespace-nowrap text-navy">{f.rp(r.jt)}{tip(r.key) !== undefined && <InfoTip text={tip(r.key)} name={label(r.key, i)} />}</b>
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
