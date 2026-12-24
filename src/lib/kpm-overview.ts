import { messagesIn, type MessagesOf } from '@/i18n/catalogue';
import { kept } from '@/i18n/kept';
import { SOURCE_LANGUAGE, type Language } from '@/i18n/language';
import { kpmOverviewMessages } from '@/i18n/messages/kpm-overview';
import { api } from './api-client';
import { formatNumber, formatShortDay } from './format';
import type { StandingOverride } from './standing-override';

/**
 * **The KPM Overview, second version** (Phase 19.19; ADR-0272; the brief of 19 November,
 * *KPM Overview, new content* and *KPM Analytics: remove the page*): **usage first, then compliance, then results**, over
 * the KPM or one informal group, in seven sections — **1** *Pemakaian AgencyBoost*, **2** *Pemakaian per orang*, **3**
 * *Power user*, **4** *Coaching*, **5** *Compliance*, **6** *Performa vs target*, **7** *Produksi 6 bulan* — over three reads:
 *
 * - `GET /kpm/overview?group=` — sections 1 to 4 and 7, the filter's choices, and a new KPM's setup card;
 * - `GET /kpm/overview/performance?month=&group=` — section 6, the targets with what was achieved beside them;
 * - `GET /kpm/overview/compliance?group=&category=&item=` — section 5's cards, and the card a reader opens.
 *
 * **Every figure is the server's**: this file names the shapes, asks for them, and builds the one thing the page derives
 * from them — the trees of sections 2 to 4 and the compliance list, filtered by a tile (`visibleRows`).
 *
 * Each interface is spelled out with named nested types, so `contract.spec.ts` can read its fields against
 * `backend/openapi.json`: it reads an interface's body up to the first `}`.
 */

/** An informal group as the Overview names it; `groupId: null` is *Tanpa group*. */
export interface OverviewGroupRef {
  groupId: string | null;
  name: string | null;
}

/** *Semua group ⌄*'s choice: a group, and its people today. */
export interface OverviewGroupChoice {
  groupId: string | null;
  name: string | null;
  people: number;
}

/** *Pakai* over a set of people: *"26 dari 30"*, and its share (`null` over nobody). */
export interface UsageCount {
  used: number;
  of: number;
  pct: number | null;
}

/** Section 1's three counts over one set of people. */
export interface UsageCounts {
  total: UsageCount;
  leaders: UsageCount;
  agents: UsageCount;
}

/** One row of section 1's list: an informal group and its counts. */
export interface GroupUsage {
  groupId: string | null;
  name: string | null;
  total: UsageCount;
  leaders: UsageCount;
  agents: UsageCount;
}

/** Section 1: the scope's counts, and one row per informal group in it. */
export interface OverviewUsage {
  total: UsageCount;
  leaders: UsageCount;
  agents: UsageCount;
  byGroup: GroupUsage[];
}

/** The last day a person did anything in the app themselves (UI-301): `never`, `lapsed` (> 14 days) or `recent` (≤ 14), and the days since. */
export interface PersonUsage {
  status: StatusBucket;
  days: number | null;
  usedInWindow: boolean;
}

/** A person's last 1-on-1: the same three buckets, and the days since. */
export interface PersonCoaching {
  status: StatusBucket;
  days: number | null;
}

/** *Power user* (UI-304): activity on 10 of the last 30 days now, in an earlier month (`lastMonth`, `YYYY-MM`), or never. */
export type PowerBucket = 'never' | 'past' | 'now';
export const POWER_BUCKETS: readonly PowerBucket[] = ['never', 'past', 'now'];
export interface PersonPower {
  status: PowerBucket;
  lastMonth: string | null;
}

/** The three buckets sections 2 and 4 filter by, in the tiles' order. */
export type StatusBucket = 'never' | 'lapsed' | 'recent';
export const STATUS_BUCKETS: readonly StatusBucket[] = ['never', 'lapsed', 'recent'];

