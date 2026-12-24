import { messagesIn } from '@/i18n/catalogue';
import { SOURCE_LANGUAGE, type Language } from '@/i18n/language';
import { officeSubscriptionMessages } from '@/i18n/messages/office-subscription';
import { api, apiBlob } from './api-client';
import { dayInZone, OFFICE_TIME_ZONE } from './format';

/**
 * **Langganan & akses** at `/admin/billing` (P19.23-T5; ADR-0279; *Pricing Simple*, 17 Dec 2026): the price and the
 * calculator's numbers, the one pure function that prices the calculator, the recommended Diskon (the bulb),
 * *Langganan per KPM*, *Simpan ke KPM*, *Buat PDF* and *Kirim penawaran*'s WhatsApp link.
 *
 * **Every number is the server's** (invariant §7): the price, the annual discount, the per-day divisor and rounding, the
 * bulb's curve and *Balik modal*'s parts arrive with `GET /admin/billing/prices`, and `priceOffer` below is held to the
 * backend's own function by one shared fixture (`backend/src/modules/billing/price-offer.fixture.json`). What *Simpan ke
 * KPM* stores and *Buat PDF* prints is priced again on the server from the same inputs.
 */

/** `GET /admin/billing/prices` (`BillingPricesDto`): the price and every number the calculator works with. */
export interface BillingPrices {
  currency: 'IDR';
  /** *Rp 350.000 / leader / bulan*, for every KPM. */
  pricePerLeaderMinor: number;
  /** The recommended Diskon's curve: the Super Admin's hint, never prefilled, never on the PDF or WhatsApp. */
  recommendation: { fromLeaders: number; floorMinor: number; floorAtLeaders: number; roundingMinor: number };
  annualDiscountPct: number;
  trialDays: number;
  graceDays: number;
  endingSoonDays: number;
  daysPerMonth: number;
  perDayRoundingMinor: number;
  discountPercentMax: number;
  noteMax: number;
  kpmNameMax: number;
  countMax: number;
  breakEven: {
    policyApeMinor: number; commissionPct: number; overridingPct: number; bonusPct: number; incomePerPolicyMinor: number;
  };
}

export const readBillingPrices = () => api<BillingPrices>('/admin/billing/prices');

/** A plan as the API carries it: *Tahunan* or *6 bulan*. */
export type SubscriptionPlan = 'six_months' | 'annual';

/** The months a plan runs. */
export const planMonths = (plan: SubscriptionPlan): 6 | 12 => (plan === 'annual' ? 12 : 6);

/*
 * ── The arithmetic (ADR-0279 §2; Pricing Simple) ─────────────────────────────────────────────────
 */

/** *Diskon*: a percent with at most one decimal, or an amount in sen for the whole period. */
export type OfferDiscount = { type: 'percent'; percent: number } | { type: 'amount'; amountMinor: number };

export interface OfferInput {
  leaders: number;
  agents: number | null;
  plan: SubscriptionPlan;
  discount: OfferDiscount | null;
}

/** Every figure the result card draws, in integer IDR minor units — the server's `OfferPricing`, field for field. */
export interface OfferPricing {
  leaders: number;
  agents: number | null;
  plan: SubscriptionPlan;
  months: 6 | 12;
  priceMinor: number;
  grossMinor: number;
  discount: OfferDiscount | null;
  /** *Diskon dari AgencyBoost n%*, in tenths of a percent. */
  discountTenths: number;
  discountMinor: number;
  annualDiscountMinor: number;
  totalMinor: number;
  perMonthMinor: number;
  perLeaderPerMonthMinor: number;
  perLeaderPerDayMinor: number;
  perAgentPerDayMinor: number | null;
  breakEven: { incomePerPolicyMinor: number; policiesPerPeriodTenths: number; policiesPerMonthTenths: number };
}

/** The input that cannot be priced, so the field can say so. */
export type OfferField = 'leaders' | 'agents' | 'discount.percent' | 'discount.amountMinor';

