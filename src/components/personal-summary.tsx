'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Boost } from '@/components/boost';
import { ChasingCampaigns } from '@/components/campaigns/chasing-card';
import { ComingInPhaseSection } from '@/components/coming-in-phase';
import { GoalHeroCard } from '@/components/goal-hero-card';
import { RatioCard } from '@/components/ratio-card';
import { LineIcon } from '@/components/ui/line-icon';
import { TEXT_TAP } from '@/components/ui/phone';
import { LazyResponsiveSheet } from '@/components/ui/lazy-responsive-sheet';
import { TermTip } from '@/components/ui/term-tip';
import { goalWordMessages } from '@/i18n/messages/goal-words';
import { TippedGlyph } from '@/components/ui/tipped-glyph';
import { kept } from '@/i18n/kept';
import type { Language } from '@/i18n/language';
import { useFigureLanguage, useLanguage, useMessages } from '@/i18n/language-provider';
import { campaignChasingMessages } from '@/i18n/messages/campaign-chasing';
import { voiceOf, type Voice } from '@/i18n/messages/goal-words';
import { summaryMessages } from '@/i18n/messages/summary';
import type { ActivityRatios } from '@/lib/activity';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { coachingTabHref, PRONOUN_FORMS, type CoacheeSubject } from '@/lib/coaching';
import {
  formatCalendarDay, formatDecimalInput, formatMoneyUnit, formatMonth, formatNumber, formatRupiahCompact, formatShortDay, moneyPrefix,
  parseDecimal,
} from '@/lib/format';
import {
  groupDigits, millionsToMinor, minorToMillions, parseDigits, producedFrom, saveApeEstimate, saveMonthApe, toMajor, toMinor,
} from '@/lib/goals';
import { formatBenchmark, formatRatioForStatus } from '@/lib/ratio-format';
import {
  daysLeftIn,
  type ActivityTarget, type FigureSource, type Insight, type MonthRealised, type PeriodFigures, type ProductionHeld,
  type SectionChip,
  type Summary, type SummaryActivity,
} from '@/lib/summary';
import { useMediaQuery } from '@/lib/use-media-query';
import { useCan, useSession } from '@/lib/session';
import { termDefinition, termQuestion } from '@/lib/terms';
import { ErrorBanner, TextInput } from '@/components/ui/field';

/**
 * The leads section, downloaded beside the Summary's read (P19.11-T5): its cards are the Leads screen's (`LeadCard`),
 * which bring the leads client with them, and it sits below the fold — so the route's first paint stays without it
 * (`first-load.spec.ts`, P18.11-T16).
 */
const SummaryLeads = dynamic(() => import('@/components/summary-leads').then((m) => m.SummaryLeads), { ssr: false });

/**
 * The Personal Summary's cards (P10-T4 to P10-T7), drawn for whoever the page is about.
 *
 * **Two pages draw them** (P11-T7 AC-4, AC-9). `/summary` is the reader's own, in the second person,
 * with its links to the screens each figure comes from. A coaching tab's *Personal Summary* is the
 * same cards about a coachee (the agent-app prototype at `:3998-4162`, *"exact copy of the agent's own screen"*), in
 * that person's pronoun — *Her sales activity targets*, *Leads that need her*, *How she can improve* —
 * with the prototype's coaching words where it has its own (*All active leads, nearest date first*,
 * *No active leads.*). On a coachee's page a link to the reader's own screens would land on the wrong
 * person's data, so the *Goal Settings* links open that person's *Goal Setting* tab, and the rest are
 * dropped, as the prototype's coaching copy has them (its one link is `href="#"`, `:4061`).
 *
 * What differs by subject is said once, in `pageVoice`, and every string either voice writes on a
 * coachee's page uses none of ADR-0084's six words: *office*, *KPM*, *reports to*, *tagged to*,
 * *untagged*, *unassigned*.
 *
 * **Read from what other screens own, and editing none of it** (ADR-0058). The prototype's *produced*
 * figure is an input on both pages (the agent-app prototype at `:4021`, contradiction #7); here it is read-only, with
 * a marker beside it saying where it came from and for which month (ADR-0063 §5).
 *
 * **Its words are the catalogue's** (P18.10-T4, field selling; ADR-0179 §4): `i18n/messages/summary.tsx`, in the
 * reader's language (`useLanguage()`), and every figure in the reader's figures' (`useFigureLanguage()`), handed to the
 * message that holds it. A coachee is written in their pronoun's English forms (`PRONOUN_FORMS`) and is *dia* in
 * Indonesian. What the office typed — a tile's and an activity's label, a ratio's name, a lead's name, status and note —
 * is shown as typed.
 *
 * **UI V1 (2026-10-30; UI-050 – UI-057, P18.11-T7)** — the report and its `summary-mobile` and `summary-desktop` mockups
 * are the design. One section pattern (the heading outside a borderless white card); the date header and the goal card
 * with the gap inside it (UI-054); one *Target aktivitas* card (UI-050); the shared ratio card, as rows (UI-053); the
 * leads card left out on a phone while it is empty (UI-055); two columns from 1024px (UI-056); line icons, no emoji
 * (UI-057).
 */
export type SummaryView = 'month' | 'year';

/** The page's words, in the reader's language. */
type Words = typeof summaryMessages.id;

/**
 * *Monthly* · *Yearly* in English, the catalogue's source — what a page not moved yet hands its switch. A page that has
 * moved draws `useSummaryViews()`, the same two in the reader's language.
 */
export const SUMMARY_VIEWS = [
  { id: 'month', label: summaryMessages.en.views.month },
  { id: 'year', label: summaryMessages.en.views.year },
] as const;

/** The two views, *Monthly* and *Yearly*, in the reader's language (P18.10-T4): `/summary`'s switch. */
export function useSummaryViews() {
  const t = useMessages(summaryMessages);
  return [
    { id: 'month', label: t.views.month },
    { id: 'year', label: t.views.year },
  ] as const;
}

/**
 * Who a sentence is about: the reader, or a coachee in their pronoun (`Voice`, `i18n/messages/goal-words.ts`), and
 * the coachee for their links. One table, so no card can come to say *you* on a coachee's page.
 */
interface PageVoice extends Voice {
  /** The coachee the page is about; `null` on the reader's own. */
  readonly coachee: CoacheeSubject | null;
}

function pageVoice(subject?: CoacheeSubject): PageVoice {
  return { ...voiceOf(subject ? PRONOUN_FORMS[subject.pronoun] : undefined), coachee: subject ?? null };
}

/**
 * **How the page names its period** (P18.5-T11, ADR-0161 §4). The current one in the prototype's words — *This
 * month* on a card's tag, *this month* in a sentence — and a closed one by its name, *August 2026* and *in August
 * 2026*, since *this month* about August would be false.
 */