/** One person on the lists, where they stand in the tree and their two statuses. */
export interface OverviewPerson {
  membershipId: string;
  name: string;
  role: 'ab' | 'aab' | 'agent';
  photoUrl: string | null;
  phone: string | null;
  groupId: string | null;
  abMembershipId: string | null;
  depth: 0 | 1 | 2;
  leaderIds: string[];
  usage: PersonUsage;
  power: PersonPower;
  /** They have signed in at least once: *Belum pernah login* on the compliance lists when not. */
  signedIn: boolean;
  coaching: PersonCoaching;
  /** Somebody above them can coach them; `false` at the top of the office, usually the Owner (section 4: *Tidak punya coach*); absent from an older server. */
  hasCoach?: boolean;
}

/** One month of *Produksi 6 bulan*: `apeMinor` `null` where the office holds no file for it. */
export interface ChartMonth {
  month: string;
  apeMinor: number | null;
}

/** Section 7. */
export interface OverviewProduction {
  currency: string;
  months: ChartMonth[];
}

/** The steps of *Siapkan KPM*: the four settings pages, *Impor anggota*, *Unggah produksi* and the monthly targets. */
export const REVIEWED_PAGES = ['branch-info', 'activity-types', 'activation-checklist', 'products'] as const;
export type ReviewedPage = (typeof REVIEWED_PAGES)[number];
export const SETUP_STEPS = [...REVIEWED_PAGES, 'import', 'upload', 'recruit-target'] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

/** One step and whether it is done. */
export interface SetupStepState {
  key: SetupStep;
  done: boolean;
}

/** A month the office may still upload, and the last day it may. */
export interface OverviewOpenMonth {
  month: string;
  closesOn: string;
}

/** ***Siapkan KPM***: served while any step is open, `null` once all seven are done. */
export interface OverviewSetup {
  done: number;
  steps: SetupStepState[];
  branchFilled: boolean;
  members: number;
  openMonth: OverviewOpenMonth | null;
  /** Step 7's meta (ADR-0272 §7): how many AB groups have a monthly target this month; `null` with none. */
  target: number | null;
}

/** What waits for the Owner on the settings pages: *Pengaturan KPM ›*'s line. */
export interface SettingsWaiting {
  productsAwaiting: number;
  checklistDraftVersion: number | null;
}

/** The office the page is about: *"Prudential · KPM 0417 — BSD City Branch"*. */
export interface OverviewOffice {
  companyName: string;
  code: string;
  branch: string;
}

/** Section 1's 30 days. */
export interface UsageWindow {
  from: string;
  to: string;
}

/** **`GET /kpm/overview`**. */
export interface KpmOverviewView {
  office: OverviewOffice;
  today: string;
  month: string;
  usageWindow: UsageWindow;
  groups: OverviewGroupChoice[];
  group: OverviewGroupRef | null;
  usage: OverviewUsage;
  people: OverviewPerson[];
  production: OverviewProduction;
  setup: OverviewSetup | null;
  settings: SettingsWaiting;
}

/** What a row achieved in the month, beside its targets. */
export interface PerformanceActual {
  apeMinor: number | null;
  apePct: number | null;
  activeAgents: number | null;
  rekrut: number;
}

/** One AB group on *Performa vs target*. */
export interface PerformanceRow {
  abMembershipId: string;
  name: string;
  agentCode: string | null;
  photoUrl: string | null;
  isGroupLeader: boolean;
  people: number;
  activeAgentTarget: number | null;
  rekrutTarget: number | null;
  source: 'set' | 'carried' | 'none';
  fromMonth: string | null;
  rekrutYtdTarget: number;
  apeTargetMinor: number;
  goalsSet: number;
  actual: PerformanceActual;
}

/** A total line: an informal group's, or the KPM's. */
export interface PerformanceTotals {
  activeAgentTarget: number;
  rekrutTarget: number;
  rekrutYtdTarget: number;
  apeTargetMinor: number;
  unset: number;
  abGroups: number;
  people: number;
  actual: PerformanceActual;
}

