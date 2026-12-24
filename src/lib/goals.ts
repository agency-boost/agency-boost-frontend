import type { AchievedApe } from './achieved-ape';
import { api } from '@/lib/api-client';
import { PRONOUN_FORMS, type Pronoun } from '@/lib/coaching';
import { messagesIn } from '@/i18n/catalogue';
import { DEFAULT_LANGUAGE, SOURCE_LANGUAGE, type Language } from '@/i18n/language';
import { goalWordMessages, voiceOf } from '@/i18n/messages/goal-words';
import { formatMonth, formatNumber, RUPIAH_PER_UNIT, toMajor, toMinor } from '@/lib/format';

/**
 * An agent's agreed plan for a period (P8).
 *
 * **Money is IDR sen everywhere, and the field names say so.** `Rp 500,000,000` is
 * `500_000_000_00`. The suffix is not decoration: the prototype's own formatter takes major units,
 * and one mixed-unit field is a hundredfold error that nobody notices until a target is wrong by
 * two orders of magnitude.
 */

export type GoalMode = 'direct' | 'from_savings';

/** What was agreed, frozen at save time. **Never what a screen renders** — see `projected`. */
export interface GoalSnapshot {
  monthlyApeTargetMinor: number;
  policiesPerMonth: number;
  appointmentsPerMonth: number;
  leadsPerMonth: number;
}

/** What the inputs mean **today**, recomputed by the server on every read. */
export interface GoalProjection {
  annualApeTargetMinor: number;
  apeAchievedMinor: number;
  remainingApeMinor: number;
  monthlyApeTargetMinor: number;
  policiesPerMonth: number;
  /** One decimal — `1.4` for six a month — and a whole figure whole (ADR-0160 §5). The other two are whole. */
  policiesPerWeek: number;
  appointmentsPerMonth: number;
  appointmentsPerWeek: number;
  leadsPerMonth: number;
  leadsPerWeek: number;
  /** The annual target is reached, so every figure above is zero (ADR-0047). */
  targetMet: boolean;
}

/** The six inputs the five cards collect. */
export interface GoalInputs {
  mode: GoalMode;
  annualApeTargetMinor: number;
  savingsTargetMinor: number;
  commissionRatePct: number;
  /**
   * `null` means **use the office's calendar**, and it is what to send unless the agent typed over
   * the figure.
   *
   * Sending the number back would store it, and a stored divisor goes stale: a plan saved in
   * January with 11.9 months left would still claim 11.9 in October, and a monthly target a fifth
   * of the truth (client PRD §17).
   */
  monthsLeft: number | null;
  /**
   * **The APE produced the member typed, while it is the figure in force** (P19.8-T5; ADR-0230): `null` means **use the
   * automatic figure** — the office's year to date, or nothing while it holds none — as `monthsLeft`'s `null` means the
   * office's calendar. A figure typed over the office's is in force while it is the newer of the two; Goal Settings'
   * *Pakai otomatis* puts `null` back, and saved, `null` clears the typed figure on the server.
   */
  apeAchievedMinor: number | null;
  caseSizeMinor: number;
  leadsToApptPct: number;
  closingRatePct: number;
}

/**
 * The APE a plan is measured against, and whose figure it is (P9-T6): the carrier's year-to-date
 * figure once the office holds one — imported or corrected by hand — and the agent's own until then.
 */
export interface GoalAchieved {
  minor: number;
  /** `self_reported` is typed in the app, not uploaded — by the member, or by whoever coaches them (`typedBy`). */
  provenance: 'imported' | 'corrected' | 'self_reported';
  /** The month whose year-to-date figure it is; `null` for the agent's own. */
  month: string | null;
  /** Who typed a `self_reported` figure, when it was not the member — a coach (S2). Absent otherwise. */
  typedBy?: { membershipId: string; name: string | null };
}

/**
 * The two conversion assumptions as the subject actually logged them over the last 30 days
 * (ADR-0055, P10-T9). Proportions; `null` is not enough data. Read only — nothing is filled in.
 */