interface PeriodWords {
  /** The month or the year the page is about, by name: *Sep 2026*, *2026*. */
  named: string;
  /** The month or year is the office's current one. */
  current: boolean;
  /** A card's tag: *This month* · *This year* · *August 2026* · *2025*. */
  tag: string;
  /** In a sentence: *this month* · *this year* · *in August 2026* · *in 2025*. */
  inline: string;
}

function periodWords(summary: Summary, month: boolean, t: Words, figures: Language): PeriodWords {
  const named = month ? formatMonth(summary.month, figures) : summary.year;
  const current = month ? summary.period.currentMonth : summary.period.currentYear;
  const view = month ? 'month' : 'year';
  return {
    named,
    current,
    tag: current ? t.when.tag[view] : named,
    inline: current ? t.when.inline[view] : t.when.inNamed({ named }),
  };
}

/** Where *Goal Settings* is for this page: the reader's own screen, or the coachee's *Goal Setting* tab. */
const goalHref = (voice: PageVoice) =>
  (voice.coachee ? coachingTabHref(voice.coachee.membershipId, 'goal-setting') : '/goals');

export function SummaryCards({
  summary, view, pulse, subject, onChanged, onLeadsChanged,
}: {
  summary: Summary;
  view: SummaryView;
  /**
   * The ratio card's own read and its failure: the reader's `GET /activity/ratios`, or a coachee's
   * `GET /activity/ratios?for=` on their rung (P11-T8). **Absent where no read serves it**, and the card's slot is
   * then a sign rather than a card left out.
   */
  pulse?: { ratios: ActivityRatios | null; error: ApiError | null };
  /** The coachee the page is about; absent on the reader's own `/summary`. */
  subject?: CoacheeSubject;
  /**
   * **The page reads the Summary again** (P19.1-T4, UI-157 item 4): after the reader's own estimate is saved or deleted
   * from the goal card. The reader's own `/summary` passes it; without it the card offers no estimate.
   */
  onChanged?: () => void;
  /**
   * **The page reads the Summary again after a lead changes** (P19.11-T5 AC-1): saved, closed or deleted from the lead
   * sheet the leads section opens, or a number saved through WhatsApp — on the reader's own page and a coachee's alike.
   */
  onLeadsChanged?: () => void;
}) {
  const t = useMessages(summaryMessages);
  // *From the Campaign list*: the campaigns' words (`campaign-chasing.ts`), in the reader's language.
  const chasing = useMessages(campaignChasingMessages);
  const figures = useFigureLanguage();
  const voice = pageVoice(subject);
  const month = view === 'month';
  const numbers = month ? summary.monthly : summary.yearly;
  const when = periodWords(summary, month, t, figures);
  const actions = summary.insights.filter((card) => card.kind === 'action');
  const improve = summary.insights.filter((card) => card.kind === 'improve');
  /*
   * **Where the blocks go is the size's** (UI-121; the 2 Nov `summary-tablet` and `summary-desktop`), on the reader's own
   * page: a separate arrangement per range (the report's rules), answered before the first paint so a phone never shows
   * one frame of the laptop's order. **A coachee's Summary tab keeps SR-02's order** — Ratio → Leads → Campaign →
   * insights (P18.11-T17) — at every size: UI-121 draws `/summary` alone.
   */
  const phone = useMediaQuery('phone', { beforePaint: true });
  const tablet = useMediaQuery('tablet', { beforePaint: true });
  const arrangement = subject ? 'coachee' : phone ? 'phone' : tablet ? 'tablet' : 'desktop';
  const showNext = actions.length > 0 || improve.length === 0;
  const showImprove = improve.length > 0;

  /* What the view is about, on paper: on the screen the period pill names it (P18.5-T11). */
  const printed = <p className="hidden text-sm text-muted print:block lg:col-span-2">{when.named}</p>;

  const goal = !summary.goal.set ? (
    <PlainCard>
      <p className="text-md text-navy">
        {summary.period.currentYear
          ? t.noGoal.notYet({ who: voice, year: summary.year })
          // A year that has ended can no longer be given a goal (P18.5-T11): it is said, and nothing offers it.
          : t.noGoal.didNot({ who: voice, year: summary.year })}
      </p>
      {summary.period.currentYear && (
        <Link href={goalHref(voice)} className={cn('mt-2 inline-block font-semibold text-navy underline', TEXT_TAP)}>{t.noGoal.set({ who: voice })}</Link>
      )}
    </PlainCard>
  ) : summary.yearly.targetMinor === null ? (
    // Saved, but with no APE target to measure against — zero, or inputs that make no plan.
    <PlainCard>
      <p className="text-md text-navy">
        {summary.period.currentYear
          // *APE*'s first appearance on the page when there is no goal card, so its ⓘ is here (P18.7-T9 AC-3).
          ? t.noTarget.notYet({ who: voice, year: summary.year, tip: <TermTip term="APE" /> })
          : t.noTarget.had({ who: voice, year: summary.year, tip: <TermTip term="APE" /> })}
      </p>
      {summary.period.currentYear && (
        <Link href={goalHref(voice)} className={cn('mt-2 inline-block font-semibold text-navy underline', TEXT_TAP)}>{t.noTarget.open}</Link>
      )}
    </PlainCard>
  ) : (
    <GoalSection summary={summary} numbers={numbers} month={month} voice={voice} when={when} onChanged={onChanged} />
  );

  const targets = <TargetsSection activity={month ? summary.activity.monthly : summary.activity.yearly} when={when} voice={voice} />;

  const ratio = pulse ? (
    /*
     * **The shared ratio card, as rows** (UI-053, O-3; *Conflicts* row 151): its header inside it — *Ratio · 30 hari
     * terakhir* — the split bar and every ratio, the same figures as Activity › Ratio (the same read). No heading
     * outside it, at every size.
     */
    <RatioCard
      ratios={pulse.ratios?.ratios ?? null}
      days={pulse.ratios?.days ?? 30}
      error={pulse.error}
      className="print:break-inside-avoid"
    />
  ) : (
    <ComingInPhaseSection
      title={t.pulse.title}
      what={t.pulse.sign({ who: voice })}
      icon="bolt"
      headingClassName="text-md"
      className="px-[22px] py-[18px] print:hidden"
    />
  );

  /*
   * **Leads** — after the ratios on a phone, a tablet and a coachee's tab (SR-02, the product owner on 2026-10-31: *Mestinya
   * setelah ratio*); last in the right column on a laptop (UI-121). Left out on a phone while empty (UI-055), and on a
   * tablet too, whose blocks are the phone's (UI-121).
   */
  const leads = (
    // P19.11-T5 (UX-13): the shared lead card, the top five and *Lihat semua (N)*, the sheet over the page.
    <SummaryLeads
      leads={summary.leads}
      voice={voice}
      today={summary.today}
      hideWhenEmpty={arrangement === 'tablet'}
      onChanged={onLeadsChanged}
    />
  );

  /*
   * *Campaign yang Anda kejar* (P18.2-T7 AC-6; UI-006): the chases from the Campaign list that have not ended, each
   * opening its dialog in place; *Dari Campaign list* on a desktop only (Appendix A). About a coachee, in their
   * pronoun, as chips by title (P18.2-T9 AC-1).
   */
  const campaigns = (
    <Section
      id="summary-campaigns"
      title={t.campaigns({ who: voice })}
      meta={voice.self ? <span className="max-lg:hidden">{chasing.fromList}</span> : undefined}
    >
      <div className={cn(CARD, 'px-3.5 py-1.5')}>
        <ChasingCampaigns forMembershipId={voice.coachee?.membershipId} />
      </div>
    </Section>
  );

  const next = showNext ? <NextSection actions={actions} improve={improve} voice={voice} /> : null;
  const improving = showImprove ? <ImproveSection improve={improve} voice={voice} /> : null;

  if (arrangement === 'tablet') {
    /*
     * **A tablet** (UI-121, `summary-tablet`): the phone's blocks in two columns — the goal card and *Target aktivitas*
     * on the left, the ratio card (and the leads, when there are any) on the right — then *Langkah berikutnya* |
     * *Cara meningkatkan* side by side, then the campaigns full width. The document's order is the screen's.
     */
    return (
      <div data-summary-layout="tablet" className="grid gap-4">
        {printed}
        <div className="grid grid-cols-2 items-start gap-3">
          <div data-summary-column="left" className="grid min-w-0 gap-4">{goal}{targets}</div>
          <div data-summary-column="right" className="grid min-w-0 gap-4">{ratio}{leads}</div>
        </div>
        {(next || improving) && (
          <div data-summary-row="insights" className={cn('grid items-start gap-3', next && improving && 'grid-cols-2')}>
            {next}{improving}
          </div>
        )}
        {campaigns}
      </div>
    );
  }

  if (arrangement === 'desktop') {
    /*
     * **A laptop, 1024 and 1280** (UI-121, `summary-desktop-2026-11-02`; *Conflicts* row 153): the goal card, *Target
     * aktivitas* and the ratio card on the left; *Langkah berikutnya*, *Cara meningkatkan*, the campaigns and the leads
     * on the right — so the two columns end at about the same height (row 147). The right column keeps 300px at 1024
     * beside the rail (UI-114). Not centred: the cards' edge is the title's (UI-056).
     *
     * *Changed 2026-11-12 (P19.13-T4 AC-2, T1 AC-4; UI-195, UI-194, ADR-0252):* **the leads close the left column**, after
     * the ratio card, as they follow it on the phone — the right column was the longer by some 370px (731 beside 1,098 at
     * 1920), and UI-195 asks the two to end within about 120px; **16px between the columns** (`gap-cards`), as between
     * the cards. Drawn from 1024px only.
     */
    return (
      <div data-summary-layout="desktop" className="grid grid-cols-[minmax(0,1.4fr)_minmax(300px,1fr)] items-start gap-cards">
        {printed}
        <div data-summary-column="left" className="grid min-w-0 gap-cards">{goal}{targets}{ratio}{leads}</div>
        <div data-summary-column="right" className="grid min-w-0 gap-cards">{next}{improving}{campaigns}</div>
      </div>
    );
  }

  return (
    /*
     * **A phone** (unchanged, UI-050 and SR-02): one column — the goal, the targets, the ratios, the leads, the campaigns
     * and the next steps. **A coachee's Summary tab** keeps it at every size, two columns from 1024px as before: the goal
     * and the activity targets on the left (~60%), the ratios, the leads, the campaigns and the next steps on the right.
     */
    <div
      data-summary-layout={arrangement}
      // P19.13-T1 AC-4 (UI-194): a coachee's two columns 16px apart from 1024px, as between the cards.
      className={cn('grid gap-4', arrangement === 'coachee' && 'lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start lg:gap-cards')}
    >
      {printed}
      <div className="grid min-w-0 gap-4">{goal}{targets}</div>
      <div className="grid min-w-0 gap-4">{ratio}{leads}{campaigns}{next}{improving}</div>
    </div>
  );
}

