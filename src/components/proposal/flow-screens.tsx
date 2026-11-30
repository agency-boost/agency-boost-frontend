'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { StepPills } from '@/components/plan/step-pills';
import { ErrorBanner } from '@/components/ui/field';
import { FLOATING_BAR_BUTTON, FLOATING_BAR_ROOM, FloatingBar } from '@/components/ui/floating-bar';
import { LineIcon } from '@/components/ui/line-icon';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { proposalFlowMessages } from '@/i18n/messages/proposal-flow';
import { leadsMessages } from '@/i18n/messages/leads';
import { proposalMessages } from '@/i18n/messages/proposal';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dayInZone, formatRupiah, OFFICE_TIME_ZONE } from '@/lib/format';
import {
  addProposalItem, patchProposal, patchProposalItem, proposalCatalog, proposalHref, PROPOSAL_HREF, PROPOSAL_ITEMS_MAX,
  removeProposalItem, startProposal,
  type CatalogProduct, type Proposal, type ProposalClientDetails, type ProposalItem, type ProposalView, type QuoteSelection,
} from '@/lib/proposals';
import { useCan, useSession } from '@/lib/session';
import { cleanDetails, ClientDetails } from './client-details';
import { DataStep, draftOf, inputOf, type InsuredDraft } from './data-step';
import { LeadPicker } from './lead-picker';
import { cardQuoteOfItem, ProductCard } from './product-card';
import { ProductGrid } from './product-grid';
import { SaveLine } from './proposal-frame';
import { TypedProductCard } from './typed-product-card';
import { useProposal } from './use-proposal';

/**
 * **What a step draws only after a tap, or on a step of its own, is fetched then** (the bundle, 2026-11-30): a product's
 * three sheets — *Rincian*, *Laporkan premi*, *Bandingkan plan* — open from its card, and the PDF is the step after ③. Loaded
 * with ①, they were about half of what put `/proposal/new` and `/proposal/[proposalId]` at 222 kB.
 */
const RincianSheet = dynamic(() => import('./product-sheets-flow').then((m) => m.RincianSheet), { ssr: false });
const PremiumReportSheet = dynamic(() => import('./product-sheets-flow').then((m) => m.PremiumReportSheet), { ssr: false });
const ComparePlansSheet = dynamic(() => import('./product-sheets-flow').then((m) => m.ComparePlansSheet), { ssr: false });
const PdfStep = dynamic(() => import('./pdf-step').then((m) => m.PdfStep), { ssr: false, loading: () => <PdfWait /> });

/** The PDF's pages while its step's code arrives: the A4 sheets that stand in for the file (`A4Placeholder`'s shape). */
function PdfWait() {
  const t = useMessages(proposalMessages).pdf;
  return (
    <Skeleton label={t.loading}>
      <div className="flex flex-col gap-3">
        {[0, 1].map((i) => <div key={i} className="aspect-[210/297] w-full rounded-md bg-card" />)}
      </div>
    </Skeleton>
  );
}

/**
 * **Proposal in three steps** (P19.38-T2; ADR-0297 §3; UI-247 to UI-250 (26 Nov), R2): ① ***Klien*** · ② ***Data*** · ③
 * ***Produk***, then the PDF. **Going back never clears a later step** (R2): ✓ *Klien* and ✓ *Data* in the step bar are
 * tappable, the chosen lead has *Ganti*, the client line on ③ has *Ubah* — the product cards keep their choices and are
 * priced again when the insured changes (the server's). **A draft is saved at every step**, so *Proposal saya* resumes it.
 */

const MAIN_BUTTON = cn(FLOATING_BAR_BUTTON, 'min-h-[52px] flex-1 text-lg');

/** A view-only session, or a reader without the grant: every control disabled; the server refuses each write too. */
function useReadOnly(may: boolean): boolean {
  const { me } = useSession();
  return !may || !!me?.impersonationReadOnly;
}

