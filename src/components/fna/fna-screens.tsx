'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StepPills } from '@/components/plan/step-pills';
import { LeadPicker } from '@/components/proposal/lead-picker';
import { Dialog } from '@/components/ui/dialog';
import { Button, ErrorBanner } from '@/components/ui/field';
import { FLOW_BAR_ROOM, FlowActionBar, FlowBarButton, FlowBarIconButton } from '@/components/flow/flow-action-bar';
import { LineIcon } from '@/components/ui/line-icon';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { Toast, useToast } from '@/components/ui/toast';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { ApiRequestError, toDisplayError, type ApiError } from '@/lib/api-client';
import { whatsappLink } from '@/lib/billing';
import { cn } from '@/lib/cn';
import { dayInZone, formatOfficeTime, formatShortDay, OFFICE_TIME_ZONE } from '@/lib/format';
import {
  calculateFna, DEFAULT_PLAN, FNA_CALCULATOR_HREF, FNA_CLIENT_HREF, fnaLeadHref, fnaPdf, jtNumber, readDraft, oldAnalysis, readFna, saveFna, startingAnswers, withLeadAnswers, writeDraft,
  type FnaAnswers, type FnaLimits, type FnaPlan, type FnaSaved,
} from '@/lib/fna';
import { readFnaDraft } from '@/lib/fna-draft';
import { readLead, setLeadClientAnswers, type Lead } from '@/lib/leads';
import { saveFile } from '@/lib/save-file';
import { useCan, useSession } from '@/lib/session';
import { FnaIcon } from './fna-icon';
import { questionOf, useFnaCalculation } from './use-fna-calculation';
import { useFnaDraft } from './use-fna-draft';
import { useLeaveGuard } from './use-leave-guard';

/**
 * **Each step's screen is fetched when it is drawn** (the bundle, 2026-11-30): ② *Pertanyaan*, ③ *Hasil* with its sheets
 * and the *Kalkulator alokasi* are each drawn only after a read — the lead, the analysis, the calculation — and loaded
 * with this module they put all four routes past 200 kB, `/fna`'s two cards and ①'s picker paying for every step. Until
 * a screen's code arrives, the skeleton that stands in for its read stands in for it.
 */
const FnaQuestions = dynamic(() => import('./fna-questions').then((m) => m.FnaQuestions), { ssr: false, loading: () => <QuestionsWait /> });
const FnaOldReport = dynamic(() => import('./fna-result').then((m) => m.FnaOldReport), { ssr: false, loading: () => <ResultWait /> });
const FnaResult = dynamic(() => import('./fna-result').then((m) => m.FnaResult), { ssr: false, loading: () => <ResultWait /> });
const FnaAllocationCalculator = dynamic(
  () => import('./fna-allocation').then((m) => m.FnaAllocationCalculator), { ssr: false, loading: () => <ResultWait /> },
);


/** ③'s bar below 640px: three buttons leave its words ~80px, cut to *Laporan …* — so the buttons alone, across the bar. */
const BUTTONS_ONLY_ON_PHONE = 'max-sm:[&_[data-flow-bar-status]]:hidden max-sm:[&_[data-flow-bar-actions]]:flex-1 max-sm:[&_[data-floating-bar-pill]]:pl-1.5';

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
 * — *Cari lead*, *Leads saya · Sales*, *Tambah lead baru*. *Since P19.44 (P0-0, owner 2 Dec):* **no bar** — tapping a
 * lead goes straight to ② (the same in Proposal step 1).
 */