/** A white card, borderless on the V1 surface (UI-008): 16px corners. */
const CARD = 'rounded-lg border border-card-edge bg-card';

function PlainCard({ children }: { children: ReactNode }) {
  return <div className={cn(CARD, 'px-[22px] py-[18px] print:break-inside-avoid')}>{children}</div>;
}

/**
 * **The one section pattern** (UI-050): the heading outside the card, 14px/700, with an optional ⓘ beside it and an
 * optional meta on the right; the card below it. A `<section>` named by its heading.
 */
function Section({
  id, title, info, meta, className, children,
}: {
  id: string;
  title: ReactNode;
  /** Beside the heading, outside it, so the heading's name stays its words. */
  info?: ReactNode;
  meta?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={cn('min-w-0 print:break-inside-avoid', className)}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="flex min-w-0 items-center gap-1">
          <h2 id={id} className="font-body text-md font-bold text-navy">{title}</h2>
          {info}
        </span>
        {meta && <span className="text-xs text-muted">{meta}</span>}
      </div>
      {children}
    </section>
  );
}

/**
 * **The date header and the goal card** (UI-054, UI-050).
 *
 * - **The date header**, outside and above the card in the headings' style: a calendar line icon and the day the APE is
 *   valid for — the office's latest upload for the period (`uploadedOn`), or the period's name while there is none —
 *   and on the right the days left in the current month or year after today, *sisa 1 hari bulan ini*, or that today is
 *   the last. A closed period: the date only.
 * - **The goal card** (`GoalHeroCard`): *Target vs. realisasi (APE)* and its % badge, the APE produced and the target,
 *   the bar, and — for the current period — the gap inside it: *Sisa bulan ini* | *Polis yang dibutuhkan ± 4 polis*. No
 *   separate *Selisih* card and no pace box: the behind-pace message is the *Langkah berikutnya* card's, once (UI-054).
 * - **Boost celebrating** beside the figure when the goal is reached (UI-102: goal ≥ 100%).
 *
 * **Where the figure came from is a marker, not a sentence** (ADR-0063 §5): the ⓘ beside it says whose figure it is and
 * for which month.
 *
 * **On *Bulanan* the headline is the month's realised APE, the reader's to correct** (P19.11-T4; UX-12, UXQ2's
 * default): `Rp 216,5 Jt` — the member's own figure typed over the upload, then the upload, then *Belum diunggah*
 * (`monthly.realised`) — and on their own page, for a month of a year not ended, **a tap edits it in place, in
 * millions** (`MonthApeField`); *Diubah manual* beside it while their own is in force, and under it *Kembalikan ke data
 * unggahan* — or, with nothing uploaded, *Hapus angka manual*, back to *Belum diunggah*. *Sisa bulan ini*, *Polis yang
 * dibutuhkan* and the bar are the server's, from whichever figure is in force. A coach reads the figure and the marker,
 * and changes nothing. No *Produksi diunggah…* paragraph (its sentence is in the ⓘ), no year-to-date estimate row and no
 * *(belum ada data produksi)* on *Bulanan* (UX-12); *Tahunan* keeps its year-to-date estimate, *Ubah* and *Hapus*.
 */