/** **The step bar** (R2): finished steps ticked and tappable; *Kembali* to the step before, or to *Proposal saya*. */
export function FlowSteps({ current, proposalId }: { current: 'klien' | 'data' | 'produk'; proposalId: string | null }) {
  const t = useMessages(proposalFlowMessages).steps;
  const router = useRouter();
  const at = current === 'klien' ? 0 : current === 'data' ? 1 : 2;
  const back = at === 0 || !proposalId ? PROPOSAL_HREF : proposalHref(proposalId, at === 1 ? 'klien' : 'data');
  return (
    <div data-proposal-steps="" className="mb-2 flex flex-col gap-1">
      <Link href={back} className="-ml-1 inline-flex min-h-12 w-fit items-center gap-1 rounded-pill px-1 text-md font-semibold text-muted hover:text-navy">
        <LineIcon name="chevronLeft" className="h-4 w-4" />
        {t.back}
      </Link>
      <StepPills
        label={t.label}
        steps={[t.client, t.data, t.product]}
        current={at}
        onStep={proposalId ? (i) => router.push(proposalHref(proposalId, i === 0 ? 'klien' : i === 1 ? 'data' : 'produk')) : undefined}
      />
    </div>
  );
}

/** **① with nothing stored** (`/proposal/new`; `?leadId=` chooses that lead): *Lanjut* makes the draft and goes to ②. */
export function NewProposalFlow({ leadId }: { leadId: string | null }) {
  const t = useMessages(proposalFlowMessages).picker;
  const router = useRouter();
  const readOnly = useReadOnly(useCan('proposal:create'));
  const [chosen, setChosen] = useState<string | null>(leadId);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const go = async () => {
    if (!chosen || working || readOnly) return;
    setWorking(true);
    setError(null);
    try {
      const made = await startProposal({ leadId: chosen });
      router.replace(proposalHref(made.id, 'data'));
    } catch (err) {
      setError(toDisplayError(err));
      setWorking(false);
    }
  };
  return (
    <div data-proposal-new="" className={FLOATING_BAR_ROOM}>
      <FlowSteps current="klien" proposalId={null} />
      <LeadPicker selectedId={chosen} onSelect={(lead) => setChosen(lead.id)} onChange={() => setChosen(null)} readOnly={readOnly} />
      {error && <div className="mt-3"><ErrorBanner {...error} /></div>}
      <FloatingBar wide="pill" pillClassName="justify-end">
        <button type="button" className={MAIN_BUTTON} disabled={!chosen || working || readOnly} onClick={() => { void go(); }}>{t.continue}</button>
      </FloatingBar>
    </div>
  );
}

/** **A stored proposal**: ① ② ③ and the PDF (`?step=klien | data | produk | pdf`). */
export function ProposalFlowScreen({ id, step }: { id: string; step: ProposalView }) {
  const t = useMessages(proposalMessages);
  const editor = useProposal(id);
  const readOnly = useReadOnly(useCan('proposal:update'));
  const noFile = useReadOnly(useCan('proposal:download'));
  const router = useRouter();
  const proposal = editor.proposal;

  if (editor.error) {
    return <div><FlowSteps current="produk" proposalId={null} /><ErrorBanner {...editor.error} /></div>;
  }
  if (!proposal) {
    return (
      <div>
        <FlowSteps current={step === 'pdf' ? 'produk' : step} proposalId={id} />
        <Skeleton label={t.products.loading}>
          <div className="flex flex-col gap-3">
            <div className="rounded-lg bg-card p-4"><SkeletonBar className="w-1/2" /><SkeletonBar className="mt-3 w-2/3" /></div>
            <div className="h-28 rounded-lg bg-card" />
          </div>
        </Skeleton>
      </div>
    );
  }
  if (step === 'pdf') {
    return <PdfStep editor={editor} proposal={proposal} viewOnly={noFile} readOnly={readOnly} onEdit={() => router.push(proposalHref(id, 'produk'))} />;
  }
  if (step === 'klien') return <ClientStepFlow proposal={proposal} editor={editor} readOnly={readOnly} />;
  // ③ needs ②: a draft whose insured is not entered goes there first.
  if (step === 'data' || (!proposal.insured && !(proposal.client.age !== null && proposal.client.gender))) {
    return <DataStepFlow key={proposal.id} proposal={proposal} editor={editor} readOnly={readOnly} />;
  }
  return <ProductStepFlow proposal={proposal} editor={editor} readOnly={readOnly} />;
}

