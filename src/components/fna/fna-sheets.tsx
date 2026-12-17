'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { LineIcon } from '@/components/ui/line-icon';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { cn } from '@/lib/cn';
import type { FnaAnalysis, FnaLayer, FnaPatokan, FnaPlan, FnaWhy, LadderKey, LayerKey, MoveTarget } from '@/lib/fna';
import { newProposalForHref } from '@/lib/hrefs';
import { GOAL_ICON } from './fna-icon';
import { goalNameOf } from './fna-next';
import { Bar, useFnaFigures } from './fna-parts';
import { Segitiga } from './segitiga';

const LETTER: Record<LayerKey, string> = { health: 'a', income: 'b', life: 'c' };

/** The formula in words (grey), then in the client's numbers (bold). */
function Formula({ why }: { why: FnaWhy | undefined }) {
  if (!why?.words && !why?.numbers) return null;
  return (
    <div data-fna-formula="" className="mt-2 rounded-row bg-hover-row px-3 py-2">
      {why.words && <p className="text-base text-muted">{why.words}</p>}
      {why.numbers && <p className="text-md font-bold text-ink">{why.numbers}</p>}
    </div>
  );
}

/**
 * **The one sheet of ③** (R15, 14 Dec): the result bold, its story, a strip, the formula in words and in numbers, what the
 * langkah adds, one short *saran*. No ⓘ in a sheet: the formula is there already.
 */
function Template({ why, result, strip, children, advice }: { why: FnaWhy | undefined; result?: string; strip?: ReactNode; children?: ReactNode; advice: string }) {
  const t = useMessages(fnaMessages).sheets;
  return (
    <>
      <p data-fna-sheet-result="" className="text-2xl font-extrabold text-navy">{result ?? why?.result}</p>
      {why?.story && <p className="mt-0.5 text-md text-muted">{why.story}</p>}
      {strip}
      <Formula why={why} />
      {children}
      <p data-fna-advice="" className="mt-3 border-t border-divider pt-2.5 text-md text-ink"><b className="mr-2 text-sm font-extrabold tracking-wide text-muted">{t.advice}</b>{advice}</p>
    </>
  );
}

/** A product with its premium and ***Buat proposal ›***, or that the catalogue has none. */
function Product({ name, line, href, children }: { name: string | null; line: string; href: string | null; children?: ReactNode }) {
  const t = useMessages(fnaMessages).sheets;
  return (
    <div data-fna-product={name ?? ''} className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-row border border-hairline px-3 py-1.5">
      <span className="min-w-[7rem] flex-1 py-1">{name && <b className="block text-md text-ink">{name}</b>}<span className="block text-base text-muted">{line}</span></span>
      {name && href && (
        <Link href={href} className="inline-flex min-h-11 items-center whitespace-nowrap rounded-pill bg-primary px-4 text-base font-bold text-primary-contrast">{t.propose} ›</Link>
      )}
      {children}
    </div>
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
        <button type="button" role="radio" aria-checked={!!chosen} onClick={onPick} className="flex min-h-11 w-full items-center text-left">{head}</button>
      ) : head}
      <p className="mt-0.5 text-base text-success">+ {plus}</p>
      <p className="text-base text-alert">− {minus}</p>
    </div>
  );
}

/**
 * **What a Temuan or a Langkah opens** (R15; UI-291, UI-292, 14 Dec): *0 Alur uang* with its ways to more *sisa*, *1 Dana
 * darurat* with where to keep it and — above its target — ***Pindahkan kelebihan*** (nothing moves until *Pakai saran
 * ini*), *Proteksi* with one layer open at a time, *Tujuan*, *Pensiun* and *Warisan*. The number before the name is its
 * place in the lead's order.
 */