function GoalSection({
  summary, numbers, month, voice, when, onChanged,
}: {
  summary: Summary;
  numbers: PeriodFigures & { source: FigureSource | null } & ProductionHeld & { realised?: MonthRealised };
  month: boolean;
  voice: PageVoice;
  when: PeriodWords;
  /** The reader's own page re-reads after an estimate or a month's figure is saved (UI-157 item 4); absent, no editing. */
  onChanged?: () => void;
}) {
  const t = useMessages(summaryMessages);
  const words = useMessages(goalWordMessages);
  const language = useLanguage();
  const figures = useFigureLanguage();
  // UI-157 item 3: the Owner's and an Admin's way to the upload, which the API refuses anybody else.
  const canUpload = useCan('data_upload:upload_and_preview');
  const [editing, setEditing] = useState(false);
  const [editingMonth, setEditingMonth] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const pct = numbers.attainmentPct;
  // The year was made before this month began: the month has no target left to fill (ADR-0047).
  const madeAlready = numbers.targetMet && numbers.targetMinor === 0;
  const money = (minor: number) => formatRupiahCompact(minor, {}, figures);
  const source = numbers.source;
  const own = voice.coachee === null;
  /** *Bulanan*'s realised APE (P19.11-T4): which figure is in force, and whether an upload lies beneath it. */
  const realised = month ? numbers.realised ?? null : null;
  const manual = realised?.source === 'manual';
  /*
   * **Whose figure the APE produced is** (UI-157, ADR-0195): the office's file, the member's own estimate (the year only),
   * or nothing yet — the server's `production`, read from the figures where a reply predates it. On *Bulanan*, the
   * realised APE's own source (P19.11-T4).
   */
  const production = numbers.production
    ?? (numbers.actualMinor === null ? 'none' : source?.provenance === 'self_reported' ? 'estimate' : 'official');
  const none = realised ? realised.source === 'none' : production === 'none';
  /** The estimate the plan holds, the year to date — *Tahunan*'s, while the office holds none (OD-250). */
  const estimate = summary.yearly.production === 'estimate' ? summary.yearly.actualMinor : null;

  /**
   * **The estimate is the reader's to enter** (UI-157 item 4): their own page, the current year, and no office figure
   * for it yet — once one is held, every screen reads that instead (ADR-0195 §3). **On *Tahunan* only** since P19.11-T4
   * (UX-12): it is a year's figure, and *Bulanan*'s headline is the month's own.
   */
  const estimable = !month && own && onChanged !== undefined && summary.period.currentYear
    && summary.yearly.source.provenance === 'self_reported';
  /**
   * **The month's figure is the reader's to correct** (P19.11-T4; UX-12): their own page, a month of a year that has not
   * ended — the server refuses a locked plan (`GOAL_PERIOD_LOCKED`) and a month the office has not reached.
   */
  const { me } = useSession();
  // A support session types no month for the member (the route is `@RefuseInSupportSession`): it reads the figure only.
  const supporting = !!me?.isImpersonating;
  const monthEditable = realised !== null && own && onChanged !== undefined && summary.period.currentYear && !supporting;

  async function store(minor: number | null) {
    setBusy(true);
    setError(null);
    try {
      await saveApeEstimate(summary.year, minor);
      setEditing(false);
      onChanged?.();
    } catch (err) {
      setError(toDisplayError(err));
    } finally {
      setBusy(false);
    }
  }

  /** P19.11-T4: the month's figure, typed (sen) or cleared (`null`), then the page reads the Summary again. */
  async function storeMonth(minor: number | null) {
    setBusy(true);
    setError(null);
    try {
      await saveMonthApe(summary.year, summary.month, minor);
      setEditingMonth(false);
      onChanged?.();
    } catch (err) {
      setError(toDisplayError(err));
    } finally {
      setBusy(false);
    }
  }

  /**
   * UI-157 item 2: a helper with nothing produced counts 0 achieved, and says so — on *Tahunan*. *Bulanan* says the sum
   * alone (UX-12: no *(belum ada data produksi)*).
   */
  const counted = (value: string) => (month ? value : (
    <>
      {value}
      <span data-no-production="" className="block text-xs font-normal">{t.goal.noProduction}</span>
    </>
  ));
  const helpers = numbers.withoutProduction ?? null;

  // *The gap*, inside the card, **for the current period only** (P18.5-T11, ADR-0161 §4): about a closed one it is false.
  const facts = when.current && numbers.targetMinor !== null ? [
    {
      label: t.gap.remaining({ when: when.inline }),
      value: helpers ? counted(money(helpers.gapMinor))
        : numbers.gapMinor === null ? '—'
          : numbers.targetMet
            ? (numbers.overMinor ? t.gap.reachedOver({ sum: money(numbers.overMinor) }) : t.gap.reached)
            : money(numbers.gapMinor),
    },
    {
      label: t.gap.policiesNeeded,
      value: helpers && helpers.policiesNeeded !== null ? counted(t.gap.about({ n: helpers.policiesNeeded }))
        : numbers.policiesNeeded === null ? '—'
          : numbers.targetMet ? t.gap.none : t.gap.about({ n: numbers.policiesNeeded }),
    },
  ] as const : undefined;

  /*
   * **The card's ⓘ** (UI-157 item 1): what APE is — *APE*'s first appearance on the page, so its ⓘ follows the heading
   * (P18.7-T9 AC-3; UI-028) — and where it comes from, *APE berasal dari unggahan produksi*, which moved here from the
   * sales targets' heading; on the reader's own page, who uploads it and what to do while it is late, which moved here
   * from under the figure (P19.11-T4, UX-12). A coachee's page names no office (ADR-0084), so it says the first two.
   */
  const apeTip = [termDefinition('APE', language), t.goal.source, ...(own ? [t.goal.whoUploads] : [])].join(' ');
  const info = (
    <TippedGlyph glyph="ⓘ" name={termQuestion('APE', language)} tip={apeTip} align="fit" className="-my-1.5 ml-0.5 align-middle" />
  );

  /** *Tahunan*'s `ACHIEVED_APE` (P19.33-T1; R3): Goal Setting's number and label; `undefined` on *Bulanan*. */
  const yearApe = month ? undefined : summary.yearly.achievedApe;

  /** *Rp 120 Jt · Angka Anda* (UI-157 item 4; R3's label since P19.33-T1): lighter than the office's figure, and theirs. */
  const estimated = (minor: number, from: FigureSource | null) => (
    <span data-estimate="">
      <span className="font-semibold text-navy/75">{money(minor)}</span>
      {from?.typedBy ? (
        // A figure a coach typed keeps ADR-0183's marker, which names them (S2), and is nobody's estimate.
        <ProducedMarker words={producedFrom(from, month ? 'month' : 'year', voice.coachee?.pronoun, figures, language)} />
      ) : (
        <span className="text-base font-semibold"> · {words.produced.estimate({ who: voice })}</span>
      )}
    </span>
  );

  const textButton = cn('inline-flex min-h-11 items-center font-semibold text-navy underline lg:min-h-8', 'disabled:opacity-60');
  const estimateRow = estimable && when.current ? (
    editing ? (
      <EstimateEditor
        initial={estimate}
        busy={busy}
        onSave={(minor) => void store(minor)}
        onCancel={() => { setEditing(false); setError(null); }}
      />
    ) : estimate !== null ? (
      <span data-estimate-row="" className="flex flex-wrap items-center gap-x-3">
        <button type="button" className={textButton} disabled={busy} onClick={() => setEditing(true)}>{t.goal.estimate.edit}</button>
        <button type="button" className={textButton} disabled={busy} onClick={() => void store(null)}>{t.goal.estimate.remove}</button>
      </span>
    ) : (
      <button type="button" className={textButton} onClick={() => setEditing(true)}>{t.goal.estimate.add}</button>
    )
  ) : null;

  // The year-to-date estimate the office's figure replaced: *Tahunan*'s, beside the year it is about (P19.11-T4).
  const replaced = own && !month && production === 'official' && summary.estimateReplaced
    ? <p data-estimate-replaced="" className="text-xs">{t.goal.estimate.replaced({ date: formatShortDay(summary.estimateReplaced.uploadedOn, {}, figures) })}</p>
    : null;

  /*
   * **The way back from the reader's own month** (P19.11-T4; UX-12): to the office's upload, *↶ Kembalikan ke data
   * unggahan*; or, with none for the month, *Hapus angka manual*, back to *Belum diunggah*. The goal calculator's
   * *↶ Pakai otomatis* is the pattern.
   */
  const monthBack = monthEditable && manual && !editingMonth ? (
    <button
      type="button"
      data-month-ape-back={realised!.uploaded ? 'uploaded' : 'none'}
      className={cn(textButton, 'gap-1')}
      disabled={busy}
      onClick={() => void storeMonth(null)}
    >
      {realised!.uploaded && <LineIcon name="undo" className="h-4 w-4 shrink-0" />}
      {realised!.uploaded ? t.goal.month.revert : t.goal.month.clear}
    </button>
  ) : null;

  /*
   * **What the reader can do about it** (UI-157 items 3 and 4; rule R2; UX-12), on their own page: the way back from
   * their own month; *Tahunan*'s estimate; the Owner's and an Admin's way to the upload. Nothing at all when there is
   * nothing to say, so no empty row is left under the figure. A coachee's page says none of it — its words name no
   * office (ADR-0084), and the figures are the member's to enter.
   */
  const uploadLink = none && canUpload ? (
    // P19.21-T1 AC-9: Data upload on the current month, the search filled with the reader's name — their row shown.
    <Link
      href={`/kpm/data-upload?month=${summary.period.thisMonth}&q=${encodeURIComponent(me?.user.fullName ?? '')}`}
      className="inline-flex min-h-11 items-center font-semibold text-navy underline lg:min-h-8"
    >
      {t.goal.upload}
    </Link>
  ) : null;
  const note = own && (monthBack || estimateRow || uploadLink || replaced || error) ? (
    <>
      {monthBack}
      {estimateRow}
      {uploadLink}
      {replaced}
      {error && <ErrorBanner {...error} />}
    </>
  ) : null;

  /** *Bulanan*'s headline (P19.11-T4): the realised APE, or *Belum diunggah*; on the reader's own page, a button. */
  const monthFigure = none || numbers.actualMinor === null
    ? <span className="text-2xl font-bold">{t.goal.notUploaded}</span>
    : money(numbers.actualMinor);
  const monthAchieved = editingMonth ? (
    <MonthApeField
      initialMinor={none ? null : numbers.actualMinor}
      label={t.goal.month.field({ when: when.inline })}
      busy={busy}
      onSave={(minor) => {
        // The figure already in force, typed again, is no correction: nothing is written.
        if (minor === numbers.actualMinor && !none) setEditingMonth(false);
        else void storeMonth(minor);
      }}
      onCancel={() => { setEditingMonth(false); setError(null); }}
    />
  ) : (
    <>
      {monthEditable ? (
        <button
          type="button"
          data-month-ape=""
          aria-label={t.goal.month.edit({ sum: none || numbers.actualMinor === null ? t.goal.notUploaded : money(numbers.actualMinor) })}
          disabled={busy}
          onClick={() => { setError(null); setEditingMonth(true); }}
          className="inline-flex items-center gap-1.5 rounded-row text-left hover:bg-secondary/10 disabled:opacity-60"
        >
          {monthFigure}
          <LineIcon name="pencil" className="h-5 w-5 shrink-0" />
        </button>
      ) : monthFigure}
      {/* *Diubah manual* (UX-12): a subtle marker while the member's own figure is in force — a coach reads it too. */}
      {manual && <span data-month-ape-manual="" className="ml-1.5 align-middle text-sm font-semibold text-navy">{t.goal.month.manual}</span>}
      {!manual && !none && source && (
        <ProducedMarker words={producedFrom(source, 'month', voice.coachee?.pronoun, figures, language)} />
      )}
    </>
  );

  return (
    <section aria-labelledby="summary-goal" data-summary-goal="" className="min-w-0 print:break-inside-avoid">
      <DateHeader summary={summary} month={month} when={when} />
      <GoalHeroCard
        // The words and a glyph on the accent are navy: the shared card's rule (5.9:1).
        className="[&_button]:text-navy [&_button:hover]:bg-secondary/10"
        title={(
          <>
            <span role="heading" aria-level={2} id="summary-goal">{t.goal.title}</span>
            {info}
          </>
        )}
        percent={pct}
        achieved={realised ? monthAchieved
          : production === 'estimate' && numbers.actualMinor !== null ? estimated(numbers.actualMinor, source)
            // P19.33-T1 (R3, UI-225): *Tahunan* with nothing uploaded is the reader's own number — Rp 0 · *Angka Anda*.
            : yearApe?.source === 'own' ? estimated(yearApe.minor, source)
              : none || numbers.actualMinor === null ? (
                <span className="text-2xl font-bold">{t.goal.notUploaded}</span>
              ) : (
                <>
                  {money(numbers.actualMinor)}
                  {source && (
                    <ProducedMarker words={producedFrom(source, month ? 'month' : 'year', voice.coachee?.pronoun, figures, language)} />
                  )}
                  {/* R3's label for the office's figure, in the estimate's light weight. */}
                  {yearApe?.source === 'uploaded' && <span className="text-base font-semibold"> · {t.goal.uploaded}</span>}
                </>
              )}
        target={madeAlready
          ? <span className="block text-base">{when.current ? t.goal.madeAlready({ who: voice }) : t.goal.madeBefore({ who: voice, named: when.named })}</span>
          : numbers.targetMinor !== null ? t.goal.ofTarget({ sum: money(numbers.targetMinor) }) : undefined}
        note={note}
        facts={facts}
        aside={pct !== null && pct >= 100 ? <Boost pose="celebrating" size={96} /> : undefined}
      />
    </section>
  );
}

