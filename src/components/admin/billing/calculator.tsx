'use client';

import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { DateField } from '@/components/ui/date-field';
import { Button, buttonClass, ErrorBanner, TextInput } from '@/components/ui/field';
import { NavIcon } from '@/components/ui/nav-icon';
import { Toast, useToast } from '@/components/ui/toast';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { billingMessages } from '@/i18n/messages/billing';
import type { Language } from '@/i18n/language';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import {
  addDays, confirmPackage, endOfPlan, offerPdf, OfferInputError, officeToday, policiesText, priceOffer,
  discountPct, planMonths, recommendedTenths, tenthsText, wholeOf, whatsappLink,
  type BillingKpmRow, type BillingPrices, type OfferBody, type OfferDiscount, type OfferField, type OfferPricing,
  type SubscriptionPlan,
} from '@/lib/billing';
import { cn } from '@/lib/cn';
import { formatCalendarDay, formatNumber, formatPercent, formatRupiah, MINOR_UNITS_PER_MAJOR, moneyPrefix } from '@/lib/format';
import { groupDigits } from '@/lib/goals';
import { saveFile } from '@/lib/save-file';

/**
 * **The calculator** (P19.23-T5 AC-2; ADR-0279 §2; *Pricing Simple*, the client's spec and mockups of 17 Dec 2026) —
 * on the *Kalkulator* tab and inside a KPM's dialog (*Atur*, *Perpanjang*, *Tambah leader*, *Aktifkan*), one component.
 *
 * - **One price** for every KPM, Rp 350.000 / leader / bulan, shown big and never struck through; **one Diskon** (% or
 *   Rp, 0 by default); *Tahunan* takes 5% off what is left.
 * - **Fields, in the client's order**: *KPM* (the tab's alone), *Jumlah leader*, *+ Tambah jumlah agent* (*tidak
 *   ditagih*), *Periode* with its dates under it (*Ubah*), *Diskon* with the **bulb** — the recommended Diskon, the Super
 *   Admin's alone, never prefilled, never sent or printed — and *Catatan*, *Alasan diskon* once there is a Diskon.
 * - **The result** is `priceOffer`'s — the server's function, pinned to it by a shared fixture.
 * - **The buttons**: *Simpan ke KPM* writes the subscription; *Kirim penawaran* opens WhatsApp (OD-359); *Buat PDF*
 *   downloads the server's PDF.
 * - **Layout**: on a phone the price card and *Balik modal* first, then the form, then the buttons; from 768px the two
 *   side by side, the price on the left.
 */