export function FnaSheet({ which, layer, leadId, analysis, patokan, why, companyName, plan, canPropose, readOnly, onPlan, onClose }: {
  which: LadderKey | null; layer: LayerKey | null; leadId: string | null; analysis: FnaAnalysis; patokan: FnaPatokan; why: Record<string, FnaWhy>;
  companyName: string | null; plan: FnaPlan; canPropose: boolean; readOnly: boolean; onPlan: (plan: FnaPlan) => void; onClose: () => void;
}) {
  const t = useMessages(fnaMessages);
  if (!which) return null;
  const n = which === 'cashflow' ? 0 : analysis.ladder.order.indexOf(which) + 1;
  const name = which === 'cashflow' ? t.findings.cashflow : t.tangga[which];
  const common = { analysis, patokan, why };
  const href = (product: Parameters<typeof newProposalForHref>[1]) => (leadId && canPropose ? newProposalForHref(leadId, product) : null);
  return (
    <ResponsiveSheet open title={`${n} · ${name}`} onClose={onClose}>
      <div data-fna-sheet={which}>
        {which === 'cashflow' && <CashflowBody {...common} />}
        {which === 'emergency' && <EmergencyBody {...common} readOnly={readOnly} onMove={(emergencyMove) => onPlan({ ...plan, emergencyMove })} />}
        {which === 'protection' && <ProtectionBody {...common} first={layer} companyName={companyName} href={href} readOnly={readOnly} onOptional={(jiwaOptional) => onPlan({ ...plan, jiwaOptional })} />}
        {which === 'goals' && <GoalsBody {...common} />}
        {which === 'pension' && <PensionBody {...common} companyName={companyName} href={href} />}
        {which === 'legacy' && <LegacyBody {...common} />}
      </div>
    </ResponsiveSheet>
  );
}

interface BodyProps { analysis: FnaAnalysis; patokan: FnaPatokan; why: Record<string, FnaWhy> }
type ProposalHref = (product: Parameters<typeof newProposalForHref>[1]) => string | null;

function CashflowBody({ analysis: a, patokan, why }: BodyProps) {
  const t = useMessages(fnaMessages);
  const f = useFnaFigures();
  const s = t.sheets;
  const o = s.cashflow0;
  const fix = a.cashflow.fix;
  return (
    <Template why={why['finding.cashflow']} advice={fix ? o.tip({ max: patokan.installmentMaxPct, min: patokan.savingMinPct }) : s.cashflow.advice({ installment: patokan.installmentMaxPct, living: patokan.livingMaxPct })}>
      {fix && fix.options.length > 0 && (
        <>
          <p className="mb-0.5 mt-3 text-sm font-extrabold uppercase tracking-wide text-muted">{s.options}</p>
          {fix.options.map((x, i) => {
            const words = o.options[x.kind];
            return <Option key={`${x.kind}-${x.type}`} first={i === 0} name={x.type && x.kind !== 'pay_card' ? `${words.name} · ${t.q0.installmentTypes[x.type]}` : words.name}
              value={o.effect({ amount: f.rp(x.effectJt) })} plus={words.plus} minus={words.minus} />;
          })}
        </>
      )}
    </Template>
  );
}