/**
 * ***Isi produksi sementara*** (P19.1-T4, UI-157 item 4): the APE produced so far this year, as the reader estimates it —
 * one field on the goal card, its every digit grouped as it is typed, the currency mark beside it, and *Simpan* ·
 * *Batal*. The same value Goal Settings shows as *APE yang sudah dicapai tahun ini* (ADR-0195 §1). 16px, so iOS does
 * not zoom; a numeric keyboard.
 */
function EstimateEditor({ initial, busy, onSave, onCancel }: {
  initial: number | null; busy: boolean; onSave: (minor: number) => void; onCancel: () => void;
}) {
  const t = useMessages(summaryMessages);
  const figures = useFigureLanguage();
  const [typed, setTyped] = useState(initial === null ? '' : groupDigits(toMajor(initial), figures));
  const major = parseDigits(typed);
  return (
    <form
      data-estimate-editor=""
      className="flex w-full flex-wrap items-center gap-2"
      onSubmit={(e) => { e.preventDefault(); if (major > 0) onSave(toMinor(major)); }}
    >
      <label htmlFor="summary-estimate" className="w-full font-semibold">{t.goal.estimate.label}</label>
      <span className="inline-flex h-11 min-w-0 flex-1 items-center gap-1.5 rounded-pill border-[1.5px] border-line bg-card px-3.5 focus-within:ring-2 focus-within:ring-secondary">
        <span aria-hidden="true" className="font-bold text-muted">{moneyPrefix(figures)}</span>
        <input
          id="summary-estimate"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          value={typed}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, '');
            setTyped(digits === '' ? '' : groupDigits(parseDigits(digits), figures));
          }}
          className="w-full min-w-0 bg-transparent text-right font-bold text-ink outline-none [font-size:16px]"
        />
      </span>
      <button
        type="submit"
        disabled={busy || major <= 0}
        className="inline-flex h-11 items-center rounded-pill !bg-secondary px-4 font-bold !text-secondary-contrast disabled:opacity-60"
      >
        {t.goal.estimate.save}
      </button>
      <button type="button" onClick={onCancel} className="inline-flex h-11 items-center px-2 font-semibold text-navy underline">
        {t.goal.estimate.cancel}
      </button>
    </form>
  );
}

