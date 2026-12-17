import { api, apiBlob } from './api-client';
import { formatNumber } from './format';
import type { Language } from '@/i18n/language';
import type { Lead, LeadClientAnswers } from './leads';

/**
 * **The Financial Needs Analysis' client** (P19.39; ADR-0298; *Data contract*).
 *
 * **Every number is the server's** (invariant §7): `POST /fna/calculate` answers the analysis in jt — *Bisa disisihkan*,
 * the ladder, Temuan, Alur uang, Strategi, Langkah berikutnya, the sheets and the Kalkulator alokasi — and the patokan
 * in force, which the words quote. The screens write words around those numbers and never compute one. Money goes up
 * and is stored as integer minor units (IDR sen; one jt = `JT_MINOR`), as everywhere.
 */

/** One jt in minor units — the unit the boxes are typed in. A unit conversion, not a patokan. */
export const JT_MINOR = 100_000_000;
export const jtToMinor = (jt: number): number => Math.round(jt * JT_MINOR);
export const minorToJt = (minor: number): number => minor / JT_MINOR;

export const FNA_HREF = '/fna';
export const FNA_CALCULATOR_HREF = '/fna/kalkulator';
/** ① and one lead's ② and ③: in `lib/hrefs.ts`, so the lead card's pill links here without this module. */
export { FNA_CLIENT_HREF, fnaLeadHref } from './hrefs';

export const GOAL_TYPES = ['education', 'house', 'vehicle', 'wedding', 'worship', 'holiday', 'business', 'other'] as const;
export type GoalType = (typeof GOAL_TYPES)[number];
export const ASSET_TYPES = ['savings', 'deposit', 'mutual_fund', 'bonds', 'stocks', 'crypto', 'gold', 'property', 'other'] as const;
export type AssetType = (typeof ASSET_TYPES)[number];
export const TANGGA = ['emergency', 'protection', 'goals', 'pension', 'legacy'] as const;
export type Tangga = (typeof TANGGA)[number];
export type LayerKey = 'health' | 'income' | 'life';
/** ***Pekerjaan*** (P0-1): *Karyawan* · *Wiraswasta* · *Sudah pensiun* (the server's `FNA_JOBS`). */
export const JOBS = ['employee', 'self_employed', 'retired'] as const;
export type Job = (typeof JOBS)[number];
/** ***− Cicilan*** by type, in the card's order (P0-10 point 1; the server's `FNA_INSTALLMENT_TYPES`). */
export const INSTALLMENT_TYPES = ['mortgage', 'vehicle', 'card', 'other'] as const;
/** The rows ② asks (R4, 14 Dec): no *Lainnya* — an old analysis that has one keeps its row. */
export const ASKED_INSTALLMENTS = ['mortgage', 'vehicle', 'card'] as const;
export type InstallmentType = (typeof INSTALLMENT_TYPES)[number];
/** ***KPR sudah dilindungi asuransi jiwa kredit?*** *Sudah · Belum · Tidak tahu* (P0-10 point 2). */
export const CREDIT_COVER = ['yes', 'no', 'unknown'] as const;
export type CreditCover = (typeof CREDIT_COVER)[number];
export type MoveTarget = 'goals' | 'pension' | 'protection';
/** Langkah 2–4, the ones *Ubah prioritas* may move (R11; the server's `FNA_PRIORITIES`). */
export type Priority = 'proteksi' | 'tujuan' | 'pensiun';
export type StrategyTarget = 2 | 3 | 4 | 5;

export interface FnaClient {
  /** *Umur* — the age at the next birthday (P0-1). */
  age: number; gender: 'male' | 'female'; smoker: boolean; married: boolean; children: number;
  job: Job;
  /** *Ada tanggungan?* */
  dependants: boolean;
}
/** *Per bulan* and *Sisa utang* (R4, 14 Dec; a saved *sisa tahun* is read as no debt known). */
export interface FnaInstallment { amountMinor: number | null; debtMinor: number | null }
export interface FnaGoalLoan { amountMinor: number; years: number; ratePct: number | null }
export interface FnaGoal { type: GoalType; label: string | null; targetMinor: number; years: number; savedMinor: number; loan: FnaGoalLoan | null }
export interface FnaAsset { type: AssetType; amountMinor: number | null; debtMinor: number | null }

