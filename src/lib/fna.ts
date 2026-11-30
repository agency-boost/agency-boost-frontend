import { api, apiBlob } from './api-client';
import { formatNumber } from './format';
import type { Language } from '@/i18n/language';
import type { Lead } from './leads';

/**
 * **The Financial Needs Analysis' client** (P19.39; ADR-0298; `functional/financial-needs-analysis.md`, *Data contract*).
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
export const FNA_CLIENT_HREF = '/fna/analisa';
export const FNA_CALCULATOR_HREF = '/fna/kalkulator';
export const fnaLeadHref = (leadId: string, step: 'pertanyaan' | 'hasil' = 'pertanyaan') =>
  `${FNA_CLIENT_HREF}/${encodeURIComponent(leadId)}${step === 'hasil' ? '?step=hasil' : ''}`;

export const GOAL_TYPES = ['education', 'house', 'vehicle', 'wedding', 'worship', 'holiday', 'business', 'other'] as const;
export type GoalType = (typeof GOAL_TYPES)[number];
export const ASSET_TYPES = ['savings', 'deposit', 'mutual_fund', 'bonds', 'stocks', 'crypto', 'gold', 'property', 'other'] as const;
export type AssetType = (typeof ASSET_TYPES)[number];
export const TANGGA = ['emergency', 'protection', 'goals', 'pension', 'legacy'] as const;
export type Tangga = (typeof TANGGA)[number];
export type LayerKey = 'health' | 'income' | 'life';

export interface FnaClient { age: number; gender: 'male' | 'female'; smoker: boolean; married: boolean; children: number; selfEmployed: boolean }
export interface FnaGoal { type: GoalType; label: string | null; targetMinor: number; years: number; savedMinor: number }
export interface FnaAsset { type: AssetType; amountMinor: number | null }

export interface FnaAnswers {
  client: FnaClient;
  cashflow: { incomeMinor: number; livingMinor: number; installmentMinor: number };
  emergency: { savedMinor: number };
  protection: { health: boolean; income: boolean; life: boolean };
  goals: FnaGoal[];
  assets: FnaAsset[];
  pension: { retireAge: number; fundMinor: number };
  legacy: { prepared: boolean };
}

export interface FnaAllocationInput {
  incomeMinor: number | null; livingMinor: number | null; installmentMinor: number | null;
  emergencyFillMonths: number | null; healthPremiumMinor: number | null; incomeCoverMinor: number | null;
  lifeCoverMinor: number | null; goals: { type: GoalType; label: string | null; needMinor: number; years: number }[] | null;
  retireAge: number | null; pensionTargetMinor: number | null; pensionFundMinor: number | null; returnPct: number | null;
  amountsMinor: number[] | null;
}

export interface FnaPlan {
  strategy: { target: 2 | 3 | 4; livingMinor: number | null; retireAge: number | null };
  allocation: FnaAllocationInput;
}

export const EMPTY_ALLOCATION: FnaAllocationInput = {
  incomeMinor: null, livingMinor: null, installmentMinor: null, emergencyFillMonths: null, healthPremiumMinor: null,
  incomeCoverMinor: null, lifeCoverMinor: null, goals: null, retireAge: null, pensionTargetMinor: null, pensionFundMinor: null,
  returnPct: null, amountsMinor: null,
};
export const DEFAULT_PLAN: FnaPlan = { strategy: { target: 2, livingMinor: null, retireAge: null }, allocation: EMPTY_ALLOCATION };

/** The patokan in force (`FnaPatokan`), as the server sends them. */
export interface FnaPatokan {
  livingMaxPct: number; installmentMaxPct: number; premiumBudgetPct: number; savingMinPct: number; savingMaxPct: number;
  emergencyFillMonths: number; emergencyMonthsSingle: number; emergencyMonthsFamily: number;
  emergencyMonthsSelfEmployed: number; emergencyMonthsSelfEmployedMax: number; pensionIncomePct: number;
  pensionYears: number; investReturnPct: number; inflationPct: number; lifeCoverYears: number; ciCoverYears: number;
  ciCoverYearsMax: number;
}
export type PatokanKey = keyof FnaPatokan;

export type Tone = 'ok' | 'warn' | 'bad' | 'none';

export interface FnaLayer {
  key: LayerKey; has: boolean; coverJt: number | null; coverMaxJt: number | null; premiumJt: number | null;
  rate: { productId: string; productName: string; plan: string | null; payTermYears: number | null } | null;
}
export interface FnaGoalView { type: GoalType; label: string | null; targetJt: number; years: number; savedJt: number; monthlyJt: number }
export interface FnaStrategyTarget {
  target: 2 | 3 | 4; livingJt: number; retireAge: number; rows: { key: 'living' | 'installment' | Tangga; jt: number }[];
  requiredJt: number; addJt: number; saveTo: number | null;
}
export interface FnaAllocation {
  incomeJt: number; livingJt: number; installmentJt: number; livingPct: number; installmentPct: number;
  livingOver: boolean; installmentOver: boolean; spareJt: number; fillMonths: number; emergencyGapJt: number;
  layers: { key: LayerKey; coverJt: number | null; premiumJt: number | null; paidJt: number; status: 'full' | 'part' | 'none' }[];
  protectionFromBudget: boolean;
  goals: { type: GoalType; label: string | null; needJt: number; years: number; monthlyJt: number }[];
  pension: { retireAge: number; yearsLeft: number; targetJt: number; autoTargetJt: number; fundJt: number; returnPct: number; monthlyJt: number };
  rows: { tangga: Tangga; needJt: number; amountJt: number; full: boolean }[];
  automatic: boolean; dividedJt: number; leftJt: number; uncoveredJt: number; fullUpTo: number;
  incomeFor: { tangga: number; incomeJt: number; addJt: number }[];
}