/**
 * **The month's realised APE, edited in place in millions** (P19.11-T4; UX-12, UXQ2's default): the headline becomes one
 * field — the currency's mark before it, the *juta*'s after it, the figure in force already in it (*216,5*) and selected
 * — that takes a comma or a point (`parseDecimal`, as every decimal field does). **Enter or leaving it saves; Escape
 * puts the headline back**; nothing typed is no change. A figure that is no number, or below 0, is said under it and the
 * field stays. 16px, so iOS does not zoom; the decimal keypad.
 */
function MonthApeField({ initialMinor, label, busy, onSave, onCancel }: {
  initialMinor: number | null; label: string; busy: boolean; onSave: (minor: number) => void; onCancel: () => void;
}) {
  const t = useMessages(summaryMessages);
  const figures = useFigureLanguage();
  const [typed, setTyped] = useState(initialMinor === null ? '' : formatDecimalInput(minorToMillions(initialMinor), figures));
  const [invalid, setInvalid] = useState(false);
  // Enter, Escape or a save already answered this field: the blur that follows says nothing more.
  const settled = useRef(false);
  // A save the server refused leaves the field open: it may be sent again.
  useEffect(() => { if (!busy) settled.current = false; }, [busy]);
  const errorId = useId();
  // The *juta*'s mark in the figures' language — *Jt*, *M* — read off the compact formatter's own header unit.
  const unit = formatMoneyUnit('jt', figures).replace(`${moneyPrefix(figures)} `, '');

  function commit() {
    if (settled.current || busy) return;
    if (typed.trim() === '') { settled.current = true; onCancel(); return; }
    const millions = parseDecimal(typed);
    if (!Number.isFinite(millions) || millions < 0) { setInvalid(true); return; }
    settled.current = true;
    onSave(millionsToMinor(millions));
  }

  return (
    <span data-month-ape-field="" className="inline-block align-middle">
      <TextInput
        type="text"
        inputMode="decimal"
        autoComplete="off"
        autoFocus
        aria-label={label}
        aria-describedby={invalid ? errorId : undefined}
        invalid={invalid}
        readOnly={busy}
        prefix={moneyPrefix(figures)}
        suffix={unit}
        value={typed}
        className="w-44 max-w-full text-base font-bold"
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          settled.current = false;
          setInvalid(false);
          setTyped(e.target.value.replace(/[^\d.,]/g, ''));
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); commit(); }
          if (e.key === 'Escape') { e.preventDefault(); settled.current = true; onCancel(); }
        }}
        onBlur={commit}
      />
      {invalid && (
        <span id={errorId} role="alert" className="mt-1 block text-sm font-semibold">
          {t.goal.month.invalid({ example: formatDecimalInput(216.5, figures) })}
        </span>
      )}
    </span>
  );
}

/** The provenance marker (ADR-0063 §5): an ⓘ line icon, its words on hover, focus and tap. */
function ProducedMarker({ words }: { words: string }) {
  return (
    <TippedGlyph
      glyph={<LineIcon name="info" className="h-4 w-4" />}
      name={words}
      tip={words}
      align="fit"
      className="ml-1 align-middle [&_button]:font-normal"
    />
  );
}

