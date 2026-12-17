import { api, apiBlob } from './api-client';
import { formatMonthLong } from './format';

/**
 * **Points, the streak, tiers, the leaderboard and *Bintang KPM*** (P19.35; ADR-0294; the 24 Nov brief R4–R8; UI-241,
 * UI-242, UI-243, UI-245): *Pencapaian*, *Leaderboard*, the Streak sheet and the tier celebration — and what Home draws
 * with the same components (19.36).
 *
 * **The server decides every number**: the points per source, the tier thresholds, the flame's bands, the strip's
 * state and the hours left in the office's day. Nothing here re-declares one (invariant §7) — the bands and the tiers
 * come with the answers.
 *
 * Each interface is spelled out with named nested types, so `contract.spec.ts` can read its fields against
 * `backend/openapi.json`.
 */

export type TierCode = 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM' | 'DIAMOND';
export type FlameBand = 'grey' | 'yellow' | 'orange' | 'red' | 'purple' | 'blue';
export type StreakState = 'none' | 'at_risk' | 'safe' | 'broken';
export type PointSource =
  | 'activity_day' | 'lead' | 'sales_meeting' | 'coaching' | 'event_check_in' | 'training_module' | 'closing' | 'recruit';
export type LeaderboardPeriod = 'week' | 'month' | 'year';
/** *Berjalan* · *Sementara* · *Final* · *Belum ada data* (UI-301). */
export type LeaderboardStatus = 'running' | 'provisional' | 'final' | 'empty';
export type LeaderboardFormat = 'pdf' | 'xlsx';
export type Recognition =
  | 'MOST_CLOSINGS' | 'MOST_PRESENTATIONS' | 'MOST_RECRUITS' | 'MOST_RECRUIT_PRESENTATIONS' | 'BEST_COACH' | 'LONGEST_STREAK';

export interface Tier {
  code: TierCode;
  name: string;
  /** The year's points that reach it (R6). */
  min: number;
}

export interface TierCard extends Tier {
  /** *Terbuka* · *Anda di sini* · *{n} poin lagi*. */
  status: 'open' | 'current' | 'locked';
  toReach: number | null;
}

/** The strip (R4): one component on Home and Pencapaian. */
export interface StreakStrip {
  state: StreakState;
  current: number;
  record: number;
  loggedToday: boolean;
  flame: FlameBand;
  /** `at_risk` only: whole hours to the office's midnight (*sisa {h} jam*). */
  hoursLeft: number | null;
}

export interface FlameStep {
  band: FlameBand;
  from: number;
}

export interface Celebration {
  tier: Tier;
  points: number;
  next: Tier | null;
  toNext: number | null;
}

/** `GET /gamification/me`: the Poin card, the strip, the tier cards and the celebration owed. */
export interface MyPoints {
  year: number;
  points: number;
  tier: Tier;
  next: Tier | null;
  toNext: number | null;
  /** How far through the current tier, 0–100. */
  percent: number;
  tiers: TierCard[];
  streak: StreakStrip;
  celebration: Celebration | null;
  bands: FlameStep[];
}

export interface AcknowledgedTier {
  celebratedTier: TierCode | null;
}

export interface HistoryRow {
  source: PointSource;
  /** A coaching session's side: `held` or `attended`. */
  detail: 'held' | 'attended' | null;
  /** What it was for — the lead, the event, the module, the person — when there is a name. */
  subject: string | null;
  count: number;
  points: number;
}

export interface HistoryDay {
  date: string;
  total: number;
  rows: HistoryRow[];
}

export interface PointsHistory {
  days: HistoryDay[];
  nextBefore: string | null;
}

export interface PointRule {
  source: PointSource;
  points: number;
  per: string;
  count: number;
  earned: number;
}

export interface PointRules {
  year: number;
  rules: PointRule[];
}

/** Somebody on a list: NAME, their rung for the AB / AAB label, their photo. */
export interface GamePerson {
  membershipId: string;
  name: string;
  rungCode: string;
  leader: boolean;
  photoUrl: string | null;
}