/** An informal group as *Performa vs target* lists it: `null` is *Tanpa group*. */
export interface PerformanceGroupRef {
  groupId: string;
  name: string;
}

/** One informal group, its total and its AB groups. */
export interface PerformanceGroup {
  group: PerformanceGroupRef | null;
  leaders: { membershipId: string; name: string }[];
  totals: PerformanceTotals;
  abGroups: PerformanceRow[];
}

/** **`GET /kpm/overview/performance`**. */
export interface OverviewPerformanceView {
  month: string;
  currentMonth: string;
  earliestMonth: string;
  latestMonth: string;
  max: number;
  currency: string;
  held: boolean;
  group: OverviewGroupRef | null;
  total: PerformanceTotals;
  groups: PerformanceGroup[];
  canWrite: boolean;
}

/** The five cards of 17 December 2026, each with *Caranya* and a reason or a detail under every name. */
export type AdoptionCategory = 'homescreen' | 'notif' | 'calendar' | 'proposal' | 'fna';
export const ADOPTION_CATEGORIES: readonly AdoptionCategory[] = ['homescreen', 'notif', 'calendar', 'proposal', 'fna'];
export const isAdoption = (category: ComplianceCategory): category is AdoptionCategory =>
  (ADOPTION_CATEGORIES as readonly ComplianceCategory[]).includes(category);

/** The compliance cards: the brief's seven, then those five. */
export type ComplianceCategory = 'training' | 'goals' | 'activity' | 'leads' | 'activation' | 'events' | 'campaigns' | AdoptionCategory;
export const COMPLIANCE_CATEGORIES: readonly ComplianceCategory[] = [
  'training', 'goals', 'activity', 'leads', 'activation', 'events', 'campaigns', ...ADOPTION_CATEGORIES,
];

/** The cards whose list has a picker: a module, an event, a campaign. */
export const MULTI_ITEM: ReadonlySet<ComplianceCategory> = new Set(['training', 'events', 'campaigns']);

/** One card: done over those it applies to. */
export interface ComplianceCard {
  category: ComplianceCategory;
  count: number;
  of: number;
  pct: number | null;
}

/** One person's cell on the card opened. `done: null`: the item does not apply to them. */
export interface ComplianceCell {
  membershipId: string;
  status: string | null;
  done: boolean | null;
  on: string | null;
  second?: string | null;
  endedOn?: string | null;
  override?: StandingOverride | null;
  overridable?: boolean;
  /** The five cards of 17 December 2026: how many items, proposals, analyses, devices, or times *Nanti saja*. */
  count?: number;
  /** Goal Setting: somebody other than the person saved the goal (UI-307). */
  filledByOther?: boolean;
}

/** A module as Training's picker lists it. */
export interface ComplianceModule {
  code: string;
  title: string;
}

/** A skill holding modules. */
export interface ComplianceSkill {
  code: string;
  label: string;
  modules: ComplianceModule[];
}

/** A training category, as the Training page groups it. */
export interface ComplianceTrainingCategory {
  code: string;
  label: string;
  skills: ComplianceSkill[];
}

/** An event as Events' picker lists it. */
export interface ComplianceEvent {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  startsOn: string;
  phase: 'upcoming' | 'running' | 'past';
}

/** A campaign as Campaigns' picker lists it. */
export interface ComplianceCampaign {
  code: string;
  title: string;
  kind: 'structural' | 'seasonal';
  subtype: string | null;
  phase: 'upcoming' | 'running' | 'ended';
  startsAt: string;
  endsAt: string | null;
  final: boolean;
}

/** The pickers' lists. */
export interface ComplianceCatalog {
  training: ComplianceTrainingCategory[];
  events: ComplianceEvent[];
  campaigns: ComplianceCampaign[];
}

/** The card opened: its item, *"x dari y"*, and every person's cell. */
export interface ComplianceSelected {
  category: ComplianceCategory;
  item: string | null;
  done: number;
  of: number;
  cells: ComplianceCell[];
}

