'use client';

import { useEffect, useId, useState } from 'react';
import { ClientRow, KelaminRow, MerokokRow, Segmented, UmurRow } from '@/components/flow/client-rows';
import { SummaryCard } from '@/components/flow/section-card';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { Button, TextInput } from '@/components/ui/field';
import { LineIcon, type LineIconName } from '@/components/ui/line-icon';
import { useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { cn } from '@/lib/cn';
import { dayInZone, OFFICE_TIME_ZONE } from '@/lib/format';
import {
  ASKED_INSTALLMENTS, ASSET_TYPES, CREDIT_COVER, DEFAULT_PLAN, dependantsByDefault, GOAL_TYPES, JOBS, jtToMinor, minorToJt, NO_INSTALLMENTS,
  type AssetType, type CreditCover, type FnaAnalysis, type FnaAnswers, type FnaClient, type FnaGoal, type FnaLimits, type FnaPatokan,
  type GoalType, type InstallmentType, type Job,
} from '@/lib/fna';
import { Inset, JtBox, NumberStepper, Over, Progress, QuestionCard, QuestionRow, RowFigure, useFnaFigures, YesNo } from './fna-parts';
import { useFnaCalculation } from './use-fna-calculation';

/** The goal grid's icons, in its order (R8 *Update 27 Nov (3)*: the 4×2 grid). */
/** The goals bought on credit: a house (*Pakai KPR?*) or a vehicle (*Pakai kredit?*); no other goal asks it (owner, 16 Dec). */
const FINANCED: readonly GoalType[] = ['house', 'vehicle'];

export const GOAL_ICON: Record<GoalType, LineIconName> = {
  education: 'ti-school', house: 'ti-home', vehicle: 'ti-car', wedding: 'ti-heart', worship: 'ti-moon', holiday: 'ti-plane',
  business: 'ti-briefcase', other: 'ti-dots',
};
export const ASSET_ICON: Record<AssetType, LineIconName> = {
  savings: 'ti-pig-money', deposit: 'ti-building-bank', mutual_fund: 'ti-chart-pie', bonds: 'ti-file-certificate',
  stocks: 'ti-chart-line', crypto: 'ti-currency-bitcoin', gold: 'ti-coins', property: 'ti-building-estate', other: 'ti-dots',
};

/**
 * **② Pertanyaan — one scrolling screen, facts only** (P19.39-T1 AC-2; R8 *Update 27 Nov (2)–(4)*; *since P19.44*, P0-1,
 * P0-3, P0-10): *Tentang klien* — the shared summary card (`SummaryCard`, 19.43) with its *Pekerjaan* — and *Ubah*; 0 *Alur
 * uang per bulan* with ***− Cicilan*** as a main row and its inset table (*since 14 Dec*, R4: *KPR · Kendaraan · Kartu kredit & paylater*,
 * each *Per bulan* and *Sisa utang* in jt, the total worked out), closed by the KPR's *asuransi jiwa kredit* question; 1 *Dana darurat* (its bar capped at
 * 100%); 2 *Proteksi* — *a · Kesehatan · Rawat inap selain BPJS*; 3a *Tujuan*; 3b *Aset & investasi* (*Properti* with its
 * *sisa utang*); 4 *Pensiun* — on the retired path *Penghasilan pensiun / bulan* and *Tabungan untuk hari tua*, no age;
 * 5 *Warisan*. Every figure beside a box is the server's (`analysis`), never worked out here; each jt box asks *"Maksud Anda
 * Rp 1,4 M?"* above the server's threshold.
 */
export function FnaQuestions({
  answers, onChange, analysis, patokan, limits, readOnly, focusLiving = false, onClientAnswered,
}: {
  answers: FnaAnswers;
  onChange: (next: FnaAnswers) => void;
  analysis: FnaAnalysis | null;
  /** The patokan in force — the new KPR's default *bunga* (`mortgageRatePct`); `null` before the first answer. */
  patokan?: FnaPatokan | null;
  /**
   * Every control's bound and starting value — the ages, *Anak*, the retirement age, a goal's years, the KPR's tenor and
   * *bunga*, the number of goals and the jt guard's threshold — the server's `limits` (invariant §7); none is declared here.
   */
  limits: FnaLimits;
  readOnly: boolean;
  /** Opened at `?step=hasil` with *Pengeluaran hidup* missing (UI-288): its box takes the focus. */
  focusLiving?: boolean;
  /**
   * ***Tentang klien › Simpan*** (P19.42-T4 AC-3; OD-618): the age (or the date of birth it came from), the gender and
   * *Merokok* answered — the caller keeps them on the lead, so Proposal ② starts from them — and *since 14 Dec (R2)* the
   * whole sheet: *Status*, *Anak*, *Pekerjaan*, *Ada tanggungan?*.
   */
  onClientAnswered?: (answered: FnaClient & { birthDate: string | null }) => void;
}) {
  const t = useMessages(fnaMessages);
  const f = useFnaFigures();
  const ids = useId();
  const [clientOpen, setClientOpen] = useState(false);
  const [goalAt, setGoalAt] = useState<number | 'new' | null>(null);
  const [assetsOpen, setAssetsOpen] = useState(false);
  const set = (patch: Partial<FnaAnswers>) => onChange({ ...answers, ...patch });
  const guard = limits.confirmAboveJt;
  // UI-288: sent back from Hasil without the living costs — the box is where the agent types next.
  useEffect(() => {
    if (focusLiving) document.getElementById(`${ids}-living`)?.focus();
  }, [focusLiving, ids]);
  const c = answers.client;
  const cf = analysis?.cashflow ?? null;
  const em = analysis?.emergency ?? null;
  const spareTone = cf?.spareTone ?? null;
  const retired = c.job === 'retired';
  const jobWord = { employee: t.about.employee, self_employed: t.about.selfEmployed, retired: t.about.retired }[c.job];
  const setInstallment = (type: InstallmentType, patch: Partial<FnaAnswers['cashflow']['installments'][InstallmentType]>) => set({
    cashflow: { ...answers.cashflow, installments: { ...answers.cashflow.installments, [type]: { ...answers.cashflow.installments[type], ...patch } } },
  });
  const mortgage = answers.cashflow.installments.mortgage;
  // R4: no *Lainnya* — but an amount an older analysis has there stays in sight, as it counts in the total.
  const installmentRows: InstallmentType[] = [...ASKED_INSTALLMENTS, ...((answers.cashflow.installments.other?.amountMinor ?? 0) > 0 ? ['other' as const] : [])];

  return (
    <div className="flex flex-col gap-3" data-fna-questions="">
      <SummaryCard
        label={t.about.title}
        line={t.about.summary({ age: c.age, gender: c.gender === 'female' ? t.about.female : t.about.male, smoker: c.smoker ? t.about.smokes : t.about.nonSmoker })}
        sub={t.about.family({ status: c.married ? t.about.married : t.about.single, children: t.about.children({ n: c.children }), job: jobWord })}
        data-fna-about=""
        action={!readOnly ? (
          <button type="button" onClick={() => setClientOpen(true)} className="min-h-11 rounded-pill px-3 text-md font-semibold text-primary-ink underline-offset-2 hover:underline">
            {t.about.change}
          </button>
        ) : undefined}
      />

      <QuestionCard badge="0" title={t.q0.title} sub={t.q0.sub} id="fna-q0">
        <QuestionRow first label={t.q0.income} labelFor={`${ids}-income`}
          control={<JtBox id={`${ids}-income`} label={t.q0.income} value={minorToJt(answers.cashflow.incomeMinor)} readOnly={readOnly} confirmAbove={guard}
            onChange={(v) => set({ cashflow: { ...answers.cashflow, incomeMinor: jtToMinor(v ?? 0) } })} />} />
        <QuestionRow label={t.q0.living} labelFor={`${ids}-living`}
          sub={!cf ? undefined : cf.livingOver && patokan ? <Over>{t.q0.pctOver({ pct: f.pct(cf.livingPct), max: patokan.livingMaxPct })}</Over> : t.q0.pctOf({ pct: f.pct(cf.livingPct) })}
          control={<JtBox id={`${ids}-living`} label={t.q0.living} value={minorToJt(answers.cashflow.livingMinor)} readOnly={readOnly} confirmAbove={guard}
            onChange={(v) => set({ cashflow: { ...answers.cashflow, livingMinor: jtToMinor(v ?? 0) } })} />}>
          {/* UI-288: required and above 0 — Dana darurat and Pensiun are worked out from it. */}
          {answers.cashflow.livingMinor <= 0 && !readOnly && (
            <p role="status" data-fna-need-living="" className="text-right text-sm font-semibold text-alert">{t.needLiving}</p>
          )}
        </QuestionRow>
        {/*
          * R4 (14 Dec): *− Cicilan* is a main row — its worked-out total in the main figures' column — and its rows by type
          * stand in the inset under it (*Per bulan · Sisa utang*), its boxes on the main column's right edge.
          */}
        <div data-fna-installments="">
          <QuestionRow label={t.q0.installment}
            sub={cf?.installmentOver && patokan ? <Over>{t.q0.pctOver({ pct: f.pct(cf.installmentPct), max: patokan.installmentMaxPct })}</Over> : undefined}
            control={<RowFigure>{cf ? f.jt(cf.installmentJt) : '—'}</RowFigure>}>
            <Inset>
              <div aria-hidden="true" className="flex justify-end gap-2 pb-1 pt-1 text-center text-sm font-semibold uppercase text-muted">
                <span className="w-24 whitespace-nowrap">{t.q0.perMonth}</span>
                <span className="w-24 whitespace-nowrap">{t.q0.debt}</span>
              </div>
            {installmentRows.map((type) => {
              const row = answers.cashflow.installments[type] ?? NO_INSTALLMENTS[type];
              const name = t.q0.installmentTypes[type];
              return (
                <div key={type} data-fna-installment={type} className="flex flex-wrap items-start justify-end gap-x-2 gap-y-1 py-1">
                  <label htmlFor={`${ids}-inst-${type}`} className="flex min-w-[5.5rem] flex-1 items-center self-stretch text-base leading-tight text-muted">{name}</label>
                  <span className="flex items-start gap-2">
                    <JtBox id={`${ids}-inst-${type}`} size="sub" optional placeholder="0" label={t.q0.perMonthOf({ name })} readOnly={readOnly} confirmAbove={guard} unitAlways
                      value={row.amountMinor === null ? null : minorToJt(row.amountMinor)}
                      onChange={(v) => setInstallment(type, { amountMinor: v === null || v === 0 ? null : jtToMinor(v) })} />
                    <JtBox size="sub" optional placeholder="0" label={t.q0.debtOf({ name })} readOnly={readOnly} unitAlways
                      value={row.debtMinor === null ? null : minorToJt(row.debtMinor)}
                      onChange={(v) => setInstallment(type, { debtMinor: v === null || v === 0 ? null : jtToMinor(v) })} />
                  </span>
                </div>
              );
            })}
            {/* Asked of the KPR only: the server leaves out no other debt for it. */}
            {(mortgage.amountMinor ?? 0) > 0 && (
              <div data-fna-credit-cover="" className="mt-1 flex flex-wrap items-center justify-end gap-x-2 gap-y-1 border-t border-line pb-0.5 pt-2">
                <span id={`${ids}-credit`} className="min-w-[9rem] flex-1 text-base leading-tight text-muted">{t.q0.creditCover}</span>
                <Segmented<CreditCover> labelledBy={`${ids}-credit`} value={answers.cashflow.creditCover} readOnly={readOnly} className="w-[15.5rem] border border-hairline bg-card"
                  options={CREDIT_COVER.map((x) => [x, t.q0.creditCoverOptions[x]] as [CreditCover, string])}
                  onChange={(creditCover) => set({ cashflow: { ...answers.cashflow, creditCover } })} />
              </div>
            )}
            </Inset>
          </QuestionRow>
        </div>
        <div aria-live="polite">
          <QuestionRow label={t.q0.spare} sub={cf ? t.q0.spareSub({ pct: f.pct(cf.sparePct) }) : undefined}
            control={(
              <b data-fna-spare={spareTone ?? ''} className={cn('whitespace-nowrap pr-2.5 text-lg font-extrabold', spareTone === 'ok' ? 'text-success' : spareTone === 'warn' ? 'text-pill-amber-ink' : spareTone === 'bad' ? 'text-alert' : 'text-muted')}>
                {cf ? f.jt(cf.spareJt) : '—'}
              </b>
            )}>
            {cf && cf.spareJt < 0 && <p data-fna-spare-short="" className="text-base font-semibold text-alert">{t.q0.short}</p>}
          </QuestionRow>
        </div>
      </QuestionCard>

      <QuestionCard badge="1" title={t.q1.title} sub={t.q1.sub} id="fna-q1">
        <QuestionRow first icon="ti-shield" label={t.q1.row} labelFor={`${ids}-emergency`}
          control={<JtBox id={`${ids}-emergency`} label={t.q1.row} value={minorToJt(answers.emergency.savedMinor)} readOnly={readOnly} confirmAbove={guard}
            onChange={(v) => set({ emergency: { savedMinor: jtToMinor(v ?? 0) } })} />}>
          {/* P0-5: capped at 100% — above the target, the bar is full, never past it. */}
          {em && <Progress pct={em.progressPct} done={em.done} has={f.num(Math.floor(em.months))} target={t.q1.monthsOf({ target: em.targetMonths })} />}
        </QuestionRow>
      </QuestionCard>

      <QuestionCard badge="2" title={t.q2.title} sub={t.q2.sub} id="fna-q2">
        {([['health', 'ti-building-hospital', t.q2.health, t.q2.healthSub], ['income', 'ti-heartbeat', t.q2.income, t.q2.incomeSub], ['life', 'ti-users', t.q2.life, t.q2.lifeSub]] as const)
          .map(([key, icon, label, sub], i) => (
            <QuestionRow key={key} first={i === 0} icon={icon} label={label} sub={sub}
              control={<YesNo label={label} value={answers.protection[key]} readOnly={readOnly}
                onChange={(v) => set({ protection: { ...answers.protection, [key]: v } })} />} />
          ))}
      </QuestionCard>

      <QuestionCard badge="3a" title={t.q3.title} sub={t.q3.sub} id="fna-q3" addLabel={t.q3.add}
        onAdd={readOnly || answers.goals.length >= limits.goalsMax ? undefined : () => setGoalAt('new')}>
        {answers.goals.length === 0 && <p className="py-2.5 text-base text-muted">{t.q3.empty}</p>}
        {answers.goals.map((g, i) => {
          const name = g.label?.trim() || t.goalTypes[g.type];
          const target = f.rp(minorToJt(g.targetMinor));
          return (
            <QuestionRow key={i} first={i === 0} icon={GOAL_ICON[g.type]} label={name} sub={t.q3.line({ amount: target, years: g.years })}
              // *Ubah* on the name's own line: its 44px centred there.
              control={!readOnly && (
                <button type="button" onClick={() => setGoalAt(i)} aria-label={t.q3.editGoal({ name })} className="-mr-2 -mt-2.5 min-h-11 self-start rounded-pill px-2 text-base font-semibold text-primary-ink underline-offset-2 hover:underline">{t.q3.edit}</button>
              )}>
              <Progress pct={g.targetMinor > 0 ? (g.savedMinor / g.targetMinor) * 100 : 0} done={g.targetMinor > 0 && g.savedMinor >= g.targetMinor}
                has={f.rp(minorToJt(g.savedMinor))} target={`/ ${target}`} />
            </QuestionRow>
          );
        })}
      </QuestionCard>

      <QuestionCard badge="3b" title={t.q3b.title} sub={t.q3b.sub} id="fna-q3b" addLabel={t.q3b.add} onAdd={readOnly ? undefined : () => setAssetsOpen(true)}>
        {answers.assets.map((a, i) => {
          const name = t.assetTypes[a.type];
          const setAsset = (patch: Partial<FnaAnswers['assets'][number]>) => set({ assets: answers.assets.map((x) => (x.type === a.type ? { ...x, ...patch } : x)) });
          const value = (
            <JtBox id={`${ids}-asset-${a.type}`} label={name} optional placeholder="0" unitAlways readOnly={readOnly} confirmAbove={guard}
              value={a.amountMinor === null ? null : minorToJt(a.amountMinor)}
              onChange={(v) => setAsset({ amountMinor: v === null ? null : jtToMinor(v) })} />
          );
          const control = readOnly ? value : (
            <span className="flex items-center gap-1">
              {value}
              <button type="button" aria-label={t.q3b.remove({ name })} onClick={() => set({ assets: answers.assets.filter((x) => x.type !== a.type) })}
                className="-mr-2 flex h-11 w-9 items-center justify-center text-muted hover:text-alert">
                <LineIcon name="trash" className="h-4 w-4" />
              </button>
            </span>
          );
          return (
            <QuestionRow key={a.type} first={i === 0} icon={ASSET_ICON[a.type]} label={name} labelFor={`${ids}-asset-${a.type}`}
              sub={a.type === 'property' ? t.q3b.propertySub : undefined} control={control}>
              {/* P0-10 point 2: *Properti* takes its value and an optional *sisa utang*. */}
              {a.type === 'property' && (
                <Inset className="flex items-center gap-2">
                  <label htmlFor={`${ids}-asset-debt`} className="min-w-0 flex-1 text-base text-muted">{t.q3b.debt}</label>
                  <JtBox id={`${ids}-asset-debt`} size="sub" optional placeholder="0" unitAlways label={t.q3b.debtOf({ name })} readOnly={readOnly} confirmAbove={guard}
                    value={a.debtMinor === null ? null : minorToJt(a.debtMinor)}
                    onChange={(v) => setAsset({ debtMinor: v === null || v === 0 ? null : jtToMinor(v) })} />
                </Inset>
              )}
            </QuestionRow>
          );
        })}
        {analysis && answers.assets.some((a) => a.amountMinor !== null) && (
          <p className="border-t border-divider py-2.5 text-right text-row font-semibold text-navy">{t.q3b.total({ amount: f.rp(analysis.assets.totalJt) })}</p>
        )}
      </QuestionCard>

      <QuestionCard badge="4" title={t.q4.title} sub={retired ? t.q4.retiredSub : t.q4.sub} id="fna-q4">
        {retired ? (
          <>
            {/* P0-3, *Pekerjaan = Sudah pensiun*: only these two; *Pensiun di usia* hidden. */}
            <QuestionRow first icon="ti-armchair" label={t.q4.retiredIncome} sub={t.q4.retiredIncomeSub} labelFor={`${ids}-pension-income`}
              control={<JtBox id={`${ids}-pension-income`} label={t.q4.retiredIncome} value={minorToJt(answers.pension.incomeMinor)} readOnly={readOnly} confirmAbove={guard}
                onChange={(v) => set({ pension: { ...answers.pension, incomeMinor: jtToMinor(v ?? 0) } })} />} />
            <QuestionRow icon="ti-pig-money" label={t.q4.savings} sub={t.q4.savingsSub} labelFor={`${ids}-fund`}
              control={<JtBox id={`${ids}-fund`} label={t.q4.savings} value={minorToJt(answers.pension.fundMinor)} readOnly={readOnly} confirmAbove={guard}
                onChange={(v) => set({ pension: { ...answers.pension, fundMinor: jtToMinor(v ?? 0) } })} />} />
          </>
        ) : (
          <>
            {/* P0-1: the years to the pension are usia pensiun − umur + 1 (KARTIKA, 43: 55 → 13). */}
            <QuestionRow first icon="ti-calendar" label={t.q4.age} sub={`${t.q4.ageSub({ n: Math.max(1, answers.pension.retireAge - c.age + 1) })} · ${t.q4.ageHint}`}
              control={<NumberStepper label={t.q4.age} value={answers.pension.retireAge} min={Math.min(limits.retireAgeMax, c.age)} max={limits.retireAgeMax} fewer={t.q4.fewer} more={t.q4.more} readOnly={readOnly}
                onChange={(v) => set({ pension: { ...answers.pension, retireAge: v } })} />} />
            <QuestionRow icon="ti-armchair" label={t.q4.fund} sub={t.q4.fundSub} labelFor={`${ids}-fund`}
              control={<JtBox id={`${ids}-fund`} label={t.q4.fund} value={minorToJt(answers.pension.fundMinor)} readOnly={readOnly} confirmAbove={guard}
                onChange={(v) => set({ pension: { ...answers.pension, fundMinor: jtToMinor(v ?? 0) } })} />} />
          </>
        )}
      </QuestionCard>

      <QuestionCard badge="5" title={t.q5.title} sub={t.q5.sub} id="fna-q5">
        <QuestionRow first icon="ti-scale" label={t.q5.prepared} sub={t.q5.preparedSub}
          control={<YesNo label={t.q5.prepared} value={answers.legacy.prepared} readOnly={readOnly} onChange={(v) => set({ legacy: { prepared: v } })} />} />
      </QuestionCard>

      <ClientSheet open={clientOpen} client={c} limits={limits} onClose={() => setClientOpen(false)}
        onSave={(client, birthDate) => {
          const nowRetired = client.job === 'retired' && answers.client.job !== 'retired';
          set({
            client,
            pension: {
              ...answers.pension,
              retireAge: Math.min(limits.retireAgeMax, Math.max(client.age, answers.pension.retireAge)),
              // A retiree's income starts from the family income typed (a copy of an answer, never a figure).
              incomeMinor: nowRetired && answers.pension.incomeMinor === 0 ? answers.cashflow.incomeMinor : answers.pension.incomeMinor,
            },
          });
          if (!readOnly) onClientAnswered?.({ ...client, birthDate });
          setClientOpen(false);
        }} />
      <GoalSheet
        open={goalAt !== null}
        goal={typeof goalAt === 'number' ? answers.goals[goalAt] : null}
        answers={answers}
        patokan={patokan ?? null}
        limits={limits}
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
              .map((x) => answers.assets.find((a) => a.type === x) ?? { type: x, amountMinor: null, debtMinor: null }),
        })} />
    </div>
  );
}