type Editor = ReturnType<typeof useProposal>;

/** ① on a stored proposal: another lead is saved at once; *Lanjut* to ②. */
function ClientStepFlow({ proposal, editor, readOnly }: { proposal: Proposal; editor: Editor; readOnly: boolean }) {
  const t = useMessages(proposalFlowMessages).picker;
  const router = useRouter();
  return (
    <div data-proposal={proposal.id} className={FLOATING_BAR_ROOM}>
      <FlowSteps current="klien" proposalId={proposal.id} />
      <LeadPicker
        selectedId={proposal.leadId}
        readOnly={readOnly}
        onSelect={(lead) => {
          if (lead.id !== proposal.leadId && !readOnly) void editor.write((version) => patchProposal(proposal.id, version, { leadId: lead.id }));
        }}
      />
      <SaveLine save={editor.save} conflict={editor.conflict} onRetry={editor.retry} />
      <FloatingBar wide="pill" pillClassName="justify-end">
        <button type="button" className={MAIN_BUTTON} onClick={() => router.push(proposalHref(proposal.id, 'data'))}>{t.continue}</button>
      </FloatingBar>
    </div>
  );
}

/** ② *Data*: the insured (prefilled from the lead's last proposal) and the optional details; *Lanjut* saves both. */
function DataStepFlow({ proposal, editor, readOnly }: { proposal: Proposal; editor: Editor; readOnly: boolean }) {
  const t = useMessages(proposalFlowMessages).data;
  const router = useRouter();
  const today = dayInZone(OFFICE_TIME_ZONE, new Date());
  const [draft, setDraft] = useState<InsuredDraft>(() => draftOf(proposal.insured ?? proposal.prefill));
  const [details, setDetails] = useState<ProposalClientDetails>(proposal.client.details);
  const input = inputOf(draft, true);
  const go = async () => {
    if (readOnly) { router.push(proposalHref(proposal.id, 'produk')); return; }
    if (!input) return;
    const written = await editor.write((version) => patchProposal(proposal.id, version, {
      insured: input,
      client: { details: cleanDetails(details) },
    }));
    if (written) router.push(proposalHref(proposal.id, 'produk'));
  };
  const reason = !input ? (draft.relation !== 'client' && draft.name.trim() === '' ? t.needsName : t.needs) : null;
  return (
    <div data-proposal={proposal.id} className={cn('flex flex-col gap-3', FLOATING_BAR_ROOM)}>
      <FlowSteps current="data" proposalId={proposal.id} />
      <LeadPicker selectedId={proposal.leadId} collapsed onSelect={() => undefined} onChange={() => router.push(proposalHref(proposal.id, 'klien'))} />
      <DataStep value={draft} onChange={setDraft} withInsured readOnly={readOnly} today={today} />
      <ClientDetails value={details} onChange={setDetails} readOnly={readOnly} />
      {editor.refusal ? <ErrorBanner {...editor.refusal} /> : <SaveLine save={editor.save} conflict={editor.conflict} onRetry={editor.retry} />}
      <FloatingBar wide="pill" pillClassName="justify-end">
        <button type="button" className={MAIN_BUTTON} disabled={(!input && !readOnly) || editor.save === 'saving'}
          aria-describedby={reason ? 'proposal-data-reason' : undefined} onClick={() => { void go(); }}>
          {t.continue}
        </button>
        {reason && <span id="proposal-data-reason" className="sr-only">{reason}</span>}
      </FloatingBar>
    </div>
  );
}