function EmergencyBody({ analysis: a, why, readOnly, onMove }: BodyProps & { readOnly: boolean; onMove: (to: MoveTarget | null) => void }) {
  const t = useMessages(fnaMessages);
  const f = useFnaFigures();
  const s = t.sheets;
  const e = a.emergency;
  const m = a.move;
  const [pick, setPick] = useState<MoveTarget | null>(m?.chosen ?? m?.options[0]?.to ?? null);
  const [fill, setFill] = useState(e.fillMonths);
  useEffect(() => { setPick(m?.chosen ?? m?.options[0]?.to ?? null); }, [m]);
  const goalName = goalNameOf(a.goals.goals, t.goalTypes);
  const strip = (
    <div className="mt-2 flex items-center gap-2">
      <Bar pct={e.progressPct} tone={e.done ? 'ok' : 'warn'} className="h-2.5" />
      <span className="whitespace-nowrap text-base text-muted">{s.emergency.ofTarget({ has: f.rp(e.savedJt), target: f.rp(e.targetJt) })}</span>
    </div>
  );
  if (m) {
    const x = s.extra;
    return (
      <Template why={why[m.chosen ? 'step.extra' : 'finding.emergency']} strip={strip} advice={s.emergency.adviceKeep({ target: f.rp(e.targetJt) })}>
        <p className="mb-0.5 mt-3 text-sm font-extrabold uppercase tracking-wide text-muted">{x.title}</p>
        <div role="radiogroup" aria-label={x.title}>
          {m.options.map((o, i) => (
            <Option key={o.to} first={i === 0} chosen={pick === o.to} onPick={readOnly ? undefined : () => setPick(o.to)} tag={m.chosen === o.to ? x.used : undefined}
              name={o.to === 'goals' && o.goal !== null ? x.options.goals({ name: goalName(o.goal) }) : o.to === 'pension' ? x.options.pension : x.options.protection}
              value={x.figure({ before: f.jt(o.beforeJt), after: f.jt(o.afterJt) })} plus={x.plus[o.to]} minus={x.minus[o.to]} />
          ))}
        </div>
        {!readOnly && (
          <div className="mt-3 flex gap-2">
            {m.chosen && <button type="button" onClick={() => onMove(null)} className="min-h-11 flex-1 rounded-pill bg-hover-row px-4 text-md font-bold text-navy">{x.undo}</button>}
            <button type="button" disabled={!pick || pick === m.chosen} onClick={() => pick && onMove(pick)} data-fna-move-use=""
              className="min-h-11 flex-1 rounded-pill bg-primary px-4 text-md font-bold text-primary-contrast disabled:opacity-40">{pick && pick === m.chosen ? x.used : x.use}</button>
          </div>
        )}
      </Template>
    );
  }
  const chosen = e.options.find((o) => o.months === fill) ?? e.options[0];
  return (
    <Template why={why[e.starter ? 'step.starter' : 'finding.emergency']} strip={strip}
      advice={e.done ? s.emergency.done : e.depositCovers ? s.emergency.adviceMove({ amount: f.rp(e.gapJt), deposit: f.rp(e.depositJt) }) : s.emergency.adviceSave({ amount: f.rp(chosen.monthlyJt), months: chosen.months })}>
      {!e.done && (
        <>
          {!e.starter && (
            <>
              <p className="mb-1 mt-3 text-sm font-extrabold uppercase tracking-wide text-muted">{s.emergency.orSave}</p>
              <div role="group" aria-label={s.emergency.orSave} className="flex gap-1 rounded-row bg-hover-row p-0.5">
                {e.options.map((o) => (
                  <button key={o.months} type="button" aria-pressed={o.months === chosen.months} onClick={() => setFill(o.months)}
                    className={cn('min-h-11 flex-1 rounded-md text-base font-bold', o.months === chosen.months ? 'bg-secondary text-secondary-contrast' : 'text-navy')}>{s.monthsShort({ n: o.months })}</button>
                ))}
              </div>
            </>
          )}
          <p className="mb-0.5 mt-3 text-sm font-extrabold uppercase tracking-wide text-muted">{s.emergency.where}</p>
          {[s.emergency.places.savings, s.emergency.places.moneyMarket, s.emergency.places.deposit].map(({ name, plus, minus }, i) => (
            <div key={name} className={cn('flex items-center gap-2.5 py-1.5', i > 0 && 'border-t border-divider')}>
              <b className="flex-1 text-md">{name}</b>
              <span className="text-right text-base"><span className="block text-success">+ {plus}</span><span className="block text-alert">− {minus}</span></span>
            </div>
          ))}
        </>
      )}
    </Template>
  );
}

/**
 * ***Proteksi*** (UI-291; R14): the premiums' total and its share of the income, the segitiga, three layers with one open
 * at a time — its story, the formula, the product with *Buat proposal* — and ***c Jiwa* with no tanggungan** a dashed row
 * the agent may add (*Opsional*) and take away again.
 */