export interface GoalMeasured {
  from: string;
  to: string;
  days: number;
  leadToAppointmentRate: number | null;
  closingRate: number | null;
}

/**
 * **The office's own year to date for the plan's year** (P19.8-T5; ADR-0230 §1, §4): the automatic figure Goal Settings
 * prefills, marks *⚡ Otomatis · per {month}* and puts back with *Pakai otomatis*, whichever figure is in force.
 */
export interface GoalOfficial {
  minor: number;
  provenance: 'imported' | 'corrected';
  /** `YYYY-MM`: the latest month the year to date reads. */
  month: string;
}

export interface Goal extends Omit<GoalInputs, 'monthsLeft' | 'apeAchievedMinor'> {
  period: string;
  /** **The figure the plan stores as typed** — the member's, or a coach's while the office held none; 0 is nothing typed. */
  apeAchievedMinor: number;
  /**
   * What `projected` is computed from: on the member's own plan **the newer of the typed figure and the office's**
   * (ADR-0230 §6). `apeAchievedMinor` stays the typed figure either way.
   */
  achieved: GoalAchieved;
  /**
   * **The office's own figure, whichever is in force** (ADR-0230 §4); `null` while it holds none. Absent from a reply
   * that predates it, where an office figure in `achieved` is read as the automatic one (`automaticOf`).
   */
  official?: GoalOfficial | null;
  /**
   * **`ACHIEVED_APE` for the year** (P19.33-T1; R3, ADR-0292 §1): the number and its label the Summary's *Tahunan* and
   * the Unit Dashboard's *Tahun ini* read too. Optional for a fixture about something else; the API always sends it.
   */
  achievedApe?: AchievedApe;
  /** The figure **in force** — derived from the office's calendar unless it was overridden. */
  monthsLeft: number;
  /** Whether the figure above is the agent's own choice or the office's calendar. */
  monthsLeftIsOverride: boolean;
  /** **The office's calendar months, typed over or not** (2026-12-23): what *Pakai sesuai kalender* names and puts back. */
  calendarMonthsLeft: number;
  snapshot: GoalSnapshot;
  /** `null` when the stored inputs cannot produce a plan — the screen says which of them. */
  projected: GoalProjection | null;
  /** What a saved plan was first counted against — a record; nothing on screen reads it (ADR-0163). */
  cascadeMapping: { leadsCode: string; appointmentsCode: string; closingsCode: string };
  /**
   * **What the plan's three columns count today**: the office's activity binding (ADR-0163), each stage a list of
   * codes. The *Activity #n* chips are drawn from it.
   */
  cascadeBinding: { leads: string[]; appointments: string[]; closings: string[] };
  /**
   * The subject's own rates over the last 30 days. Kept in the payload and no longer on the screen
   * (ADR-0063 §7). **`null` when the subject is not the reader** (D-rates, P11-T7 AC-10): a
   * downline's measured rates left that unaudited read, and the coachee's own read keeps them. No
   * screen draws them, so nothing on one waits for them.
   */
  measured: GoalMeasured | null;
  savedAt: string | null;
  /** Differing from the reader's own membership is a leader's goal-setting (ADR-0046). */
  savedByMembershipId: string | null;
}

/**
 * `?for=<membershipId>`, or nothing.
 *
 * Appended with `+`, never interpolated: the API-consumer gate reads path **literals** out of each
 * call, and an interpolation at the end of one reads as part of the path.
 */
const forWhom = (membershipId?: string) =>
  (membershipId ? `?for=${encodeURIComponent(membershipId)}` : '');

/**
 * The goal, or the office's defaults when there is none. Nothing is written by reading.
 *
 * `membershipId` reads **somebody else's** — a downline, a unit member, or anybody in the office,
 * as §3.6 allows; on screen, the coaching Goal Setting tab's coachee (P11-T7). Outside the reader's
 * grant it is a 404, never a 403, and its `measured` is `null` (D-rates).
 */