/** Where a card turns yellow and green. */
export interface ComplianceThresholds {
  lowBelowPct: number;
  highFromPct: number;
}

/** **`GET /kpm/overview/compliance`**. */
export interface ComplianceView {
  today: string;
  thresholds: ComplianceThresholds;
  group: OverviewGroupRef | null;
  cards: ComplianceCard[];
  catalog: ComplianceCatalog;
  selected: ComplianceSelected | null;
  can: { override: boolean };
}

/** `?group=`: a group's id, `none` for *Tanpa group*, nothing for the whole KPM. */
export const NO_GROUP = 'none';
export const groupParam = (group: OverviewGroupRef | null) => (group === null ? null : group.groupId ?? NO_GROUP);
/** The query's pairs, without the `?`: empty when nothing is asked. */
const query = (params: Record<string, string | null | undefined>) =>
  new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1] !== '')).toString();

/*
 * The paths are written out in each call: the API consumer gate finds a route by the literal inside `api(…)`.
 */

/** Sections 1 to 4 and 7. */
export function readKpmOverview(group: string | null = null) {
  const qs = query({ group });
  return api<KpmOverviewView>(`/kpm/overview${qs ? `?${qs}` : ''}`);
}

/** Section 6, for a month. */
export function readOverviewPerformance(month: string | null = null, group: string | null = null) {
  const qs = query({ month, group });
  return api<OverviewPerformanceView>(`/kpm/overview/performance${qs ? `?${qs}` : ''}`);
}

/** Section 5's cards, and with `category` the card a reader opens. */
export function readOverviewCompliance(
  { group = null, category = null, item = null }: { group?: string | null; category?: ComplianceCategory | null; item?: string | null } = {},
) {
  const qs = query({ group, category, item });
  return api<ComplianceView>(`/kpm/overview/compliance${qs ? `?${qs}` : ''}`);
}

/** What `PUT /kpm/settings/:page/reviewed` answers. */
export interface SettingsReviewed {
  page: ReviewedPage;
  reviewed: true;
  at: string;
  via: 'reviewed' | 'saved' | 'derived' | 'migration';
}

/** ***Sudah sesuai***: marks a settings page reviewed, which ticks its step of *Siapkan KPM*. */
export const markSettingsReviewed = (page: ReviewedPage) =>
  api<SettingsReviewed>(`/kpm/settings/${page}/reviewed`, { method: 'PUT' });

/*
 * ── The trees of sections 2 to 4 and the compliance list ───────────────────────────────────────────
 */

/** A row the tree draws: the person, and their team's real size (*"n orang di timnya"*, UI-306). */
export interface TreeRow {
  person: OverviewPerson;
  /** The person matches the tile themselves; a leader who does not is there for their team alone, greyed (UI-305). */
  matches: boolean;
  /** Everybody under a leader in their AB group, whatever the tile; 0 for an agent. */
  teamSize: number;
}

/** A group's header and its rows. */
export interface TreeGroup {
  groupId: string | null;
  name: string | null;
  rows: TreeRow[];
}

/**
 * **The tree for a tile** (P19.19-T1 AC-3; the brief's §2): the people who match, and **every leader whose team has a
 * match**, greyed where they do not match themselves (R6 of 17 December 2026). Grouped by informal group in the server's order; a group
 * with nobody to show is left out.
 */
export function visibleRows(
  people: readonly OverviewPerson[], groups: readonly OverviewGroupRef[], match: (p: OverviewPerson) => boolean,
): TreeGroup[] {
  const matched = new Set(people.filter(match).map((p) => p.membershipId));
  const teamSize = new Map<string, number>();
  const leads = new Set<string>();
  for (const p of people) {
    for (const leader of p.leaderIds) {
      teamSize.set(leader, (teamSize.get(leader) ?? 0) + 1);
      if (matched.has(p.membershipId)) leads.add(leader);
    }
  }
  return groups
    .map((g) => ({
      groupId: g.groupId,
      name: g.name,
      rows: people
        .filter((p) => p.groupId === g.groupId)
        .filter((p) => matched.has(p.membershipId) || leads.has(p.membershipId))
        .map((person) => ({ person, matches: matched.has(person.membershipId), teamSize: teamSize.get(person.membershipId) ?? 0 })),
    }))
    .filter((g) => g.rows.length > 0);
}