function ProtectionBody({ analysis: a, why, first, companyName, href, readOnly, onOptional }: BodyProps & {
  first: LayerKey | null; companyName: string | null; href: ProposalHref; readOnly: boolean; onOptional: (on: boolean) => void;
}) {
  const t = useMessages(fnaMessages);
  const f = useFnaFigures();
  const s = t.sheets.protection;
  const pr = a.protection;
  const missing = pr.layers.filter((l) => l.state === 'missing');
  const [open, setOpen] = useState<LayerKey | null>(first ?? missing[0]?.key ?? null);
  const name = (k: LayerKey) => s.layerName[k].replace(/^[abc] /, '');
  const state = (l: FnaLayer) => (l.added ? s.optional : l.state === 'covered' ? s.has : l.state === 'missing' ? s.missing
    : l.state === 'optional' ? s.optional : l.reason === 'retired' ? s.noWork : s.notNeeded);
  const result = (l: FnaLayer) => (l.key === 'health' ? s.healthTarget : l.coverJt === null ? '—' : `${l.key === 'life' ? '± ' : ''}${f.rp(l.coverJt)}`);
  const quote = (l: FnaLayer) => ({
    productId: l.rate!.productId, plan: l.rate!.plan, payTermYears: l.rate!.payTermYears, upJt: l.key === 'health' ? null : l.coverJt,
  });
  return (
    <Template why={undefined} result={pr.done ? t.findings.gap.complete : pr.needJt > 0 ? s.needValue({ amount: f.rp(pr.needJt) }) : t.findings.gap.none}
      strip={pr.needJt > 0 && a.cashflow.incomeJt > 0 ? (
        <p data-fna-premium-strip="" className="mt-2 flex items-center gap-2 rounded-row bg-hover-row px-3 py-2 text-base text-ink">
          <LineIcon name="receipt" className="h-4 w-4 text-muted" />{s.share({ pct: Math.round((pr.needJt / a.cashflow.incomeJt) * 100) })}
        </p>
      ) : undefined}
      advice={missing.length === 0 ? s.adviceDone : s.advice({ first: name(missing[0].key).toLowerCase(), then: missing[1] ? name(missing[1].key).toLowerCase() : '' })}>
      <div className="mt-3">
        <Segitiga layers={pr.layers} names={s.layerName} suffix={s.labelSuffix} label={pr.layers.map((l) => `${s.layerName[l.key]}: ${state(l)}`).join(', ')} />
      </div>
      <ul className="mt-2 flex flex-col gap-2">
        {pr.layers.map((l) => {
          const badge = (
            <span aria-hidden="true" className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-base font-extrabold',
              l.state === 'covered' ? 'bg-success text-card' : l.state === 'missing' ? 'bg-pill-red text-pill-red-ink' : 'bg-pill-grey text-muted')}>
              {l.state === 'covered' ? <LineIcon name="check" className="h-3.5 w-3.5" /> : LETTER[l.key]}
            </span>
          );
          if (l.state === 'not_needed' || l.state === 'optional') {
            const add = l.key === 'life' && l.reason === 'no_dependants' && !readOnly;
            return (
              <li key={l.key} data-fna-layer={l.key} data-state={l.state} className="flex min-h-12 items-center gap-2.5 rounded-row border-[1.5px] border-dashed border-line px-3 text-muted">
                {badge}<b className="text-md">{name(l.key)}</b>
                <span className="min-w-0 flex-1 text-base">{l.reason === 'no_dependants' ? s.notNeededRow : l.state === 'optional' ? s.optional : s.noWork}</span>
                {add && <button type="button" onClick={() => { onOptional(true); setOpen('life'); }} className="min-h-11 whitespace-nowrap text-md font-bold text-primary-ink">{s.add}</button>}
              </li>
            );
          }
          const opened = open === l.key;
          const words = why[`cover.${l.key}`];
          return (
            <li key={l.key} data-fna-layer={l.key} data-state={l.state} className="rounded-row border border-hairline">
              <button type="button" aria-expanded={opened} onClick={() => setOpen(opened ? null : l.key)} className="flex min-h-12 w-full items-center gap-2 px-3 text-left">
                {badge}<b className="text-md text-ink">{name(l.key)}</b>
                <span className={cn('whitespace-nowrap rounded-pill px-2 py-0.5 text-sm font-bold',
                  l.state === 'covered' ? 'bg-pill-green text-pill-green-ink' : l.added ? 'bg-pill-grey text-pill-grey-ink' : 'bg-pill-red text-pill-red-ink')}>{state(l)}</span>
                <b className="min-w-0 flex-1 text-right text-base text-navy">{result(l)}</b>
                <LineIcon name={opened ? 'chevronUp' : 'chevronDown'} className="h-4 w-4 shrink-0 text-muted" />
              </button>
              {opened && (
                <div className="px-3 pb-3">
                  {words && <p className="text-md text-muted">{words.story}</p>}
                  {l.key !== 'health' && <Formula why={words} />}
                  {l.state === 'missing' && (
                    <Product name={l.premiumJt === null ? null : l.rate?.productName ?? null}
                      line={l.premiumJt === null ? s.noProductFor({ need: s.needName[l.key], company: companyName ?? '' }) : s.needValue({ amount: f.rp(l.premiumJt) })}
                      href={l.premiumJt !== null && l.rate ? href(quote(l)) : null}>
                      {l.added && !readOnly && (
                        <button type="button" onClick={() => onOptional(false)} className="min-h-11 rounded-pill border border-hairline px-4 text-base font-bold text-navy">{s.remove}</button>
                      )}
                    </Product>
                  )}
                  {l.state === 'missing' && l.cappedFromJt !== null && <p className="mt-1 text-sm text-muted">{s.capped({ amount: f.rp(l.coverJt ?? 0) })}</p>}
                  {l.state === 'missing' && l.aboveTable && <p className="mt-1 text-sm text-muted" data-fna-above-table="">{s.above}</p>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Template>
  );
}

function GoalsBody({ analysis: a, why }: BodyProps) {
  const t = useMessages(fnaMessages);
  const f = useFnaFigures();
  const s = t.sheets.goals;
  const g = a.goals;
  return (
    <Template why={why['sheet.goals']} result={g.goals.length === 0 ? t.findings.sub.noGoals : undefined} advice={s.saran}>
      {g.goals.length > 0 && (
        <ul className="mt-2 flex flex-col gap-2">
          {g.goals.map((x, i) => (
            <li key={i} data-fna-goal={i} className="flex min-h-12 items-center gap-2.5 rounded-row border border-hairline px-3">
              <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-pill-amber text-pill-amber-ink"><LineIcon name={GOAL_ICON[x.type]} className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1"><b className="block truncate text-md text-ink">{x.label?.trim() || t.goalTypes[x.type]}</b><span className="block text-sm text-muted">{t.next.goalLine({ amount: f.jt(x.targetJt), years: x.years })}</span></span>
              <b className="whitespace-nowrap text-md text-navy">{t.next.perMonth({ amount: f.jt(x.monthlyJt) })}</b>
            </li>
          ))}
        </ul>
      )}
    </Template>
  );
}

function PensionBody({ analysis: a, patokan, why, companyName, href }: BodyProps & { companyName: string | null; href: ProposalHref }) {
  const t = useMessages(fnaMessages);
  const f = useFnaFigures();
  const s = t.sheets.pension;
  const pe = a.pension;
  if (pe.retiredView) return <Template why={why['finding.pension']} advice={pe.retiredView.covered ? s.retiredAdviceCovered : s.retiredAdviceShort} />;
  if (pe.done) return <Template why={why['finding.pension']} advice={s.adviceDone} />;
  return (
    <Template why={why['sheet.pension']} advice={s.saran({ pct: f.num(patokan.inflationPct) })}>
      <Product name={pe.product?.productName ?? null}
        line={pe.product ? s.productLine({ amount: f.rp(pe.monthlyJt), age: pe.product.payUntilAge ?? pe.retireAge })
          : t.sheets.protection.noProductFor({ need: t.sheets.protection.needName.pension, company: companyName ?? '' })}
        href={pe.product ? href({ productId: pe.product.productId, plan: null, payTermYears: null, upJt: null }) : null} />
    </Template>
  );
}

function LegacyBody({ analysis: a, why }: BodyProps) {
  const s = useMessages(fnaMessages).sheets.legacy;
  const done = a.legacy.prepared;
  return (
    <Template why={why['sheet.legacy']} advice={done ? s.adviceDone : s.saran}>
      <ul className="mt-2">
        {[s.checklist.heirs, s.checklist.will, s.checklist.assets].map((x, i) => (
          <li key={x} className={cn('flex min-h-10 items-center gap-2.5 text-md', i > 0 && 'border-t border-divider')}>
            {done ? <LineIcon name="check" className="h-4 w-4 text-success" /> : <span aria-hidden="true" className="h-4 w-4 rounded-sm border-[1.5px] border-line" />}{x}
          </li>
        ))}
      </ul>
    </Template>
  );
}