export const readGoal = (period: string, membershipId?: string) =>
  api<Goal>(`/goals/${period}` + forWhom(membershipId));

/**
 * `?for=<membershipId>&session=<sessionId>`: a leader's save from inside a coaching session.
 * Appended with `+`, as `forWhom` is.
 */
const inSession = (membershipId: string, sessionId: string) =>
  `?for=${encodeURIComponent(membershipId)}&session=${encodeURIComponent(sessionId)}`;

/**
 * The whole plan, in one write: five cards are one agreement, not five edits.
 *
 * Saving somebody else's makes it **their** goal immediately — there is no acceptance step
 * (ADR-0046) — the record names who saved it, and they are notified.
 *
 * **`sessionId`** is the coaching session's Goal card (ADR-0075, P11-T8 AC-4): the leader's own open
 * session with that coachee. Every save made through one session reaches the coachee as **one**
 * notice, in-app at the first save and kept current by the later ones, emailed once when the session
 * is finalized. The server answers 404 when it is not the leader's open session with that coachee,
 * and `COACHING_SESSION_FINALIZED` once it is finalized. Without it, each save is its own notice.
 */
export const saveGoal = (period: string, inputs: GoalBody, membershipId?: string, sessionId?: string) =>
  api<Goal>(
    `/goals/${period}` + (membershipId && sessionId ? inSession(membershipId, sessionId) : forWhom(membershipId)),
    { method: 'PUT', body: inputs },
  );

/**
 * **The member's own estimate of the APE produced so far this year** (P19.1-T4, UI-157 item 4; ADR-0195 §2): the
 * Summary's *Isi produksi sementara*, *Ubah* and *Hapus* — `null` is *Hapus*. One value with Goal Settings' *APE yang
 * sudah dicapai tahun ini*. The reader's own plan only: no `for`. The server answers the plan, as a read does; `404`
 * without a saved one.
 */
export const saveApeEstimate = (period: string, apeAchievedMinor: number | null) =>
  api<Goal>(`/goals/${period}/ape-estimate`, { method: 'PUT', body: { apeAchievedMinor } });

/** **`PUT /goals/:period/ape-month`'s answer** (P19.11-T4; UX-12): the month, and the figure now stored for it. */
export interface GoalMonthApe {
  period: string;
  /** `YYYY-MM`. */
  month: string;
  /** IDR sen, and when it was typed; `null` once cleared. */
  manual: { minor: number; typedAt: string } | null;
}

/**
 * **A month's APE, typed by the member over the office's upload** (P19.11-T4; UX-12, UXQ2's default): the Summary's
 * headline on *Bulanan*, edited in place in millions — in force over the upload on the member's own Summary until they
 * clear it with `null` (*Kembalikan ke data unggahan*, or back to *Belum diunggah*). The reader's own plan only: no
 * `for`. `period` is the plan's year, `month` one of its months up to the office's current one; `404` without a saved
 * plan, `GOAL_PERIOD_LOCKED` for a year that has ended.
 */
export const saveMonthApe = (period: string, month: string, apeAchievedMinor: number | null) =>
  api<GoalMonthApe>(`/goals/${period}/ape-month`, { method: 'PUT', body: { month, apeAchievedMinor } });

/**
 * **Millions, as the Summary's headline takes a month's APE** (P19.11-T4; UXQ2's default: typed in millions, *216,5* is
 * Rp 216.500.000), to IDR sen — rounded to the whole rupiah, as every sum is held — and back. One *juta*, read from the
 * compact formatter's own table (`RUPIAH_PER_UNIT.jt`), never a second `1e6`.
 */
export const millionsToMinor = (millions: number) => toMinor(Math.round(millions * RUPIAH_PER_UNIT.jt));
export const minorToMillions = (minor: number) => toMajor(minor) / RUPIAH_PER_UNIT.jt;