export interface FnaAnswers {
  client: FnaClient;
  cashflow: { incomeMinor: number; livingMinor: number; installments: Record<InstallmentType, FnaInstallment>; creditCover: CreditCover | null };
  emergency: { savedMinor: number };
  protection: { health: boolean; income: boolean; life: boolean };
  goals: FnaGoal[];
  assets: FnaAsset[];
  /** On the retired path, `fundMinor` is *Tabungan untuk hari tua* and `incomeMinor` *Penghasilan pensiun / bulan*. */
  pension: { retireAge: number; fundMinor: number; incomeMinor: number };
  legacy: { prepared: boolean };
}

export const NO_INSTALLMENTS: Record<InstallmentType, FnaInstallment> = {
  mortgage: { amountMinor: null, debtMinor: null }, vehicle: { amountMinor: null, debtMinor: null },
  card: { amountMinor: null, debtMinor: null }, other: { amountMinor: null, debtMinor: null },
};

/** ***Ada tanggungan?*** by default (P0-1): *Ya* when married or with a child, otherwise *Tidak*. */
export const dependantsByDefault = (c: Pick<FnaClient, 'married' | 'children'>): boolean => c.married || c.children >= 1;

export interface FnaAllocationInput {
  incomeMinor: number | null; livingMinor: number | null; installmentMinor: number | null;
  emergencyFillMonths: number | null; healthPremiumMinor: number | null; incomeCoverMinor: number | null;
  lifeCoverMinor: number | null; goals: { type: GoalType; label: string | null; needMinor: number; years: number }[] | null;
  retireAge: number | null; pensionTargetMinor: number | null; pensionFundMinor: number | null; returnPct: number | null;
  amountsMinor: number[] | null;
}

export interface FnaPlan {
  /** The order of langkah 2–4 (R11). */
  priorityOrder: Priority[];
  /** The pencil's own amounts for langkah 1–5 (R12), kept until *Reset*; `null` = the server's split. */
  overrides: Record<Tangga, number | null>;
  /** *+ Tambah* on *c Jiwa* with no tanggungan (R14). */
  jiwaOptional: boolean;
  /** `target` `null` = the server's default (Tangga 4): the screen never writes it (P19.44 invariant §7). */
  strategy: { target: StrategyTarget | null; livingMinor: number | null; retireAge: number | null };
  allocation: FnaAllocationInput;
  /** ***Pakai saran ini*** on *Pindahkan kelebihan dana darurat* (P0-5); `null` = nothing moved. */
  emergencyMove: MoveTarget | null;
}

export const EMPTY_ALLOCATION: FnaAllocationInput = {
  incomeMinor: null, livingMinor: null, installmentMinor: null, emergencyFillMonths: null, healthPremiumMinor: null,
  incomeCoverMinor: null, lifeCoverMinor: null, goals: null, retireAge: null, pensionTargetMinor: null, pensionFundMinor: null,
  returnPct: null, amountsMinor: null,
};
export const DEFAULT_PRIORITIES: Priority[] = ['proteksi', 'tujuan', 'pensiun'];
export const NO_OVERRIDES: Record<Tangga, number | null> = { emergency: null, protection: null, goals: null, pension: null, legacy: null };
export const DEFAULT_PLAN: FnaPlan = {
  priorityOrder: DEFAULT_PRIORITIES, overrides: NO_OVERRIDES, jiwaOptional: false,
  strategy: { target: null, livingMinor: null, retireAge: null }, allocation: EMPTY_ALLOCATION, emergencyMove: null,
};

/** The patokan in force (`FnaPatokan`), as the server sends them. *Since P19.44:* no premium budget. */
export interface FnaPatokan {
  livingMaxPct: number; installmentMaxPct: number; savingMinPct: number; savingMaxPct: number;
  emergencyFillMonths: number; emergencyMonths: number; emergencyStarterMonths: number; ciCoverYears: number;
  pensionIncomePct: number; pensionYears: number; investReturnPct: number; inflationPct: number; mortgageRatePct: number;
}
export type PatokanKey = keyof FnaPatokan;

export type Tone = 'ok' | 'warn' | 'bad' | 'none';
export type LayerState = 'covered' | 'missing' | 'not_needed' | 'optional';