export class OfferInputError extends Error {
  constructor(readonly field: OfferField) {
    super(`The offer cannot be priced: ${field} is out of bounds.`);
  }
}

const SEN = 100;
const halfUp = (a: number, b: number) => Math.floor((2 * a + b) / (2 * b));

function count(value: number, min: number, max: number, field: OfferField): number {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new OfferInputError(field);
  return value;
}

/** A percent as tenths, or `null` when it is not one: from 0 to the bound, at most one decimal (`12.2` is 122). */
export function percentTenths(percent: number, max = 100): number | null {
  if (!Number.isFinite(percent) || percent < 0 || percent > max) return null;
  const tenths = Math.round(percent * 10);
  return Math.abs(percent * 10 - tenths) < 1e-6 ? tenths : null;
}

/**
 * **The one pricing function in the browser** — the backend's `priceOffer`, line for line, with its numbers read from
 * `GET /admin/billing/prices`: Harga (leaders × price × months) − Diskon − Hemat tahunan 5% of what is left = Total.
 * Whole rupiah, in integers; an input out of bounds throws `OfferInputError`.
 */
export function priceOffer(prices: BillingPrices, input: OfferInput): OfferPricing {
  const leaders = count(input.leaders, 1, prices.countMax, 'leaders');
  const agents = input.agents === null || input.agents === 0 ? null : count(input.agents, 1, prices.countMax, 'agents');
  const months = planMonths(input.plan);
  const gross = leaders * (prices.pricePerLeaderMinor / SEN) * months;

  let discount: OfferDiscount | null = null;
  let off = 0;
  let tenths = 0;
  if (input.discount?.type === 'percent') {
    const t = percentTenths(input.discount.percent, prices.discountPercentMax);
    if (t === null) throw new OfferInputError('discount.percent');
    if (t > 0) {
      off = halfUp(gross * t, 1000);
      tenths = t;
      discount = { type: 'percent', percent: t / 10 };
    }
  } else if (input.discount?.type === 'amount') {
    const minor = input.discount.amountMinor;
    if (!Number.isSafeInteger(minor) || minor < 0 || minor % SEN !== 0 || minor / SEN > gross) {
      throw new OfferInputError('discount.amountMinor');
    }
    if (minor > 0) {
      off = minor / SEN;
      tenths = halfUp(off * 1000, gross);
      discount = { type: 'amount', amountMinor: minor };
    }
  }

  const afterDiscount = gross - off;
  const annual = input.plan === 'annual' ? halfUp(afterDiscount * prices.annualDiscountPct, 100) : 0;
  const total = afterDiscount - annual;
  const step = prices.perDayRoundingMinor / SEN;
  const per = (heads: number, days: number) => halfUp(total, months * days * heads * step) * prices.perDayRoundingMinor;
  const income = prices.breakEven.incomePerPolicyMinor / SEN;

  return {
    leaders,
    agents,
    plan: input.plan,
    months,
    priceMinor: prices.pricePerLeaderMinor,
    grossMinor: gross * SEN,
    discount,
    discountTenths: tenths,
    discountMinor: off * SEN,
    annualDiscountMinor: annual * SEN,
    totalMinor: total * SEN,
    perMonthMinor: halfUp(total, months) * SEN,
    perLeaderPerMonthMinor: per(leaders, 1),
    perLeaderPerDayMinor: per(leaders, prices.daysPerMonth),
    perAgentPerDayMinor: agents === null ? null : per(agents, prices.daysPerMonth),
    breakEven: {
      incomePerPolicyMinor: prices.breakEven.incomePerPolicyMinor,
      policiesPerPeriodTenths: halfUp(total * 10, income),
      policiesPerMonthTenths: halfUp(total * 10, income * months),
    },
  };
}

