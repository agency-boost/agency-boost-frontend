import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  addDays, addMonths, costMissingWords, endOfPlan, isCalendarDay, OfferInputError, officeToday, percentTenths, planEnd,
  planMonths, planPeriodOf, policiesText, priceOffer, recommendedTenths, rupiahOf, subscriptionCosts, subscriptionMonths,
  tenthsText, wholeOf, whatsappLink,
  type BillingPrices, type OfferInput,
} from './billing';

/**
 * **Langganan & akses in the browser** (Pricing Simple; ADR-0279 §2): the calculator's arithmetic, held to the
 * backend's own function by one fixture; the recommended Diskon; the dates; *Kirim penawaran*'s link; and the *Edit
 * subscription* dialog's costs, which this module still serves.
 *
 * The prices below are what `GET /admin/billing/prices` serves — the backend's `billing.spec.ts` pins the constants.
 */
const rp = (major: number) => major * 100;
const PRICES: BillingPrices = {
  currency: 'IDR',
  pricePerLeaderMinor: rp(350_000),
  recommendation: { fromLeaders: 10, floorMinor: rp(150_000), floorAtLeaders: 400, roundingMinor: rp(100) },
  annualDiscountPct: 5,
  trialDays: 30,
  graceDays: 7,
  endingSoonDays: 30,
  daysPerMonth: 30,
  perDayRoundingMinor: rp(100),
  discountPercentMax: 100,
  noteMax: 500,
  kpmNameMax: 120,
  countMax: 10_000,
  breakEven: { policyApeMinor: rp(20_000_000), commissionPct: 20, overridingPct: 10, bonusPct: 10, incomePerPolicyMinor: rp(8_000_000) },
};

/**
 * **One fixture, two copies of the function** (ADR-0279 §2; invariant §7): the server prices what *Simpan ke KPM*
 * stores and *Buat PDF* prints (`backend/src/modules/billing/price-offer.ts`), and this module's `priceOffer` prices the
 * calculator as it is typed. Both read `price-offer.fixture.json` from the backend's tree.
 */
describe('Pricing Simple: the calculator prices the server’s fixture', () => {
  interface FixtureCase { case: string; input: OfferInput; expected: Record<string, unknown> }
  interface FixtureRefusal { case: string; input: OfferInput; field: string }
  const fixture = JSON.parse(readFileSync(
    join(__dirname, '..', '..', '..', 'backend', 'src', 'modules', 'billing', 'price-offer.fixture.json'), 'utf8',
  )) as { cases: FixtureCase[]; refusals: FixtureRefusal[] };

  it('reads the fixture at all', () => {
    expect(fixture.cases.length).toBeGreaterThan(8);
    expect(fixture.refusals.length).toBeGreaterThan(5);
  });

  it.each(fixture.cases.map((c) => [c.case, c] as const))('%s', (_name, c) => {
    const { leaders, agents, plan, ...figures } = priceOffer(PRICES, c.input);
    expect(figures).toEqual(c.expected);
    expect([leaders, agents, plan]).toEqual([c.input.leaders, c.input.agents, c.input.plan]);
  });

  it.each(fixture.refusals.map((r) => [r.case, r] as const))('refuses %s, naming the field', (_name, r) => {
    let field: string | null = null;
    try {
      priceOffer(PRICES, r.input);
    } catch (err) {
      expect(err).toBeInstanceOf(OfferInputError);
      field = (err as OfferInputError).field;
    }
    expect(field).toBe(r.field);
  });
});

