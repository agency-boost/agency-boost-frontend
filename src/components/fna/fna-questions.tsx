'use client';

import { useEffect, useId, useState } from 'react';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { Button, TextInput } from '@/components/ui/field';
import { LineIcon, type LineIconName } from '@/components/ui/line-icon';
import { useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { cn } from '@/lib/cn';
import {
  ASSET_TYPES, GOAL_TYPES, jtToMinor, minorToJt,
  type AssetType, type FnaAnalysis, type FnaAnswers, type FnaClient, type FnaGoal, type GoalType,
} from '@/lib/fna';
import { Bar, JtBox, NumberStepper, QuestionCard, QuestionRow, useFnaFigures, YesNo } from './fna-parts';
import { useFnaCalculation } from './use-fna-calculation';
import { DEFAULT_PLAN } from '@/lib/fna';

/** The goal grid's icons, in its order (R8 *Update 27 Nov (3)*: the 4×2 grid). */
export const GOAL_ICON: Record<GoalType, LineIconName> = {
  education: 'ti-school', house: 'ti-home', vehicle: 'ti-car', wedding: 'ti-heart', worship: 'ti-moon', holiday: 'ti-plane',
  business: 'ti-briefcase', other: 'ti-dots',
};
export const ASSET_ICON: Record<AssetType, LineIconName> = {
  savings: 'ti-pig-money', deposit: 'ti-building-bank', mutual_fund: 'ti-chart-pie', bonds: 'ti-file-certificate',
  stocks: 'ti-chart-line', crypto: 'ti-currency-bitcoin', gold: 'ti-coins', property: 'ti-building-estate', other: 'ti-dots',
};

/** The client's age bounds and the retirement age's top (the server's `FNA.AGE_MIN/MAX`, `RETIRE_AGE_MAX`; it refuses beyond). */
const AGE = { min: 17, max: 80, retireMax: 75, children: 10, goalYears: 40 } as const;

/**
 * **② Pertanyaan — one scrolling screen, facts only** (P19.39-T1 AC-2; R8 *Update 27 Nov (2)–(4)*; OD-495): *Tentang
 * klien* as a summary with *Ubah*; 0 *Alur uang per bulan* — penghasilan − pengeluaran hidup − cicilan = *Bisa
 * disisihkan*, the server's figure in its colour; 1 *Dana darurat* with its thin bar (*n / target bln*); 2 *Proteksi*
 * a → b → c; 3a *Tujuan* with *Ubah tujuan*; 3b *Aset & investasi*, amounts optional; 4 *Pensiun*; 5 *Warisan*.
 * Every figure beside a box is the server's (`analysis`), never worked out here.
 */
export function FnaQuestions({
  answers, onChange, analysis, readOnly,
}: { answers: FnaAnswers; onChange: (next: FnaAnswers) => void; analysis: FnaAnalysis | null; readOnly: boolean }) {
  const t = useMessages(fnaMessages);
  const f = useFnaFigures();
  const ids = useId();
  const [clientOpen, setClientOpen] = useState(false);
  const [goalAt, setGoalAt] = useState<number | 'new' | null>(null);
  const [assetsOpen, setAssetsOpen] = useState(false);
  const set = (patch: Partial<FnaAnswers>) => onChange({ ...answers, ...patch });
  const c = answers.client;
  const cf = analysis?.cashflow ?? null;
  const em = analysis?.emergency ?? null;
  const spareTone = cf?.spareTone ?? null;

  return (
    <div className="flex flex-col gap-3" data-fna-questions="">
      <section aria-labelledby={`${ids}-about`} className="flex items-center gap-2.5 rounded-lg bg-card px-3.5 py-3">
        <div className="min-w-0 flex-1">
          <h2 id={`${ids}-about`} className="text-sm font-bold text-muted">{t.about.title}</h2>
          <p className="text-row font-bold text-ink">
            {t.about.summary({ age: c.age, gender: c.gender === 'female' ? t.about.female : t.about.male, smoker: c.smoker ? t.about.smokes : t.about.nonSmoker })}
          </p>
          <p className="text-sm text-muted">
            {t.about.family({ status: c.married ? t.about.married : t.about.single, children: t.about.children({ n: c.children }) })}
            {c.selfEmployed ? ` · ${t.about.selfEmployed}` : ''}
          </p>
        </div>
        {!readOnly && (
          <button type="button" onClick={() => setClientOpen(true)} className="min-h-11 rounded-pill px-3 text-md font-semibold text-primary-ink underline-offset-2 hover:underline">
            {t.about.change}
          </button>
        )}
      </section>

      <QuestionCard badge="0" title={t.q0.title} sub={t.q0.sub} id="fna-q0">
        <QuestionRow first label={t.q0.income} labelFor={`${ids}-income`}
          control={<JtBox id={`${ids}-income`} label={t.q0.income} value={minorToJt(answers.cashflow.incomeMinor)} readOnly={readOnly}
            onChange={(v) => set({ cashflow: { ...answers.cashflow, incomeMinor: jtToMinor(v ?? 0) } })} />} />
        <QuestionRow label={t.q0.living} sub={cf ? t.q0.pctOf({ pct: cf.livingPct }) : undefined} labelFor={`${ids}-living`}
          control={<JtBox id={`${ids}-living`} label={t.q0.living} value={minorToJt(answers.cashflow.livingMinor)} readOnly={readOnly}
            onChange={(v) => set({ cashflow: { ...answers.cashflow, livingMinor: jtToMinor(v ?? 0) } })} />} />
        <QuestionRow label={t.q0.installment} sub={cf ? t.q0.pctOf({ pct: cf.installmentPct }) : undefined} labelFor={`${ids}-installment`}
          control={<JtBox id={`${ids}-installment`} label={t.q0.installment} value={minorToJt(answers.cashflow.installmentMinor)} readOnly={readOnly}
            onChange={(v) => set({ cashflow: { ...answers.cashflow, installmentMinor: jtToMinor(v ?? 0) } })} />} />
        <div className="mt-1 flex items-center gap-2.5 rounded-row bg-hover-row px-3 py-2.5" aria-live="polite">
          <span className="min-w-0 flex-1">
            <span className="block text-row font-bold text-ink">{t.q0.spare}</span>
            {cf && <span className="block text-sm text-muted">{t.q0.spareSub({ pct: cf.sparePct })}</span>}
          </span>
          <b data-fna-spare={spareTone ?? ''} className={cn('text-lg font-extrabold', spareTone === 'ok' ? 'text-success' : spareTone === 'warn' ? 'text-pill-amber-ink' : spareTone === 'bad' ? 'text-alert' : 'text-muted')}>
            {cf ? f.jt(cf.spareJt) : '—'}
          </b>
        </div>
      </QuestionCard>

      <QuestionCard badge="1" title={t.q1.title} sub={t.q1.sub} id="fna-q1">
        <QuestionRow first icon="ti-shield" label={t.q1.row} labelFor={`${ids}-emergency`}
          control={<JtBox id={`${ids}-emergency`} label={t.q1.row} value={minorToJt(answers.emergency.savedMinor)} readOnly={readOnly}
            onChange={(v) => set({ emergency: { savedMinor: jtToMinor(v ?? 0) } })} />} />
        {em && (
          <div className="mt-1.5 flex items-center gap-2">
            <Bar pct={em.targetMonths > 0 ? (em.months / em.targetMonths) * 100 : 0} tone={em.done ? 'ok' : 'warn'} />
            <span className="whitespace-nowrap text-base text-muted">
              <b className={em.done ? 'text-success' : 'text-pill-amber-ink'}>{f.num(Math.floor(em.months))}</b>{' '}
              {t.q1.monthsOf({ target: em.targetMonths })}
            </span>
          </div>
        )}
      </QuestionCard>

      <QuestionCard badge="2" title={t.q2.title} sub={t.q2.sub} id="fna-q2">
        {([['health', 'ti-building-hospital', t.q2.health, t.q2.healthSub], ['income', 'ti-heartbeat', t.q2.income, t.q2.incomeSub], ['life', 'ti-users', t.q2.life, t.q2.lifeSub]] as const)
          .map(([key, icon, label, sub], i) => (
            <QuestionRow key={key} first={i === 0} icon={icon} label={label} sub={sub}
              control={<YesNo label={label} value={answers.protection[key]} readOnly={readOnly}
                onChange={(v) => set({ protection: { ...answers.protection, [key]: v } })} />} />
          ))}
      </QuestionCard>

      <QuestionCard badge="3a" title={t.q3.title} sub={t.q3.sub} id="fna-q3" onAdd={readOnly || answers.goals.length >= 10 ? undefined : () => setGoalAt('new')} addLabel={t.q3.add}>
        {answers.goals.length === 0 && <p className="py-2 text-md text-muted">{t.q3.empty}</p>}
        {answers.goals.map((g, i) => {
          const name = g.label?.trim() || t.goalTypes[g.type];
          return (
            <div key={i} className={cn('py-2', i > 0 && 'border-t border-divider')}>
              <div className="flex items-center gap-2.5">
                <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-row bg-primary-50 text-primary-ink"><LineIcon name={GOAL_ICON[g.type]} className="h-[18px] w-[18px]" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-row font-bold text-ink">{name}</span>
                  <span className="block text-sm text-muted">{t.q3.line({ amount: f.rp(minorToJt(g.targetMinor)), years: g.years })}</span>
                </span>
                {!readOnly && (
                  <button type="button" onClick={() => setGoalAt(i)} aria-label={t.q3.editGoal({ name })} className="min-h-11 rounded-pill px-2 text-base font-semibold text-primary-ink">{t.q3.edit}</button>
                )}
              </div>
              <div className="ml-[46px] mt-0.5 flex items-center gap-2">
                <Bar pct={g.targetMinor > 0 ? (g.savedMinor / g.targetMinor) * 100 : 0} />
                <span className="whitespace-nowrap text-base text-muted">{t.q3.saved({ amount: f.rp(minorToJt(g.savedMinor)) })}</span>
              </div>
            </div>
          );
        })}
      </QuestionCard>

      <QuestionCard badge="3b" title={t.q3b.title} sub={t.q3b.sub} id="fna-q3b" onAdd={readOnly ? undefined : () => setAssetsOpen(true)} addLabel={t.q3b.add}>
        {answers.assets.map((a, i) => (
          <QuestionRow key={a.type} first={i === 0} icon={ASSET_ICON[a.type]} label={t.assetTypes[a.type]} labelFor={`${ids}-asset-${a.type}`}
            control={<JtBox id={`${ids}-asset-${a.type}`} label={t.assetTypes[a.type]} optional readOnly={readOnly}
              value={a.amountMinor === null ? null : minorToJt(a.amountMinor)}
              onChange={(v) => set({ assets: answers.assets.map((x) => (x.type === a.type ? { ...x, amountMinor: v === null ? null : jtToMinor(v) } : x)) })} />} />
        ))}
        {analysis && answers.assets.some((a) => a.amountMinor !== null) && (
          <p className="pt-1 text-right text-md font-bold text-navy">{t.q3b.total({ amount: f.rp(analysis.assets.totalJt) })}</p>
        )}
      </QuestionCard>

      <QuestionCard badge="4" title={t.q4.title} sub={t.q4.sub} id="fna-q4">
        <QuestionRow first icon="ti-calendar" label={t.q4.age} sub={t.q4.ageSub({ n: Math.max(0, answers.pension.retireAge - c.age) })}
          control={<NumberStepper label={t.q4.age} value={answers.pension.retireAge} min={c.age + 1} max={AGE.retireMax} fewer={t.q4.fewer} more={t.q4.more} readOnly={readOnly}
            onChange={(v) => set({ pension: { ...answers.pension, retireAge: v } })} />} />
        <QuestionRow icon="ti-armchair" label={t.q4.fund} sub={t.q4.fundSub} labelFor={`${ids}-fund`}
          control={<JtBox id={`${ids}-fund`} label={t.q4.fund} value={minorToJt(answers.pension.fundMinor)} readOnly={readOnly}
            onChange={(v) => set({ pension: { ...answers.pension, fundMinor: jtToMinor(v ?? 0) } })} />} />
      </QuestionCard>

      <QuestionCard badge="5" title={t.q5.title} sub={t.q5.sub} id="fna-q5">
        <QuestionRow first icon="ti-scale" label={t.q5.prepared} sub={t.q5.preparedSub}
          control={<YesNo label={t.q5.prepared} value={answers.legacy.prepared} readOnly={readOnly} onChange={(v) => set({ legacy: { prepared: v } })} />} />
      </QuestionCard>

      <ClientSheet open={clientOpen} client={c} onClose={() => setClientOpen(false)}
        onSave={(client) => {
          set({ client, pension: { ...answers.pension, retireAge: Math.min(AGE.retireMax, Math.max(client.age + 1, answers.pension.retireAge)) } });
          setClientOpen(false);
        }} />
      <GoalSheet
        open={goalAt !== null}
        goal={typeof goalAt === 'number' ? answers.goals[goalAt] : null}
        answers={answers}
        onClose={() => setGoalAt(null)}
        onSave={(goal) => {
          set({ goals: goalAt === 'new' ? [...answers.goals, goal] : answers.goals.map((g, i) => (i === goalAt ? goal : g)) });
          setGoalAt(null);
        }}
        onRemove={typeof goalAt === 'number' ? () => { set({ goals: answers.goals.filter((_, i) => i !== goalAt) }); setGoalAt(null); } : undefined}
      />
      <AssetSheet open={assetsOpen} chosen={answers.assets.map((a) => a.type)} onClose={() => setAssetsOpen(false)}
        onToggle={(type) => set({
          assets: answers.assets.some((a) => a.type === type)
            ? answers.assets.filter((a) => a.type !== type)
            : ASSET_TYPES.filter((x) => x === type || answers.assets.some((a) => a.type === x))
              .map((x) => answers.assets.find((a) => a.type === x) ?? { type: x, amountMinor: null }),
        })} />
    </div>
  );
}

/** Two buttons, one chosen (*Laki-laki / Perempuan*, *Lajang / Menikah*, …). */
function Pick<T extends string | boolean>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex gap-1.5">
      {options.map(([v, words]) => (
        <button key={String(v)} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
          className={cn('min-h-11 flex-1 rounded-row text-md font-semibold', value === v ? 'bg-secondary text-secondary-contrast' : 'bg-hover-row text-navy')}>
          {words}
        </button>
      ))}
    </div>
  );
}