/**
 * **The recommended Diskon** (the bulb), in tenths of a percent: none up to `fromLeaders`; above, the price lowered
 * along `ln(leaders ÷ 10)` to the floor reached at `floorAtLeaders`, rounded to Rp 100 — 22 leaders → 12,2%. **The
 * Super Admin's alone**: never prefilled, never sent, never printed.
 */
export function recommendedTenths(prices: BillingPrices, leaders: number): number {
  const r = prices.recommendation;
  const price = prices.pricePerLeaderMinor;
  if (!Number.isFinite(leaders) || leaders <= r.fromLeaders) return 0;
  const raw = price - (price - r.floorMinor) * Math.log(leaders / r.fromLeaders) / Math.log(r.floorAtLeaders / r.fromLeaders);
  const rec = Math.max(r.floorMinor, Math.round(raw / r.roundingMinor) * r.roundingMinor);
  return Math.round((1 - rec / price) * 1000);
}

/**
 * *Balik modal*'s policies as the card writes them: **one decimal below ten, a whole number from ten** (*8,0*, *0,7*,
 * *11*), the decimal mark the figures' language's — *8.0* in English.
 */
export function policiesText(tenths: number, figures: Language): string {
  if (tenths >= 100) return String(Math.floor((tenths + 5) / 10));
  return `${Math.floor(tenths / 10)}${figures === 'en' ? '.' : ','}${tenths % 10}`;
}

/** Tenths of a percent as a percent the figures write: *12,2%*, *5%* (*12.2%* in English). */
export function tenthsText(tenths: number, figures: Language): string {
  const whole = Math.floor(tenths / 10);
  return tenths % 10 === 0 ? `${whole}%` : `${whole}${figures === 'en' ? '.' : ','}${tenths % 10}%`;
}

/**
 * *12,2%* beside a Diskon, or `null` — the label then says *Diskon* alone — for one too small to show as a percent
 * (Rp 40.000 on 22 leaders, a year, is 0,04%): never *0%* beside a Diskon that is there.
 */
export function discountPct(tenths: number, figures: Language): string | null {
  return tenths > 0 ? tenthsText(tenths, figures) : null;
}

/**
 * Rupiah typed into a money field, as whole rupiah: digits and the grouping marks either language writes, nothing else.
 * `null` for anything that is not an amount; `0` for empty.
 */
export function rupiahOf(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '') return 0;
  if (!/^[\d.,\s]+$/.test(trimmed)) return null;
  const digits = trimmed.replace(/[.,\s]/g, '');
  return digits === '' ? null : Number(digits);
}

/** A whole number typed into a count field, or `null` when it is not one (empty is `null` too). */
export function wholeOf(text: string): number | null {
  const trimmed = text.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : null;
}

/*
 * ── Dates (invariant §9) ─────────────────────────────────────────────────────────────────────────
 *
 * Calendar days are `YYYY-MM-DD` strings worked on as three numbers in UTC, so the browser's zone moves nothing; *today*
 * is the office's, `Asia/Jakarta` (ADR-0016), never the browser's.
 */

/** The office's today, `YYYY-MM-DD`. *Mulai* starts here (ADR-0279 §2). */
export const officeToday = (now: Date = new Date()) => dayInZone(OFFICE_TIME_ZONE, now);

const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (at: Date) =>
  `${String(at.getUTCFullYear()).padStart(4, '0')}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}`;
/** Midnight UTC of a calendar day. `setUTCFullYear`, because `Date.UTC` reads years 0–99 as 1900s. */
const utcOf = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  const at = new Date(0);
  at.setUTCFullYear(y, m - 1, d);
  return at;
};
/** The days in a month, `month` 1 to 12: day 0 of the next month is this one's last. */
const daysIn = (year: number, month: number) => {
  const at = new Date(0);
  at.setUTCFullYear(year, month, 0);
  return at.getUTCDate();
};

/** A calendar day `n` days on (or back). */
export function addDays(day: string, n: number): string {
  const at = utcOf(day);
  at.setUTCDate(at.getUTCDate() + n);
  return isoOf(at);
}