/** *30 Okt 2026* · *sisa 1 hari bulan ini* (UI-054): above the goal card, outside it. */
function DateHeader({ summary, month, when }: { summary: Summary; month: boolean; when: PeriodWords }) {
  const t = useMessages(summaryMessages);
  const figures = useFigureLanguage();
  const span = month ? 'month' : 'year';
  const uploaded = month ? summary.uploadedOn?.month : summary.uploadedOn?.year;
  const left = when.current ? daysLeftIn(summary.today, span) : null;
  return (
    <div data-date-header="" className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <p className="flex items-center gap-1.5 text-md font-bold text-navy">
        <LineIcon name="calendar" className="h-4 w-4" />
        {uploaded ? formatCalendarDay(uploaded, figures) : when.named}
      </p>
      {left !== null && (
        <p className="text-xs text-muted">{left === 0 ? t.dateHeader.lastDay[span] : t.dateHeader.daysLeft[span]({ n: left })}</p>
      )}
    </div>
  );
}

/**
 * The three columns, in the cascade's words (ADR-0160 §4, 2026-10-26) — the same three stages `/goals` names, kept
 * English in both languages (§A.6; UI-006).
 */
const TARGET_LABEL: Record<ActivityTarget['key'], string> = {
  leads: kept('Set appointment'),
  appointments: kept('Sales meeting'),
  closings: kept('Submission polis'),
};

/**
 * ***Target aktivitas penjualan Anda*** (UI-050, UI-056; P10-T5): **one white card**.
 *
 * - **Top**: three columns split by a 1px line — *Set appointment · Sales meeting · Submission polis* — each its 12px
 *   label (it may wrap), *1 / 40* (22px/700 and 12px grey) and a 6px bar, the numbers in line however the labels wrap.
 *   The targets are the cascade run on the period's APE target (ADR-0056); **no target is said, not divided by** (F-25).
 * - **Below a divider, the office's summary tiles, collapsed at every size** (ADR-0064; UI-121, *Conflicts* row 147): on
 *   a phone one split row, *Aktivitas Recruitment 1 ›* | *Aktivitas Development 2 ›*; from 768px the same two as 44px
 *   rows, one under the other. Each opens its list in a sheet.
 * - **The heading's meta is the total** — *6 aktivitas bulan ini*, the sum of the rows beneath it (UI-052 (c)) — and its
 *   ⓘ says **where the policies come from**: *Submission polis* is what was logged (UI-052 (a)); where APE comes from is
 *   the goal card's ⓘ since UI-157. **No grey helper line** (*Dari Goal Settings — …*) at any size (UI-121).
 */