export function FnaClientStep({ leadId }: { leadId: string | null }) {
  const router = useRouter();
  const writes = useWrites(useCan('fna:save'));
  const [chosen, setChosen] = useState<string | null>(leadId);
  return (
    <div data-fna-client="">
      <div className="mb-3"><FnaSteps at={0} onStep={() => undefined} /></div>
      <LeadPicker selectedId={chosen} onSelect={(lead) => { setChosen(lead.id); router.push(fnaLeadHref(lead.id)); }}
        onChange={() => setChosen(null)} readOnly={!writes} />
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
  /** Answers or choices not saved as a report yet: the draft (R1). */
  const [dirty, setDirty] = useState(false);
  /** The saved report as it was read: its numbers stand until something is changed (owner, 15 Dec). */
  const [report, setReport] = useState<FnaSaved | null>(null);
  const [toCalc, setToCalc] = useState(false);
  const savedWhen = useSavedWhen();
  const { savedAt, setSavedAt, failed, queue, flush, drop } = useFnaDraft(leadId, step);
  const [limits, setLimits] = useState<FnaLimits | null>(null);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [missing, setMissing] = useState(false);
  const [working, setWorking] = useState<'save' | 'pdf' | 'share' | null>(null);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [needIncome, setNeedIncome] = useState(false);
  const today = dayInZone(OFFICE_TIME_ZONE, new Date());
  const figures = useFigureLanguage();
  const jtWords = (x: number) => (Math.round(x * 10) < 0 ? `−${jtNumber(-x, figures)} jt` : `${jtNumber(x, figures)} jt`);

  // Opened at `?step=hasil` with the living costs missing (UI-288): back to ②.
  const sendBack = step === 'hasil' && !!draft && draft.answers.cashflow.livingMinor <= 0;
  useEffect(() => { if (sendBack) router.replace(fnaLeadHref(leadId)); }, [sendBack, leadId, router]);

  useEffect(() => {
    let live = true;
    setLoadError(null);
    (async () => {
      try {
        const read = await readLead(leadId);
        if (!live) return;
        setLead(read);
        // The controls' bounds and starting values are the server's (`limits`, invariant §7): from the draft's or the saved
        // analysis' answer, else from one calculation with no answers (the Kalkulator's, which every reader may ask).
        const limitsOf = async () => (await calculateFna(null, DEFAULT_PLAN)).limits;
        const held = readDraft(leadId);
        if (held) {
          const known = await limitsOf();
          if (live) { setLimits(known); setDraft(held); setDirty(true); }
          return;
        }
        // R1 (14 Dec): the draft first, then the saved report, then what the lead already knows.
        const [left, saved] = await Promise.all([
          readFnaDraft(leadId),
          readFna(leadId).catch((err) => { if (err instanceof ApiRequestError && err.status === 404) return null; throw err; }),
        ]);
        if (!live) return;
        if (left) {
          setLimits(left.limits);
          setDraft({ answers: withLeadAnswers(left.answers, read.clientAnswers, left.savedAt), plan: left.plan });
          setDirty(true);
          setSavedAt(left.savedAt);
        } else if (saved) {
          // P19.42-T4 AC-3 (OD-618): an answer Proposal ② gave since the analysis was saved wins.
          setLimits(saved.limits);
          setDraft({ answers: withLeadAnswers(saved.answers, read.clientAnswers, saved.savedAt), plan: saved.plan });
          setReport(saved);
        } else {
          const known = await limitsOf();
          if (live) { setLimits(known); setDraft({ answers: startingAnswers(read, known), plan: DEFAULT_PLAN }); }
        }
      } catch (err) {
        if (!live) return;
        if (err instanceof ApiRequestError && err.status === 404) setMissing(true);
        else setLoadError(toDisplayError(err));
      }
    })();
    return () => { live = false; };
  }, [leadId, setSavedAt]);

  const answers = draft?.answers ?? null;
  const plan = draft?.plan ?? DEFAULT_PLAN;
  const calcReady = !!answers && answers.cashflow.incomeMinor > 0;
  // UI-288: no Hasil and no PDF with *Pengeluaran hidup* 0 — its targets would all read *Cukup*.
  const livingMissing = !!answers && answers.cashflow.livingMinor <= 0;
  const resultReady = calcReady && !livingMissing;
  const seed = useMemo(() => (report ? { key: questionOf(report.answers, report.plan), calc: report } : null), [report]);
  const { calc, error: calcError, retry } = useFnaCalculation(answers, plan, calcReady, seed);
  const update = (next: { answers: FnaAnswers; plan: FnaPlan }) => { setDraft(next); writeDraft(leadId, next); setDirty(true); queue(next); };
  const showResult = step === 'hasil' && resultReady;
  // A report of the rules before 14 Dec keeps its own numbers until something is changed (owner, 15 Dec).
  const old = !dirty && report !== null && calc === report && oldAnalysis(report) !== null;
  // ③ reached from ② here: ‹ goes back to ②, which is not leaving.
  const fromQuestions = useRef(false);
  useEffect(() => { if (step === 'pertanyaan') fromQuestions.current = false; }, [step]);
  const toResult = () => { fromQuestions.current = true; router.push(fnaLeadHref(leadId, 'hasil')); };
  const guard = useLeaveGuard(dirty, (url, link) => url.pathname === fnaLeadHref(leadId)
    || (link.hasAttribute('data-flow-back') && step === 'hasil' && fromQuestions.current));
  const goTo = (i: number) => {
    if (i === 0) guard.leave(() => router.push(`${FNA_CLIENT_HREF}?leadId=${encodeURIComponent(leadId)}`));
    if (i === 1) router.push(fnaLeadHref(leadId));
    if (i === 2 && resultReady) toResult();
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
  if (!lead || !answers || !limits) return <QuestionsWait />;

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
        await drop();
        const saved = await saveFna(leadId, answers, plan);
        writeDraft(leadId, null);
        setDirty(false);
        setReport(saved);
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
      // *Simpan* failed after `drop` emptied the queue: the answers go back to the draft, so no edit is lost.
      if (what === 'save' && dirty && answers) queue({ answers, plan });
      setActionError(toDisplayError(err));
    } finally {
      setWorking(null);
    }
  };

  return (
    <div className={FLOW_BAR_ROOM} data-fna-flow={showResult ? 'hasil' : 'pertanyaan'}>
      <div className="mb-3"><FnaSteps at={showResult ? 2 : 1} onStep={goTo} /></div>
      <div className="mb-3">
        <LeadPicker selectedId={leadId} collapsed bare onSelect={() => undefined} onChange={() => guard.leave(() => router.push(FNA_CLIENT_HREF))} readOnly />
      </div>
      {calcError && (
        <div className="mb-3 flex flex-col gap-2"><ErrorBanner {...calcError} /><Button variant="secondary" className="min-h-11 w-fit" onClick={retry}>{t.states.retry}</Button></div>
      )}
      {!showResult ? (
        <>
          <FnaQuestions answers={answers} analysis={calcReady ? calc?.analysis ?? null : null} readOnly={!canSave}
            patokan={calc?.patokan ?? null} limits={limits} focusLiving={step === 'hasil' && calcReady && livingMissing}
            onChange={(next) => update({ answers: next, plan })}
            // P19.42-T4 AC-3 (OD-618): *Tentang klien* kept on the lead, so Proposal ② starts from it. A failure keeps
            // the analysis as typed: the lead answers next time.
            onClientAnswered={(answered) => { void setLeadClientAnswers(leadId, answered).catch(() => undefined); }} />
          {needIncome && !calcReady && <p role="alert" className="mt-3 text-md font-semibold text-alert">{t.needIncome}</p>}
          {/*
            * P0-0 (2 Dec): *"Bisa disisihkan 2 jt / per bulan"* + *Lihat hasil* — the live sisa, the server's, red when it is
            * minus (`tone="alert"`).
            */}
          <FlowActionBar
            status={calcReady && calc?.analysis ? (
              <>{t.bar.spare({ amount: jtWords(calc.analysis.cashflow.spareJt) })} <span className="font-semibold text-muted">{t.bar.perMonth}</span></>
            ) : undefined}
            sub={dirty ? <SavedLine savedAt={savedAt} failed={failed} icon={false} className="block truncate" /> : undefined}
            className="lg:mt-4"
            tone={calcReady && calc?.analysis && calc.analysis.cashflow.spareJt < 0 ? 'alert' : 'default'}
            data-fna-bar="pertanyaan">
            <FlowBarButton disabled={livingMissing} onClick={() => { if (calcReady) toResult(); else setNeedIncome(true); }}>
              {t.showResult}
            </FlowBarButton>
          </FlowActionBar>
        </>
      ) : calc?.analysis ? (
        <>
          {old ? (
            <FnaOldReport name={lead.name} day={dayInZone(OFFICE_TIME_ZONE, new Date(report!.savedAt))} when={savedWhen(report!.savedAt) ?? ''} report={report!} readOnly={!canSave}
              onAgain={() => { setReport(null); update({ answers, plan }); }} />
          ) : (
            <FnaResult leadId={leadId} name={lead.name} day={today} analysis={calc.analysis} patokan={calc.patokan} why={calc.why ?? {}} conclusion={calc.conclusion ?? []}
              companyName={calc.companyName ?? null} limits={limits} answers={answers} plan={plan} readOnly={!canSave}
              // *Ubah biaya hidup* left Strategi (UI-294): an old plan's own figure goes with the first change.
              onChange={(next) => update({ ...next, plan: { ...next.plan, strategy: { ...next.plan.strategy, livingMinor: null, retireAge: null } } })}
              onCalculator={() => { void flush(); setToCalc(true); }} />
          )}
          {actionError && <div className="mt-3"><ErrorBanner {...actionError} /></div>}
          {dirty ? <SavedLine savedAt={savedAt} failed={failed} className="mt-3" /> : <SavedLine savedAt={report?.savedAt ?? null} onLead className="mt-3" />}
          {/*
            * P0-0 (2 Dec): *"Laporan siap / untuk NAME"* + round *PDF* and *Bagikan* icon buttons + *Simpan di lead* — the
            * compact bar in place of 19.39's floating action card, never full width.
            */}
          <FlowActionBar role="group" aria-label={t.actions.label} data-fna-actions="" className={cn('lg:mt-4', BUTTONS_ONLY_ON_PHONE)} status={t.bar.ready} sub={t.bar.forName({ name: lead.name })}>
            <FlowBarIconButton icon="ti-download" label={t.actions.pdf} disabled={!canDownload || working !== null} onClick={() => { void act('pdf'); }} />
            <FlowBarIconButton icon="ti-share" label={t.actions.share} disabled={!canDownload || working !== null} onClick={() => { void act('share'); }} />
            <FlowBarButton className="max-sm:flex-1" disabled={!canSave || working !== null || old} onClick={() => { void act('save'); }}>
              {working === 'save' ? t.actions.saving : t.actions.save}
            </FlowBarButton>
          </FlowActionBar>
        </>
      ) : (
        <ResultWait />
      )}
      {/* R1 (14 Dec): *Keluar? Jawaban tersimpan sebagai draft.* */}
      <Dialog open={guard.asking} message={t.draft.leave} detail={t.draft.leaveDetail} confirmLabel={t.draft.go} cancelLabel={t.draft.stay}
        onCancel={guard.stay} onConfirm={() => { void flush(); guard.confirm(); }} />
      <Dialog open={toCalc} message={t.toCalc.ask} detail={t.toCalc.detail({ name: lead.name })} confirmLabel={t.toCalc.open} cancelLabel={t.toCalc.cancel}
        icon={<FnaIcon name="ti-calculator" className="h-5 w-5" />}
        note={savedWhen(savedAt ?? report?.savedAt ?? null) ? <><FnaIcon name="ti-cloud-check" className="h-4 w-4" />{t.draft.saved({ when: savedWhen(savedAt ?? report?.savedAt ?? null)! })}</> : undefined}
        onCancel={() => setToCalc(false)} onConfirm={() => { setToCalc(false); router.push(`${FNA_CALCULATOR_HREF}?leadId=${encodeURIComponent(leadId)}`); }} />
      <Toast toast={toast} />
    </div>
  );
}