/** A calendar day `n` months on, **the day clamped to the shorter month**: 31 August and six months is 28 February. */
export function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const index = y * 12 + (m - 1) + n;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${String(year).padStart(4, '0')}-${pad(month)}-${pad(Math.min(d, daysIn(year, month)))}`;
}

/** The *Edit subscription* dialog's period names (ADR-0211 §1). */
export type BillingPeriod = 'sixMonth' | 'annual';

/**
 * The plan's end: the start + the period − 1 day, the last day it serves. 20 November and a year ends on 19 November;
 * 8 October and six months on 7 April.
 */
export const planEnd = (start: string, period: BillingPeriod) =>
  addDays(addMonths(start, period === 'annual' ? 12 : 6), -1);

/** A subscription's plan as the dialog's period. */
export const planPeriodOf = (plan: SubscriptionPlan): BillingPeriod => (plan === 'annual' ? 'annual' : 'sixMonth');

/** A plan's end from its start, by the plan's own code. */
export const endOfPlan = (start: string, plan: SubscriptionPlan) => planEnd(start, planPeriodOf(plan));

/** A real calendar day, `YYYY-MM-DD` — 2026-02-30 is not one. */
export const isCalendarDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && isoOf(utcOf(day)) === day;

/*
 * ── Langganan per KPM (ADR-0279 §6) ──────────────────────────────────────────────────────────────
 */

/** The one pill a row carries, or why it is on *Perlu tindakan*. */
export type BillingAttention = 'suspended' | 'ended' | 'over' | 'trial' | 'ending_soon';

/** One row of `GET /admin/billing/kpms` (`BillingKpmRowDto`). */
export interface BillingKpmRow {
  kpmId: string;
  code: string;
  branch: string;
  company: { id: string; name: string };
  kpmStatus: 'active' | 'suspended';
  owner: { fullName: string; phone: string | null } | null;
  leadersUsed: number;
  /** The leaders paid for: the limit. */
  maxLeaders: number | null;
  /** *Harga / leader* after the Diskon, before the annual discount. */
  rateMinor: number | null;
  plan: SubscriptionPlan | null;
  trial: boolean;
  startDate: string | null;
  endDate: string | null;
  perMonthMinor: number | null;
  periodTotalMinor: number | null;
  graceEndsOn: string | null;
  attention: BillingAttention | null;
  needsAction: boolean;
  /** *Diskon n%* on the row, in tenths; for an older, lower price the Diskon that keeps it. `null` for none. */
  discountTenths: number | null;
  agents: number | null;
  /** The Diskon as confirmed, for *Atur*. */
  discount: OfferDiscount | null;
  note: string | null;
}

export interface BillingSummary {
  monthlyRevenueMinor: number;
  payingKpms: number;
  leadersBilled: number;
  endingSoon: number;
  needsAction: number;
  kpms: number;
}

export interface BillingKpmList {
  summary: BillingSummary;
  /** Those that need an action first. */
  rows: BillingKpmRow[];
}

export type BillingKpmFilter = 'all' | 'needs_action';

/** `GET /admin/billing/kpms?filter=`: the Super Admin's alone (`billing:read_prices`). */
export const listBillingKpms = (filter: BillingKpmFilter = 'all') =>
  api<BillingKpmList>(`/admin/billing/kpms${filter === 'all' ? '' : `?filter=${filter}`}`);

/** The calculator's inputs as the two writes take them — no figure: the server prices them. */
export interface OfferBody extends OfferInput {
  startDate: string;
  endDate: string;
  note: string | null;
}

/** *Simpan ke KPM*: `PUT /admin/billing/kpms/:kpmId/subscription` (`kpm:update_subscription`). */
export const confirmPackage = (kpmId: string, body: OfferBody) =>
  api<BillingKpmRow>(`/admin/billing/kpms/${encodeURIComponent(kpmId)}/subscription`, { method: 'PUT', body });

/** *Buat PDF*: `POST /admin/billing/offer` (`billing:send_quote`) — the PDF itself, for an existing KPM or a new name. */
export const offerPdf = (body: OfferBody & { kpmId?: string; kpmName?: string }) =>
  apiBlob('/admin/billing/offer', { method: 'POST', body });

/**
 * ***Kirim penawaran*** (OD-359): a `wa.me` link — to the Owner's number when there is one, or to nobody, so WhatsApp
 * asks whom to send it to — carrying the offer's words. The number's digits only, a leading `0` read as Indonesia's.
 */
export function whatsappLink(phone: string | null, text: string): string {
  const digits = (phone ?? '').replace(/\D/g, '').replace(/^0/, '62');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

// ---- The subscription's cost (ADR-0157 §6; the metric registry §B.16b) — the *Edit subscription* dialog's.

/** An input a cost line needs: the price per leader, the maximum leaders, or the start and end dates. */
export type CostInput = 'price' | 'limit' | 'dates';

/** The *Edit subscription* dialog's three figures, as typed. Nothing is charged from any of them (ADR-0112). */
export interface SubscriptionCosts {
  /** Price per leader × maximum leaders, **whatever is used**. `null` without both. */
  monthlyMinor: number | null;
  /** Whole months from the start date to the day after the end date, a part month counted whole. `null` without both dates. */
  months: number | null;
  /** Monthly × months. `null` without every input. */
  totalMinor: number | null;
  /** What each figure lacks, so the line can say so; empty for a figure that is computed. */
  missing: { monthly: CostInput[]; months: CostInput[]; total: CostInput[] };
}

/**
 * **The months a subscription runs** (ADR-0157 §6): from the start date to the day after the end date, a part month
 * counted whole. `null` without both dates, or with the end before the start.
 */
export function subscriptionMonths(startDate: string | null, endDate: string | null): number | null {
  if (!startDate || !endDate || !isCalendarDay(startDate) || !isCalendarDay(endDate) || endDate < startDate) return null;
  const after = addDays(endDate, 1);
  const [sy, sm] = startDate.split('-').map(Number);
  const [ay, am] = after.split('-').map(Number);
  let months = (ay * 12 + am) - (sy * 12 + sm);
  while (months > 0 && addMonths(startDate, months) > after) months -= 1;
  if (addMonths(startDate, months) < after) months += 1;
  return months;
}

/** **What the subscription costs, as typed** (ADR-0157 §6): the month for the whole quota, the duration, the cost. */
export function subscriptionCosts(input: {
  pricePerLeaderMinor: number | null;
  maxLeaders: number | null;
  startDate: string | null;
  endDate: string | null;
}): SubscriptionCosts {
  const price = input.pricePerLeaderMinor;
  const max = input.maxLeaders !== null && Number.isInteger(input.maxLeaders) && input.maxLeaders >= 1
    ? input.maxLeaders : null;
  const months = subscriptionMonths(input.startDate, input.endDate);

  const monthlyLacks: CostInput[] = [...(price === null ? ['price' as const] : []), ...(max === null ? ['limit' as const] : [])];
  const monthsLack: CostInput[] = months === null ? ['dates'] : [];
  const monthlyMinor = monthlyLacks.length === 0 ? (price as number) * (max as number) : null;
  return {
    monthlyMinor,
    months,
    totalMinor: monthlyMinor !== null && months !== null ? monthlyMinor * months : null,
    missing: { monthly: monthlyLacks, months: monthsLack, total: [...monthlyLacks, ...monthsLack] },
  };
}

/** *— no price per leader*, *— no maximum leaders and no start and end dates*: a line that cannot be worked out. */
export function costMissingWords(missing: readonly CostInput[], language: Language = SOURCE_LANGUAGE): string {
  const words = messagesIn(officeSubscriptionMessages, language).costMissing;
  return words.joined({ parts: missing.map((m) => words[m]) });
}