function TargetsSection({ activity, when, voice }: { activity: SummaryActivity; when: PeriodWords; voice: PageVoice }) {
  const t = useMessages(summaryMessages);
  const figures = useFigureLanguage();
  const [open, setOpen] = useState<string | null>(null);
  const tip = t.targets.source({ who: voice });
  const opened = activity.sections.find((section) => section.code === open) ?? null;
  return (
    <Section
      id="summary-targets"
      title={t.targets.title({ who: voice })}
      info={<TippedGlyph glyph={<LineIcon name="info" className="h-4 w-4" />} name={tip} tip={tip} align="fit" />}
      meta={(
        <span data-activity-total="">
          {t.targets.total({
            strong: (words) => <strong className="font-bold text-navy">{words}</strong>,
            count: formatNumber(activity.total, {}, figures),
            n: activity.total,
            when: when.inline,
          })}
        </span>
      )}
    >
      <div className={cn(CARD, 'overflow-hidden')}>
        <div className="grid grid-cols-3 px-0.5 py-3 lg:px-1 lg:py-3.5">
          {activity.targets.map((target) => <TargetColumn key={target.key} target={target} when={when} />)}
        </div>
        {activity.sections.length > 0 && (
          <div data-breakdown="collapsed" className="grid grid-cols-2 border-t border-divider md:grid-cols-1">
            {activity.sections.map((section) => (
              <button
                key={section.code}
                type="button"
                aria-haspopup="dialog"
                onClick={() => setOpen(section.code)}
                className={cn(
                  'flex min-h-12 min-w-0 items-center justify-between gap-1.5 px-3 text-left hover:bg-hover-row',
                  // A phone: one split row (unchanged). From 768px: 44px rows, one under the other (UI-121).
                  'max-md:[&:nth-child(even)]:border-l max-md:[&:nth-child(even)]:border-divider max-md:[&:nth-child(n+3)]:border-t max-md:[&:nth-child(n+3)]:border-divider',
                  'md:min-h-11 md:px-3.5 md:[&+&]:border-t md:[&+&]:border-divider',
                )}
              >
                <span className="min-w-0 text-xs text-muted md:text-md md:text-navy">{t.targets.section({ label: section.label })}</span>
                <span className="flex shrink-0 items-center gap-0.5 text-xl font-bold text-navy md:text-md">
                  {formatNumber(section.total, {}, figures)}
                  <LineIcon name="chevronRight" className="h-4 w-4 text-signal-grey" />
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
      {opened && (
        <LazyResponsiveSheet open title={t.targets.section({ label: opened.label })} onClose={() => setOpen(null)}>
          <BreakdownRows rows={opened.rows} />
        </LazyResponsiveSheet>
      )}
    </Section>
  );
}

/** A summary tile's rows: each activity as the office named it, and its count. */
function BreakdownRows({ rows }: { rows: SectionChip['rows'] }) {
  const figures = useFigureLanguage();
  return (
    <ul>
      {rows.map((row) => (
        <li key={row.code} className="flex items-baseline justify-between gap-3 py-0.5 text-base text-navy">
          <span className="min-w-0">{row.label}</span>
          <span className="font-semibold tabular-nums">{formatNumber(row.count, {}, figures)}</span>
        </li>
      ))}
    </ul>
  );
}

/** One of the three columns: its label, *1 / 40* and its bar — or why there is no bar. */
function TargetColumn({ target, when }: { target: ActivityTarget; when: PeriodWords }) {
  const t = useMessages(summaryMessages);
  const figures = useFigureLanguage();
  const label = TARGET_LABEL[target.key];
  const pct = target.attainmentPct;
  return (
    <div data-target={target.key} className="flex min-w-0 flex-col justify-between gap-1.5 px-2.5 [&+&]:border-l [&+&]:border-divider">
      <span className="text-xs text-muted">{label}</span>
      <div>
        <p className="text-[1.375rem] font-bold leading-tight tabular-nums text-navy">
          {formatNumber(target.logged, {}, figures)}
          {target.target !== null && target.target > 0 && (
            <span className="text-xs font-normal text-muted"> / {formatNumber(target.target, {}, figures)}</span>
          )}
        </p>
        {target.target === null ? (
          <span className="mt-1 block text-xs text-muted">{t.targets.noTarget}</span>
        ) : target.target === 0 ? (
          <span className="mt-1 block text-xs text-muted">{t.targets.nothingMore({ when: when.inline })}</span>
        ) : (
          <div
            role="progressbar"
            aria-label={t.targets.against({ label })}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(100, pct ?? 0)}
            aria-valuetext={t.targets.progress({ logged: target.logged, target: target.target })}
            className="mt-1.5 h-1.5 overflow-hidden rounded bg-secondary/10"
          >
            <div className="h-full rounded bg-secondary" style={{ width: `${Math.min(100, pct ?? 0)}%` }} />
          </div>
        )}
      </div>
    </div>
  );
}

/** A screen an insight names, as the link to it: its words the sentence's, in the reader's language. */
function screenLink(href: string, words: string) {
  return <Link href={href} className="font-semibold text-navy underline">{words}</Link>;
}

/**
 * The sentence for a card. Every number in it is one the server read, from a registered metric; a day and a ratio are
 * written here, in the figures' language, and handed to the message.
 *
 * About a coachee the sentence is in their pronoun and links nowhere: *Log Activity*, *Leads
 * Management* and *Activity Ratios* are the reader's own screens, and would open the reader's data.
 */
function insightText(card: Insight, voice: PageVoice, t: Words, figures: Language, language: Language): ReactNode {
  const strong = (words: string) => <strong>{words}</strong>;
  /** A screen the sentence names, as a link to it — on the reader's own page only. */
  const linkTo = (href: string) => (words: string) => screenLink(href, words);
  const say = t.insights;
  switch (card.rule) {
    case 'NOTHING_LOGGED': {
      const { lastLoggedOn, windowDays } = card.facts;
      if (lastLoggedOn === null) {
        return voice.self ? say.neverOwn({ link: linkTo('/activity/log') }) : say.neverTheirs({ who: voice });
      }
      const date = formatShortDay(lastLoggedOn, {}, figures);
      return voice.self
        ? say.quietSinceOwn({ windowDays, date, link: linkTo('/activity/log') })
        : say.quietSinceTheirs({ who: voice, windowDays, date });
    }
    case 'BEHIND_PACE':
      return say.behindPace({
        who: voice,
        strong,
        closings: card.facts.closingsLast30Days,
        target: card.facts.closingTarget,
        perWeek: card.facts.neededPerWeek,
        weeksLeft: card.facts.weeksLeft,
      });
    case 'LEAD_OVERDUE':
      return say.leadOverdue({
        who: voice,
        strong,
        name: card.facts.name,
        overdueDays: card.facts.overdueDays,
        others: card.facts.others,
        link: voice.self ? linkTo('/leads') : null,
      });
    case 'LEAD_NEGLECTED':
      return say.leadNeglected({ strong, name: card.facts.name, others: card.facts.others });
    case 'RATIO_BELOW':
      return say.ratioBelow({
        who: voice,
        strong,
        label: card.facts.label,
        value: formatRatioForStatus(card.facts.value, card.facts.displayUnit, card.facts.benchmark, 'alert', figures, language),
        benchmark: formatBenchmark(card.facts.benchmark, card.facts.displayUnit, figures, language),
        link: voice.self ? linkTo('/activity/ratio') : null,
      });
    case 'RATIO_STRENGTH':
      return say.ratioStrength({
        strong,
        label: card.facts.label,
        value: formatRatioForStatus(card.facts.value, card.facts.displayUnit, card.facts.benchmark, 'success', figures, language),
        benchmark: formatBenchmark(card.facts.benchmark, card.facts.displayUnit, figures, language),
      });
  }
}

/**
 * *What to do next* and *How you can improve your performance* (the agent-app prototype at `:3233-3262`, P10-T7) —
 * *How she can improve* about a coachee (`:4149`): **named rules over the member's own numbers**
 * (ADR-0060, D-02), **badged as the prototype badges them**.
 *
 * Both wear *AI-powered* — *Berbasis AI* — at the client's request of 2026-10-01 (ADR-0069, amending ADR-0063 §6). What
 * the cards are has not changed: every suggestion is one of ADR-0060's fixed rules, worked out on read, and nothing is
 * generated or learned. The manual says so. No item names its rule on screen (ADR-0063 §6): `insights[].rule` stays in
 * the payload, for the tests and for coaching.
 *
 * **UI V1** (UI-050, UI-054): each a section with its heading outside the card and the badge — a solid navy pill, in
 * sentence case — on the right; the behind-pace message is said here and nowhere else on the page (UI-054). The server
 * picks at most four in a fixed priority; a card with nothing in it is not drawn, and when no rule fired the page says
 * so rather than going quiet.
 */
/** The AI-powered badge, a solid navy pill in sentence case (UI-050). */
function AiBadge() {
  const t = useMessages(summaryMessages);
  return <span className="whitespace-nowrap rounded-pill bg-secondary px-2 py-0.5 text-xs font-semibold text-secondary-contrast">{t.insights.badge}</span>;
}

/** *Langkah berikutnya*: the action cards, or — when no rule fired at all — that nothing asks for anything. */
function NextSection({ actions, improve, voice }: { actions: Insight[]; improve: Insight[]; voice: PageVoice }) {
  const t = useMessages(summaryMessages);
  if (actions.length === 0 && improve.length > 0) return null;
  return (
    <Section id="summary-next" title={t.insights.next} meta={<AiBadge />}>
      <div className={cn(CARD, 'px-3.5 py-3')}>
        {actions.length === 0 ? (
          <p className="text-base text-navy">
            {voice.self ? t.insights.quietOwn : t.insights.quietTheirs({ who: voice })}
          </p>
        ) : actions.length === 1 ? (
          <InsightBody card={actions[0]} voice={voice} />
        ) : (
          <ol className="flex flex-col gap-2.5">
            {actions.map((card, i) => (
              <li key={card.rule} className="flex items-start gap-2.5">
                <span aria-hidden="true" className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-2xs font-bold text-secondary-contrast">{i + 1}</span>
                <InsightBody card={card} voice={voice} />
              </li>
            ))}
          </ol>
        )}
      </div>
    </Section>
  );
}

/** *Cara meningkatkan performa Anda*: the improve cards, when a rule fired. */
function ImproveSection({ improve, voice }: { improve: Insight[]; voice: PageVoice }) {
  const t = useMessages(summaryMessages);
  if (improve.length === 0) return null;
  return (
    <Section
      id="summary-improve"
      title={voice.self ? t.insights.improveOwn : t.insights.improveTheirs({ who: voice })}
      meta={<AiBadge />}
    >
      <ul className={cn(CARD, 'flex flex-col gap-3 px-3.5 py-3')}>
        {improve.map((card) => (
          <li key={card.rule}>
            <InsightBody card={card} voice={voice} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

function InsightBody({ card, voice }: { card: Insight; voice: PageVoice }) {
  const t = useMessages(summaryMessages);
  const language = useLanguage();
  const figures = useFigureLanguage();
  return <p className="min-w-0 text-base leading-normal text-navy">{insightText(card, voice, t, figures, language)}</p>;
}