/**
 * ***Tentang klien › Ubah*** (P0-1 (2 Dec); stop motion step 5): ***Umur*** (*Ulang tahun berikutnya*, the calendar and
 * − n +), ***Kelamin*** and ***Merokok*** — Proposal ②'s rows (`client-rows.tsx`) — then *Status* *Lajang · Menikah*,
 * *Anak* − n + (0–10), ***Pekerjaan*** as three cards (*Karyawan* "gaji tetap" · *Wiraswasta* "penghasilan tidak tetap" ·
 * *Sudah pensiun* "tidak bekerja lagi") and ***Ada tanggungan?*** *Tidak · Ya* with its grey line — **Ya by default when
 * Menikah or Anak ≥ 1**, until the agent answers it here.
 */
function ClientSheet({ open, client, limits, onClose, onSave }: {
  open: boolean; client: FnaClient; limits: FnaLimits; onClose: () => void; onSave: (c: FnaClient, birthDate: string | null) => void;
}) {
  const all = useMessages(fnaMessages);
  const t = all.about;
  const ids = useId();
  const [draft, setDraft] = useState(client);
  const [birthDate, setBirthDate] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  useEffect(() => { if (open) { setDraft(client); setBirthDate(null); setTouched(false); } }, [open, client]);
  const today = dayInZone(OFFICE_TIME_ZONE, new Date());
  // *Ada tanggungan?* follows Status and Anak by its default until the agent answers it.
  const household = (patch: Partial<FnaClient>) => setDraft((d) => {
    const next = { ...d, ...patch };
    return touched ? next : { ...next, dependants: dependantsByDefault(next) };
  });
  const jobs: [Job, string, string][] = JOBS.map((job) => ({
    employee: [job, t.employee, t.employeeSub], self_employed: [job, t.selfEmployed, t.selfEmployedSub], retired: [job, t.retired, t.retiredSub],
  }[job] as [Job, string, string]));
  return (
    <ResponsiveSheet open={open} title={t.title} onClose={onClose}
      footer={<Button className="min-h-[52px] w-full rounded-pill text-lg" onClick={() => onSave(draft, birthDate)}>{t.save}</Button>}>
      <div className="flex flex-col gap-3" data-fna-client-sheet="">
        <div data-client-rows="" className="rounded-lg border-[1.5px] border-hairline px-3">
          <UmurRow first age={draft.age} today={today} min={limits.ageMin} max={limits.ageMax} start={draft.age}
            onChange={({ age, birthDate: born }) => { setDraft({ ...draft, age }); setBirthDate(born); }} />
          <KelaminRow value={draft.gender} onChange={(gender) => setDraft({ ...draft, gender })} />
          <MerokokRow value={draft.smoker} onChange={(smoker) => setDraft({ ...draft, smoker })} />
          <ClientRow label={t.status} labelId={`${ids}-status`}>
            <Segmented<boolean> labelledBy={`${ids}-status`} value={draft.married} readOnly={false}
              options={[[false, t.single], [true, t.married]]} onChange={(married) => household({ married })} />
          </ClientRow>
          <ClientRow label={t.childCount} labelId={`${ids}-children`}>
            <NumberStepper label={t.childCount} value={draft.children} min={0} max={limits.childrenMax} fewer={all.strategy.fewer} more={all.strategy.more}
              onChange={(children) => household({ children })} />
          </ClientRow>
        </div>
        <p id={`${ids}-job`} className="text-sm font-extrabold tracking-wide text-muted">{t.work}</p>
        <div role="radiogroup" aria-labelledby={`${ids}-job`} className="grid grid-cols-3 gap-1.5" data-fna-jobs="">
          {jobs.map(([job, name, sub]) => {
            const on = draft.job === job;
            return (
              <button key={job} type="button" role="radio" aria-checked={on} onClick={() => setDraft({ ...draft, job })}
                className={cn('flex min-h-[60px] flex-col items-center justify-center rounded-row px-1.5 py-2 text-center',
                  on ? 'bg-primary-50 ring-2 ring-secondary' : 'bg-hover-row')}>
                <span className={cn('text-md font-extrabold', on ? 'text-primary-ink' : 'text-ink')}>{name}</span>
                <span className="text-sm leading-tight text-muted">{sub}</span>
              </button>
            );
          })}
        </div>
        <ClientRow label={t.dependants} sub={t.dependantsSub} labelId={`${ids}-dependants`} first>
          <Segmented<boolean> labelledBy={`${ids}-dependants`} value={draft.dependants} readOnly={false}
            options={[[false, t.no], [true, t.yes]]} onChange={(dependants) => { setTouched(true); setDraft({ ...draft, dependants }); }} />
        </ClientRow>
      </div>
    </ResponsiveSheet>
  );
}

