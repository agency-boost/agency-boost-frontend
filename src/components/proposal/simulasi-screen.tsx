'use client';

import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StepPills } from '@/components/plan/step-pills';
import { ErrorBanner } from '@/components/ui/field';
import { FLOATING_BAR_BUTTON, FLOATING_BAR_ROOM, FloatingBar } from '@/components/ui/floating-bar';
import { PickerMenu } from '@/components/ui/picker-menu';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { useMessages } from '@/i18n/language-provider';
import { leadsMessages } from '@/i18n/messages/leads';
import { proposalFlowMessages } from '@/i18n/messages/proposal-flow';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { calculatePremium } from '@/lib/company-products';
import { dayInZone, OFFICE_TIME_ZONE } from '@/lib/format';
import { NO_QUOTE_SELECTION, proposalCatalog, proposalHref, startProposal, type CatalogProduct, type QuoteSelection } from '@/lib/proposals';
import { useCan, useSession } from '@/lib/session';
import { DataStep, draftAge, EMPTY_INSURED, inputOf, type InsuredDraft } from './data-step';
import { LeadPicker } from './lead-picker';
import { cardQuoteOf, ProductCard, type CardQuote } from './product-card';

/** A product's three sheets, opened from its card: fetched on the tap (the bundle, 2026-11-30; `flow-screens.tsx`). */
const RincianSheet = dynamic(() => import('./product-sheets-flow').then((m) => m.RincianSheet), { ssr: false });
const PremiumReportSheet = dynamic(() => import('./product-sheets-flow').then((m) => m.PremiumReportSheet), { ssr: false });
const ComparePlansSheet = dynamic(() => import('./product-sheets-flow').then((m) => m.ComparePlansSheet), { ssr: false });

const MAIN_BUTTON = cn(FLOATING_BAR_BUTTON, 'min-h-[52px] flex-1 text-lg');

/**
 * **Simulasi premi** (`/simulasi`; P19.38-T3 AC-3; ADR-0297 §9; UI-256 (26 Nov), R5; stop motion section B): ② *Data*
 * and ③ *Produk* **without a lead** — no name, no *Tertanggung*. The products with a premium table in force are chosen
 * from **a dropdown above the card** (seven: more than four, R3; OD-561), the person's data kept across them; **the same
 * product card as Proposal**, its result in a navy block with the table's date. Nothing is stored. ***Jadikan
 * proposal*** → ***Untuk siapa?*** (the shared lead picker) → Proposal's ③ with every choice carried over unchanged (R5;
 * Case 9).
 */
