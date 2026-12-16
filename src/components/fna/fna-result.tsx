'use client';

import { useState } from 'react';
import { LineIcon, type LineIconName } from '@/components/ui/line-icon';
import { useLanguage, useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { cn } from '@/lib/cn';
import { oldAnalysis } from '@/lib/fna';
import { useCan } from '@/lib/session';
import type {
  ConclusionPart, FnaAnalysis, FnaAnswers, FnaLimits, FnaNextRow, FnaPatokan, FnaPlan, FnaSaved, FnaWhy, LadderKey, LayerKey,
} from '@/lib/fna';
import { FnaFindings, FnaHero, useMoveTo } from './fna-findings';
import { FnaFlow } from './fna-flow';
import { FnaNext, goalNameOf } from './fna-next';
import { inSentence, SectionLabel, useFnaFigures } from './fna-parts';
import { PrioritySheet } from './fna-priority';
import { FnaSheet } from './fna-sheets';
import { AssumptionsSheet, FnaStrategy } from './fna-strategy';

/** The sheet a langkah opens, and the layer it opens it at. */
const SHEET_OF = (r: FnaNextRow): { which: LadderKey; layer: LayerKey | null } => {
  switch (r.kind) {
    case 'cashflow': return { which: 'cashflow', layer: null };
    case 'starter': case 'emergency': case 'extra': return { which: 'emergency', layer: null };
    case 'health': case 'income': case 'life': return { which: 'protection', layer: r.kind };
    case 'goal': return { which: 'goals', layer: null };
    default: return { which: r.kind, layer: null };
  }
};

/**
 * **③ Hasil** (R9, 14 Dec): the header card with *Ubah prioritas* → **Temuan** → **Sudah baik** → **Langkah berikutnya** →
 * **Alur uang · ideal per bulan** → **Strategi personal finance** with *Kesimpulan* → the rows *Asumsi* and *Kalkulator
 * alokasi*. Every section follows the lead's own order of langkah 2–4 (R11); every figure and every ⓘ is the server's, and
 * what is changed here is *Pertanyaan*'s answer or the plan, saved as the lead's draft.
 */
export function FnaResult({
  leadId, name, day, analysis: a, patokan, why, conclusion, companyName, limits, answers, plan, onChange, onCalculator, readOnly,
}: {
  leadId: string; name: string; day: string; analysis: FnaAnalysis; patokan: FnaPatokan; why: Record<string, FnaWhy>; conclusion: ConclusionPart[][];
  companyName: string | null; answers: FnaAnswers; plan: FnaPlan; limits: FnaLimits;
  onChange: (next: { answers: FnaAnswers; plan: FnaPlan }) => void;
  /** ***Kalkulator alokasi ›***: asks first (UI-296). */
  onCalculator: () => void; readOnly: boolean;
}) {
  const t = useMessages(fnaMessages);
  const language = useLanguage();
  const f = useFnaFigures();
  const canPropose = useCan('proposal:create');
  const [sheet, setSheet] = useState<{ which: LadderKey; layer: LayerKey | null } | null>(null);
  const [priority, setPriority] = useState(false);
  const [assumptions, setAssumptions] = useState(false);
  const moveTo = useMoveTo(a);
  const onPlan = (next: FnaPlan) => onChange({ answers, plan: next });
  const good = a.good.map((g) => (g === 'assets'
    ? t.good.assets({ names: listOf(a.assets.items.map((x) => inSentence(t.assetTypes[x.type])), language) }) : t.good[g]));
  const option = a.move ? a.move.options.find((o) => o.to === a.move!.chosen) ?? a.move.options[0] : null;
  const link = (icon: LineIconName, title: string, line: string, onClick: () => void, data: string) => (
    <button type="button" onClick={onClick} data-fna-link={data} className="flex min-h-12 w-full items-center gap-2.5 text-left">
      <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-pill-grey text-muted"><LineIcon name={icon} className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1"><span className="block text-md font-bold text-ink">{title}</span><span className="block truncate text-sm text-muted">{line}</span></span>
      <LineIcon name="chevronRight" className="h-5 w-5 shrink-0 text-muted" />
    </button>
  );
  return (
    <div data-fna-result="" className="flex flex-col">
      <FnaHero name={name} day={day} client={answers.client} analysis={a} patokan={patokan} action={readOnly ? undefined : (
        <button type="button" onClick={() => setPriority(true)} data-fna-priority-open=""
          className="-my-3 -mr-1 inline-flex min-h-11 items-center gap-1 whitespace-nowrap px-1 text-md font-bold text-primary-ink">
          <LineIcon name="ti-arrows-sort" className="h-4 w-4" />{t.priority.open}
        </button>
      )} />

      <FnaFindings analysis={a} why={why} onOpen={(which) => setSheet({ which, layer: null })} />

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

      <SectionLabel id="fna-next">{t.next.title}</SectionLabel>
      <FnaNext analysis={a} patokan={patokan} companyName={companyName} goalName={goalNameOf(a.goals.goals, t.goalTypes)}
        moveTo={() => (option ? t.next.extraLine({ to: moveTo(option), before: f.num(option.beforeJt), after: f.jt(option.afterJt) }) : '')} onOpen={(r) => setSheet(SHEET_OF(r))} />

      <SectionLabel id="fna-flow">{t.flow.title}</SectionLabel>
      <FnaFlow analysis={a} answers={answers} patokan={patokan} plan={plan} why={why} readOnly={readOnly} onChange={onChange} />

      <SectionLabel id="fna-strategy">{t.strategy.title}</SectionLabel>
      <FnaStrategy analysis={a} answers={answers} plan={plan} limits={limits} why={why} conclusion={conclusion} readOnly={readOnly} onChange={onChange} />

      <div className="mt-5 rounded-lg bg-card px-3.5 py-0.5">
        {link('adjust', t.assumptions.title, t.assumptions.line({ ret: f.num(patokan.investReturnPct), inf: f.num(patokan.inflationPct), years: patokan.pensionYears }), () => setAssumptions(true), 'assumptions')}
        <div className={cn('border-t border-divider')}>{link('ti-calculator', t.calc.title, t.toCalc.sub, onCalculator, 'calculator')}</div>
      </div>

      <FnaSheet key={sheet ? `${sheet.which}-${sheet.layer}` : 'none'} which={sheet?.which ?? null} layer={sheet?.layer ?? null} leadId={leadId} analysis={a} patokan={patokan} why={why}
        companyName={companyName} plan={plan} canPropose={canPropose} readOnly={readOnly} onPlan={onPlan} onClose={() => setSheet(null)} />
      <PrioritySheet open={priority} order={a.priorityOrder} onSave={(priorityOrder) => onPlan({ ...plan, priorityOrder })} onClose={() => setPriority(false)} />
      <AssumptionsSheet open={assumptions} patokan={patokan} onClose={() => setAssumptions(false)} />
    </div>
  );
}

/**
 * **A report saved with the rules before 14 Dec** (owner, 15 Dec): its own numbers, as the client was told them — the header
 * and Temuan — until the agent works it out again or changes an answer.
 */
export function FnaOldReport({ name, day, when, report, onAgain, readOnly }: {
  name: string; day: string; when: string; report: FnaSaved; onAgain: () => void; readOnly: boolean;
}) {
  const t = useMessages(fnaMessages).old;
  const analysis = oldAnalysis(report);
  if (!analysis) return null;
  return (
    <div data-fna-old="">
      <FnaHero name={name} day={day} client={report.answers.client} analysis={analysis} patokan={{ ...report.patokan, ...(report.stored?.patokan as Partial<FnaPatokan>) }} />
      <FnaFindings analysis={analysis} why={{}} />
      <div className="mt-4 rounded-lg bg-card p-3.5">
        <p className="text-md text-ink">{t.note({ when })}</p>
        {!readOnly && <button type="button" onClick={onAgain} className="mt-2 min-h-11 rounded-pill bg-primary px-5 text-md font-bold text-primary-contrast">{t.again}</button>}
      </div>
    </div>
  );
}

/** `deposito & emas`, `a, b & c` — `and` in English. */
function listOf(items: string[], language: string): string {
  if (items.length <= 1) return items.join('');
  const and = language === 'id' ? '&' : 'and';
  return `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1]}`;
}