/**
 * **A plan worked out and not saved** (P18.11-T5, UI V1 UI-014): what the inputs the screen holds would mean, by the
 * formula a save uses. `monthsLeft` is the figure in force — typed, or the office's calendar; `projected` is `null`
 * when the inputs cannot make a plan.
 */
export interface GoalPreview {
  period: string;
  monthsLeft: number;
  monthsLeftIsOverride: boolean;
  /** The office's calendar months, typed over or not (`Goal.calendarMonthsLeft`). */
  calendarMonthsLeft: number;
  achieved: GoalAchieved;
  projected: GoalProjection | null;
}

/**
 * **The cascade over the inputs on screen, written nowhere** (`POST /goals/:period/preview`, P18.11-T5): Goal
 * Settings' result card, its tiles and its commitment move with every change, and the screen still holds no copy
 * of the formula (P8-T3 AC-2). `membershipId` is a coachee's, as on a read — 404 outside the reader's reach. On
 * their plan the APE produced is what they stored, whatever was typed (ADR-0075).
 */
export const previewGoal = (period: string, inputs: GoalBody, membershipId?: string) =>
  api<GoalPreview>(`/goals/${period}/preview` + forWhom(membershipId), { method: 'POST', body: inputs });

/**
 * **What a save or a preview sends**: the plan's inputs, with the APE produced **only when this edit changed it** (S1 of
 * the T17–T20 permission review). Left out, the server keeps the figure it stores — so a coach saving the target never
 * writes back, over the member's newer figure, the one their screen read; and a member's own save keeps a figure their
 * coach typed since. Sent, it is an edit, and the last write wins.
 */
export type GoalBody = Omit<GoalInputs, 'apeAchievedMinor'> & { apeAchievedMinor?: number | null };

/**
 * `inputs` as a body (`GoalBody`): the APE produced kept only when it differs from the plan as read, `saved` — and sent
 * as `null` when the reader put the automatic figure back (*Pakai otomatis*, ADR-0230 §5), which clears the typed one.
 */
export function goalBodyOf(inputs: GoalInputs, saved: Pick<GoalInputs, 'apeAchievedMinor'> | null): GoalBody {
  const { apeAchievedMinor, ...rest } = inputs;
  return saved !== null && apeAchievedMinor === saved.apeAchievedMinor ? rest : inputs;
}

/**
 * **The automatic figure** (P19.8-T5; ADR-0230 §1): the office's year to date for the plan's year, or `null` while it
 * holds none — `official` as the API answers it, or, on a reply from before the field, the office's figure `achieved`
 * already is.
 */
export function automaticOf(goal: Pick<Goal, 'official' | 'achieved'>): GoalOfficial | null {
  if (goal.official !== undefined) return goal.official;
  const { minor, provenance, month } = goal.achieved;
  return provenance === 'self_reported' || month === null ? null : { minor, provenance, month };
}

/**
 * **The typed figure in force, or `null` for the automatic one** (P19.8-T5; ADR-0230 §6): what Goal Settings' pill
 * holds as typed — the plan's own figure while the server measures it against that (`achieved` is `self_reported`), and
 * nothing typed is 0, which is no figure.
 */
export function typedInForceOf(goal: Pick<Goal, 'apeAchievedMinor' | 'achieved'>): number | null {
  return goal.achieved.provenance === 'self_reported' && goal.apeAchievedMinor > 0 ? goal.apeAchievedMinor : null;
}

/**
 * The six inputs the server takes, as a goal it answered holds them. Everything else on a goal is
 * derived or stamped. One place, so the calculator and the coaching Goal card send the same plan.
 */
export function goalInputsOf(goal: Goal): GoalInputs {
  return {
    mode: goal.mode,
    annualApeTargetMinor: goal.annualApeTargetMinor,
    savingsTargetMinor: goal.savingsTargetMinor,
    commissionRatePct: goal.commissionRatePct,
    // The **override**, not the figure in force: `null` says *use the office's calendar*.
    monthsLeft: goal.monthsLeftIsOverride ? goal.monthsLeft : null,
    // The **typed figure in force**, not the stored one: `null` says *the automatic figure* (ADR-0230).
    apeAchievedMinor: typedInForceOf(goal),
    caseSizeMinor: goal.caseSizeMinor,
    leadsToApptPct: goal.leadsToApptPct,
    closingRatePct: goal.closingRatePct,
  };
}