/** **The client line on ③** (R2): *NAME* and *Diri sendiri · 36 th · Laki-laki · Tidak merokok*, with *Ubah* to ②. */
function ClientLine({ proposal }: { proposal: Proposal }) {
  const t = useMessages(proposalFlowMessages).data;
  const g = useMessages(leadsMessages).sheet;
  const insured = proposal.insured ?? null;
  const relation = insured?.relation ?? 'client';
  const who = relation === 'client' ? t.relations.client : `${t.relations[relation]} · ${insured?.name ?? ''}`;
  const age = insured?.age ?? proposal.client.age ?? 0;
  const gender = insured?.gender ?? proposal.client.gender;
  return (
    <div data-client-line="" className="flex items-center gap-3 rounded-lg bg-card px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-md font-bold uppercase text-ink">{proposal.client.name}</p>
        <p className="text-md text-muted">
          {t.summary({ relation: who, age, gender: gender ? g.genders[gender] : '', smoker: insured?.smoker ? t.smoking : t.notSmoking })}
        </p>
      </div>
      <Link href={proposalHref(proposal.id, 'data')} aria-label={t.editAria} className="min-h-11 rounded-pill px-3 py-2.5 text-md font-semibold text-primary-ink">
        {t.edit}
      </Link>
    </div>
  );
}

