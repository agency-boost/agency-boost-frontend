'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { StepPills } from '@/components/plan/step-pills';
import { LeadPicker } from '@/components/proposal/lead-picker';
import { Button, ErrorBanner } from '@/components/ui/field';
import { FLOATING_BAR_ROOM, FloatingBar } from '@/components/ui/floating-bar';
import { LineIcon } from '@/components/ui/line-icon';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { Toast, useToast } from '@/components/ui/toast';
import { useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { ApiRequestError, toDisplayError, type ApiError } from '@/lib/api-client';
import { whatsappLink } from '@/lib/billing';
import { dayInZone, OFFICE_TIME_ZONE } from '@/lib/format';
import {
  DEFAULT_PLAN, FNA_CLIENT_HREF, fnaLeadHref, fnaPdf, readDraft, readFna, saveFna, startingAnswers, writeDraft,
  type FnaAnswers, type FnaPlan,
} from '@/lib/fna';
import { readLead, type Lead } from '@/lib/leads';
import { saveFile } from '@/lib/save-file';
import { useCan, useSession } from '@/lib/session';
import { useFnaCalculation } from './use-fna-calculation';

/**
 * **Each step's screen is fetched when it is drawn** (the bundle, 2026-11-30): ② *Pertanyaan*, ③ *Hasil* with its sheets
 * and the *Kalkulator alokasi* are each drawn only after a read — the lead, the analysis, the calculation — and loaded
 * with this module they put all four routes past 200 kB, `/fna`'s two cards and ①'s picker paying for every step. Until
 * a screen's code arrives, the skeleton that stands in for its read stands in for it.
 */
const FnaQuestions = dynamic(() => import('./fna-questions').then((m) => m.FnaQuestions), { ssr: false, loading: () => <QuestionsWait /> });
const FnaResult = dynamic(() => import('./fna-result').then((m) => m.FnaResult), { ssr: false, loading: () => <ResultWait /> });
const FnaAllocationCalculator = dynamic(
  () => import('./fna-allocation').then((m) => m.FnaAllocationCalculator), { ssr: false, loading: () => <ResultWait /> },
);

const MAIN_BUTTON = 'min-h-[52px] flex-1 rounded-pill text-lg';

/** The questions' cards while the lead and its analysis are read. */
function QuestionsWait() {
  const t = useMessages(fnaMessages).states;
  return (
    <Skeleton label={t.loading}>
      <div className="flex flex-col gap-3">{[0, 1, 2].map((i) => <div key={i} className="h-28 rounded-lg bg-card p-4"><SkeletonBar className="w-1/2" /></div>)}</div>
    </Skeleton>
  );
}

/** The result's — or the calculator's — card while it is worked out. */
function ResultWait() {
  const t = useMessages(fnaMessages).states;
  return <Skeleton label={t.loading}><div className="h-64 rounded-lg bg-card p-4"><SkeletonBar className="w-1/2" /></div></Skeleton>;
}

/** A view-only session, or a reader without the grant: every control read-only; the server refuses each write too. */
function useWrites(may: boolean): boolean {
  const { me } = useSession();
  return may && !me?.impersonationReadOnly;
}

/** **The step bar** (R8: *"✓ Klien · ✓ Pertanyaan · 3 Hasil stays on top"*): finished steps tappable. */
function FnaSteps({ at, onStep }: { at: 0 | 1 | 2; onStep: (i: number) => void }) {
  const t = useMessages(fnaMessages).steps;
  return <StepPills label={t.label} steps={[t.client, t.questions, t.result]} current={at} onStep={onStep} />;
}

/**
 * **① Klien** (`/fna/analisa`; R8: *"Lead first: step ① = the same lead picker as Proposal"*): the shared `LeadPicker`
 * — *Cari lead*, *Leads saya · Sales*, *Tambah lead baru* — and *Lanjut* to ② for the lead chosen.
 */
export function FnaClientStep({ leadId }: { leadId: string | null }) {
  const t = useMessages(fnaMessages);
  const router = useRouter();
  const writes = useWrites(useCan('fna:save'));
  const [chosen, setChosen] = useState<string | null>(leadId);
  return (
    <div className={FLOATING_BAR_ROOM} data-fna-client="">
      <div className="mb-3"><FnaSteps at={0} onStep={() => undefined} /></div>
      <LeadPicker selectedId={chosen} onSelect={(lead) => setChosen(lead.id)} onChange={() => setChosen(null)} readOnly={!writes} />
      <FloatingBar wide="pill" pillClassName="justify-end">
        <Button className={MAIN_BUTTON} disabled={!chosen} onClick={() => chosen && router.push(fnaLeadHref(chosen))}>{t.steps.next}</Button>
      </FloatingBar>
    </div>
  );
}

/**
 * **② Pertanyaan and ③ Hasil for one lead** (`/fna/analisa/[leadId]`, `?step=hasil`; P19.39-T1, T2, T3). Opens the
 * analysis saved on the lead (`GET /fna/leads/:leadId`) — or starts from what the lead's last proposal knows — and works
 * every figure out on the server as the agent types (`POST /fna/calculate`). ③ keeps the bottom bar and a floating
 * action card above it (R8 *Update 27 Nov (actions + footer)*): ***PDF*** (the three pages), ***Bagikan*** (the PDF
 * shared, or WhatsApp with the client's number), ***Simpan di lead***.
 */
export function FnaLeadFlow({ leadId, step }: { leadId: string; step: 'pertanyaan' | 'hasil' }) {
  const t = useMessages(fnaMessages);
  const router = useRouter();
  const canSave = useWrites(useCan('fna:save'));
  const canDownload = useWrites(useCan('fna:download'));
  const { toast, show } = useToast();
  const [lead, setLead] = useState<Lead | null>(null);
  const [draft, setDraft] = useState<{ answers: FnaAnswers; plan: FnaPlan } | null>(null);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [missing, setMissing] = useState(false);
  const [working, setWorking] = useState<'save' | 'pdf' | 'share' | null>(null);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [needIncome, setNeedIncome] = useState(false);
  const today = dayInZone(OFFICE_TIME_ZONE, new Date());

  useEffect(() => {
    let live = true;
    setLoadError(null);
    (async () => {
      try {
        const read = await readLead(leadId);
        if (!live) return;
        setLead(read);
        const held = readDraft(leadId);
        if (held) { setDraft(held); return; }
        try {
          const saved = await readFna(leadId);
          if (live) setDraft({ answers: saved.answers, plan: saved.plan ?? DEFAULT_PLAN });
        } catch (err) {
          if (!live) return;
          if (err instanceof ApiRequestError && err.status === 404) setDraft({ answers: startingAnswers(read), plan: DEFAULT_PLAN });
          else setLoadError(toDisplayError(err));
        }
      } catch (err) {
        if (!live) return;
        if (err instanceof ApiRequestError && err.status === 404) setMissing(true);
        else setLoadError(toDisplayError(err));
      }
    })();
    return () => { live = false; };
  }, [leadId]);

  const answers = draft?.answers ?? null;
  const plan = draft?.plan ?? DEFAULT_PLAN;
  const calcReady = !!answers && answers.cashflow.incomeMinor > 0;
  const { calc, error: calcError, retry } = useFnaCalculation(answers, plan, calcReady);
  const update = (next: { answers: FnaAnswers; plan: FnaPlan }) => { setDraft(next); writeDraft(leadId, next); };
  const showResult = step === 'hasil' && calcReady;
  const goTo = (i: number) => {
    if (i === 0) router.push(`${FNA_CLIENT_HREF}?leadId=${encodeURIComponent(leadId)}`);
    if (i === 1) router.push(fnaLeadHref(leadId));
    if (i === 2 && calcReady) router.push(fnaLeadHref(leadId, 'hasil'));
  };

  if (missing) {
    return (
      <div className="rounded-lg bg-card p-4">
        <p className="text-md text-ink">{t.states.leadMissing}</p>
        <Link href={FNA_CLIENT_HREF} className="mt-2 inline-flex min-h-11 items-center font-semibold text-primary-ink">{t.states.back}</Link>
      </div>
    );
  }
  if (loadError) {
    return <div className="flex flex-col gap-3"><ErrorBanner {...loadError} /><Button variant="secondary" onClick={() => router.refresh()}>{t.states.retry}</Button></div>;
  }
  if (!lead || !answers) return <QuestionsWait />;

  const fetchPdf = async () => {
    const blob = await fnaPdf(leadId, answers, plan);
    const name = `Financial-Needs-Analysis-${lead.name.replace(/[^\p{L}\p{N}]+/gu, '-')}-${today}.pdf`;
    return { blob, name };
  };
  const act = async (what: 'save' | 'pdf' | 'share') => {
    if (working) return;
    setWorking(what);
    setActionError(null);
    try {
      if (what === 'save') {
        const saved = await saveFna(leadId, answers, plan);
        writeDraft(leadId, null);
        setDraft({ answers: saved.answers, plan: saved.plan });
        show(t.actions.saved);
      } else if (what === 'pdf') {
        const { blob, name } = await fetchPdf();
        saveFile(blob, name);
        show(t.actions.downloaded);
      } else {
        const { blob, name } = await fetchPdf();
        const file = typeof File !== 'undefined' ? new File([blob], name, { type: 'application/pdf' }) : null;
        const text = t.actions.message({ name: lead.name });
        if (file && typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], text }).catch(() => undefined);
        } else {
          saveFile(blob, name);
          window.open(whatsappLink(lead.contact.phone, text), '_blank', 'noopener');
        }
      }
    } catch (err) {
      setActionError(toDisplayError(err));
    } finally {
      setWorking(null);
    }
  };

  return (
    <div className="max-lg:pb-40 lg:pb-24" data-fna-flow={showResult ? 'hasil' : 'pertanyaan'}>
      <div className="mb-3"><FnaSteps at={showResult ? 2 : 1} onStep={goTo} /></div>
      <div className="mb-3">
        <LeadPicker selectedId={leadId} collapsed bare onSelect={() => undefined} onChange={() => router.push(FNA_CLIENT_HREF)} readOnly />
      </div>
      {calcError && (
        <div className="mb-3 flex flex-col gap-2"><ErrorBanner {...calcError} /><Button variant="secondary" className="min-h-11 w-fit" onClick={retry}>{t.states.retry}</Button></div>
      )}
      {!showResult ? (
        <>
          <FnaQuestions answers={answers} analysis={calcReady ? calc?.analysis ?? null : null} readOnly={!canSave}
            onChange={(next) => update({ answers: next, plan })} />
          {needIncome && !calcReady && <p role="alert" className="mt-3 text-md font-semibold text-alert">{t.needIncome}</p>}
          <FloatingBar wide="pill" pillClassName="justify-end">
            <Button className={MAIN_BUTTON} onClick={() => { if (calcReady) router.push(fnaLeadHref(leadId, 'hasil')); else setNeedIncome(true); }}>
              {t.showResult}
            </Button>
          </FloatingBar>
        </>
      ) : calc?.analysis ? (
        <>
          <FnaResult name={lead.name} day={today} analysis={calc.analysis} patokan={calc.patokan} answers={answers} plan={plan}
            readOnly={!canSave} onPlan={(next) => update({ answers, plan: next })} />
          {actionError && <div className="mt-3"><ErrorBanner {...actionError} /></div>}
          <div role="group" aria-label={t.actions.label} data-fna-actions=""
            className="fixed inset-x-3 bottom-[max(calc(var(--tab-bar-space)+0.75rem),calc(env(safe-area-inset-bottom)+0.75rem))] z-[9] flex gap-1.5 rounded-lg bg-card p-1.5 shadow-modal lg:static lg:mt-4 lg:shadow-none">
            <button type="button" disabled={!canDownload || working !== null} onClick={() => { void act('pdf'); }}
              className="flex min-h-11 items-center gap-1.5 rounded-row bg-primary-50 px-3 text-base font-bold text-primary-ink disabled:opacity-40">
              <LineIcon name="ti-download" className="h-[17px] w-[17px]" />{t.actions.pdf}
            </button>
            <button type="button" disabled={!canDownload || working !== null} onClick={() => { void act('share'); }}
              className="flex min-h-11 items-center gap-1.5 rounded-row bg-primary-50 px-3 text-base font-bold text-primary-ink disabled:opacity-40">
              <LineIcon name="ti-share" className="h-[17px] w-[17px]" />{t.actions.share}
            </button>
            <Button className="min-h-11 flex-1 rounded-row text-md" disabled={!canSave || working !== null} onClick={() => { void act('save'); }}>
              {working === 'save' ? t.actions.saving : t.actions.save}
            </Button>
          </div>
        </>
      ) : (
        <ResultWait />
      )}
      <Toast toast={toast} />
    </div>
  );
}