/*
 * **Money's unit and its two formatters live in `lib/format.ts`** since ADR-0167 §1 (parity I-394, I-502): the
 * compact `formatRupiahCompact`, `Rp 500 Jt`, everywhere — a table too, since ADR-0174 §4 — and the full
 * `formatRupiah`, `Rp 500.000.000`, only where precision matters: Data upload, an input and what it echoes, a
 * price. Re-exported here because a goal's screens, and many others, have always imported them from this module.
 */
export { formatRupiah, formatRupiahCompact, MINOR_UNITS_PER_MAJOR, toMajor, toMinor } from '@/lib/format';

/**
 * The same grouping, for what somebody is **typing**: `500000000` shows as `500.000.000` — `500,000,000` in English
 * (P18.10-T3 AC-3), the reader's `language` passed last, Indonesian when none is.
 *
 * The prototype's money fields are `type="text" inputmode="numeric"` carrying a grouped value
 * (the agent-app prototype at `:2874`), and its `parseNum` strips the dots back out. Ours were `type="number"`,
 * which cannot show a separator at all — so an agent entering a nine-digit target had to count
 * zeroes, and a mistyped one was indistinguishable from a right one.
 *
 * No `Rp` here: the prefix is the field's own affix, and repeating it inside the value would put it
 * twice in the box.
 */
export const groupDigits = (major: number, language: Language = DEFAULT_LANGUAGE) => formatNumber(major, {}, language);

/**
 * What was typed, back to a number: everything that is not a digit goes.
 *
 * **Digits only, deliberately.** A grouping separator in `id-ID` is `.`, which is also a decimal
 * point in most of the world — so parsing `1.500` as a decimal would read one and a half rupiah
 * where fifteen hundred was meant. Rupiah has no subunit anybody types, so there is nothing to lose.
 * So it reads **both languages' grouping** (P18.10-T3 AC-3): `1.500.000` and `1,500,000` are the same sum.
 */
export const parseDigits = (typed: string) => Number(typed.replace(/\D/g, '')) || 0;

/**
 * **Where the caret goes once a typed figure is grouped again** (P19.8-T5 AC-2; MOB UI-190: *formatted while typing*):
 * just after the `digits`-th digit of `grouped` — the digits left of the caret before the dots moved — so typing in the
 * middle of *67.000.000* or deleting a digit keeps the caret beside what was typed. 0 is the start; past the last digit
 * is the end.
 */
export function caretAfterDigits(grouped: string, digits: number): number {
  if (digits <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < grouped.length; i += 1) {
    if (/\d/.test(grouped[i])) seen += 1;
    if (seen === digits) return i + 1;
  }
  return grouped.length;
}

/**
 * **Months left, in words** (P18.7-T5 AC-5; the client's UI review, UI-018: *2.2 months* is a precision
 * nobody plans by): the commitment's *(about 2 months left)*.
 *
 * The rule, once (`MONTHS_LEFT_IN_YEAR`, *Display*): **the nearest whole
 * month**, a half rounding up — *about 1 month*, *about 2 months*, *about 12 months* — and **below half a
 * month, *less than a month***, so December's last fortnight never reads *about 0 months*. The figure the plan
 * divides by is unchanged: the server's, to one decimal, and the *Months left this year* box still shows it.
 *
 * **In two languages** (P18.10-T4): the whole month is a figure, written in `figures` — Indonesian when none is
 * passed — and the words are `words`' — English when none is, as the spec reads them (`goal-words.ts`: *sekitar 2
 * bulan*, *kurang dari sebulan*). A screen passes `useFigureLanguage()` and `useLanguage()`.
 */