/** *Tersimpan otomatis · 14 Des, 15.42* (UI-296), or that the last change is not saved yet. */
function SavedLine({ savedAt, failed = false, onLead = false, icon = true, className }: { savedAt: string | null; failed?: boolean; onLead?: boolean; icon?: boolean; className?: string }) {
  const t = useMessages(fnaMessages).draft;
  const when = useSavedWhen()(savedAt);
  if (!when && !failed) return null;
  return (
    <span role="status" data-fna-saved="" className={cn('flex items-center gap-1.5 text-sm', failed ? 'font-semibold text-alert' : 'text-muted', className)}>
      {icon && <FnaIcon name={failed ? 'alert' : 'ti-cloud-check'} className="h-4 w-4 shrink-0" />}
      {failed ? t.failed : (onLead ? t.onLead : t.saved)({ when: when! })}
    </span>
  );
}

/** A moment as *14 Des, 15.42*, in the reader's words. */
function useSavedWhen() {
  const t = useMessages(fnaMessages).draft;
  const figures = useFigureLanguage();
  return (iso: string | null) => (iso
    ? t.when({ day: formatShortDay(dayInZone(OFFICE_TIME_ZONE, new Date(iso)), {}, figures), time: formatOfficeTime(iso, OFFICE_TIME_ZONE, figures) }) : null);
}