/** ③ *Produk*: the cards of what is chosen, the product cards to choose more, the total and *Lihat proposal*. */
function ProductStepFlow({ proposal, editor, readOnly }: { proposal: Proposal; editor: Editor; readOnly: boolean }) {
  const t = useMessages(proposalFlowMessages);
  const language = useFigureLanguage();
  const router = useRouter();
  const { show } = useToast();
  const age = proposal.insured?.age ?? proposal.client.age ?? null;
  const [catalog, setCatalog] = useState<CatalogProduct[] | null>(null);
  const [catalogError, setCatalogError] = useState<ApiError | null>(null);
  /** The grid: open to add (`'add'`), to swap an item (its id), or closed. */
  const [grid, setGrid] = useState<'add' | string | null>(proposal.items.length === 0 ? 'add' : null);
  const [busy, setBusy] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ kind: 'details' | 'report' | 'compare'; itemId: string } | null>(null);

  useEffect(() => {
    let live = true;
    proposalCatalog(age)
      .then((answer) => { if (live) setCatalog(answer.products); })
      .catch((err) => { if (live) setCatalogError(toDisplayError(err)); });
    return () => { live = false; };
  }, [age]);
  useEffect(() => { if (proposal.items.length === 0) setGrid('add'); }, [proposal.items.length]);

  const productOf = (item: ProposalItem) => catalog?.find((p) => p.productId === item.productId) ?? null;
  const ask = async (item: ProposalItem, patch: Partial<QuoteSelection>) => {
    setBusy(item.itemId);
    try {
      await editor.write((version) => patchProposalItem(proposal.id, item.itemId, version, { quote: patch }));
    } finally {
      setBusy(null);
    }
  };
  const add = async (product: CatalogProduct) => {
    const swapping = grid !== null && grid !== 'add' ? proposal.items.find((i) => i.itemId === grid) ?? null : null;
    if (swapping && swapping.productId === product.productId) { setGrid(null); return; }
    if (swapping) {
      const removed = await editor.write((version) => removeProposalItem(proposal.id, swapping.itemId, version));
      if (!removed) return;
    }
    const added = await editor.write((version) => addProposalItem(proposal.id, version, product.productId));
    if (added) setGrid(null);
  };
  const remove = async (item: ProposalItem) => {
    const asked = item.quote?.asked;
    const gone = await editor.write((version) => removeProposalItem(proposal.id, item.itemId, version));
    if (!gone) return;
    show(t.card.removed({ product: item.name }), {
      action: {
        label: t.card.undo,
        onAction: () => { void editor.write((version) => addProposalItem(proposal.id, version, item.productId, asked)); },
      },
    });
  };

  const priced = proposal.items.some((i) => i.premium !== null);
  const total = proposal.totals[0] ?? null;
  const sheetItem = sheet ? proposal.items.find((i) => i.itemId === sheet.itemId) ?? null : null;
  const sheetProduct = sheetItem ? productOf(sheetItem) : null;
  const person = useMemo(() => ({
    age: proposal.insured?.age ?? proposal.client.age ?? 0,
    gender: proposal.insured?.gender ?? proposal.client.gender ?? 'male',
    smoker: proposal.insured?.smoker ?? false,
  }), [proposal.insured, proposal.client.age, proposal.client.gender]);

  return (
    <div data-proposal={proposal.id} className={cn('flex flex-col gap-3', FLOATING_BAR_ROOM)}>
      <FlowSteps current="produk" proposalId={proposal.id} />
      <ClientLine proposal={proposal} />
      {proposal.items.map((item) => {
        const product = productOf(item);
        const quote = cardQuoteOfItem(item);
        const common = {
          onDetails: () => setSheet({ kind: 'details', itemId: item.itemId }),
          onSwap: () => setGrid(item.itemId),
          onRemove: () => { void remove(item); },
        };
        return quote ? (
          <ProductCard
            key={item.itemId}
            product={{ productId: item.productId, name: item.name, plans: product?.plans ?? [] }}
            quote={quote}
            asked={item.quote!.asked}
            onAsk={(patch) => { void ask(item, patch); }}
            mode="proposal"
            busy={busy === item.itemId}
            readOnly={readOnly}
            onCompare={() => setSheet({ kind: 'compare', itemId: item.itemId })}
            {...common}
          />
        ) : (
          <TypedProductCard key={item.itemId} proposal={proposal} item={item} editor={editor} readOnly={readOnly}
            noTable={!product?.table} {...common} />
        );
      })}

      {grid !== null ? (
        catalogError ? <ErrorBanner {...catalogError} /> : (
          <ProductGrid
            products={catalog}
            current={grid !== 'add' ? proposal.items.find((i) => i.itemId === grid)?.productId ?? null : null}
            taken={proposal.items.map((i) => i.productId)}
            full={grid === 'add' && proposal.items.length >= PROPOSAL_ITEMS_MAX}
            readOnly={readOnly}
            age={age}
            onPick={(product) => { void add(product); }}
          />
        )
      ) : !readOnly && proposal.items.length < PROPOSAL_ITEMS_MAX && (
        <button type="button" onClick={() => setGrid('add')}
          className="flex min-h-[52px] items-center justify-center gap-2 rounded-lg border-[1.5px] border-dashed border-primary text-md font-bold text-primary-ink">
          <LineIcon name="plus" className="h-5 w-5" />
          {t.product.add}
        </button>
      )}

      {editor.refusal ? <ErrorBanner {...editor.refusal} /> : <SaveLine save={editor.save} conflict={editor.conflict} onRetry={editor.retry} />}

      <FloatingBar wide="pill" pillClassName="flex-col items-stretch gap-2">
        {total && (
          <p data-proposal-total="" className="flex items-baseline justify-between gap-3 px-2 text-md">
            <span className="text-muted">{t.product.total}</span>
            <strong className="text-lg text-navy">
              {formatRupiah(total.amountMinor, language)} / {t.product.per[total.payFrequency] ?? t.product.per.none}
            </strong>
          </p>
        )}
        <button type="button" className={MAIN_BUTTON} disabled={!priced}
          aria-describedby={!priced ? 'proposal-view-needs' : undefined}
          onClick={() => router.push(proposalHref(proposal.id, 'pdf'))}>
          {t.product.view}
        </button>
        {!priced && <span id="proposal-view-needs" className="sr-only">{t.product.viewNeeds}</span>}
      </FloatingBar>

      {sheetItem && sheetProduct && sheet?.kind === 'details' && (
        <RincianSheet open product={sheetProduct} onClose={() => setSheet(null)}
          onWrongPremium={sheetItem.quote ? () => setSheet({ kind: 'report', itemId: sheetItem.itemId }) : undefined} />
      )}
      {sheetItem && sheet?.kind === 'report' && sheetItem.quote && (
        <PremiumReportSheet open onClose={() => setSheet(null)} product={{ productId: sheetItem.productId, name: sheetItem.name }}
          quote={cardQuoteOfItem(sheetItem)} asked={sheetItem.quote.asked} person={person} />
      )}
      {sheetItem && sheet?.kind === 'compare' && sheetItem.quote && (
        <ComparePlansSheet open onClose={() => setSheet(null)}
          product={{ productId: sheetItem.productId, name: sheetItem.name, plans: sheetProduct?.plans ?? [] }}
          quote={cardQuoteOfItem(sheetItem)} asked={sheetItem.quote.asked} person={person} />
      )}
    </div>
  );
}