export interface FnaLayer {
  key: LayerKey; has: boolean; state: LayerState; reason: 'no_dependants' | 'retired' | null;
  coverJt: number | null; coverMaxJt: number | null; mortgageJt: number; livingYearJt: number; added: boolean; cappedFromJt: number | null;
  premiumJt: number | null; aboveTable: boolean;
  rate: { productId: string; productName: string; plan: string | null; payTermYears: number | null } | null;
}
export interface FnaGoalView {
  type: GoalType; label: string | null; targetJt: number; years: number; savedJt: number; movedJt: number; monthlyJt: number;
  loan: { amountJt: number; years: number; ratePct: number; monthlyJt: number; afterPct: number; over: boolean } | null;
}
export type LadderKey = 'cashflow' | Tangga;
export interface FnaStrategyTarget {
  target: StrategyTarget; livingJt: number; retireAge: number; rows: { key: 'living' | 'installment' | Tangga; jt: number }[];
  /** *Butuh penghasilan x jt* per rung, in the lead's order (UI-294). */
  ladder: { key: LadderKey; incomeJt: number; addJt: number; ok: boolean }[];
  targetKey: Tangga; reachedKey: LadderKey | null; pensionMonthlyJt: number;
  requiredJt: number; addJt: number; saveTo: number | null;
}
export interface FnaIdealRow { key: Tangga; idealJt: number; amountJt: number; manual: boolean; shortJt: number }
/** ***Alur uang · ideal per bulan*** (R12, UI-293). */
export interface FnaIdeal {
  incomeJt: number; livingJt: number; livingPct: number; livingMaxJt: number; livingOver: boolean;
  installmentJt: number; installmentPct: number; installmentMaxJt: number; installmentOver: boolean;
  spareJt: number; rows: FnaIdealRow[]; leftJt: number; leftPct: number;
}
export type NextKind = 'cashflow' | 'starter' | 'emergency' | 'extra' | 'health' | 'income' | 'life' | 'goal' | 'pension' | 'legacy';
/** One row of ***Langkah berikutnya*** (UI-290). */
export interface FnaNextRow {
  kind: NextKind; tangga: 0 | 1 | 2 | 3 | 4 | 5; group: 'foundation' | 'growth'; goal: number | null; monthlyJt: number | null; safe: boolean;
}
export interface FnaConclusion {
  kind: 'over' | 'enough' | 'short_pension' | 'short'; incomeJt: number; costJt: number; targetKey: Tangga; reachedKey: LadderKey | null;
  withPension: boolean; retireAge: number; gapJt: number; leftJt: number; later: { retireAge: number; enough: boolean; gapJt: number } | null; inflationPct: number;
}
export interface FnaAllocation {
  incomeJt: number; livingJt: number; installmentJt: number; livingPct: number; installmentPct: number;
  livingOver: boolean; installmentOver: boolean;
  /** The real sisa (P0-7): negative when the money runs short. */
  spareJt: number; minus: boolean; fillMonths: number; emergencyGapJt: number;
  layers: { key: LayerKey; state: LayerState; coverJt: number | null; premiumJt: number | null; costJt: number; paidJt: number; status: 'full' | 'part' | 'none' | 'covered' | 'not_needed' }[];
  goals: { type: GoalType; label: string | null; needJt: number; years: number; monthlyJt: number }[];
  pension: { retired: boolean; retireAge: number; yearsLeft: number; targetJt: number; autoTargetJt: number; fundJt: number; returnPct: number; monthlyJt: number };
  rows: { tangga: Tangga; needJt: number; amountJt: number; full: boolean }[];
  automatic: boolean; dividedJt: number; leftJt: number; uncoveredJt: number; fullUpTo: number;
  incomeFor: { tangga: number; incomeJt: number; addJt: number }[];
}

export type FixOption = { kind: 'pay_card' | 'pay_smallest' | 'extend' | 'cut'; type: InstallmentType | null; effectJt: number };
export type StepKind = 'cashflow' | 'emergency' | 'starter' | 'extra' | 'protection' | 'goals' | 'pension';