/** ***Tentang klien › Ubah***: the facts the life stage and the tables read. */
function ClientSheet({ open, client, onClose, onSave }: { open: boolean; client: FnaClient; onClose: () => void; onSave: (c: FnaClient) => void }) {
  const all = useMessages(fnaMessages);
  const t = all.about;
  const [draft, setDraft] = useState(client);
  useEffect(() => { if (open) setDraft(client); }, [open, client]);
  const row = (label: string, control: React.ReactNode) => (
    <div className="flex flex-col gap-1.5"><span className="text-md font-bold text-ink">{label}</span>{control}</div>
  );
  return (
    <ResponsiveSheet open={open} title={t.title} onClose={onClose}
      footer={<Button className="min-h-[52px] w-full rounded-pill text-lg" onClick={() => onSave(draft)}>{t.save}</Button>}>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-md font-bold text-ink">{t.age}</span>
          <NumberStepper label={t.age} value={draft.age} min={AGE.min} max={AGE.max} fewer={all.strategy.fewer} more={all.strategy.more} onChange={(age) => setDraft({ ...draft, age })} />
        </div>
        {row(t.gender, <Pick label={t.gender} value={draft.gender} options={[['male', t.male], ['female', t.female]]} onChange={(gender) => setDraft({ ...draft, gender })} />)}
        {row(t.smoker, <Pick label={t.smoker} value={draft.smoker} options={[[false, t.no], [true, t.yes]]} onChange={(smoker) => setDraft({ ...draft, smoker })} />)}
        {row(t.status, <Pick label={t.status} value={draft.married} options={[[false, t.single], [true, t.married]]} onChange={(married) => setDraft({ ...draft, married })} />)}
        <div className="flex items-center justify-between gap-2">
          <span className="text-md font-bold text-ink">{t.childCount}</span>
          <NumberStepper label={t.childCount} value={draft.children} min={0} max={AGE.children} fewer={all.strategy.fewer} more={all.strategy.more} onChange={(children) => setDraft({ ...draft, children })} />
        </div>
        {row(t.work, <Pick label={t.work} value={draft.selfEmployed} options={[[false, t.employee], [true, t.selfEmployed]]} onChange={(selfEmployed) => setDraft({ ...draft, selfEmployed })} />)}
      </div>
    </ResponsiveSheet>
  );
}