export interface StreakPerson extends GamePerson {
  current: number;
  loggedToday: boolean;
  state: StreakState;
  flame: FlameBand;
}

export interface StreakDay {
  date: string;
  state: 'logged' | 'missed' | 'today' | 'future';
}

export interface StreakTeam {
  safeToday: number;
  total: number;
  people: StreakPerson[];
}

/** `GET /gamification/streak`: *Saya · Tim saya · KPM*. */
export interface StreakSheet {
  me: StreakStrip;
  month: string;
  days: StreakDay[];
  bands: FlameStep[];
  /** `null` for somebody who leads nobody: no *Tim saya* tab. */
  team: StreakTeam | null;
  kpm: StreakPerson[];
}

export interface LeaderboardRow extends GamePerson {
  rank: number;
  points: number;
  closings: number;
  recruits: number;
  /** Same points as the row above, and below it for this. */
  tie: 'closings' | 'recruits' | 'later' | null;
  /** `false`: they have left the KPM. */
  active: boolean;
  /** Their year's tier, on a year only. */
  tier: string | null;
  me: boolean;
}

/** One period of the leaderboard (UI-300, UI-301). */
export interface PeriodSpan {
  period: LeaderboardPeriod;
  from: string;
  to: string;
  status: LeaderboardStatus;
  /** The day it is locked. */
  finalOn: string;
}

export interface BreakdownLine {
  source: PointSource;
  count: number;
  each: number;
  points: number;
}

/** `GET /gamification/leaderboard/breakdown` (UI-302). */
export interface LeaderboardBreakdown extends PeriodSpan {
  person: LeaderboardRow;
  lines: BreakdownLine[];
}

/** Last month's first three (UI-303). */
export interface Champions extends PeriodSpan {
  rows: LeaderboardRow[];
}

export interface ChampionsAnswer {
  champions: Champions | null;
}

/** A month's *Bintang KPM* (UI-304). */
export interface MonthStars extends PeriodSpan {
  month: string;
  recognitions: RecognitionResult[];
}

export interface Leaderboard extends PeriodSpan {
  /** The office's day. */
  today: string;
  /** The first day points count on this KPM's leaderboard. */
  startedOn: string | null;
  /** A day of the period before and after, or `null` where the arrow stops. */
  previous: string | null;
  next: string | null;
  /** Whose breakdown the reader may open. */
  breakdown: 'own' | 'all';
  canExport: boolean;
  /** Best first; the first three are the podium. */
  rows: LeaderboardRow[];
  /** The reader's own row, wherever it is. */
  me: LeaderboardRow | null;
  /** The row above the reader's, theirs, and the one below — Home's teaser. */
  around: LeaderboardRow[];
}

export interface RecognitionResult {
  code: Recognition;
  value: number;
  winner: GamePerson | null;
}

export interface RaisedPerson extends GamePerson {
  tier: Tier;
}

export interface NaikTier {
  total: number;
  /** Highest new tier first. */
  people: RaisedPerson[];
}

/** `GET /gamification/recognitions`: *Bintang KPM* and *Naik tier*, the running month. */
export interface Recognitions {
  month: string;
  recognitions: RecognitionResult[];
  naikTier: NaikTier;
}

/*
 * ── The calls ───────────────────────────────────────────────────────────────────────────────────
 */

// Each path written out in its call, where the API consumer gate reads it.

export const readMyPoints = () => api<MyPoints>('/gamification/me');

export const acknowledgeTier = (tier: TierCode) =>
  api<AcknowledgedTier>('/gamification/me/celebration', { method: 'POST', body: { tier } });

export const readPointsHistory = (before?: string | null) =>
  api<PointsHistory>(before ? `/gamification/me/history?before=${encodeURIComponent(before)}` : '/gamification/me/history');

export const readPointRules = () => api<PointRules>('/gamification/me/rules');

export const readStreakSheet = (month?: string) =>
  api<StreakSheet>(month ? `/gamification/streak?month=${encodeURIComponent(month)}` : '/gamification/streak');