export interface FnaAnalysis {
  /** The lead's order (R11) and whether it is not the suggested one. */
  priorityOrder: Priority[]; priorityChanged: boolean;
  lifeStage: string;
  /** `order`: the tangga by their number on screen, 1–5; `done` and `focus` follow it. */
  ladder: { done: boolean[]; reached: number; focus: number | null; order: Tangga[] };
  cashflow: {
    incomeJt: number; livingJt: number; installmentJt: number; spareJt: number; livingPct: number; installmentPct: number;
    sparePct: number; spareTone: 'ok' | 'warn' | 'bad'; safe: boolean; installmentOver: boolean; livingOver: boolean;
    installments: { type: InstallmentType; amountJt: number; debtJt: number | null; yearsLeft: number | null }[]; debtJt: number;
    /** **Langkah 0** (P0-4), `null` while money does not run short. */
    fix: { minus: boolean; maxInstallmentJt: number; minSpareJt: number; options: FixOption[] } | null;
  };
  emergency: {
    savedJt: number; monthlyCostJt: number; months: number; targetMonths: number; basis: 'self_employed' | 'retired' | 'family' | 'single';
    targetJt: number; gapJt: number; progressPct: number; abovePct: number; done: boolean; tone: Tone; fillMonths: number; monthlyJt: number;
    options: { months: number; monthlyJt: number }[]; depositJt: number; depositCovers: boolean; extraJt: number;
    starter: { months: number; targetJt: number; gapJt: number } | null;
  };
  protection: {
    yearlyIncomeJt: number; has: number; done: boolean; tone: Tone; layers: FnaLayer[];
    missing: { key: LayerKey; coverJt: number | null; premiumJt: number | null }[];
    /** **The one protection number** (P0-6). */
    needJt: number;
  };
  goals: {
    goals: FnaGoalView[]; monthlyJt: number; ableJt: number; gapJt: number; progressPct: number; done: boolean; tone: Tone;
    options: { kind: 'first' | 'later' | 'smaller'; goal: number; monthlyJt: number; years: number; targetJt: number }[];
  };
  pension: {
    retired: boolean; retireAge: number; yearsLeft: number; months: number; incomeJt: number; livingJt: number; capJt: number;
    capped: boolean; installmentsAfterJt: number; needMonthlyJt: number; yearlyJt: number; fundNeededJt: number; fundJt: number;
    assetsJt: number; movedJt: number; hasJt: number; gapJt: number; flatMonthlyJt: number; monthlyJt: number; progressPct: number;
    done: boolean; tone: Tone;
    later: { retireAge: number; monthlyJt: number } | null;
    leaner: { livingJt: number; monthlyJt: number; laterMonthlyJt: number | null } | null;
    useAssets: { assetsJt: number; monthlyJt: number } | null;
    product: { productId: string; productName: string; payUntilAge: number | null } | null;
    retiredView: { incomeJt: number; livingJt: number; covered: boolean; shortYearJt: number; savingsJt: number; lastsToAge: number | null } | null;
  };
  legacy: { prepared: boolean; tone: Tone };
  assets: { items: { type: AssetType; amountJt: number | null; debtJt: number | null }[]; totalJt: number };
  good: ('installment' | 'saving' | 'health' | 'income' | 'life' | 'emergency' | 'goals' | 'pension' | 'legacy' | 'assets')[];
  flow: {
    incomeJt: number; rows: { key: 'living' | 'installment' | Tangga; nowJt: number; idealJt: number }[]; needsJt: number[];
    idealLivingJt: number; savingJt: number; idealLeftJt: number;
  };
  strategy: FnaStrategyTarget & { all: FnaStrategyTarget[] };
  steps: { tangga: 0 | 1 | 2 | 3 | 4; kind: StepKind; fitsJt: number; needJt: number; safe: boolean }[];
  ideal: FnaIdeal;
  next: FnaNextRow[];
  conclusion: FnaConclusion;
  /** ***Pindahkan kelebihan dana darurat*** (P0-5), `null` without an extra. */
  move: {
    amountJt: number; chosen: MoveTarget | null;
    options: { to: MoveTarget; goal: number | null; amountJt: number; beforeJt: number; afterJt: number }[];
  } | null;
  allocation: FnaAllocation;
}

/**
 * **What the controls are bounded by** — the server's `FNA_LIMITS`, sent with every answer (invariant §7): the frontend
 * declares no age, year, tenor, rate, *Penuh dalam* choice or starting value of its own.
 */
export interface FnaLimits {
  confirmAboveJt: number; ageMin: number; ageMax: number; ageDefault: number; retireAgeMax: number; retireAgeDefault: number;
  childrenMax: number; goalsMax: number; goalYearsMax: number; goalYearsDefault: number; goalNeedDefaultJt: number; loanYearsMax: number; loanYearsDefault: number;
  loanRateMaxPct: number; returnMaxPct: number; emergencyFillOptions: readonly number[]; strategyTargets: readonly StrategyTarget[];
}