describe('Pricing Simple: the calculator’s parts', () => {
  const example: OfferInput = { leaders: 22, agents: 60, plan: 'annual', discount: { type: 'percent', percent: 12.2 } };

  it('the worked example: Harga 92.400.000 − Diskon 11.272.800 − Hemat 4.056.360 = 77.070.840', () => {
    const p = priceOffer(PRICES, example);
    expect([p.grossMinor, p.discountMinor, p.annualDiscountMinor, p.totalMinor])
      .toEqual([rp(92_400_000), rp(11_272_800), rp(4_056_360), rp(77_070_840)]);
    expect(p.grossMinor - p.discountMinor - p.annualDiscountMinor).toBe(p.totalMinor);
    expect([p.perLeaderPerMonthMinor, p.perLeaderPerDayMinor, p.perAgentPerDayMinor]).toEqual([rp(291_900), rp(9_700), rp(3_600)]);
  });

  it('a Diskon in rupiah reads as its percent, and a Diskon of 0 is none', () => {
    const p = priceOffer(PRICES, { ...example, discount: { type: 'amount', amountMinor: rp(9_240_000) } });
    expect([p.discountTenths, p.discount]).toEqual([100, { type: 'amount', amountMinor: rp(9_240_000) }]);
    const none = priceOffer(PRICES, { ...example, discount: { type: 'percent', percent: 0 } });
    expect([none.discount, none.discountMinor]).toEqual([null, 0]);
  });

  it('a percent: 0 to 100, at most one decimal', () => {
    expect([percentTenths(12.2), percentTenths(0), percentTenths(100), percentTenths(12.25), percentTenths(-1), percentTenths(101)])
      .toEqual([122, 0, 1000, null, null, null]);
  });

  it('the bulb: none up to 10 leaders, 22 leaders → 12,2%, the floor from 400, never less as the count grows', () => {
    expect([1, 10, 15, 20, 22, 400, 1000].map((n) => recommendedTenths(PRICES, n))).toEqual([0, 0, 63, 107, 122, 571, 571]);
    const curve = Array.from({ length: 1000 }, (_, i) => recommendedTenths(PRICES, i + 1));
    expect(curve.every((t, i) => i === 0 || t >= curve[i - 1])).toBe(true);
  });

  it('Balik modal: one decimal below ten policies, a whole number from ten, in the figures’ marks', () => {
    expect([policiesText(80, 'id'), policiesText(7, 'id'), policiesText(110, 'id'), policiesText(80, 'en')])
      .toEqual(['8,0', '0,7', '11', '8.0']);
    expect([tenthsText(122, 'id'), tenthsText(50, 'id'), tenthsText(122, 'en')]).toEqual(['12,2%', '5%', '12.2%']);
  });

  it('reads what is typed: rupiah with either language’s marks, a whole count', () => {
    expect([rupiahOf('375.000'), rupiahOf('375,000'), rupiahOf(''), rupiahOf('3,5x')]).toEqual([375_000, 375_000, 0, null]);
    expect([wholeOf('22'), wholeOf(''), wholeOf('2.5'), wholeOf(' 7 ')]).toEqual([22, null, null, 7]);
  });

  it('the dates: start today in Jakarta, the end the period’s last day, both real days', () => {
    // 23:30 on 19 November in UTC is 06:30 on the 20th in Jakarta.
    expect(officeToday(new Date('2026-11-19T23:30:00Z'))).toBe('2026-11-20');
    expect(endOfPlan('2026-11-20', 'annual')).toBe('2027-11-19');
    expect(endOfPlan('2026-11-20', 'six_months')).toBe('2027-05-19');
    expect(planEnd('2026-08-31', planPeriodOf('six_months'))).toBe('2027-02-27');
    expect([planMonths('annual'), planMonths('six_months')]).toEqual([12, 6]);
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect([isCalendarDay('2026-02-28'), isCalendarDay('2026-02-30'), isCalendarDay('20-11-2026')]).toEqual([true, false, false]);
  });

  it('Kirim penawaran opens WhatsApp to the Owner, or to nobody, with the words', () => {
    expect(whatsappLink('+62 811-2000-300', 'Halo Budi')).toBe('https://wa.me/628112000300?text=Halo%20Budi');
    expect(whatsappLink('0811 2000 300', 'x')).toBe('https://wa.me/628112000300?text=x');
    expect(whatsappLink(null, 'Halo,\nbaris dua')).toBe('https://wa.me/?text=Halo%2C%0Abaris%20dua');
  });
});

/*
 * P18.5-T3 AC-1, AC-3 (ADR-0157 §6): the *Edit subscription* dialog's three cost lines — the month for the whole
 * quota, the duration and the cost over it — and why a line reads *—*.
 */
describe('the subscription’s cost (P18.5-T3)', () => {
  const costs = (over: Partial<Parameters<typeof subscriptionCosts>[0]> = {}) => subscriptionCosts({
    pricePerLeaderMinor: rp(350_000), maxLeaders: 10, startDate: '2026-01-06', endDate: '2027-01-05', ...over,
  });

  it('AC-1 a whole year: Rp 3.500.000 a month for ten leaders, 12 months, Rp 42.000.000 over them', () => {
    expect(costs()).toEqual({
      monthlyMinor: rp(3_500_000), months: 12, totalMinor: rp(42_000_000),
      missing: { monthly: [], months: [], total: [] },
    });
  });

  it('AC-1 a part month counts whole', () => {
    expect(subscriptionMonths('2026-01-15', '2026-03-20')).toBe(3);
    expect(subscriptionMonths('2026-01-15', '2026-03-14')).toBe(2);
    expect(subscriptionMonths('2026-01-31', '2026-02-27')).toBe(1);
  });

  it('AC-1 no limit, no price or no dates: the line says what is missing', () => {
    expect(costs({ maxLeaders: null }).missing.monthly).toEqual(['limit']);
    expect(costs({ pricePerLeaderMinor: null }).missing.total).toEqual(['price']);
    expect(costs({ startDate: null, endDate: null }).missing.months).toEqual(['dates']);
    expect(costs({ endDate: '2026-02-30' }).months).toBeNull();
  });

  it('AC-2 names what a line lacks', () => {
    expect(costMissingWords(['price'])).toBe('— no price per leader');
    expect(costMissingWords(['price', 'limit', 'dates']))
      .toBe('— no price per leader and no maximum leaders and no start and end dates');
  });
});