/**
 * ***Kalkulator alokasi* alone** (`/fna/kalkulator`; R8 *Update 27 Nov (fields + entry)*: *"langsung hitung · tanpa
 * pilih klien"*): only the calculator, starting empty, worked out on the server, **never saved to a lead**.
 */
export function FnaCalculatorAlone() {
  const t = useMessages(fnaMessages);
  const [plan, setPlan] = useState<FnaPlan>(DEFAULT_PLAN);
  const { calc, error, retry } = useFnaCalculation(null, plan, true);
  if (error && !calc) return <div className="flex flex-col gap-3"><ErrorBanner {...error} /><Button variant="secondary" onClick={retry}>{t.states.retry}</Button></div>;
  if (!calc) return <ResultWait />;
  return (
    <div data-fna-calculator-alone="">
      <FnaAllocationCalculator allocation={calc.allocation} input={plan.allocation} patokan={calc.patokan} readOnly={false} alone
        onChange={(allocation) => setPlan({ ...plan, allocation })} />
    </div>
  );
}

/** ***Mau mulai dari mana?*** (`/fna`): two cards — *Analisa untuk klien* and *Kalkulator alokasi*. */
export function FnaStart() {
  const t = useMessages(fnaMessages).start;
  const card = (href: string, icon: 'ti-users' | 'ti-calculator', title: string, sub: string) => (
    <Link href={href} className="flex min-h-[80px] items-center gap-3 rounded-lg bg-card p-4 hover:bg-hover-row">
      <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-row bg-primary-50 text-primary-ink"><LineIcon name={icon} className="h-6 w-6" /></span>
      <span className="min-w-0 flex-1"><span className="block text-lg font-bold text-ink">{title}</span><span className="mt-0.5 block text-base text-muted">{sub}</span></span>
      <LineIcon name="chevronRight" className="h-6 w-6 text-primary-ink" />
    </Link>
  );
  return (
    <div data-fna-start="" className="flex flex-col gap-2.5">
      <p className="mb-1 text-row text-muted">{t.question}</p>
      {card(FNA_CLIENT_HREF, 'ti-users', t.client, t.clientSub)}
      {card('/fna/kalkulator', 'ti-calculator', t.calculator, t.calculatorSub)}
    </div>
  );
}