/** **An ⓘ in four parts** (R7, UI-286): the result, a story of one line, the formula in words, then in the client's numbers. */
export interface FnaWhy { result: string; story: string; words: string | null; numbers: string | null }
export interface ConclusionPart { text: string; strong?: boolean; bad?: boolean }

/**
 * **`POST /fna/calculate`'s answer**: the patokan, the analysis, the Kalkulator — **`why`**, each calculated number's ⓘ by
 * key, written by the server for the reader (P0-8; R7; invariant §7) — ***Kesimpulan***'s sentences (UI-295) — and the jt
 * guard's threshold (`limits.confirmAboveJt`, P0-10 point 7).
 */
export interface FnaCalculation {
  patokan: FnaPatokan; analysis: FnaAnalysis | null; allocation: FnaAllocation;
  why: Record<string, FnaWhy>;
  limits: FnaLimits;
  conclusion: ConclusionPart[][];
  /** The agency's company, named where its catalogue has no product (UI-290). */
  companyName: string | null;
}
/**
 * A saved analysis. `before`: saved before the 14 Dec rules, so the numbers shown are the ones stored with it (`stored`)
 * until something is changed (owner, 15 Dec).
 */
export interface FnaSaved extends FnaCalculation {
  leadId: string; version: number; savedAt: string; answers: FnaAnswers; plan: FnaPlan;
  before: boolean; stored: { result: unknown; patokan: unknown } | null;
}

export const calculateFna = (answers: FnaAnswers | null, plan: FnaPlan) =>
  api<FnaCalculation>('/fna/calculate', { method: 'POST', body: { answers, plan } });
export const readFna = (leadId: string) => api<FnaSaved>(`/fna/leads/${encodeURIComponent(leadId)}`);
export const saveFna = (leadId: string, answers: FnaAnswers, plan: FnaPlan) =>
  api<FnaSaved>(`/fna/leads/${encodeURIComponent(leadId)}`, { method: 'PUT', body: { answers, plan } });
export const fnaPdf = (leadId: string, answers: FnaAnswers, plan: FnaPlan) =>
  apiBlob('/fna/pdf', { method: 'POST', body: { leadId, answers, plan } });

export interface FnaPatokanView {
  values: FnaPatokan; defaults: FnaPatokan; bounds: Record<PatokanKey, { min: number; max: number; step: number }>; updatedAt: string | null;
}
export const readFnaPatokan = () => api<FnaPatokanView>('/admin/platform/fna-patokan');
export const saveFnaPatokan = (values: Partial<FnaPatokan>) =>
  api<FnaPatokanView>('/admin/platform/fna-patokan', { method: 'PUT', body: { values } });

/** The order the Super Admin's form lists them in (the server's `FNA_PATOKAN_KEYS`). */
export const PATOKAN_KEYS: readonly PatokanKey[] = [
  'livingMaxPct', 'installmentMaxPct', 'savingMinPct', 'savingMaxPct', 'emergencyFillMonths', 'emergencyMonths',
  'emergencyStarterMonths', 'ciCoverYears', 'pensionIncomePct', 'pensionYears', 'investReturnPct', 'inflationPct', 'mortgageRatePct',
];

/**
 * **② starts from what is known** (R8: *"Tentang klien … a prefilled summary (from the lead)"*): *since P19.42-T4 AC-3
 * (OD-618)* **the client's answers kept on the lead** — the latest *Umur*, *Kelamin* and *Merokok* from either flow, the
 * age as it is today — else the client of the lead's last proposal (its age and gender), and nothing else. Every amount
 * starts at 0, *Pensiun di usia* at 55 (the stop motion's) or the age after the client's.
 */