/** How many people a long list shows before *Lihat semua (n) ›* (the mockup of 17 December 2026). */
export const PREVIEW_ROWS = 6;

/** The first `limit` people who match, across the groups, with the leaders above them; greyed leaders are not counted. */
export function firstRows(tree: readonly TreeGroup[], limit: number): TreeGroup[] {
  const out: TreeGroup[] = [];
  let left = limit;
  for (const group of tree) {
    if (left <= 0) break;
    let end = 0;
    for (const [i, row] of group.rows.entries()) {
      if (!row.matches) continue;
      if (left === 0) break;
      left -= 1;
      end = i + 1;
    }
    if (end > 0) out.push({ ...group, rows: group.rows.slice(0, end) });
  }
  return out;
}

/** Everybody in a tree who matches: the tile's own number. */
export const rowCount = (tree: readonly TreeGroup[]) => tree.reduce((n, g) => n + g.rows.filter((r) => r.matches).length, 0);

/** The words of *Done = {rule} · {period}*, in the reader's language. */
type RuleWords = Pick<MessagesOf<(typeof kpmOverviewMessages)['en']>, 'ruleLine' | 'rule' | 'period'>;

/**
 * **What *done* means on a compliance card, and over which period** (UI-303; R4 of 17 December 2026) — written once,
 * here. Each line says what the server counts (`reporting/compliance/*.category.ts`); a rule changed
 * there is changed here. `item` is the event or campaign picked; with none the card's own figure, every one at once.
 */
export function complianceRule(
  category: ComplianceCategory, year: string, t: RuleWords,
  item: { eventPhase?: ComplianceEvent['phase']; campaign?: boolean } = {},
): string {
  const line = (rule: string, period: string) => t.ruleLine({ rule, period });
  switch (category) {
    case 'training': return line(t.rule.training, t.period.sinceJoining);
    case 'goals': return line(t.rule.goals, t.period.year({ year }));
    case 'activity': return line(t.rule.activity, t.period.last30Days);
    case 'leads': return line(t.rule.leads, t.period.last30Days);
    case 'activation': return line(t.rule.activation, t.period.newAgents({ year }));
    case 'events': {
      const period = t.period.year({ year });
      if (item.eventPhase === undefined) return line(t.rule.events, period);
      return line(item.eventPhase === 'past' ? t.rule.eventPast : t.rule.eventUpcoming, period);
    }
    case 'homescreen': return line(t.rule.homescreen, t.period.last30Days);
    case 'notif': return line(t.rule.notif, t.period.now);
    case 'calendar': return line(t.rule.calendar, t.period.last30Days);
    case 'proposal': return line(t.rule.proposal, t.period.last30Days);
    case 'fna': return line(t.rule.fna, t.period.last30Days);
    case 'campaigns': return item.campaign
      ? line(t.rule.campaign, t.period.campaign) : line(t.rule.campaigns, t.period.year({ year }));
  }
}

/**
 * **Which days a compliance card counts** (23 December 2026), on its number line: the routine cards the last 30 days, the
 * yearly ones this year, *Training* a module ever finished, *Notifikasi* now. Said once here, as `complianceRule` says it.
 */
export type CardPeriod = 'last30Days' | 'thisYear' | 'sinceJoining' | 'now';
export function cardPeriod(category: ComplianceCategory): CardPeriod {
  switch (category) {
    case 'goals': case 'campaigns': case 'events': case 'activation': return 'thisYear';
    case 'training': return 'sinceJoining';
    case 'notif': return 'now';
    default: return 'last30Days';
  }
}