/**
 * ***Ubah tujuan* / *Tujuan baru*** (R8 *Update 27 Nov (3)*): the kind as a 4×2 icon grid (selected = orange tint and
 * ring); one bordered card — *Butuh*, *Kapan − n +*, *Sudah ada*; the orange-tint line *"Perlu menabung ±Rp x jt /
 * bulan · selama n tahun"*, the server's figure; *Simpan* and the red *Hapus tujuan*.
 */
function GoalSheet({
  open, goal, answers, onClose, onSave, onRemove,
}: { open: boolean; goal: FnaGoal | null; answers: FnaAnswers; onClose: () => void; onSave: (g: FnaGoal) => void; onRemove?: () => void }) {
  const t = useMessages(fnaMessages);
  const f = useFnaFigures();
  const ids = useId();
  const empty: FnaGoal = { type: 'education', label: null, targetMinor: 0, years: 5, savedMinor: 0 };
  const [draft, setDraft] = useState<FnaGoal>(goal ?? empty);
  const [kindChosen, setKindChosen] = useState(goal !== null);
  useEffect(() => { if (open) { setDraft(goal ?? empty); setKindChosen(goal !== null); } }, [open, goal]); // eslint-disable-line react-hooks/exhaustive-deps
  const filled = kindChosen && draft.targetMinor > 0;
  // The line is the server's: this one goal, worked out with the client's answers (invariant §7).
  const { calc } = useFnaCalculation(
    { ...answers, goals: [draft] }, DEFAULT_PLAN, open && filled && answers.cashflow.incomeMinor > 0,
  );
  const monthly = filled ? calc?.analysis?.goals.goals[0]?.monthlyJt ?? null : null;
  return (
    <ResponsiveSheet open={open} title={goal ? t.goal.edit : t.goal.add} onClose={onClose}
      footer={
        <div className="flex w-full flex-col items-center gap-1">
          <Button className="min-h-[52px] w-full rounded-pill text-lg" disabled={!filled} onClick={() => onSave(draft)}>{t.goal.save}</Button>
          {onRemove && <button type="button" onClick={onRemove} className="min-h-11 px-3 text-md font-bold text-alert">{t.goal.remove}</button>}
        </div>
      }>
      <div role="group" aria-label={t.goal.type} className="mb-3 grid grid-cols-4 gap-2">
        {GOAL_TYPES.map((type) => {
          const on = kindChosen && draft.type === type;
          return (
            <button key={type} type="button" aria-pressed={on} onClick={() => { setDraft({ ...draft, type }); setKindChosen(true); }}
              className={cn('flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-lg px-0.5 py-2', on ? 'bg-primary-50 text-primary-ink ring-2 ring-primary' : 'bg-hover-row text-navy')}>
              <LineIcon name={GOAL_ICON[type]} className="h-[22px] w-[22px]" />
              <span className={cn('text-sm', on ? 'font-extrabold' : 'font-semibold text-ink')}>{t.goalTypes[type]}</span>
            </button>
          );
        })}
      </div>
      {draft.type === 'other' && kindChosen && (
        <label className="mb-3 flex flex-col gap-1">
          <span className="text-md font-bold text-ink">{t.goal.name}</span>
          <TextInput value={draft.label ?? ''} maxLength={40} onChange={(e) => setDraft({ ...draft, label: e.target.value || null })} className="min-h-11 text-lg" />
        </label>
      )}
      <div className="rounded-lg border-[1.5px] border-hairline px-3">
        <QuestionRow first label={t.goal.need} labelFor={`${ids}-need`}
          control={<JtBox id={`${ids}-need`} label={t.goal.need} value={minorToJt(draft.targetMinor)} onChange={(v) => setDraft({ ...draft, targetMinor: jtToMinor(v ?? 0) })} />} />
        <QuestionRow label={t.goal.when} sub={t.goal.whenSub({ n: draft.years })}
          control={<NumberStepper label={t.goal.when} value={draft.years} min={1} max={AGE.goalYears} fewer={t.goal.fewer} more={t.goal.more} onChange={(years) => setDraft({ ...draft, years })} />} />
        <QuestionRow label={t.goal.have} labelFor={`${ids}-have`}
          control={<JtBox id={`${ids}-have`} label={t.goal.have} value={minorToJt(draft.savedMinor)} onChange={(v) => setDraft({ ...draft, savedMinor: jtToMinor(v ?? 0) })} />} />
      </div>
      {monthly !== null && (
        <div aria-live="polite" className="mt-2.5 flex items-center gap-2.5 rounded-lg bg-primary-50 px-3 py-2.5">
          <LineIcon name="ti-target" className="h-5 w-5 text-primary-ink" />
          <div className="text-md">
            {t.goal.saving({ amount: f.rp(monthly) })}
            <div className="text-sm text-muted">{t.goal.savingSub({ years: draft.years })}</div>
          </div>
        </div>
      )}
    </ResponsiveSheet>
  );
}

/** ***Aset & investasi › +***: the kinds, each ticked by adding it; untick to remove. */
function AssetSheet({ open, chosen, onClose, onToggle }: { open: boolean; chosen: AssetType[]; onClose: () => void; onToggle: (t: AssetType) => void }) {
  const t = useMessages(fnaMessages);
  return (
    <ResponsiveSheet open={open} title={t.q3b.pick} onClose={onClose}>
      <div className="grid grid-cols-3 gap-2">
        {ASSET_TYPES.map((type) => {
          const on = chosen.includes(type);
          return (
            <button key={type} type="button" aria-pressed={on} onClick={() => onToggle(type)}
              className={cn('flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-lg px-1 py-2', on ? 'bg-primary-50 text-primary-ink ring-2 ring-primary' : 'bg-hover-row text-navy')}>
              <LineIcon name={ASSET_ICON[type]} className="h-[22px] w-[22px]" />
              <span className="text-center text-sm font-semibold text-ink">{t.assetTypes[type]}</span>
            </button>
          );
        })}
      </div>
    </ResponsiveSheet>
  );
}