/** The period holding `on`; today's without it. */
export const readLeaderboard = (period: LeaderboardPeriod = 'month', on?: string | null) =>
  api<Leaderboard>(on ? `/gamification/leaderboard?period=${period}&on=${encodeURIComponent(on)}` : `/gamification/leaderboard?period=${period}`);

export const readLeaderboardBreakdown = (period: LeaderboardPeriod, on: string, membershipId: string) =>
  api<LeaderboardBreakdown>(`/gamification/leaderboard/breakdown?period=${period}&on=${on}&membershipId=${encodeURIComponent(membershipId)}`);

export const readChampions = () => api<ChampionsAnswer>('/gamification/leaderboard/champions');

export const readMonthStars = (month: string) => api<MonthStars>(`/gamification/leaderboard/stars?month=${month}`);

export const downloadLeaderboard = (period: LeaderboardPeriod, on: string, format: LeaderboardFormat, stars: boolean) =>
  apiBlob(`/gamification/leaderboard/file?period=${period}&on=${on}&format=${format}&stars=${stars ? 'yes' : 'no'}`);

export const readRecognitions = () => api<Recognitions>('/gamification/recognitions');

/*
 * ── What the screens derive, and nothing more ───────────────────────────────────────────────────
 */

/** The calendar day before `day`. */
export function dayBefore(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

/** `Leaderboard-November-2026.pdf`: the file's own name, Indonesian as the file is, whatever the screen's language. */
export function leaderboardFileName(span: Pick<PeriodSpan, 'period' | 'from' | 'to'>, format: LeaderboardFormat): string {
  const year = (day: string) => day.slice(0, 4);
  const month = (day: string) => formatMonthLong(day.slice(0, 7), 'id');
  const date = (day: string) => `${Number(day.slice(8))}-${month(day)}-${year(day)}`;
  const name = span.period === 'year' ? year(span.from)
    : span.period === 'month' ? `${month(span.from)}-${year(span.from)}` : `${date(span.from)}-${date(span.to)}`;
  return `Leaderboard-${name}.${format}`;
}

/** The Bintang KPM tiles' order (R8): results on the left, effort on the right, three rows. */
export const RECOGNITION_ORDER: readonly Recognition[] = [
  'MOST_CLOSINGS', 'MOST_PRESENTATIONS', 'MOST_RECRUITS', 'MOST_RECRUIT_PRESENTATIONS', 'BEST_COACH', 'LONGEST_STREAK',
];

/** The podium's order on the page: #2 left, #1 raised in the middle, #3 right (R7). */
export function podiumOrder<T extends { rank: number }>(rows: readonly T[]): { row: T; place: 1 | 2 | 3 }[] {
  const [first, second, third] = rows;
  return [
    ...(second ? [{ row: second, place: 2 as const }] : []),
    ...(first ? [{ row: first, place: 1 as const }] : []),
    ...(third ? [{ row: third, place: 3 as const }] : []),
  ];
}

/** *Naik tier*'s sheet, grouped by the new tier, highest first (R8: *"a sheet grouped by new tier"*). */
export function byNewTier(people: readonly RaisedPerson[]): { tier: Tier; people: RaisedPerson[] }[] {
  const groups = new Map<TierCode, { tier: Tier; people: RaisedPerson[] }>();
  for (const person of people) {
    const group = groups.get(person.tier.code) ?? { tier: person.tier, people: [] };
    group.people.push(person);
    groups.set(person.tier.code, group);
  }
  return [...groups.values()].sort((a, b) => b.tier.min - a.tier.min);
}

/** Where the tier track's fill ends, 0–100: a quarter per tier passed, and the way through the current one. */
export function trackFill(view: Pick<MyPoints, 'tiers' | 'percent'>): number {
  const at = view.tiers.findIndex((t) => t.status === 'current');
  if (at < 0) return 0;
  const steps = view.tiers.length - 1;
  if (at >= steps) return 100;
  return Math.round(((at + view.percent / 100) / steps) * 100);
}

/** Initials of a name, two letters at most: *AGUS PRASETYO* → *AP*. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  const last = words.length > 1 ? words[words.length - 1][0] : '';
  return `${words[0][0]}${last}`.toUpperCase();
}