/** A compliance card's colour (P19.19-T3 AC-2): red below 34%, yellow below 67%, green from 67% — the server's splits. */
export type ComplianceTone = 'red' | 'amber' | 'green' | 'grey';
export function complianceTone(pct: number | null, thresholds: ComplianceThresholds): ComplianceTone {
  if (pct === null) return 'grey';
  if (pct < thresholds.lowBelowPct) return 'red';
  return pct < thresholds.highFromPct ? 'amber' : 'green';
}

/** The line under a name on the five cards of 17 December 2026: why not, in red, or what they did, in grey. */
export interface CellNote {
  text: string;
  tone: 'red' | 'grey';
}

/** What a cell of those cards, and of *Leads Mgmt* (2026-12-21), says under the name; `null` on every other card. */
export function adoptionNote(
  category: ComplianceCategory, cell: ComplianceCell, person: Pick<OverviewPerson, 'signedIn'>, today: string,
  t: Pick<MessagesOf<(typeof kpmOverviewMessages)['en']>, 'why' | 'did'>, language: Language,
): CellNote | null {
  if (!isAdoption(category) && category !== 'leads') return null;
  const why = (text: string): CellNote => ({ text, tone: 'red' });
  const did = (text: string): CellNote => ({ text, tone: 'grey' });
  const n = formatNumber(cell.count ?? 0, {}, language);
  const day = cell.on === null ? '' : formatShortDay(cell.on, {}, language);
  const days = cell.on === null ? 0 : Math.round((Date.parse(cell.on) - Date.parse(today)) / -86_400_000);
  if (category === 'leads') {
    // *Leads Mgmt*: when they last worked on a lead, and how many of their open leads are late.
    const late = (cell.count ?? 0) > 0 ? t.why.leadsLate({ n }) : null;
    const withLate = (text: string) => (late === null ? text : `${text} · ${late}`);
    if (cell.done) return did(withLate(t.did.leads({ days })));
    if (!person.signedIn) return why(t.why.neverSignedIn);
    if (cell.status === 'no_leads') return why(t.why.noLeads);
    return why(withLate(cell.on === null ? t.why.leadsUntouched : t.why.leadsLapsed({ days })));
  }
  if (cell.done) {
    switch (category) {
      case 'homescreen': return did(t.did.homescreen({ days }));
      case 'notif': return did(t.did.notif({ n }));
      case 'calendar': return did(t.did.calendar({ n, day }));
      case 'proposal': return did(t.did.proposal({ n, day }));
      case 'fna': return did(t.did.fna({ n, day }));
    }
  }
  if (!person.signedIn) return why(t.why.neverSignedIn);
  switch (cell.status) {
    // The icon's own words; Calendar, Proposal and FNA last done more than 30 days ago (23 December 2026).
    case 'lapsed': return why(category === 'homescreen' ? t.why.iconLapsed({ days })
      : cell.on === null ? t.why.lastDoneLong : t.why.lastDone({ days }));
    case 'ios_not_installed': return why(t.why.iosNotInstalled);
    case 'never': return why(t.why.neverFromIcon);
    case 'blocked': return why(t.why.blocked);
    case 'never_ask': return why(t.why.neverAsk);
    case 'later': return why(t.why.later({ n }));
    case 'turned_off': return why(t.why.turnedOff({ day }));
    case 'not_asked': return why(t.why.notAsked);
    case 'draft': return why(t.why.draft);
    case 'not_saved': return why(t.why.notSaved);
    case 'started': return why(t.why.started);
    default: return why(category === 'calendar' ? t.why.noItem : t.why.neverMade);
  }
}

/** The small *BARU* tag on what came on 17 December 2026 stays until this day (the spec: about 30 days from launch). */
export const NEW_UNTIL = '2027-01-31';

/** A power-user bucket's colour. */
export const POWER_TONE: Record<PowerBucket, 'red' | 'amber' | 'green'> = { never: 'red', past: 'amber', now: 'green' };

/** A usage or coaching bucket's colour: red never, yellow over 14 days, green within them. */
export const BUCKET_TONE: Record<StatusBucket, 'red' | 'amber' | 'green'> = { never: 'red', lapsed: 'amber', recent: 'green' };