/**
 * ***Kalkulator alokasi* alone** (`/fna/kalkulator`; R8 *Update 27 Nov (fields + entry)*: *"langsung hitung · tanpa
 * pilih klien"*): only the calculator, starting empty, worked out on the server, **never saved to a lead**. *Since 14 Dec
 * (UI-296)* with `leadId`, from that lead's Hasil: it starts from the lead's numbers — the draft, else the saved report.
 */
export function FnaCalculatorAlone({ leadId = null }: { leadId?: string | null }) {
  const t = useMessages(fnaMessages);
  const [plan, setPlan] = useState<FnaPlan>(DEFAULT_PLAN);
  const [answers, setAnswers] = useState<FnaAnswers | null>(null);
  const [name, setName] = useState('');
  const [ready, setReady] = useState(leadId === null);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  useEffect(() => {
    if (!leadId) return undefined;
    let live = true;
    (async () => {
      try {
        const [lead, from] = await Promise.all([readLead(leadId), (async () => readDraft(leadId) ?? await readFnaDraft(leadId) ?? await readFna(leadId))()]);
        if (!live) return;
        setName(lead.name);
        setAnswers(from.answers);
        setPlan(from.plan);
        setReady(true);
      } catch (err) { if (live) setLoadError(toDisplayError(err)); }
    })();
    return () => { live = false; };
  }, [leadId]);
  const { calc, error, retry } = useFnaCalculation(answers, plan, ready);
  if (loadError) return <ErrorBanner {...loadError} />;
  if (error && !calc) return <div className="flex flex-col gap-3"><ErrorBanner {...error} /><Button variant="secondary" onClick={retry}>{t.states.retry}</Button></div>;
  if (!calc) return <ResultWait />;
  return (
    <div data-fna-calculator-alone="">
      {leadId && <p className="mb-2 text-md text-muted">{t.toCalc.forLead({ name })}</p>}
      <FnaAllocationCalculator allocation={calc.allocation} input={plan.allocation} patokan={calc.patokan} why={calc.why ?? {}} limits={calc.limits} readOnly={false} alone={leadId === null}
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