export function monthsLeftInWords(
  months: number, figures: Language = DEFAULT_LANGUAGE, words: Language = SOURCE_LANGUAGE,
): string {
  const rounded = Math.round(months);
  const whole = Number.isFinite(months) && rounded >= 1 ? rounded : 0;
  return messagesIn(goalWordMessages, words).monthsLeft({ whole, n: formatNumber(whole, {}, figures) });
}

/**
 * **Where the APE produced came from, and for which month** (ADR-0063 §5, P10.1-T6): the words of the
 * marker beside the figure, on the Summary and on Goal Settings alike — its accessible name and its
 * tooltip. The payload's `provenance`: the office's upload, a correction by the office, or the
 * agent's own figure, which has no month. `span` says whether the figure is one month's or the year
 * to date as of that month.
 *
 * **About a coachee** (`subject`, P11-T7) the words are in their pronoun, and name the upload without
 * *office*: a string coaching writes uses none of ADR-0084's six words. The reader's own keep theirs.
 *
 * The revisions of a plan are still stored, every version and who saved it (ADR-0042); no screen
 * lists them since P10.1-T6 retired the history card and its route.
 *
 * **In two languages** (P18.10-T4): the month is a figure, written in `figures` (P18.10-T3, *As of Oct 2026* in
 * English, Indonesian when none is passed); the words are `words`' (`goal-words.ts`), English when none is passed, so
 * a screen not moved yet reads as it did. A screen passes `useFigureLanguage()` and `useLanguage()`. About a coachee,
 * Indonesian says *-nya* whatever their pronoun, and no word names the office in either language.
 */
export function producedFrom(
  source: {
    provenance: GoalAchieved['provenance'];
    month: string | null;
    /** Who corrected it by hand, when the payload says (the Summary's, since ADR-0121). */
    correctedBy?: { name: string } | null;
    /** Who typed it, when it was not the member (S2). */
    typedBy?: { name: string | null };
  },
  span: 'month' | 'year',
  /** The coachee's pronoun, on a coaching tab; absent on the reader's own screen. */
  subject?: Pronoun,
  /** The figures' language: the month is written in it (P18.10-T3), *As of Oct 2026*. */
  figures: Language = DEFAULT_LANGUAGE,
  /** The words' language (P18.10-T4), last: English when none is passed. */
  words: Language = SOURCE_LANGUAGE,
): string {
  const t = messagesIn(goalWordMessages, words).produced;
  if (source.provenance === 'self_reported') {
    // A figure a coach typed is never called the member's own (S2): it names who typed it.
    return source.typedBy
      ? t.typedBy({ name: source.typedBy.name })
      : t.own({ who: voiceOf(subject ? PRONOUN_FORMS[subject] : undefined) });
  }
  // **Who corrected it** (ADR-0121, F-156): since a leader's *Update production* writes corrections too,
  // *by your office* stopped being true of every one. The name when the payload carries it; *by hand*,
  // which is true whoever it was, when it does not.
  const by = source.provenance === 'corrected' ? (source.correctedBy?.name ?? null) : null;
  const said = subject
    ? (source.provenance === 'corrected' ? t.theirCorrection : t.theirUpload)
    : (source.provenance === 'corrected' ? t.corrected({ by }) : t.upload);
  /** A coachee's correction names who made it, last; the reader's names them in its first words. */
  const named = (text: string) => (subject && by ? t.by({ words: text, name: by }) : text);
  if (!source.month) return named(said);
  const month = formatMonth(source.month, figures);
  /*
   * **The client's words for the office's year to date** (P18.7-T7 AC-1, grey text row 18; ADR-0167 §7): *As of Okt
   * 2026*, at every size, where it read *"From your office’s upload, year to date as of Okt 2026"*. The reader's own,
   * from the upload: a correction still says who made it, and a coachee's still names the upload.
   */
  if (span === 'year' && !subject && source.provenance === 'imported') return t.asOf({ month });
  return named(span === 'year' ? t.yearToDate({ words: said, month }) : t.ofMonth({ words: said, month }));
}