export function SimulasiScreen() {
  const t = useMessages(proposalFlowMessages);
  const g = useMessages(leadsMessages).sheet;
  const router = useRouter();
  const { me } = useSession();
  const canMake = useCan('proposal:create') && !me?.impersonationReadOnly;
  const today = dayInZone(OFFICE_TIME_ZONE, new Date());
  const [step, setStep] = useState<0 | 1>(0);
  const [draft, setDraft] = useState<InsuredDraft>(EMPTY_INSURED);
  const age = draftAge(draft, today);
  const input = inputOf(draft, false);
  const [catalog, setCatalog] = useState<CatalogProduct[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [productId, setProductId] = useState<string | null>(null);
  const [asked, setAsked] = useState<QuoteSelection>(NO_QUOTE_SELECTION);
  const [quote, setQuote] = useState<CardQuote | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<'details' | 'report' | 'compare' | 'forWhom' | null>(null);
  const [making, setMaking] = useState(false);
  const asking = useRef(0);

  useEffect(() => {
    if (step !== 1) return;
    let live = true;
    proposalCatalog(age)
      .then((answer) => {
        if (!live) return;
        const priced = answer.products.filter((p) => p.table?.format === 'package' && !p.outOfAge);
        setCatalog(priced);
        setProductId((held) => (held && priced.some((p) => p.productId === held) ? held : priced[0]?.productId ?? null));
      })
      .catch((err) => { if (live) setError(toDisplayError(err)); });
    return () => { live = false; };
  }, [step, age]);

  const product = catalog?.find((p) => p.productId === productId) ?? null;
  const person = useMemo(() => ({ age: age ?? 0, gender: draft.gender ?? 'male', smoker: draft.smoker }), [age, draft.gender, draft.smoker]);

  // Every choice priced by the one calculation (ADR-0296 §5): the latest asked wins over one still on its way.
  useEffect(() => {
    if (step !== 1 || !productId || age === null || !draft.gender) return;
    const mine = ++asking.current;
    setBusy(true);
    calculatePremium({ productId, age, gender: draft.gender, smoker: draft.smoker, ...asked })
      .then((answer) => { if (mine === asking.current) { setQuote(cardQuoteOf(answer)); setError(null); } })
      .catch((err) => { if (mine === asking.current) setError(toDisplayError(err)); })
      .finally(() => { if (mine === asking.current) setBusy(false); });
  }, [step, productId, age, draft.gender, draft.smoker, asked]);

  const make = async (leadId: string) => {
    if (!productId || !input || making) return;
    setMaking(true);
    try {
      const made = await startProposal({ leadId, insured: input, items: [{ productId, quote: asked }], from: 'simulasi' });
      router.push(proposalHref(made.id, 'produk'));
    } catch (err) {
      setError(toDisplayError(err));
      setMaking(false);
      setSheet(null);
    }
  };

  return (
    <div data-simulasi="" className={cn('flex flex-col gap-3', FLOATING_BAR_ROOM)}>
      <StepPills label={t.simulasi.steps} steps={[t.steps.data, t.steps.product]} current={step} onStep={(i) => { if (i === 0) setStep(0); }} />
      {step === 0 ? (
        <>
          <DataStep value={draft} onChange={setDraft} withInsured={false} today={today} />
          <FloatingBar wide="pill" pillClassName="justify-end">
            <button type="button" className={MAIN_BUTTON} disabled={!input} aria-describedby={!input ? 'simulasi-needs' : undefined}
              onClick={() => setStep(1)}>{t.data.continue}</button>
            {!input && <span id="simulasi-needs" className="sr-only">{t.data.needs}</span>}
          </FloatingBar>
        </>
      ) : (
        <>
          <div className="flex items-center gap-3 rounded-lg bg-card px-4 py-3">
            <p className="min-w-0 flex-1 text-md text-ink">
              {[`${age ?? ''} th`, draft.gender ? g.genders[draft.gender] : '', draft.smoker ? t.data.smoking : t.data.notSmoking].join(' · ')}
            </p>
            <button type="button" onClick={() => setStep(0)} aria-label={t.data.editAria}
              className="min-h-11 rounded-pill px-3 text-md font-semibold text-primary-ink">{t.data.edit}</button>
          </div>
          {catalog === null && !error ? (
            <Skeleton label={t.product.loading}><div className="h-40 rounded-lg bg-card p-4"><SkeletonBar className="w-1/2" /></div></Skeleton>
          ) : catalog && catalog.length === 0 ? (
            <p className="rounded-lg bg-card p-4 text-md text-muted">{t.simulasi.noProducts}</p>
          ) : product && (
            <>
              <PickerMenu
                label={t.simulasi.product}
                value={product.productId}
                options={(catalog ?? []).map((p) => ({ value: p.productId, label: p.name }))}
                onChange={(next) => { setProductId(next); setAsked(NO_QUOTE_SELECTION); setQuote(null); }}
                className="min-h-12 w-full"
              />
              <ProductCard
                product={product}
                quote={quote}
                asked={asked}
                onAsk={(patch) => setAsked((held) => ({ ...held, ...patch }))}
                mode="simulasi"
                busy={busy}
                onDetails={() => setSheet('details')}
                onCompare={() => setSheet('compare')}
              />
            </>
          )}
          {error && <ErrorBanner {...error} />}
          {canMake && product && (
            <FloatingBar wide="pill" pillClassName="justify-end">
              <button type="button" className={MAIN_BUTTON} disabled={quote?.state !== 'ok' || busy}
                onClick={() => setSheet('forWhom')}>{t.simulasi.make}</button>
            </FloatingBar>
          )}
        </>
      )}

      {product && sheet === 'details' && (
        <RincianSheet open product={product} onClose={() => setSheet(null)} onWrongPremium={() => setSheet('report')} />
      )}
      {product && sheet === 'report' && (
        <PremiumReportSheet open onClose={() => setSheet(null)} product={product} quote={quote} asked={asked} person={person} />
      )}
      {product && sheet === 'compare' && (
        <ComparePlansSheet open onClose={() => setSheet(null)} product={product} quote={quote} asked={asked} person={person} />
      )}
      <ResponsiveSheet open={sheet === 'forWhom'} title={t.simulasi.forWhom} onClose={() => setSheet(null)}>
        <LeadPicker selectedId={null} onSelect={(lead) => { void make(lead.id); }} readOnly={!canMake} />
      </ResponsiveSheet>
    </div>
  );
}
