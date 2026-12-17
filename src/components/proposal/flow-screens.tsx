'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StepPills } from '@/components/plan/step-pills';
import { ErrorBanner } from '@/components/ui/field';
import { FLOW_BAR_ROOM, FlowActionBar, FlowBarButton } from '@/components/flow/flow-action-bar';
import { SectionHead, SummaryCard } from '@/components/flow/section-card';
import { LineIcon } from '@/components/ui/line-icon';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { proposalFlowMessages } from '@/i18n/messages/proposal-flow';
import { leadsMessages } from '@/i18n/messages/leads';
import { proposalMessages } from '@/i18n/messages/proposal';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dayInZone, formatMoneyInFull, OFFICE_TIME_ZONE } from '@/lib/format';
import { readLead, type LeadDetail, type LeadGender } from '@/lib/leads';
import {
  addProposalItem, newProposalHref, patchProposal, patchProposalItem, proposalCatalog, proposalHref, PROPOSAL_ITEMS_MAX,
  removeProposalItem, startProposal,
  type CatalogProduct, type InsuredRelation, type Proposal, type ProposalClientDetails, type ProposalItem, type ProposalView,
  type QuoteSelection,
} from '@/lib/proposals';
import { useCan, useSession } from '@/lib/session';
import { cleanDetails, ClientDetails } from './client-details';
import { DataStep, draftAge, draftOf, EMPTY_INSURED, inputOf, type InsuredDraft } from './data-step';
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
 * **Proposal in three steps, in the Financial Needs Analysis' layout** (P19.38-T2; ADR-0297 §3; *since P19.43-T1,
 * ADR-0303 §1*: §2 (2 Dec), input C, D): ① ***Klien*** · ② ***Data*** · ③ ***Produk***, then the PDF.
 *
 * - **The head** (T1 AC-1): ‹ by the title (19.42's `FlowBack`), then the step bar — **no *‹ Kembali* row**. ✓ *Klien* and
 *   ✓ *Data* are tappable; going back never clears a later step (R2).
 * - **The chosen lead** (T1 AC-3): the Financial Needs Analysis' small card — initial, NAME, *Ganti* — **the same
 *   component on ② and ③** (`LeadPicker`, `collapsed bare`), as the analysis draws it.
 * - **No draft before the first product** (T3 AC-2; ADR-0303 §4): ① and ② write nothing — ② is held here, `/proposal/new
 *   ?leadId=…&step=produk` — and ③'s first product makes the draft with ② in it (`POST /proposals`). A stored proposal
 *   keeps every step saved as it changes, as before.
 * - **Every spacing is the analysis'** (T1 AC-10): the section cards (`components/flow/section-card.tsx`) and the client
 *   rows (`client-rows.tsx`), never a measure of Proposal's own.
 */

/** A view-only session, or a reader without the grant: every control disabled; the server refuses each write too. */
function useReadOnly(may: boolean): boolean {
  const { me } = useSession();
  return !may || !!me?.impersonationReadOnly;
}

type FlowStep = 'klien' | 'data' | 'produk';

/** `/proposal/new` at a step, for one lead: ② by default, ③ with `step=produk`. */
export function newProposalStepHref(leadId: string, step: 'data' | 'produk' = 'data', start: ProposalStart | null = null): string {
  const product = start ? `&${start.query}` : '';
  return `${newProposalHref(leadId)}${step === 'produk' ? '&step=produk' : ''}${product}`;
}

/** The product a new proposal starts with (`newProposalForHref`), its choices, and the address that says so. */
export interface ProposalStart { productId: string; quote: Partial<QuoteSelection>; query: string }

/**
 * **The step bar** (R2; P19.43-T1 AC-1): the step pills alone, right under ‹ *Proposal* — *‹ Kembali* is gone (§1.2 (2
 * Dec)). A finished step is tappable where `onStep` is given.
 */
export function FlowSteps({ current, onStep }: { current: FlowStep; onStep?: (step: FlowStep) => void }) {
  const t = useMessages(proposalFlowMessages).steps;
  const at = current === 'klien' ? 0 : current === 'data' ? 1 : 2;
  return (
    <div data-proposal-steps="">
      <StepPills
        label={t.label}
        steps={[t.client, t.data, t.product]}
        current={at}
        onStep={onStep ? (i) => onStep(i === 0 ? 'klien' : i === 1 ? 'data' : 'produk') : undefined}
      />
    </div>
  );
}

/** The chosen lead on ② and ③ (T1 AC-3): the analysis' small card — initial, NAME, *Ganti*. */
function ChosenLead({ leadId, onChange }: { leadId: string; onChange: () => void }) {
  return <LeadPicker selectedId={leadId} collapsed bare readOnly onSelect={() => undefined} onChange={onChange} />;
}

/** ②'s bar (§1.3, *Proposal 2 Data*): ***36 th · Laki-laki*** / *Tidak merokok*, ***Lanjut***. */
function DataBar({ draft, today, disabled, reason, onNext }: {
  draft: InsuredDraft; today: string; disabled: boolean; reason: string | null; onNext: () => void;
}) {
  const t = useMessages(proposalFlowMessages).data;
  const g = useMessages(leadsMessages).sheet;
  const age = draftAge(draft, today);
  return (
    <FlowActionBar
      data-proposal-bar="data"
      status={age !== null && draft.gender ? t.bar({ age, gender: g.genders[draft.gender] }) : undefined}
      sub={draft.gender ? (draft.smoker ? t.smoking : t.notSmoking) : undefined}
    >
      <FlowBarButton disabled={disabled} describedBy={reason ? 'proposal-data-reason' : undefined} onClick={onNext}>
        {t.continue}
      </FlowBarButton>
      {reason && <span id="proposal-data-reason" className="sr-only">{reason}</span>}
    </FlowActionBar>
  );
}

/** ③'s *Tentang klien* card (T1 AC-5; input D3): *Diri sendiri · 36 th · Laki-laki* / *Tidak merokok*, ***Ubah*** to ②. */
function AboutClient({ relation, name, age, gender, smoker, editHref }: {
  relation: InsuredRelation; name: string | null; age: number | null; gender: LeadGender | null; smoker: boolean; editHref: string;
}) {
  const t = useMessages(proposalFlowMessages).data;
  const g = useMessages(leadsMessages).sheet;
  const who = relation === 'client' ? t.relations.client : name ? `${t.relations[relation]} (${name})` : t.relations[relation];
  return (
    <SummaryCard
      data-client-line=""
      label={t.about}
      line={t.aboutLine({ relation: who, age: age ?? 0, gender: gender ? g.genders[gender] : '' })}
      sub={smoker ? t.smoking : t.notSmoking}
      action={(
        <Link href={editHref} aria-label={t.editAria} className="min-h-11 shrink-0 rounded-pill px-3 py-2.5 text-md font-semibold text-primary-ink underline-offset-2 hover:underline">
          {t.edit}
        </Link>
      )}
    />
  );
}

/** ③'s numbered head over the grid (§2.4): *2 Pilih produk · Hanya produk yang sudah ada tabel premi*, or *Tambah produk*. */
function GridHead({ badge, adding, onCancel }: { badge: number; adding: boolean; onCancel?: () => void }) {
  const t = useMessages(proposalFlowMessages).product;
  return (
    <SectionHead
      badge={badge}
      headingId="proposal-choose"
      title={adding ? t.section.add : t.section.pick}
      sub={t.section.sub}
      className="mx-0.5 mb-0"
      actions={onCancel ? (
        <button type="button" onClick={onCancel} className="min-h-11 rounded-pill px-2 text-md font-semibold text-primary-ink">{t.cancel}</button>
      ) : undefined}
    />
  );
}

/**
 * **What ② starts from, read off the lead** (P19.43-T1 AC-2; ADR-0302 §6; OD-618): no draft exists before the first
 * product, so the lead answers it — its client's answers first (the latest from either flow, *Diri sendiri*), then its
 * last proposal's insured, the age today, then its last client; else nothing. The details are the last client's.
 */
export function prefillOf(lead: Pick<LeadDetail, 'clientAnswers' | 'proposals'>): { draft: InsuredDraft; details: ProposalClientDetails | null } {
  const answers = lead.clientAnswers ?? null;
  const details = lead.proposals?.client?.details ?? null;
  if (answers && answers.gender && (answers.age !== null || answers.birthDate)) {
    return {
      draft: {
        ...EMPTY_INSURED, relation: 'client', gender: answers.gender, smoker: answers.smoker ?? false,
        ...(answers.birthDate ? { birthDate: answers.birthDate, byBirthDate: true } : { age: String(answers.age) }),
      },
      details,
    };
  }
  if (lead.proposals?.insured) return { draft: draftOf(lead.proposals.insured), details };
  const client = lead.proposals?.client ?? null;
  if (client && client.age !== null && client.gender) {
    return { draft: { ...EMPTY_INSURED, age: String(client.age), gender: client.gender }, details };
  }
  return { draft: EMPTY_INSURED, details };
}

const NO_DETAILS: ProposalClientDetails = { status: null, dependants: null, occupation: null, city: null, needs: [], needsOther: null };

/**
 * **`/proposal/new` — ① ② ③ before anything is saved** (P19.43-T1 AC-2, T3 AC-2; ADR-0303 §1, §4). Without `?leadId=`, ①:
 * the lead list, **no bar**, a tap going straight to ②. With it (the lead's card, its sheet, Home, Leads), ②; with
 * `step=produk`, ③ — the grid, *Belum ada produk / pilih minimal 1*, and **the first product makes the draft**, which
 * opens as a stored proposal at ③. ② is held here across the steps; nothing is written before the product.
 *
 * `product` (UI-291, 14 Dec): ***Buat proposal ›*** on a Financial Needs Analysis' product — ③ chooses it by itself, with
 * the plan, the term and the UP its premium was read with; a lead whose ② is not answered yet goes through ② first.
 */
export function NewProposalFlow({ leadId, step = 'data', product = null }: { leadId: string | null; step?: 'data' | 'produk'; product?: ProposalStart | null }) {
  const router = useRouter();
  const readOnly = useReadOnly(useCan('proposal:create'));
  const today = dayInZone(OFFICE_TIME_ZONE, new Date());
  const loadingWords = useMessages(proposalFlowMessages).product.loading;
  const [held, setHeld] = useState<{ leadId: string; draft: InsuredDraft; details: ProposalClientDetails } | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  // ② starts from the lead (`prefillOf`), once per lead: going between ② and ③ keeps what was typed.
  useEffect(() => {
    if (!leadId || held?.leadId === leadId) return undefined;
    let live = true;
    setError(null);
    readLead(leadId)
      .then((lead) => {
        if (!live) return;
        const start = prefillOf(lead);
        setHeld({ leadId, draft: start.draft, details: start.details ?? NO_DETAILS });
      })
      .catch((err) => { if (live) setError(toDisplayError(err)); });
    return () => { live = false; };
  }, [leadId, held?.leadId]);

  if (!leadId) {
    return (
      <div data-proposal-new="klien" className="flex flex-col gap-3 pb-6">
        <FlowSteps current="klien" />
        {/* P19.43-T1 AC-2 (§1.3, *Proposal 1 Klien*: "No bar … Tapping a lead goes straight to step 2"): nothing saved. */}
        <LeadPicker selectedId={null} onSelect={(lead) => router.push(newProposalStepHref(lead.id))} readOnly={readOnly} />
      </div>
    );
  }
  if (error) {
    return <div className="flex flex-col gap-3"><FlowSteps current="data" /><ErrorBanner {...error} /></div>;
  }
  if (!held || held.leadId !== leadId) {
    return (
      <div className="flex flex-col gap-3">
        <FlowSteps current={step} />
        <Skeleton label={loadingWords}><div className="h-60 rounded-lg bg-card p-4"><SkeletonBar className="w-1/2" /></div></Skeleton>
      </div>
    );
  }
  const goTo = (to: FlowStep) => router.push(to === 'klien' ? newProposalHref() : newProposalStepHref(leadId, to, product));
  return step === 'produk' ? (
    <NewProductStep leadId={leadId} draft={held.draft} details={held.details} readOnly={readOnly} today={today} goTo={goTo} product={product} />
  ) : (
    <DataStepView
      leadId={leadId}
      draft={held.draft}
      onDraft={(draft) => setHeld({ ...held, draft })}
      details={held.details}
      onDetails={(details) => setHeld({ ...held, details })}
      readOnly={readOnly}
      today={today}
      busy={false}
      onStep={(to) => { if (to === 'klien') goTo('klien'); }}
      onChangeLead={() => goTo('klien')}
      onNext={() => goTo('produk')}
    >
      {null}
    </DataStepView>
  );
}

/** **② *Data*** (T1 AC-4): the small lead card, one numbered section card, *+ Detail klien (opsional)*, and its bar. */
function DataStepView({
  leadId, draft, onDraft, details, onDetails, readOnly, today, busy, onStep, onChangeLead, onNext, children,
}: {
  leadId: string;
  draft: InsuredDraft;
  onDraft: (next: InsuredDraft) => void;
  details: ProposalClientDetails;
  onDetails: (next: ProposalClientDetails) => void;
  readOnly: boolean;
  today: string;
  busy: boolean;
  onStep: (step: FlowStep) => void;
  onChangeLead: () => void;
  onNext: () => void;
  /** The save line or the refusal, under the card (a stored proposal's). */
  children: ReactNode;
}) {
  const t = useMessages(proposalFlowMessages).data;
  const input = inputOf(draft, true);
  const reason = !input ? (draft.relation !== 'client' && draft.name.trim() === '' ? t.needsName : t.needs) : null;
  return (
    <div data-proposal-step="data" className={cn('flex flex-col gap-3', FLOW_BAR_ROOM)}>
      <FlowSteps current="data" onStep={onStep} />
      <ChosenLead leadId={leadId} onChange={onChangeLead} />
      <DataStep value={draft} onChange={onDraft} withInsured readOnly={readOnly} today={today} />
      <ClientDetails value={details} onChange={onDetails} readOnly={readOnly} />
      {children}
      <DataBar draft={draft} today={today} disabled={(!input && !readOnly) || busy} reason={reason} onNext={onNext} />
    </div>
  );
}

/**
 * **③ before the first product** (T1 AC-5, T3 AC-2): the small lead card, *Tentang klien* with *Ubah*, *2 Pilih produk ·
 * Hanya produk yang sudah ada tabel premi* over the products an agent may add, and *Belum ada produk / pilih minimal 1*
 * with *Lihat proposal* held. A product chosen makes the draft — the lead, ②, the details and that product, one write —
 * and opens it at ③.
 */
function NewProductStep({ leadId, draft, details, readOnly, today, goTo, product: start }: {
  leadId: string; draft: InsuredDraft; details: ProposalClientDetails; readOnly: boolean; today: string; goTo: (step: FlowStep) => void;
  product: ProposalStart | null;
}) {
  const t = useMessages(proposalFlowMessages);
  const router = useRouter();
  const input = inputOf(draft, true);
  const age = draftAge(draft, today);
  const [catalog, setCatalog] = useState<CatalogProduct[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [making, setMaking] = useState(false);

  // ③ needs ②: an address opened without it (a reload) goes back to ②, which starts from the lead again.
  useEffect(() => { if (!input) router.replace(newProposalStepHref(leadId, 'data', start)); }, [input, leadId, router, start]);
  useEffect(() => {
    let live = true;
    proposalCatalog(age)
      .then((answer) => { if (live) setCatalog(answer.products); })
      .catch((err) => { if (live) setError(toDisplayError(err)); });
    return () => { live = false; };
  }, [age]);

  const make = async (product: Pick<CatalogProduct, 'productId'>, quote?: ProposalStart['quote']) => {
    if (!input || making || readOnly) return;
    setMaking(true);
    setError(null);
    try {
      const made = await startProposal({ leadId, insured: input, client: { details: cleanDetails(details) }, items: [{ productId: product.productId, ...(quote ? { quote } : {}) }] });
      // A cover the premium table has no column for: the next one it has, else its largest, so a premium shows.
      const item = made.items[0];
      const asked = quote?.upMinor ?? null;
      if (asked !== null && item?.quote?.state === 'up_not_in_table') {
        const has = item.quote.choices.ups.filter((u) => u.available).map((u) => u.value).sort((a, b) => a - b);
        const nearest = has.find((u) => u >= asked) ?? has[has.length - 1];
        if (nearest !== undefined) await patchProposalItem(made.id, item.itemId, made.version, { quote: { upMinor: nearest } }).catch(() => undefined);
      }
      router.replace(proposalHref(made.id, 'produk'));
    } catch (err) {
      setError(toDisplayError(err));
      setMaking(false);
    }
  };
  // *Buat proposal ›* from an analysis: its product, once, when the catalogue says this insured may have it.
  const started = useRef(false);
  useEffect(() => {
    if (!start || started.current || !input || readOnly) return;
    const found = catalog?.find((p) => p.productId === start.productId);
    if (!found) return;
    started.current = true;
    void make(found, start.quote);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the catalogue is read
  }, [catalog, start, readOnly]);

  return (
    <div data-proposal-step="produk" data-proposal-new="produk" className={cn('flex flex-col gap-3', FLOW_BAR_ROOM)}>
      <FlowSteps current="produk" onStep={goTo} />
      <ChosenLead leadId={leadId} onChange={() => goTo('klien')} />
      <AboutClient relation={draft.relation} name={draft.name.trim() || null} age={age} gender={draft.gender} smoker={draft.smoker}
        editHref={newProposalStepHref(leadId)} />
      <GridHead badge={2} adding={false} />
      {error && <ErrorBanner {...error} />}
      <ProductGrid products={catalog} current={null} taken={[]} full={false} readOnly={readOnly || making} age={age}
        onPick={(product) => { void make(product); }} />
      <FlowActionBar data-proposal-bar="produk" status={t.product.empty} sub={t.product.emptySub}>
        <FlowBarButton disabled describedBy="proposal-view-needs">{t.product.view}</FlowBarButton>
        <span id="proposal-view-needs" className="sr-only">{t.product.viewNeeds}</span>
      </FlowActionBar>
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
    return <div className="flex flex-col gap-3"><FlowSteps current="produk" /><ErrorBanner {...editor.error} /></div>;
  }
  if (!proposal) {
    return (
      <div className="flex flex-col gap-3">
        <FlowSteps current={step === 'pdf' ? 'produk' : step} />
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

/** Where a stored proposal's finished step opens. */
const stepOfStored = (id: string) => (step: FlowStep) => proposalHref(id, step);

/** ① on a stored proposal: no bar (§1.3); another lead is saved at once and ② opens. */
function ClientStepFlow({ proposal, editor, readOnly }: { proposal: Proposal; editor: Editor; readOnly: boolean }) {
  const router = useRouter();
  const go = stepOfStored(proposal.id);
  return (
    <div data-proposal={proposal.id} className="flex flex-col gap-3 pb-6">
      <FlowSteps current="klien" />
      <LeadPicker
        selectedId={proposal.leadId}
        readOnly={readOnly}
        onSelect={async (lead) => {
          if (lead.id !== proposal.leadId && !readOnly) {
            const written = await editor.write((version) => patchProposal(proposal.id, version, { leadId: lead.id }));
            if (!written) return;
          }
          router.push(go('data'));
        }}
      />
      <SaveLine save={editor.save} conflict={editor.conflict} onRetry={editor.retry} />
    </div>
  );
}

/** ② *Data* on a stored proposal: the insured (as entered, or prefilled) and the details; *Lanjut* saves both. */
function DataStepFlow({ proposal, editor, readOnly }: { proposal: Proposal; editor: Editor; readOnly: boolean }) {
  const router = useRouter();
  const today = dayInZone(OFFICE_TIME_ZONE, new Date());
  const go = stepOfStored(proposal.id);
  const [draft, setDraft] = useState<InsuredDraft>(() => draftOf(proposal.insured ?? proposal.prefill));
  const [details, setDetails] = useState<ProposalClientDetails>(proposal.client.details);
  const next = async () => {
    const input = inputOf(draft, true);
    if (readOnly) { router.push(go('produk')); return; }
    if (!input) return;
    const written = await editor.write((version) => patchProposal(proposal.id, version, { insured: input, client: { details: cleanDetails(details) } }));
    if (written) router.push(go('produk'));
  };
  return (
    <DataStepView
      leadId={proposal.leadId}
      draft={draft}
      onDraft={setDraft}
      details={details}
      onDetails={setDetails}
      readOnly={readOnly}
      today={today}
      busy={editor.save === 'saving'}
      onStep={(to) => router.push(go(to))}
      onChangeLead={() => router.push(go('klien'))}
      onNext={() => { void next(); }}
    >
      {editor.refusal ? <ErrorBanner {...editor.refusal} /> : <SaveLine save={editor.save} conflict={editor.conflict} onRetry={editor.retry} />}
    </DataStepView>
  );
}

/**
 * ③ *Produk* on a stored proposal (T1 AC-5 to AC-8): the small lead card, *Tentang klien*, each product a numbered section
 * card (2, 3…), *+ Tambah produk* (dashed) opening the grid without what is already in, and the bar — the total **per
 * year** (`perYear`, the server's: monthly × 12, plus yearly) / *per tahun · n produk*, *Lihat proposal*.
 *
 * **A proposal keeps a product** (T3 AC-2): the only product's card has no ✕ (the server refuses that removal too), and
 * ⇄ on it adds the new product first, then removes the old — never none, for a moment either.
 */
function ProductStepFlow({ proposal, editor, readOnly }: { proposal: Proposal; editor: Editor; readOnly: boolean }) {
  const t = useMessages(proposalFlowMessages);
  const figures = useFigureLanguage();
  const router = useRouter();
  const { show } = useToast();
  const go = stepOfStored(proposal.id);
  const age = proposal.insured?.age ?? proposal.client.age ?? null;
  const [catalog, setCatalog] = useState<CatalogProduct[] | null>(null);
  const [catalogError, setCatalogError] = useState<ApiError | null>(null);
  /** The grid: open to add (`'add'`), to swap an item (its id), or closed. */
  const [grid, setGrid] = useState<'add' | string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ kind: 'details' | 'report' | 'compare'; itemId: string } | null>(null);

  useEffect(() => {
    let live = true;
    proposalCatalog(age)
      .then((answer) => { if (live) setCatalog(answer.products); })
      .catch((err) => { if (live) setCatalogError(toDisplayError(err)); });
    return () => { live = false; };
  }, [age]);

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
    if (swapping && proposal.items.length >= PROPOSAL_ITEMS_MAX) {
      // Five in: the old one goes first (four remain), then the new one comes.
      const removed = await editor.write((version) => removeProposalItem(proposal.id, swapping.itemId, version));
      if (!removed) return;
      const added = await editor.write((version) => addProposalItem(proposal.id, version, product.productId));
      if (added) setGrid(null);
      return;
    }
    // P19.43-T3 AC-2: the new one first, so the proposal never stands without a product.
    const added = await editor.write((version) => addProposalItem(proposal.id, version, product.productId));
    if (!added) return;
    if (swapping) {
      const removed = await editor.write((version) => removeProposalItem(proposal.id, swapping.itemId, version));
      if (!removed) return;
    }
    setGrid(null);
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
  const perYear = proposal.perYear ?? [];
  const sheetItem = sheet ? proposal.items.find((i) => i.itemId === sheet.itemId) ?? null : null;
  const sheetProduct = sheetItem ? productOf(sheetItem) : null;
  const person = useMemo(() => ({
    age: proposal.insured?.age ?? proposal.client.age ?? 0,
    gender: proposal.insured?.gender ?? proposal.client.gender ?? 'male',
    smoker: proposal.insured?.smoker ?? false,
  }), [proposal.insured, proposal.client.age, proposal.client.gender]);
  const only = proposal.items.length === 1;
  const swapping = grid !== null && grid !== 'add';

  return (
    <div data-proposal={proposal.id} data-proposal-step="produk" className={cn('flex flex-col gap-3', FLOW_BAR_ROOM)}>
      <FlowSteps current="produk" onStep={(to) => router.push(go(to))} />
      <ChosenLead leadId={proposal.leadId} onChange={() => router.push(go('klien'))} />
      <AboutClient
        relation={proposal.insured?.relation ?? 'client'}
        name={proposal.insured?.name ?? null}
        age={proposal.insured?.age ?? proposal.client.age}
        gender={proposal.insured?.gender ?? proposal.client.gender}
        smoker={proposal.insured?.smoker ?? false}
        editHref={go('data')}
      />
      {proposal.items.map((item, i) => {
        const product = productOf(item);
        const quote = cardQuoteOfItem(item);
        const common = {
          onDetails: () => setSheet({ kind: 'details', itemId: item.itemId }),
          onSwap: () => setGrid(item.itemId),
          // T3 AC-2: never the last product — ⇄ swaps it instead.
          onRemove: only ? undefined : () => { void remove(item); },
        };
        return quote ? (
          <ProductCard
            key={item.itemId}
            badge={i + 2}
            category={product?.typeLabel ?? null}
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
        <>
          <GridHead
            // ⇄ on a card chooses again in its place (its number); *+ Tambah produk* the next number.
            badge={swapping ? proposal.items.findIndex((i) => i.itemId === grid) + 2 : proposal.items.length + 2}
            adding={!swapping && proposal.items.length > 0}
            onCancel={() => setGrid(null)}
          />
          {catalogError ? <ErrorBanner {...catalogError} /> : (
            <ProductGrid
              products={catalog}
              current={swapping ? proposal.items.find((i) => i.itemId === grid)?.productId ?? null : null}
              taken={proposal.items.map((i) => i.productId)}
              full={grid === 'add' && proposal.items.length >= PROPOSAL_ITEMS_MAX}
              readOnly={readOnly}
              age={age}
              onPick={(product) => { void add(product); }}
            />
          )}
        </>
      ) : !readOnly && proposal.items.length < PROPOSAL_ITEMS_MAX && (
        <button type="button" onClick={() => setGrid('add')} data-proposal-add=""
          className="flex min-h-12 items-center justify-center gap-2 rounded-lg border-[1.5px] border-dashed border-primary/70 text-md font-bold text-primary-ink">
          <LineIcon name="plus" className="h-5 w-5" />
          {t.product.add}
        </button>
      )}

      {editor.refusal ? <ErrorBanner {...editor.refusal} /> : <SaveLine save={editor.save} conflict={editor.conflict} onRetry={editor.retry} />}

      {/*
        * T1 AC-8 (§1.3, *Proposal 3 Produk*): ***Rp 6.138.000*** / *per tahun · 1 produk* — the total per year, the
        * server's — and *Lihat proposal*, held until a product is priced.
        */}
      <FlowActionBar
        data-proposal-bar="produk"
        data-proposal-total={perYear.length > 0 ? '' : undefined}
        status={perYear.length > 0 ? perYear.map((sum) => formatMoneyInFull(sum.amountMinor, sum.currency, figures)).join(' · ') : '—'}
        sub={t.product.perYear({ n: proposal.items.length })}
      >
        <FlowBarButton disabled={!priced} describedBy={!priced ? 'proposal-view-needs' : undefined}
          onClick={() => router.push(proposalHref(proposal.id, 'pdf'))}>
          {t.product.view}
        </FlowBarButton>
        {!priced && <span id="proposal-view-needs" className="sr-only">{t.product.viewNeeds}</span>}
      </FlowActionBar>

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