export function Calculator({
  prices,
  kpms = [],
  kpm = null,
  variant,
  onConfirmed,
}: {
  prices: BillingPrices;
  /** The KPMs the tab's *KPM* field offers. */
  kpms?: readonly BillingKpmRow[];
  /** The KPM the dialog was opened for: no *KPM* field, and its own subscription to start from. */
  kpm?: BillingKpmRow | null;
  variant: 'page' | 'dialog';
  onConfirmed?: (row: BillingKpmRow) => void;
}) {
  const T = useMessages(billingMessages);
  const C = T.calc;
  const fig = useFigureLanguage();
  const { toast, show } = useToast();
  const money = (minor: number) => formatRupiah(minor, fig);
  const today = useMemo(() => officeToday(), []);
  const first = useMemo(() => startingPoint(kpm, prices.pricePerLeaderMinor, today, fig), []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- The inputs, as typed.
  const [picked, setPicked] = useState<BillingKpmRow | null>(kpm);
  const [kpmText, setKpmText] = useState(kpm?.branch ?? '');
  const [leadersText, setLeadersText] = useState(String(first.leaders));
  const [agentsOpen, setAgentsOpen] = useState(!!kpm?.agents);
  const [agentsText, setAgentsText] = useState(kpm?.agents ? String(kpm.agents) : '');
  const [plan, setPlan] = useState<SubscriptionPlan>(first.plan);
  const [start, setStart] = useState(first.start);
  const [end, setEnd] = useState(first.end);
  const [datesOpen, setDatesOpen] = useState(false);
  const [discountType, setDiscountType] = useState<OfferDiscount['type']>(first.discountType);
  /** Percent as typed (*12,2*); rupiah as digits, grouped as it is drawn. */
  const [discountText, setDiscountText] = useState(first.discountText);
  const [bulb, setBulb] = useState(false);
  const [note, setNote] = useState(kpm?.note ?? '');
  const [kpmError, setKpmError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'confirm' | 'pdf' | null>(null);
  const [failure, setFailure] = useState<{ error: ApiError; words: string } | null>(null);

  // ---- The inputs, read.
  const leaders = wholeOf(leadersText);
  const agents = agentsText.trim() === '' ? null : wholeOf(agentsText);
  const discountValue = discountType === 'percent' ? percentOf(discountText) : (discountText === '' ? 0 : wholeOf(discountText));
  const datesWrong = !!start && !!end && end < start;

  const { pricing, field } = useMemo((): { pricing: OfferPricing | null; field: OfferField | null } => {
    if (leaders === null) return { pricing: null, field: 'leaders' };
    if (agentsText.trim() !== '' && agents === null) return { pricing: null, field: 'agents' };
    if (discountValue === null) return { pricing: null, field: discountType === 'percent' ? 'discount.percent' : 'discount.amountMinor' };
    try {
      return {
        pricing: priceOffer(prices, {
          leaders,
          agents,
          plan,
          discount: discountType === 'percent'
            ? { type: 'percent', percent: discountValue }
            : { type: 'amount', amountMinor: discountValue * MINOR_UNITS_PER_MAJOR },
        }),
        field: null,
      };
    } catch (err) {
      if (err instanceof OfferInputError) return { pricing: null, field: err.field };
      throw err;
    }
  }, [prices, leaders, agents, agentsText, plan, discountType, discountValue]);

  const max = formatNumber(prices.countMax, {}, fig);
  const errorOf = (f: OfferField): string | null => (field !== f ? null : {
    leaders: C.errors.leaders({ max }),
    agents: C.errors.agents({ max }),
    'discount.percent': C.errors.percent({ max: formatNumber(prices.discountPercentMax, {}, fig) }),
    'discount.amountMinor': C.errors.amount,
  }[f]);
  const hasDiscount = !!pricing && pricing.discountMinor > 0;
  const recommended = recommendedTenths(prices, leaders ?? 0);

  // ---- Changes that move other fields.
  const choosePlan = (next: SubscriptionPlan) => {
    setPlan(next);
    if (start) setEnd(endOfPlan(start, next));
  };
  const chooseStart = (next: string) => {
    setStart(next);
    if (next) setEnd(endOfPlan(next, plan));
  };
  /** % ⇄ Rp: the other starts from what the Diskon reads now, so the total does not move. */
  const chooseDiscountType = (next: OfferDiscount['type']) => {
    if (next === discountType) return;
    if (next === 'amount') setDiscountText(pricing && pricing.discountMinor ? String(pricing.discountMinor / MINOR_UNITS_PER_MAJOR) : '0');
    else setDiscountText(pricing && pricing.discountTenths ? percentInput(pricing.discountTenths, fig) : '0');
    setDiscountType(next);
  };
  const stepDiscount = (direction: 1 | -1) => {
    if (discountType === 'percent') {
      const tenths = Math.round((percentOf(discountText) ?? 0) * 10) + direction * 10;
      setDiscountText(percentInput(Math.min(Math.max(tenths, 0), prices.discountPercentMax * 10), fig));
    } else {
      setDiscountText(String(Math.max((wholeOf(discountText) ?? 0) + direction * 100_000, 0)));
    }
  };
  const useRecommendation = () => {
    setDiscountType('percent');
    setDiscountText(percentInput(recommended, fig));
    setBulb(false);
  };
  const pick = (row: BillingKpmRow) => {
    setPicked(row);
    setKpmText(row.branch);
    setLeadersText(String(Math.max(row.leadersUsed, row.maxLeaders ?? 0, 1)));
    setKpmError(null);
  };

  // ---- The three actions.
  const body = (): OfferBody | null => {
    if (!pricing || datesWrong || !start || !end) return null;
    return {
      leaders: pricing.leaders,
      agents: pricing.agents,
      plan,
      discount: pricing.discount,
      startDate: start,
      endDate: end,
      note: note.trim() || null,
    };
  };
  const target = kpm ?? picked;

  const confirm = async () => {
    const payload = body();
    if (!target) {
      setKpmError(C.errors.pickKpm);
      return;
    }
    if (!payload) return;
    setBusy('confirm');
    setFailure(null);
    try {
      const row = await confirmPackage(target.kpmId, payload);
      show(T.actions.saved({ branch: row.branch }));
      onConfirmed?.(row);
    } catch (err) {
      setFailure({ error: toDisplayError(err), words: T.actions.saveFailed });
    } finally {
      setBusy(null);
    }
  };

  const pdf = async () => {
    const payload = body();
    const name = kpmText.trim();
    if (!target && !name) {
      setKpmError(C.errors.nameKpm);
      return;
    }
    if (!payload) return;
    setBusy('pdf');
    setFailure(null);
    try {
      const blob = await offerPdf({ ...payload, ...(target ? { kpmId: target.kpmId } : { kpmName: name }) });
      saveFile(blob, `Penawaran-${(target?.branch ?? name).replace(/[^\p{L}\p{N}]+/gu, '-')}-${today}.pdf`);
    } catch (err) {
      setFailure({ error: toDisplayError(err), words: T.actions.pdfFailed });
    } finally {
      setBusy(null);
    }
  };

  /** *Kirim penawaran*'s words: the result card's order. **Never the recommended Diskon.** */
  const offerText = (p: OfferPricing) => {
    const O = T.offer;
    const R = T.result;
    const pct = formatPercent(prices.annualDiscountPct, {}, fig);
    const period = plan === 'annual' ? C.annual : C.sixMonths;
    return [
      O.greeting({ name: target?.owner?.fullName ?? null }),
      O.intro({ kpm: target?.branch ?? (kpmText.trim() || C.kpm) }),
      '',
      O.price({ money: money(p.priceMinor) }),
      O.leaders({ n: formatNumber(p.leaders, {}, fig), period, start: formatCalendarDay(start, fig), end: formatCalendarDay(end, fig) }),
      '',
      `${R.lineGross({ n: formatNumber(p.leaders, {}, fig), money: money(p.priceMinor), months: formatNumber(p.months, {}, fig) })}: ${money(p.grossMinor)}`,
      ...(p.discountMinor > 0 ? [O.discount({ pct: discountPct(p.discountTenths, fig), money: money(p.discountMinor) })] : []),
      ...(p.annualDiscountMinor > 0 ? [O.annual({ pct, money: money(p.annualDiscountMinor) })] : []),
      O.perLeader({ money: money(p.perLeaderPerMonthMinor) }),
      O.total({ period: plan === 'annual' ? R.totalAnnual.replace(/^Total /, '') : R.totalSix.replace(/^Total /, ''), money: money(p.totalMinor) }),
      '',
      O.agents,
    ].join('\n');
  };

  const ready = pricing !== null && !datesWrong && !!start && !!end;

  const form = (
    <div>
      {!kpm && (
        <Row label={C.kpm} htmlFor="calc-kpm" error={kpmError}>
          <KpmPicker
            kpms={kpms}
            text={kpmText}
            onText={(text) => { setKpmText(text); setPicked(null); setKpmError(null); }}
            onPick={pick}
            invalid={!!kpmError}
          />
        </Row>
      )}
      <LeaderRows
        leadersText={leadersText}
        onLeaders={setLeadersText}
        leadersError={errorOf('leaders')}
        agentsOpen={agentsOpen}
        onOpenAgents={() => setAgentsOpen(true)}
        agentsText={agentsText}
        onAgents={setAgentsText}
        agentsError={errorOf('agents')}
      />
      <PeriodRow
        prices={prices}
        plan={plan}
        onPlan={choosePlan}
        start={start}
        end={end}
        onStart={chooseStart}
        onEnd={setEnd}
        open={datesOpen}
        onOpen={() => setDatesOpen((o) => !o)}
        error={datesWrong ? C.errors.dates : null}
      />
      <DiscountRow
        type={discountType}
        onType={chooseDiscountType}
        text={discountText}
        onText={setDiscountText}
        onStep={stepDiscount}
        error={errorOf(discountType === 'percent' ? 'discount.percent' : 'discount.amountMinor')}
        bulb={bulb}
        onBulb={() => setBulb((b) => !b)}
        recommendation={C.recommendation({ n: formatNumber(leaders ?? 0, {}, fig), pct: tenthsText(recommended, fig) })}
        onUse={useRecommendation}
      />
      <Row label={hasDiscount ? C.reason : C.note} htmlFor="calc-note">
        <TextInput id="calc-note" className="w-full" value={note} maxLength={prices.noteMax} placeholder={C.notePlaceholder} onChange={(e) => setNote(e.target.value)} />
      </Row>
    </div>
  );

  const buttons = (
    <div className="mt-3 space-y-3">
      {failure && <ErrorBanner code={failure.error.code} message={failure.words} requestId={failure.error.requestId} />}
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <Button variant="secondary" onClick={confirm} disabled={!ready || busy !== null} className="w-full whitespace-nowrap px-2">
          {busy === 'confirm' ? T.actions.saving : T.actions.save}
        </Button>
        {pricing && ready ? (
          <a
            href={whatsappLink(target?.owner?.phone ?? null, offerText(pricing))}
            target="_blank"
            rel="noopener noreferrer"
            data-send-offer=""
            className={buttonClass('secondary', 'w-full gap-1.5 whitespace-nowrap px-2')}
          >
            <NavIcon name="whatsapp" className="h-4 w-4 shrink-0" />
            {T.actions.whatsapp}
          </a>
        ) : (
          <Button variant="secondary" disabled data-send-offer="" className="w-full gap-1.5 whitespace-nowrap px-2">
            <NavIcon name="whatsapp" className="h-4 w-4 shrink-0" />
            {T.actions.whatsapp}
          </Button>
        )}
        <Button onClick={pdf} disabled={!ready || busy !== null} className="col-span-2 w-full whitespace-nowrap px-2 xl:col-span-1">
          <NavIcon name="document" className="h-4 w-4 shrink-0" />
          {busy === 'pdf' ? T.actions.making : T.actions.pdf}
        </Button>
      </div>
    </div>
  );

  return (
    <div>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-start">
        {/* The price on the left (first on a phone), sticky while the form scrolls beside it. */}
        <div className={cn('space-y-3', variant === 'page' && 'md:sticky md:top-4')}>
          <ResultCard pricing={pricing} plan={plan} annualPct={prices.annualDiscountPct} priceMinor={prices.pricePerLeaderMinor} />
          {pricing && <BreakEven pricing={pricing} prices={prices} />}
        </div>
        <div className={cn(variant === 'page' && 'rounded-2xl border border-card-edge bg-card p-4')}>
          {form}
          {buttons}
        </div>
      </div>
      <Toast toast={toast} />
    </div>
  );
}

/** Where the calculator starts: the tab's blank offer, or the KPM's own subscription in its dialog. */
function startingPoint(kpm: BillingKpmRow | null, priceMinor: number, today: string, fig: Language) {
  const plan: SubscriptionPlan = kpm?.plan ?? 'annual';
  const leaders = kpm ? Math.max(kpm.leadersUsed, kpm.maxLeaders ?? 0, 1) : 15;
  const d = startingDiscount(kpm, leaders, plan, priceMinor);
  const discountType: OfferDiscount['type'] = d?.type ?? 'percent';
  const discountText = !d ? '0'
    : d.type === 'percent' ? percentInput(Math.round(d.percent * 10), fig) : String(d.amountMinor / MINOR_UNITS_PER_MAJOR);

  let start = today;
  let end = endOfPlan(today, plan);
  const a = kpm?.attention ?? null;
  if (kpm && (a === 'ended' || a === 'ending_soon') && kpm.endDate) {
    // *Perpanjang*: the next period, from the day after the end — or today, when that is past.
    start = kpm.endDate >= today ? addDays(kpm.endDate, 1) : today;
    end = endOfPlan(start, plan);
  } else if (kpm && (a === 'over' || a === null) && !kpm.trial && kpm.startDate && kpm.endDate) {
    // *Tambah leader* and *Atur* change the running period: its own dates.
    start = kpm.startDate;
    end = kpm.endDate;
  }
  return { plan, leaders, discountType, discountText, start, end };
}

/**
 * **The Diskon the calculator starts with** for a KPM's own subscription:
 * - an amount given for other leaders than the calculator starts with (*Tambah leader*, *Perpanjang* with more leaders in
 *   use) goes as its percent: the same rupiah over more leaders would give each of them less;
 * - else the Diskon confirmed;
 * - else, for an older, lower price (17 Dec 2026, *Existing KPMs*), the gap as rupiah — (Rp 350.000 − the price) ×
 *   leaders × months — which keeps that price to the rupiah, where a percent to one decimal would move it (Rp 349.900
 *   is 0,0%; Rp 300.000 is 14,3%, Rp 299.950);
 * - else none.
 */
function startingDiscount(kpm: BillingKpmRow | null, leaders: number, plan: SubscriptionPlan, priceMinor: number): OfferDiscount | null {
  if (!kpm) return null;
  const d = kpm.discount;
  const pricedFor = kpm.maxLeaders ?? Math.max(kpm.leadersUsed, 1);
  if (d?.type === 'amount' && leaders !== pricedFor && kpm.discountTenths) return { type: 'percent', percent: kpm.discountTenths / 10 };
  if (d) return d;
  const rate = kpm.rateMinor;
  if (rate === null || rate >= priceMinor) return null;
  const gapMinor = Math.round((priceMinor - rate) / MINOR_UNITS_PER_MAJOR) * MINOR_UNITS_PER_MAJOR * leaders * planMonths(plan);
  return { type: 'amount', amountMinor: gapMinor };
}

/** A percent typed with a comma or a point (*12,2*, *12.2*), or `null`; empty is 0. */
function percentOf(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (t === '') return 0;
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

/** Tenths of a percent as the field writes them: *12,2*, *5* (*12.2* in English). */
function percentInput(tenths: number, fig: Language): string {
  return tenthsText(tenths, fig).replace('%', '');
}

/** A field's row: its label above it, beside it from 1280px. */
function Row({ label, htmlFor, labelId, labelExtra, children, error }: {
  label: string;
  htmlFor?: string;
  labelId?: string;
  labelExtra?: ReactNode;
  children: ReactNode;
  error?: string | null;
}) {
  return (
    <div className="grid gap-1.5 py-1.5 xl:grid-cols-[8.5rem_minmax(0,1fr)] xl:items-start xl:gap-3">
      <div className="flex items-center gap-1.5 xl:min-h-11">
        {htmlFor
          ? <label htmlFor={htmlFor} className="text-sm font-bold text-navy">{label}</label>
          : <span id={labelId} className="text-sm font-bold text-navy">{label}</span>}
        {labelExtra}
      </div>
      <div className="min-w-0">
        {children}
        {error && <p role="alert" className="mt-1 text-xs font-semibold text-alert">{error}</p>}
      </div>
    </div>
  );
}

/** A value with − and +: *Jumlah leader*, *Jumlah agent*, *Diskon*. Targets 44px. */
function Stepper({ id, label, value, onText, onStep, decDisabled, suffix, invalid, placeholder, inputMode = 'numeric' }: {
  id: string;
  label: string;
  value: string;
  onText: (next: string) => void;
  onStep: (direction: 1 | -1) => void;
  decDisabled?: boolean;
  suffix?: string;
  invalid?: boolean;
  placeholder?: string;
  inputMode?: 'numeric' | 'decimal';
}) {
  const T = useMessages(billingMessages).calc;
  const BTN = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-base text-lg font-bold text-navy disabled:opacity-40';
  return (
    <div className={cn(
      'flex items-center gap-1 rounded-lg border bg-card p-1 focus-within:border-primary focus-within:ring-2 focus-within:ring-focus-ring',
      invalid ? 'border-alert' : 'border-hairline',
    )}
    >
      <button type="button" className={BTN} aria-label={T.decrease({ label })} disabled={decDisabled} onClick={() => onStep(-1)}>–</button>
      <input
        id={id}
        type="text"
        inputMode={inputMode}
        value={value}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        onChange={(e) => onText(e.target.value)}
        className="w-0 min-w-0 flex-1 border-0 bg-transparent text-center text-md font-bold text-navy outline-none placeholder:font-semibold placeholder:text-muted"
      />
      {suffix && <span aria-hidden="true" className="text-sm font-bold text-navy">{suffix}</span>}
      <button type="button" className={BTN} aria-label={T.increase({ label })} onClick={() => onStep(1)}>+</button>
    </div>
  );
}

/** Two choices side by side, one pressed: *Tahunan* / *6 bulan*, *%* / *Rp*. */
function Choice<V extends string>({ value, options, onChange, labelledBy, className }: {
  value: V;
  options: readonly { value: V; label: ReactNode; name?: string }[];
  onChange: (next: V) => void;
  labelledBy?: string;
  className?: string;
}) {
  return (
    <div role="group" aria-labelledby={labelledBy} className={cn('grid auto-cols-fr grid-flow-col gap-1 rounded-lg bg-base p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          aria-label={o.name}
          onClick={() => onChange(o.value)}
          className={cn(
            'relative flex min-h-10 items-center justify-center rounded-md px-2 text-sm font-semibold',
            value === o.value ? 'bg-card text-navy shadow-sm' : 'text-muted hover:text-navy',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** *Jumlah leader*, and *Jumlah agent* behind *+ Tambah jumlah agent* (*tidak ditagih*). */
function LeaderRows(p: {
  leadersText: string;
  onLeaders: (text: string) => void;
  leadersError: string | null;
  agentsOpen: boolean;
  onOpenAgents: () => void;
  agentsText: string;
  onAgents: (text: string) => void;
  agentsError: string | null;
}) {
  const C = useMessages(billingMessages).calc;
  const leaders = wholeOf(p.leadersText) ?? 0;
  const agents = wholeOf(p.agentsText) ?? 0;
  return (
    <>
      <Row label={C.leaders} htmlFor="calc-leaders" error={p.leadersError}>
        <Stepper
          id="calc-leaders"
          label={C.leaders}
          value={p.leadersText}
          onText={(t) => p.onLeaders(t.replace(/\D/g, ''))}
          onStep={(d) => p.onLeaders(String(Math.max(1, leaders + d)))}
          decDisabled={leaders <= 1}
          invalid={!!p.leadersError}
        />
        {!p.agentsOpen && (
          <button type="button" onClick={p.onOpenAgents} className="mt-1 inline-flex min-h-10 items-center text-sm font-bold text-primary-ink">
            {C.addAgents}
          </button>
        )}
      </Row>
      {p.agentsOpen && (
        <Row
          label={C.agents}
          htmlFor="calc-agents"
          labelExtra={<span className="text-xs text-muted">{C.notBilled}</span>}
          error={p.agentsError}
        >
          <Stepper
            id="calc-agents"
            label={C.agents}
            value={p.agentsText}
            onText={(t) => p.onAgents(t.replace(/\D/g, ''))}
            onStep={(d) => p.onAgents(String(Math.max(0, agents + d)))}
            decDisabled={agents <= 0}
            invalid={!!p.agentsError}
          />
        </Row>
      )}
    </>
  );
}

/** *Periode*: *Tahunan* (HEMAT 5%) or *6 bulan*, the dates on one line under it, *Ubah* opening the two date fields. */
function PeriodRow(p: {
  prices: BillingPrices;
  plan: SubscriptionPlan;
  onPlan: (plan: SubscriptionPlan) => void;
  start: string;
  end: string;
  onStart: (day: string) => void;
  onEnd: (day: string) => void;
  open: boolean;
  onOpen: () => void;
  error: string | null;
}) {
  const C = useMessages(billingMessages).calc;
  const fig = useFigureLanguage();
  const id = useId();
  return (
    <Row label={C.period} labelId={id} error={p.error}>
      <Choice
        labelledBy={id}
        value={p.plan}
        onChange={p.onPlan}
        className="mt-2"
        options={[
          {
            value: 'annual',
            label: (
              <>
                {C.annual}
                <span className="absolute -top-2.5 left-1/2 inline-flex -translate-x-1/2 items-center gap-0.5 whitespace-nowrap rounded-pill bg-success px-2 py-0.5 text-xs font-bold text-secondary-contrast">
                  {C.saveBadge({ pct: formatPercent(p.prices.annualDiscountPct, {}, fig) })}
                </span>
              </>
            ),
          },
          { value: 'six_months', label: C.sixMonths },
        ]}
      />
      <p className="mt-1 flex flex-wrap items-center gap-x-1 text-sm text-muted">
        <span>{C.dates({ start: p.start ? formatCalendarDay(p.start, fig) : '—', end: p.end ? formatCalendarDay(p.end, fig) : '—' })}</span>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          aria-expanded={p.open}
          aria-label={C.changeDates}
          onClick={p.onOpen}
          className="inline-flex min-h-10 items-center font-bold text-primary-ink"
        >
          {C.change}
        </button>
      </p>
      {p.open && (
        <div data-calculator-dates="" className="flex items-center gap-2 max-md:flex-col max-md:items-stretch">
          <DateField value={p.start} onChange={p.onStart} aria-label={C.start} className="min-w-0 flex-1" />
          <span aria-hidden="true" className="text-muted max-md:hidden">–</span>
          <DateField value={p.end} onChange={p.onEnd} aria-label={C.end} min={p.start || undefined} invalid={!!p.error} className="min-w-0 flex-1" />
        </div>
      )}
    </Row>
  );
}

/** A light bulb, outlined: the recommended Diskon is behind it. */
function BulbIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12h1m8 -9v1m8 8h1m-15.4 -6.4l.7 .7m12.1 -.7l-.7 .7" />
      <path d="M9 16a5 5 0 1 1 6 0a3.5 3.5 0 0 0 -1 3a2 2 0 0 1 -4 0a3.5 3.5 0 0 0 -1 -3" />
      <path d="M9.7 17l4.6 0" />
    </svg>
  );
}

/** *Diskon*: % or Rp, a stepper, and the bulb — tap it for the recommendation and *Pakai*; tap again to hide it. */
function DiscountRow(p: {
  type: OfferDiscount['type'];
  onType: (type: OfferDiscount['type']) => void;
  text: string;
  onText: (text: string) => void;
  onStep: (direction: 1 | -1) => void;
  error: string | null;
  bulb: boolean;
  onBulb: () => void;
  recommendation: string;
  onUse: () => void;
}) {
  const C = useMessages(billingMessages).calc;
  const fig = useFigureLanguage();
  const percent = p.type === 'percent';
  const value = percent ? p.text : (p.text ? groupDigits(Number(p.text), fig) : '');
  return (
    <Row
      label={C.discount}
      htmlFor="calc-discount"
      error={p.error}
      labelExtra={(
        <button
          type="button"
          aria-pressed={p.bulb}
          aria-label={p.bulb ? C.bulbHide : C.bulb}
          onClick={p.onBulb}
          className={cn('-my-2 flex h-10 w-10 items-center justify-center rounded-md', p.bulb ? 'text-primary-ink' : 'text-muted hover:text-navy')}
        >
          <BulbIcon />
        </button>
      )}
    >
      <div className="flex items-center gap-2">
        <Choice
          value={p.type}
          onChange={p.onType}
          className="w-[6.5rem] shrink-0"
          options={[
            { value: 'percent', label: '%', name: C.discountPercent },
            { value: 'amount', label: moneyPrefix(fig), name: C.discountRupiah },
          ]}
        />
        <div className="min-w-0 flex-1">
          <Stepper
            id="calc-discount"
            label={C.discount}
            value={value}
            onText={(t) => p.onText(percent ? t.replace(/[^\d.,]/g, '') : t.replace(/\D/g, ''))}
            onStep={p.onStep}
            decDisabled={!p.text || p.text === '0'}
            suffix={percent ? '%' : undefined}
            inputMode={percent ? 'decimal' : 'numeric'}
            invalid={!!p.error}
          />
        </div>
      </div>
      {p.bulb && (
        <div data-recommendation="" className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-secondary px-3 py-1.5 text-sm text-secondary-contrast">
          <span className="min-w-0"><span aria-hidden="true">🔒 </span>{p.recommendation}</span>
          <button type="button" onClick={p.onUse} className="inline-flex min-h-10 shrink-0 items-center rounded-md px-2 font-bold text-primary">
            {C.use}
          </button>
        </div>
      )}
    </Row>
  );
}

/** *KPM*: a combobox — type to filter, pick one of the list, or keep the name typed for a KPM that does not exist yet. */
function KpmPicker({ kpms, text, onText, onPick, invalid }: {
  kpms: readonly BillingKpmRow[];
  text: string;
  onText: (text: string) => void;
  onPick: (row: BillingKpmRow) => void;
  invalid: boolean;
}) {
  const T = useMessages(billingMessages).calc;
  const fig = useFigureLanguage();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const list = useId();
  const blur = useRef<ReturnType<typeof setTimeout> | null>(null);
  const q = text.trim().toLowerCase();
  const options = kpms
    .filter((k) => !q || k.branch.toLowerCase().includes(q) || k.code.includes(q) || k.company.name.toLowerCase().includes(q))
    .slice(0, 8);
  const choose = (row: BillingKpmRow) => {
    onPick(row);
    setOpen(false);
  };
  return (
    <div className="relative">
      <TextInput
        id="calc-kpm"
        className="w-full"
        role="combobox"
        aria-expanded={open && options.length > 0}
        aria-controls={list}
        aria-autocomplete="list"
        aria-activedescendant={open && options[active] ? `${list}-${active}` : undefined}
        placeholder={T.kpmPlaceholder}
        value={text}
        invalid={invalid}
        onChange={(e) => { onText(e.target.value); setOpen(true); setActive(0); }}
        onFocus={() => setOpen(true)}
        onBlur={() => { blur.current = setTimeout(() => setOpen(false), 120); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, options.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === 'Enter' && open && options[active]) { e.preventDefault(); choose(options[active]); }
          if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && options.length > 0 && (
        <ul id={list} role="listbox" className="absolute left-0 right-0 top-full z-20 mt-1 max-h-72 overflow-auto rounded-lg border border-hairline bg-card py-1 shadow-lg">
          {options.map((row, i) => (
            <li
              key={row.kpmId}
              id={`${list}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); if (blur.current) clearTimeout(blur.current); choose(row); }}
              className={cn('cursor-pointer px-3 py-2', i === active && 'bg-primary-50')}
            >
              <b className="block text-sm text-navy">{row.branch}</b>
              <small className="block text-xs text-muted">{T.kpmOption({ company: row.company.name, leaders: formatNumber(row.leadersUsed, {}, fig) })}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * **The navy price card**: *Rp 350.000 / leader / bulan* big with the *Diskon n%* pill, the breakdown — Harga, *Diskon
 * dari AgencyBoost*, *Hemat tahunan 5%* — the Total, and the tiles. Nothing struck through.
 */
function ResultCard({ pricing: p, plan, annualPct, priceMinor }: {
  pricing: OfferPricing | null;
  plan: SubscriptionPlan;
  annualPct: number;
  priceMinor: number;
}) {
  const R = useMessages(billingMessages).result;
  const fig = useFigureLanguage();
  const money = (minor: number) => formatRupiah(minor, fig);
  const n = (value: number) => formatNumber(value, {}, fig);
  const tiles: [string, string][] = p ? [
    [money(p.perMonthMinor), R.perMonth],
    [money(p.perLeaderPerMonthMinor), R.perLeaderPerMonth],
    [money(p.perLeaderPerDayMinor), R.perLeaderDay],
    ...(p.perAgentPerDayMinor !== null ? [[money(p.perAgentPerDayMinor), R.perAgentDay] as [string, string]] : []),
  ] : [];
  return (
    <section aria-label={R.label} aria-live="polite" className="rounded-2xl bg-secondary p-4 text-secondary-contrast">
      <p className="text-sm font-bold text-secondary-muted">{R.price}</p>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <b className="font-display text-[2rem] font-extrabold leading-tight">{money(priceMinor)}</b>
        <span className="text-sm text-secondary-muted">{R.perLeaderMonth}</span>
        {p && p.discountMinor > 0 && (
          <span className="rounded-pill bg-primary px-2.5 py-0.5 text-sm font-bold text-primary-contrast">{R.pill({ pct: discountPct(p.discountTenths, fig) })}</span>
        )}
      </p>
      {!p ? (
        <p className="mt-3 text-sm text-secondary-muted">{R.fixInputs}</p>
      ) : (
        <>
          <dl className="mt-3 space-y-1.5 border-t border-on-secondary-line pt-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="min-w-0">{R.lineGross({ n: n(p.leaders), money: money(p.priceMinor), months: n(p.months) })}</dt>
              <dd className="shrink-0 font-bold">{money(p.grossMinor)}</dd>
            </div>
            {p.discountMinor > 0 && (
              <div className="flex justify-between gap-3 font-semibold text-on-secondary-success">
                <dt className="min-w-0">{R.lineDiscount({ pct: discountPct(p.discountTenths, fig) })}</dt>
                <dd className="shrink-0 font-bold">− {money(p.discountMinor)}</dd>
              </div>
            )}
            {p.annualDiscountMinor > 0 && (
              <div className="flex justify-between gap-3 font-semibold text-on-secondary-success">
                <dt className="min-w-0">{R.lineAnnual({ pct: formatPercent(annualPct, {}, fig) })}</dt>
                <dd className="shrink-0 font-bold">− {money(p.annualDiscountMinor)}</dd>
              </div>
            )}
          </dl>
          <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-on-secondary-line pt-3">
            <span className="text-sm font-bold">{plan === 'annual' ? R.totalAnnual : R.totalSix}</span>
            <b className="font-display text-[1.75rem] font-extrabold leading-tight text-primary">{money(p.totalMinor)}</b>
          </div>
          <dl className={cn('mt-3 grid grid-cols-2 gap-2', tiles.length === 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3')}>
            {tiles.map(([value, label]) => (
              <div key={label} className="min-w-0 rounded-lg bg-secondary-contrast/[0.08] px-3 py-2">
                <dt className="sr-only">{label}</dt>
                <dd>
                  <b className="block truncate text-md font-extrabold text-primary">{value}</b>
                  <span aria-hidden="true" className="block text-xs text-secondary-muted">{label}</span>
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}

/** *Balik modal jika 1 KPM jual tambahan*: policies per period and per month, and one line on one policy's income. */
function BreakEven({ pricing: p, prices }: { pricing: OfferPricing; prices: BillingPrices }) {
  const T = useMessages(billingMessages).breakEven;
  const fig = useFigureLanguage();
  const pct = (value: number) => formatPercent(value, {}, fig);
  const juta = (minor: number) => `${moneyPrefix(fig)} ${formatNumber(minor / MINOR_UNITS_PER_MAJOR / 1_000_000, {}, fig)} jt`;
  const b = prices.breakEven;
  return (
    <section aria-labelledby="break-even" className="rounded-2xl bg-primary-50 p-4">
      <h2 id="break-even" className="text-sm font-extrabold uppercase tracking-[0.04em] text-primary-ink">{T.title}</h2>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {([
          [policiesText(p.breakEven.policiesPerPeriodTenths, fig), p.months === 12 ? T.perYear : T.perSix],
          [policiesText(p.breakEven.policiesPerMonthTenths, fig), T.perMonth],
        ] as [string, string][]).map(([value, label]) => (
          <p key={label} className="rounded-lg bg-card px-3 py-2 text-navy">
            <b className="text-xl font-extrabold">{value}</b> <span className="text-sm">{label}</span>
          </p>
        ))}
      </div>
      <p className="mt-2 text-xs text-navy">
        {T.explain({
          ape: juta(b.policyApeMinor),
          income: juta(b.incomePerPolicyMinor),
          kom: pct(b.commissionPct),
          ovr: pct(b.overridingPct),
          bon: pct(b.bonusPct),
          bold: (w) => <b>{w}</b>,
        })}
      </p>
    </section>
  );
}