/**
 * ***Ubah tujuan* / *Tujuan baru*** (R8 *Update 27 Nov (3)*; *since P19.44*, P0-10 point 6): the kind as a 4×2 icon grid;
 * one bordered card — *Butuh*, *Kapan − n +*, *Sudah ada*; ***Pakai KPR?*** adds *Pinjaman*, *Tenor* and *bunga %* (the
 * Super Admin's 8% by default); the orange-tint line *"Perlu menabung ±Rp x jt / bulan"*, the new cicilan and — past 30% —
 * *"Setelah beli, cicilan jadi x% — maks 30%"*, each the server's; *Simpan* and the red *Hapus tujuan*.
 */
function GoalSheet({
  open, goal, answers, patokan, limits, onClose, onSave, onRemove,
}: {
  open: boolean; goal: FnaGoal | null; answers: FnaAnswers; patokan: FnaPatokan | null; limits: FnaLimits;
  onClose: () => void; onSave: (g: FnaGoal) => void; onRemove?: () => void;
}) {
  const t = useMessages(fnaMessages);
  const f = useFnaFigures();
  const ids = useId();
  const confirmAbove = limits.confirmAboveJt;
  const empty: FnaGoal = { type: 'education', label: null, targetMinor: 0, years: limits.goalYearsDefault, savedMinor: 0, loan: null };
  const newLoan = { amountMinor: 0, years: limits.loanYearsDefault, ratePct: null };
  const [draft, setDraft] = useState<FnaGoal>(goal ?? empty);
  const [kindChosen, setKindChosen] = useState(goal !== null);
  useEffect(() => { if (open) { setDraft(goal ?? empty); setKindChosen(goal !== null); } }, [open, goal]); // eslint-disable-line react-hooks/exhaustive-deps
  const filled = kindChosen && draft.targetMinor > 0;
  // The lines are the server's: this one goal, worked out with the client's answers (invariant §7).
  const { calc } = useFnaCalculation(
    { ...answers, goals: [draft] }, DEFAULT_PLAN, open && filled && answers.cashflow.incomeMinor > 0,
  );
  const view = filled ? calc?.analysis?.goals.goals[0] ?? null : null;
  const loan = draft.loan;
  const setLoan = (patch: Partial<NonNullable<FnaGoal['loan']>>) => setDraft({ ...draft, loan: { ...(loan ?? newLoan), ...patch } });
  const rate = loan?.ratePct ?? calc?.patokan.mortgageRatePct ?? patokan?.mortgageRatePct ?? null;
  return (
    <ResponsiveSheet open={open} title={goal ? t.goal.edit : t.goal.add} onClose={onClose}
      footer={
        <div className="flex w-full flex-col items-center gap-1">
          <Button className="min-h-[52px] w-full rounded-pill text-lg" disabled={!filled} onClick={() => onSave(draft.loan && draft.loan.amountMinor <= 0 ? { ...draft, loan: null } : draft)}>{t.goal.save}</Button>
          {onRemove && <button type="button" onClick={onRemove} className="min-h-11 px-3 text-md font-bold text-alert">{t.goal.remove}</button>}
        </div>
      }>
      <div>
      <div role="group" aria-label={t.goal.type} className="mb-3 grid grid-cols-4 gap-2">
        {GOAL_TYPES.map((type) => {
          const on = kindChosen && draft.type === type;
          return (
            <button key={type} type="button" aria-pressed={on} onClick={() => { setDraft({ ...draft, type, loan: FINANCED.includes(type) ? draft.loan : null }); setKindChosen(true); }}
              className={cn('flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-lg px-0.5 py-2', on ? 'bg-primary-50 text-primary-ink ring-2 ring-secondary' : 'bg-hover-row text-navy')}>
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
          control={<JtBox id={`${ids}-need`} label={t.goal.need} value={minorToJt(draft.targetMinor)} confirmAbove={confirmAbove} onChange={(v) => setDraft({ ...draft, targetMinor: jtToMinor(v ?? 0) })} />} />
        <QuestionRow label={t.goal.when} sub={t.goal.whenSub({ n: draft.years })}
          control={<NumberStepper label={t.goal.when} value={draft.years} min={1} max={limits.goalYearsMax} fewer={t.goal.fewer} more={t.goal.more} onChange={(years) => setDraft({ ...draft, years })} />} />
        <QuestionRow label={t.goal.have} labelFor={`${ids}-have`}
          control={<JtBox id={`${ids}-have`} label={t.goal.have} value={minorToJt(draft.savedMinor)} confirmAbove={confirmAbove} onChange={(v) => setDraft({ ...draft, savedMinor: jtToMinor(v ?? 0) })} />} />
        {FINANCED.includes(draft.type) && (
          <QuestionRow label={draft.type === 'house' ? t.goal.kpr : t.goal.credit}
            control={<YesNo label={draft.type === 'house' ? t.goal.kpr : t.goal.credit} words={{ no: t.goal.kprNo, yes: t.goal.kprYes }} value={loan !== null} onChange={(on) => setDraft({ ...draft, loan: on ? newLoan : null })} />} />
        )}
        {loan && FINANCED.includes(draft.type) && (
          <div data-fna-goal-loan="">
            <QuestionRow label={t.goal.loan} labelFor={`${ids}-loan`}
              control={<JtBox id={`${ids}-loan`} label={t.goal.loan} value={minorToJt(loan.amountMinor)} confirmAbove={confirmAbove} onChange={(v) => setLoan({ amountMinor: jtToMinor(v ?? 0) })} />} />
            <QuestionRow label={t.goal.tenor} sub={t.goal.whenSub({ n: loan.years })}
              control={<NumberStepper label={t.goal.tenor} value={loan.years} min={1} max={limits.loanYearsMax} fewer={t.goal.tenorFewer} more={t.goal.tenorMore} onChange={(years) => setLoan({ years })} />} />
            <QuestionRow label={t.goal.rate} labelFor={`${ids}-rate`}
              control={<JtBox id={`${ids}-rate`} unit="%" label={t.goal.rate} value={rate} onChange={(v) => setLoan({ ratePct: v === null ? null : Math.min(limits.loanRateMaxPct, v) })} />} />
          </div>
        )}
      </div>
      {view && (
        <div aria-live="polite" className="mt-2.5 flex items-center gap-2.5 rounded-lg bg-primary-50 px-3 py-2.5">
          <LineIcon name="ti-target" className="h-5 w-5 text-primary-ink" />
          <div className="text-md">
            {t.goal.saving({ amount: f.rp(view.monthlyJt) })}
            <div className="text-sm text-muted">{t.goal.savingSub({ years: draft.years })}</div>
            {view.loan && <div className="text-sm text-ink">{t.goal.loanLine({ amount: f.rp(view.loan.monthlyJt) })}</div>}
            {view.loan?.over && calc && (
              <div role="status" className="text-sm font-bold text-alert" data-fna-loan-over="">
                {t.goal.loanOver({ pct: view.loan.afterPct, max: calc.patokan.installmentMaxPct })}
              </div>
            )}
          </div>
        </div>
      )}
      </div>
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
              className={cn('flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-lg px-1 py-2', on ? 'bg-primary-50 text-primary-ink ring-2 ring-secondary' : 'bg-hover-row text-navy')}>
              <LineIcon name={ASSET_ICON[type]} className="h-[22px] w-[22px]" />
              <span className="text-center text-sm font-semibold text-ink">{t.assetTypes[type]}</span>
            </button>
          );
        })}
      </div>
    </ResponsiveSheet>
  );
}