export function startingAnswers(
  lead: (Pick<Lead, 'proposals'> & { clientAnswers?: LeadClientAnswers | null }) | null,
  limits: Pick<FnaLimits, 'ageDefault' | 'retireAgeDefault' | 'retireAgeMax'>,
): FnaAnswers {
  const known = lead?.proposals?.client ?? null;
  const shared = lead?.clientAnswers ?? null;
  const age = shared?.age ?? known?.age ?? limits.ageDefault;
  const married = shared?.married ?? true;
  const children = shared?.children ?? 0;
  return {
    client: {
      age, gender: shared?.gender ?? known?.gender ?? 'female', smoker: shared?.smoker ?? false, married, children,
      // P0-1: *Karyawan*; *Ada tanggungan?* by its default (married) — unless the sheet was answered before (R2, 14 Dec).
      job: shared?.job ?? 'employee', dependants: shared?.dependants ?? dependantsByDefault({ married, children }),
    },
    cashflow: { incomeMinor: 0, livingMinor: 0, installments: NO_INSTALLMENTS, creditCover: null },
    emergency: { savedMinor: 0 },
    protection: { health: false, income: false, life: false },
    goals: [],
    assets: [],
    pension: { retireAge: Math.min(limits.retireAgeMax, Math.max(limits.retireAgeDefault, age)), fundMinor: 0, incomeMinor: 0 },
    legacy: { prepared: false },
  };
}

/**
 * **The lead's answers over a saved analysis, where they are newer** (P19.42-T4 AC-3; OD-618: *"the latest answer wins,
 * from either flow"*): a Proposal ② for *Diri sendiri* answered since the analysis was saved fills in its *Umur*,
 * *Kelamin* and *Merokok*; an older answer leaves the analysis as saved.
 */
export function withLeadAnswers(answers: FnaAnswers, shared: LeadClientAnswers | null | undefined, savedAt: string): FnaAnswers {
  if (!shared || shared.setAt <= savedAt) return answers;
  return {
    ...answers,
    client: {
      ...answers.client,
      age: shared.age ?? answers.client.age,
      gender: shared.gender ?? answers.client.gender,
      smoker: shared.smoker ?? answers.client.smoker,
      married: shared.married ?? answers.client.married,
      children: shared.children ?? answers.client.children,
      job: shared.job ?? answers.client.job,
      dependants: shared.dependants ?? answers.client.dependants,
    },
  };
}

/**
 * **What was typed and not yet saved as a report, kept while the agent moves between screens of this tab** — in memory only,
 * never the browser's storage: a client's income and debts are personal data (PDP, UU 27/2022). *Since 14 Dec (R1)* a
 * reload starts from the server's draft (`lib/fna-draft.ts`), which each change is also saved to.
 */
const drafts = new Map<string, { answers: FnaAnswers; plan: FnaPlan }>();
export const readDraft = (leadId: string) => drafts.get(leadId) ?? null;
export function writeDraft(leadId: string, draft: { answers: FnaAnswers; plan: FnaPlan } | null): void {
  if (draft) drafts.set(leadId, draft);
  else drafts.delete(leadId);
}

/** `3,2` · `1.800` (Indonesian) — `3.2` · `1,800` (English): a jt figure to 0,1. */
export function jtNumber(jt: number, language: Language): string {
  const v = Math.round(jt * 10) / 10;
  return formatNumber(v, { maxDecimals: 1 }, language);
}

/** `3,1 M` from 1.000 jt; `x` jt below. */
export function jtOrM(jt: number, language: Language): { value: string; unit: 'jt' | 'M' } {
  return Math.abs(jt) >= 1000 ? { value: jtNumber(jt / 1000, language), unit: 'M' } : { value: jtNumber(jt, language), unit: 'jt' };
}

/**
 * **A typed jt box's text, read** (R8 *Update 27 Nov (inputs)*): the thousands mark is ignored, the decimal mark read —
 * a dot and a comma in Indonesian, a comma and a point in English; empty is `null` (the caller reads 0 where an empty
 * amount counts as 0).
 */
export function readJt(typed: string, language: Language): number | null {
  const t = typed.trim();
  if (t === '') return null;
  const cleaned = language === 'id' ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** The stored result over today's, section by section: an old one lacks what the sections gained since, never its numbers. */
export function oldAnalysis(report: FnaSaved): FnaAnalysis | null {
  const stored = report.stored?.result as Partial<FnaAnalysis> | null | undefined;
  if (!report.before || !stored || !report.analysis) return null;
  const now = report.analysis;
  return {
    ...now, priorityChanged: false, move: stored.move ?? null,
    ladder: { ...now.ladder, ...stored.ladder }, cashflow: { ...now.cashflow, ...stored.cashflow }, emergency: { ...now.emergency, ...stored.emergency },
    protection: { ...now.protection, ...stored.protection }, goals: { ...now.goals, ...stored.goals }, pension: { ...now.pension, ...stored.pension }, legacy: { ...now.legacy, ...stored.legacy },
  };
}