/** A bar's width for a share: at least a sliver for anything above zero, never past full. */
export const barWidth = (part: number | null, of: number | null) =>
  (part === null || of === null || of <= 0 ? 0 : Math.max(part > 0 ? 2 : 0, Math.min(100, Math.round((part / of) * 100))));

/** The months *‹ ›* steps between, both `YYYY-MM`. */
export function shiftMonth(month: string, by: number): string {
  const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}

/*
 * ── Words built from figures ────────────────────────────────────────────────────────────────────
 */

/** The module's words in a language. */
const wordsIn = (language: Language) => messagesIn(kpmOverviewMessages, language);

/** *"Prudential · KPM 0417 — BSD City Branch"*: the same in both languages. */
export const officeLine = (office: OverviewOffice) => `${office.companyName} · ${kept('KPM')} ${office.code} — ${office.branch}`;

/** **Data upload on a month**: where the setup card's step 6 goes. */
export const uploadHref = (month: string) => `/kpm/data-upload?month=${encodeURIComponent(month)}`;

/** **The Pengaturan hub** (ADR-0269 §4): where *Pengaturan KPM ›* goes since P19.19. */
export const SETTINGS_HUB_HREF = '/kpm/settings';

/** The settings pages, in the menu's order until the hub: *Pengaturan KPM ›*'s count. */
export const SETTINGS_PAGES = [
  { key: 'activity-types', href: '/kpm/settings/activity-types', name: kept('Activity types') },
  { key: 'lead-statuses', href: '/kpm/settings/lead-statuses', name: kept('Lead statuses') },
  { key: 'activation-checklist', href: '/kpm/settings/activation-checklist', name: kept('Activation checklist') },
  { key: 'training', href: '/kpm/settings/training', name: kept('Training') },
  { key: 'capability-mapping', href: '/kpm/settings/capability-mapping', name: kept('Capability Mapping') },
  { key: 'events', href: '/kpm/settings/events', name: kept('Events') },
  { key: 'campaigns', href: '/kpm/settings/campaigns', name: kept('Campaigns') },
  { key: 'products', href: '/kpm/settings/products', name: kept('Products') },
  { key: 'recruitment-pitch', href: '/kpm/settings/recruitment-pitch', name: kept('Recruitment pitch') },
  { key: 'branch-info', href: '/kpm/settings/branch-info', name: kept('Branch info') },
] as const;

/** *"11 pengaturan"*: the ten pages and *Ratio benchmarks*. */
export const SETTINGS_PAGE_COUNT = SETTINGS_PAGES.length + 1;

/** *"11 pengaturan · 2 produk menunggu Anda · checklist draf versi 2"*. */
export function settingsLine(settings: SettingsWaiting, language: Language = SOURCE_LANGUAGE): string {
  const t = wordsIn(language);
  const parts = [t.settingsCount({ n: SETTINGS_PAGE_COUNT })];
  if (settings.productsAwaiting > 0) parts.push(t.productsAwaiting({ n: settings.productsAwaiting }));
  if (settings.checklistDraftVersion !== null) parts.push(t.checklistDraft({ version: settings.checklistDraftVersion }));
  return parts.join(' · ');
}

/** Each settings page's step on the card: its page. */
export const STEP_HREF: Record<ReviewedPage, string> = {
  'branch-info': '/kpm/settings/branch-info',
  'activity-types': '/kpm/settings/activity-types',
  'activation-checklist': '/kpm/settings/activation-checklist',
  products: '/kpm/settings/products',
};

/**
 * *Last activity* and *Last coached* (the directory's columns): *Today*, *"{n} days ago"*, or *Never*. The days are the
 * server's, counted in the office's calendar. English when passed no language.
 */
export function daysAgoWords(days: number | null, language: Language = SOURCE_LANGUAGE): string {
  const t = wordsIn(language);
  if (days === null) return t.never;
  if (days === 0) return t.today;
  return t.daysAgo({ days });
}