export interface FnaAnalysis {
  lifeStage: string;
  ladder: { done: boolean[]; reached: number; focus: number | null };
  cashflow: {
    incomeJt: number; livingJt: number; installmentJt: number; spareJt: number; livingPct: number; installmentPct: number;
    sparePct: number; spareTone: 'ok' | 'warn' | 'bad'; safe: boolean; installmentOver: boolean; livingOver: boolean;
  };
  emergency: {
    savedJt: number; monthlyCostJt: number; months: number; targetMonths: number; targetMonthsMax: number | null;
    targetJt: number; gapJt: number; progressPct: number; done: boolean; tone: Tone; fillMonths: number; monthlyJt: number;
    options: { months: number; monthlyJt: number }[]; depositJt: number; depositCovers: boolean;
  };
  protection: {
    yearlyIncomeJt: number; budgetJt: number; has: number; done: boolean; tone: Tone; layers: FnaLayer[];
    missing: { key: LayerKey; coverJt: number | null; premiumJt: number | null }[]; totalJt: number | null; overJt: number;
    fits: { key: LayerKey; coverJt: number | null; premiumJt: number; partial: boolean }[]; later: LayerKey[];
  };
  goals: {
    goals: FnaGoalView[]; monthlyJt: number; ableJt: number; gapJt: number; progressPct: number; done: boolean; tone: Tone;
    options: { kind: 'first' | 'later' | 'smaller'; goal: number; monthlyJt: number; years: number; targetJt: number }[];
  };
  pension: {
    retireAge: number; yearsLeft: number; months: number; incomeJt: number; needMonthlyJt: number; yearlyJt: number;
    fundNeededJt: number; fundJt: number; gapJt: number; flatMonthlyJt: number; monthlyJt: number; progressPct: number;
    done: boolean; tone: Tone; later: { retireAge: number; monthlyJt: number; leanerMonthlyJt: number; leanerPct: number } | null;
  };
  legacy: { prepared: boolean; tone: Tone };
  assets: { items: { type: AssetType; amountJt: number | null }[]; totalJt: number };
  good: ('installment' | 'saving' | 'health' | 'income' | 'life' | 'emergency' | 'goals' | 'pension' | 'legacy' | 'assets')[];
  flow: { incomeJt: number; rows: { key: 'living' | 'installment' | Tangga; nowJt: number; idealJt: number }[]; needsJt: number[]; idealLivingJt: number; savingJt: number };
  strategy: FnaStrategyTarget & { all: FnaStrategyTarget[] };
  steps: { tangga: 1 | 2 | 3 | 4; kind: 'emergency' | 'protection' | 'goals' | 'pension'; fitsJt: number }[];
  allocation: FnaAllocation;
}

export interface FnaCalculation { patokan: FnaPatokan; analysis: FnaAnalysis | null; allocation: FnaAllocation }
export interface FnaSaved extends FnaCalculation { leadId: string; version: number; savedAt: string; answers: FnaAnswers; plan: FnaPlan }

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
  'livingMaxPct', 'installmentMaxPct', 'savingMinPct', 'savingMaxPct', 'premiumBudgetPct', 'emergencyFillMonths',
  'emergencyMonthsSingle', 'emergencyMonthsFamily', 'emergencyMonthsSelfEmployed', 'emergencyMonthsSelfEmployedMax',
  'ciCoverYears', 'ciCoverYearsMax', 'lifeCoverYears', 'pensionIncomePct', 'pensionYears', 'investReturnPct', 'inflationPct',
];

/**
 * **② starts from what is known** (R8: *"Tentang klien … a prefilled summary (from the lead)"*): the client of the
 * lead's last proposal — its age and gender (ADR-0254: the lead holds none) — and nothing else. Every amount starts at
 * 0, *Pensiun di usia* at 55 (the stop motion's) or the age after the client's.
 */
export function startingAnswers(lead: Pick<Lead, 'proposals'> | null): FnaAnswers {
  const known = lead?.proposals?.client ?? null;
  const age = known?.age ?? 40;
  return {
    client: { age, gender: known?.gender ?? 'female', smoker: false, married: true, children: 0, selfEmployed: false },
    cashflow: { incomeMinor: 0, livingMinor: 0, installmentMinor: 0 },
    emergency: { savedMinor: 0 },
    protection: { health: false, income: false, life: false },
    goals: [],
    assets: [],
    pension: { retireAge: Math.min(75, Math.max(55, age + 1)), fundMinor: 0 },
    legacy: { prepared: false },
  };
}

/**
 * **What was typed, kept while the agent moves between screens of this tab** — in memory only, never the browser's
 * storage: a client's income and debts are personal data (PDP, UU 27/2022). A reload starts from the saved analysis.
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
