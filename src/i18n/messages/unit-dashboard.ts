import { defineMessages, type MessagesOf } from '@/i18n/catalogue';
import { kept } from '@/i18n/kept';
import type { RosterStatus } from '@/lib/coaching';

/**
 * **The Unit Dashboard's words** (P18.10-T4, coaching and unit; *The module's own
 * strings*): the period switch, the four tiles, *Your team's roster* as a table and as a phone's cards — its groups,
 * totals, marks, pills and drills — a row's detail, *Update production*, and the states the prototype lacks; with the
 * sentences `lib/unit-dashboard.ts` builds from the server's figures.
 *
 * **English is the source** of the keys: the prototype's strings verbatim (the agent-app prototype at `:3888-3949`, `:6906-7622`;
 * D-copy) and the module's own (L-01), **none of OD-39's six words** in either language — no *office*, no *KPM* — but the
 * one sentence after *+ Add agent* that says who approves a transfer. The Indonesian is the approved glossary's (OD-237;
 * §B.0), reusing the words the office's screens settled — *agen langsung*, *Unit {name}*, *Belum diunggah*, *dari target
 * {sum}*, *jadi tidak dihitung dalam total ini* — with what it lacked in the glossary for approval's §B.10: *Roster tim
 * Anda*, *prorata*, *aktivitas goal*, *Perbarui produksi*'s dialog.
 *
 * **Kept in both languages** (§A): the title, the tiles' and the detail's names (*Your team*, *Direct Group production*,
 * *On pace to be active (Group)*, *Potential Recruits (Group)*, *Gap*, *Activity breakdown*, *Ratios*, *Sales-only* —
 * §A.4), *AAB units*, the cascade's three stages, *New hire*, *Monthly Active Agent*, *Leads*, *1:1*, *goal*, *target*,
 * *unit*, *closing*, *case*, the roles. **Content stays as typed** (ADR-0179 §5): names, a follow-up's words, a ratio's
 * and a section's label, a campaign's title, the server's MDRT sentence. **A figure is never a message's**: a sum, a
 * percentage, a month or a day is written by the caller in the figures' language and handed in.
 *
 * @moved lib/unit-dashboard.ts
 * @moved components/unit/
 * @moved app/(agent)/unit/
 */
const en = {
  /** *Last 7 days · This month · This year* (the agent-app prototype at `:3895-3897`), a group named *Period*. */
  periods: { '7d': 'Last 7 days', month: 'This month', year: 'This year' },
  period: 'Period',
  /** The strings the agent-app prototype draws, verbatim (D-copy). */
  prototype: {
    title: kept('Unit Dashboard'),
    roster: 'Your team’s roster',
    updateProduction: 'Update production',
    yourTeam: 'Your team',
    directGroupProduction: 'Direct Group production',
    /** The prototype's *Potential Monthly Active Agents (Group)*, in plain words since P18.7-T9 AC-4. */
    potentialActiveTile: 'On pace to be active (Group)',
    potentialRecruitsTile: 'Potential Recruits (Group)',
    yourUnitRecruits: 'Your unit',
    yourAabs: 'Your AABs',
    aabUnits: `${kept('AAB')} units`,
    yourUnitGroup: 'Your Unit',
    yourUnitTotal: 'Your Unit — Total',
    /** A unit head's own row, apart from the unit's total (`:7384`). */
    personal: 'Personal',
    /** The client's word, in *Personal*'s chip (UI-003). */
    newHire: kept('New hire'),
    noOneOnOne: 'No 1:1 yet',
    statusInfo: 'How is status decided?',
    /** The *Status* header's tooltip (`:3929-3935`), its list kept as lines. */
    statusRules: [
      'Evaluated for the current calendar month, regardless of the period toggle above.',
      '1. Not projected to submit ≥1 policy this month? → Needs attention, full stop.',
      '2. Will qualify. Projected pace ≥90% of target? → On track.',
      '3. Will qualify, but pace under 90%? → Watch closely.',
    ].join('\n'),
    gap: 'Gap',
    activityBreakdown: 'Activity breakdown',
    ratios: 'Ratios',
    salesOnly: kept('Sales-only'),
    followUp: 'Flagged follow-up (system-detected)',
    /** P19.5-T2 (R4): the year is the sum of the months, shown and not typed — the prototype's line said both were typed. */
    dialogHint: 'Enter the latest month’s figures from the company report — the year is the sum of the months.',
    dialogName: 'Name',
    /** `unit` the money's mark in the figures' language: *Rp*, *IDR* — what the boxes beneath are prefixed with. */
    dialogMonth: ({ unit }: { unit: string }) => `Month achieved (${unit})`,
    dialogYear: ({ unit }: { unit: string }) => `Year achieved (${unit})`,
    yourDirectAgents: 'Your direct agents',
    close: 'Close',
    cancel: 'Cancel',
    saveAll: 'Save all',
  },
  /** The activity breakdown's three, in the cascade's words (ADR-0160 §4), names (§A.6). */
  activity: { leads: kept('Set appointment'), appointments: kept('Sales meeting'), closings: kept('Submission polis') },
  /** The pill's tooltip per status (`:7094-7098`), and ADR-0080's state. */
  statusTooltip: {
    on_track: 'Pacing to qualify as a Monthly Active Agent, at or above 90% of expected goal pace.',
    watch_closely: 'Still pacing to qualify as a Monthly Active Agent, but under 90% of expected goal pace — worth a check-in.',
    needs_attention: 'Not projected to submit a policy this month — will not qualify as a Monthly Active Agent.',
    no_goal_set: 'No goal saved for this year, so there is no pace to measure this month against.',
  } satisfies Record<RosterStatus, string>,
  /** The roster's headings (`:3910-3936`), and a phone card's labels. */
  columns: { name: 'Name', goal: 'Goal progress', leads: kept('Leads'), activity: 'Activity', last: 'Last 1:1', status: 'Status' },
  /** The module's own strings — the states the prototype lacks, the marks it does not draw. */
  own: {
    loading: 'Loading your team’s roster…',
    tryAgain: 'Try again',
    /** The ⌄ column's heading, blank on screen (OD-139). */
    details: 'Details',
    notUploaded: 'Not uploaded yet',
    /** P19.33-T1 (R3, UI-225): the grey tag after *Rp 0 / 120 Jt* on a row whose production is not uploaded. */
    notUploadedTag: 'not uploaded yet',
    noGoal: 'No goal set',
    /** A month whose target was made before it began (ADR-0047). */
    targetMade: 'Year’s target made',
    targetMadeNote: 'The year’s target was made before this month began — this month needs nothing more.',
    thisMonth: 'this month',
    /** A figure standing without a target (P18.7-T3 AC-2): `sum` written by the caller. */
    produced: ({ sum }: { sum: string }) => `produced ${sum}`,
    proRated: 'pro-rated',
    /** ADR-0165 §2: *goal activities*, never *touches*. */
    goalActivities: ({ n }: { n: number }): string => (n === 1 ? 'goal activity' : 'goal activities'),
    activityInfo: 'What counts as a goal activity?',
    activityRule: 'The activities a goal is built from: Set appointment, Sales meeting, Submission polis. Not every activity logged.',
    ratiosEmpty: 'There are no ratios for this role yet.',
    loadingRatios: 'Working out the ratios…',
    emptyTitle: 'Nobody is in your unit yet.',
    emptyLine: 'This page lists the people you lead, once somebody joins you. Your own figures are on these screens:',
    notFoundTitle: 'This isn’t a unit you can open.',
    notFoundLine: 'They may lead nobody yet, or sit outside your team, or the address may be mistyped.',
    backToYours: 'Your Unit Dashboard',
    saving: 'Saving…',
    /** What each row's ✓ is called, for a screen reader (P18.7-T9 AC-4). */
    maaMark: `Potential ${kept('Monthly Active Agent')}`,
    /** What the *New hire* tag adds for a screen reader (P18.8-T5 AC-3). */
    newHireMark: ', no first sale yet',
    /** P19.7-T2 AC-13 (ADR-0221 §7): a phone row's document icon and count, as a screen reader hears it. */
    proposalsMade: ({ n }: { n: number }) => (n === 1 ? '1 proposal' : `${n} proposals`),
  },
  /** A unit below the reader (P15-T4 AC-2): titled for its head, so the reader knows whose it is. */
  titleOf: ({ name }: { name: string }) => `${name}’s Unit Dashboard`,
  /** A group and a total named for a unit's head (D-groups). */
  unitOf: ({ name }: { name: string }) => `${name}’s Unit`,
  unitTotalOf: ({ name }: { name: string }) => `${name}’s Unit — Total`,
  /** The tiles and the dialog name a unit below the reader for its head (data honesty). */
  unitLower: ({ name }: { name: string }) => `${name}’s unit`,
  aabsOf: ({ name }: { name: string }) => `${name}’s AABs`,
  directAgentsOf: ({ name }: { name: string }) => `${name}’s direct agents`,
  /** The reader's own row (`:6917`, *You (Jordan)*). */
  you: ({ first }: { first: string }) => `You (${first})`,
  /** The ⌄'s name (OD-139): `name` the person's, `null` for the reader's own row. */
  viewDetails: ({ name }: { name: string | null }) => `View details for ${name ?? 'you'}`,
  /** A phone card's *by {coach}*, under *Last 1:1*. */
  by: ({ name }: { name: string }) => `by ${name}`,
  /** *agents* where the prototype counts people (`:7246`, `:7554`), singular at one. */
  agents: ({ n }: { n: number }) => `${n} ${n === 1 ? 'agent' : 'agents'}`,
  /** *On pace to be active*'s tile: `count` of `of`. */
  agentsOf: ({ count, of }: { count: number; of: number }) => `${count} / ${of} agents`,
  /** *Potential Recruits*'s rows (`:7266-7270`). */
  candidates: ({ n }: { n: number }) => `${n} ${n === 1 ? 'candidate' : 'candidates'}`,
  /** *Your team*'s line (P18.7-T7 AC-1, row 19): the head's own unit, then every AAB unit with everybody in it. */
  teamLine: ({ direct, under }: { direct: number; under: number }) => `${direct} direct · ${under} under AABs`,
  /** The toast after *Save all* (`:7554`), counting only the rows that changed. */
  productionToast: ({ n }: { n: number }) => `Production updated for ${n} ${n === 1 ? 'agent' : 'agents'}.`,
  /** *+ Add agent*'s toasts, after the shared confirmation (P18.8-T3). */
  addedDetail: ({ name }: { name: string }) => `${name} is in the unit now.`,
  transferDetail: ({ name }: { name: string }) => `${name} moves when the office approves it.`,
  /** A total's count of members on pace (P18.7-T9 AC-4; UI-028). */
  onPace: ({ count, of }: { count: number; of: number }) => `On pace to be active: ${count}/${of}`,
  /** The goal line and its sub-line (`:7364-7367`): `pct` and `sum` written by the caller. */
  goal: {
    over: ({ pct, sum }: { pct: string; sum: string }) => `${pct} · +${sum} over`,
    short: ({ pct, sum }: { pct: string; sum: string }) => `${pct} · ${sum} short`,
    /** The Summary's own phrase beside its figure, under a missing one. */
    ofTarget: ({ sum }: { sum: string }) => `of ${sum} target`,
    /** The pair's joiner: *Rp 65,6 Jt of 80 Jt* (UI-030). */
    of: 'of',
  },
  /** The *Leads* column (`:7399`, `:7371-7373`, `:7443-7445`). */
  leads: {
    sales: 'Sales:',
    recruit: 'Recruit:',
    closing: ({ n }: { n: number }) => `· ${n} closing`,
    nominated: ({ n }: { n: number }) => `· ${n} nominated`,
    potentialRecruits: ({ n }: { n: number }): string => (n === 1 ? 'potential recruit' : 'potential recruits'),
  },
  /** *"{logged} / {target} goal activities"* (`:7404-7405`): *pro-rated* under *Last 7 days* (metrics §B.3). */
  touchesOf: ({ target, proRated }: { target: number; proRated: boolean }) =>
    `/ ${target}${proRated ? ' pro-rated' : ''} ${target === 1 ? 'goal activity' : 'goal activities'}`,
  /** The breakdown's count against its target. */
  countOf: ({ logged, target, proRated }: { logged: number; target: number; proRated: boolean }) =>
    `${logged}/${target}${proRated ? ' pro-rated' : ''}`,
  /** *Gap*'s value and note (`:7326-7328`). */
  gap: {
    remaining: ({ sum }: { sum: string }) => `${sum} remaining`,
    policies: ({ n, sum }: { n: number; sum: string }) =>
      `≈ ${n} polic${n === 1 ? 'y' : 'ies'} needed at their avg case size of ${sum}.`,
  },
  /**
   * The provenance marker (T3 AC-1): the Summary's words in the coaching voice, then who corrected it and when. `month`
   * and `day` written by the caller.
   */
  provenance: {
    yours: 'Your own figure, entered in Goal Settings',
    theirs: 'Their own figure, entered in Goal Settings',
    /** A figure a coach typed for them (S2): never *their own*. `name` `null` when they can no longer be named. */
    typedBy: ({ name }: { name: string | null }) => `Entered by ${name ?? `a ${kept('leader')}`}, not uploaded`,
    corrected: ({ month, span, by, day }: { month: string | null; span: 'month' | 'year'; by: string | null; day: string | null }) =>
      `Corrected after the production upload${month ? (span === 'year' ? `, year to date as of ${month}` : `, ${month}`) : ''}`
      + `${by ? `, by ${by}${day ? ` on ${day}` : ''}` : ''}`,
  },
  /** A total's marks (D-figures; ADR-0172 §2): `who` the names, joined, or `null` to count them. */
  marks: {
    // P19.33-T1 (R3, ADR-0292 §2): counted with their own numbers, and their goals in the target — never left out.
    missing: ({ who, n }: { who: string | null; n: number }) =>
      `Not uploaded yet for ${who ?? `${n} ${n === 1 ? 'person' : 'people'}`}: counted with their own numbers.`,
    /** P19.33-T1 (R3): what a total's target is — the members' yearly goals summed, uploaded or not. */
    targetIsGoals: ({ n }: { n: number }) => `Target = the yearly goals of ${n} ${n === 1 ? 'person' : 'people'}.`,
    newHires: ({ who, n }: { who: string | null; n: number }) => (who === null
      ? `No first sale yet for ${n} ${n === 1 ? 'new hire' : 'new hires'}, so not counted in this total.`
      : `No first sale yet for ${who}, ${n === 1 ? 'a new hire' : 'new hires'}, so not counted in this total.`),
  },
  /** *Update production* held, and who reopens the month: `month` written by the caller. */
  locked: ({ month }: { month: string }) => `Production for ${month} is locked. The Owner or Admin can reopen it.`,
  /** *Overdue {n}d* (`:7292`). */
  overdue: ({ n }: { n: number }) => `Overdue ${n}d`,
  /**
   * **UI V1** (Phase 18.11 T4; the owner's report of 2026-10-30, UI-001 to UI-012 and UI-028): the report's words where
   * it gives them — *Tim Anda*, *Produksi Group*, *Active Agent {Bulan}*, *Recruitment {Bulan}*, *Last updated*, *Leads
   * penjualan*, *Closing*, *Leads rekrut*, *Potensi rekrut*, *Minggu | Bulan*, *Unit | Group*, *Semua* — and the rest
   * proposed in the glossary's §B.10 (Phase 18.11 T4). *Overview*, *Active Agent*, *Recruitment*, *Last updated*, *Unit*,
   * *Group* and *Closing* are kept (§A; UI-006).
   */
  v1: {
    // UI-155 (P19.1-T6): the third tab, *Potensi*, the named metrics' word (ADR-0193), the same in both languages.
    tabs: { overview: kept('Overview'), activities: 'Activities', potensi: kept('Potensi') },
    groupProduction: 'Group production',
    /** UI-003's labels: `month` the month's name in full, written by the caller in the figures' language. */
    activeAgent: ({ month }: { month: string }) => `${kept('Active Agent')} ${month}`,
    recruitment: ({ month }: { month: string }) => `${kept('Recruitment')} ${month}`,
    agentUnit: ({ n }: { n: number }): string => (n === 1 ? 'agent' : 'agents'),
    candidateUnit: ({ n }: { n: number }): string => (n === 1 ? 'candidate' : 'candidates'),
    direct: 'direct',
    /** *dari Rp 612,3 Jt*, *dari 12*: `of` the figure, written by the caller. */
    of: ({ of }: { of: string }) => `of ${of}`,
    /** UI-028: `day` written by the caller, *28 Okt 26*. */
    lastUpdated: ({ day }: { day: string }) => `${kept('Last updated')} ${day}`,
    filterLabel: 'Filter by status',
    all: ({ n }: { n: number }) => `All ${n}`,
    /** A chip's status and its count: `status` the pill's own words. */
    withCount: ({ status, n }: { status: string; n: number }) => `${status} ${n}`,
    /** An accordion's header: `label` the unit's name, `n` the people in it. */
    unitCount: ({ label, n }: { label: string; n: number }) => `${label} · ${n}`,
    /** A unit's header row on a desktop: *Active 1/4*. */
    active: ({ count, of }: { count: number; of: number }) => `Active ${count}/${of}`,
    columns: {
      salesLeads: 'Sales leads',
      closing: kept('Closing'),
      recruitLeads: 'Recruitment leads',
      potentialRecruits: 'Potential recruits',
      /** UI-114 (P19.1-T1 AC-3): a laptop's short column names under *Sales leads* and *Recruitment leads*. */
      leads: kept('Leads'),
      potensi: kept('Potensi'),
      /** P19.7-T2 AC-13 (ADR-0221 §7): `PROPOSALS_MADE`, after *Potensi rekrut* — the proposal spec's own word. */
      proposal: 'Proposal',
    },
    /** *Minggu | Bulan*: in English by its rhythm — *Week* alone is the Calendar's kept tab (§A). */
    span: { week: 'Weekly', month: 'Monthly' },
    scope: { unit: kept('Unit'), group: kept('Group') },
    scopeLabel: `${kept('Unit')} or ${kept('Group')}`,
    previous: 'Previous period',
    next: 'Next period',
    pickDate: 'Pick a date',
    total: 'Total',
    showSection: ({ label }: { label: string }) => `Show ${label}`,
    hideSection: ({ label }: { label: string }) => `Hide ${label}`,
    loadingActivities: 'Loading the activities…',
    /**
     * **The owner's mobile review of 7 November 2026** (P19.8-T4; ADR-0229): the ratio card's picker (MOB UI-184), its
     * *PER ORANG* label — the revision's word, in capitals as a group label — the roster's title with its count when no
     * chip is left but *Semua* (MOB UI-177), and the count tiles' *Semua* (MOB UI-178).
     */
    ratioFilter: 'Ratio for',
    perPerson: 'PER PERSON',
    rosterCount: ({ title, n }: { title: string; n: number }) => `${title} · ${n}`,
    allTile: 'All',
    /** The phone's *⟳ 27 Okt 26*: the words a screen reader hears before the day. */
    lastUpdatedLabel: kept('Last updated'),
    /** The phone's month chip on a tile's label (the Unit mockup's *Active Agent Nov*): `month` the month short. */
    activeAgentShort: kept('Active Agent'),
    recruitmentShort: kept('Recruitment'),
  },
  /**
   * **The Overview of 19 November 2026** (P19.18-T1; ADR-0271; the brief's part A, `unit-overview-*` mockups): the orange
   * panel and its two sheets, the roster's unit lines and person rows, and the KPM Owner's person card. The client's
   * Indonesian verbatim; *Active Agent*, *Recruitment*, *New Hires*, *Leads*, *potensi*, *goal* kept.
   */
  overview: {
    /** The panel's group name for a screen reader, and the three tiles' labels. */
    panelLabel: 'Production and team',
    /** The sheets: `month` the month's name in full, written by the caller. */
    activeAgentTitle: ({ month }: { month: string }) => `${kept('Active Agent')} · ${month}`,
    activeAgentLine: ({ count, of }: { count: string; of: string }) => `${count} of ${of} · from the uploaded production data`,
    activeAgentNotUploaded: 'This month’s production is not uploaded yet',
    activeAgentNone: 'Nobody is an Active Agent this month yet.',
    /** A sheet row's line: `unit` *Unit Anda* or *Unit {NAME}*; the APE and the policies written by the caller. */
    ape: ({ sum }: { sum: string }) => `APE ${sum}`,
    policies: ({ n }: { n: number }) => `${n} ${n === 1 ? 'policy' : 'policies'}`,
    recruitmentTitle: ({ month }: { month: string }) => `${kept('Recruitment')} · ${month}`,
    recruitmentLine: ({ n }: { n: number }) => `${n} new ${n === 1 ? 'agent' : 'agents'} joined this month`,
    recruitmentNone: 'No new agent has joined this month yet.',
    recruitedBy: 'Recruited by',
    joined: ({ day }: { day: string }) => `Joined ${day}`,
    seeInNewHires: `See in ${kept('New Hires')}`,
    /** *n orang* on a unit line, a team line and the card. */
    people: ({ n }: { n: number }) => `${n} ${n === 1 ? 'person' : 'people'}`,
    /** The roster title's ⓘ, now that it carries no status (OD-391). */
    rosterInfo: 'About this roster',
    rosterRules: 'Goal progress is navy below 100% and green from 100%. Test accounts are not counted.',
    /** The tablet's and laptop's line under the coaching status tile: each figure bold, written by the caller. */
    salesLeads: `Sales ${kept('leads')}`,
    recruitLeads: `Recruit ${kept('leads')}`,
    leadsOfPeriod: 'Leads in the period',
    /** The person card (AC-9): the role once, *AAB · Unit AGUS PRASETYO*. */
    cardSalesLeads: `Sales ${kept('leads')}`,
    cardRecruitLeads: `Recruitment ${kept('leads')}`,
    potensiCount: ({ n }: { n: number }) => `${n} potensi`,
    goalProgress: `${kept('Goal')} progress`,
    activity: 'Activity',
    last7: 'last 7 days',
    openProfile: 'Open profile',
    whatsApp: 'WhatsApp',
    /** The phone's floating + (AC-8): its name for a screen reader. */
    addAgent: '+ Add member',
  },
  /**
   * ***The coaching status tile*** (P19.18-T1 AC-8, T5 AC-2; ADR-0267 §5, `COACHING_STATUS`): red *Belum pernah coaching*,
   * green *Coaching n hari lalu* up to 14 days, yellow after — on the Unit Dashboard's rows on a tablet and a laptop, in
   * the KPM Owner's person card and on Coaching's rows. The client's words.
   */
  coachingStatus: {
    never: 'Never coached',
    daysAgo: ({ n }: { n: number }) => (n === 0 ? 'Coached today' : `Coached ${n} ${n === 1 ? 'day' : 'days'} ago`),
    /** Under the tile on Coaching: who led the latest 1:1. */
    by: ({ name }: { name: string }) => `by ${name}`,
  },
  /**
   * **The three views** (the client's message of 11 November 2026, item 7; ADR-0249; glossary *Grup langsung*, *Grup
   * informal*, *Semua downline*): the picker beside the period on *Overview* and the month on *Potensi*, *Grup informal*'s
   * line and its sheet, the tiles' *AB* chip, and the office-wide view's *Belum punya leader*. The Indonesian is the
   * client's own words.
   */
  views: {
    label: 'View',
    /** ***Direct Unit*** (P19.18-T1 AC-2; ADR-0271 §2; glossary): the client's own words in both languages. */
    unit: kept('Direct Unit'),
    direct: 'Direct group',
    informal: 'Informal group',
    downline: `All ${kept('downline')}`,
    /** The tiles' third chip (ADR-0249 §3), a role, kept. */
    ab: kept('AB'),
    /** The office-wide view's people with no leader: a section of the roster, a card on *Potensi*. */
    unled: 'No leader yet',
    /** `n` the ABs below the head in no group of theirs; `name` the head's, in a view of a leader below the reader. */
    absNotInGroup: ({ n, name }: { n: number; name: string | null }) =>
      `${n} ${kept('AB')} below ${name ?? 'you'} ${n === 1 ? 'is' : 'are'} not in a group yet`,
    addToGroup: '+ Add to group',
    sheet: {
      title: 'Add to group',
      /** `name` the head's: whose group the ABs join. */
      line: ({ name }: { name: string }) => `Tag the ${kept('AB')}s below ${name} into a group of theirs. A group is a label: nobody sees more for it.`,
      people: `${kept('AB')} not in a group yet`,
      group: 'Group',
      /** The group made when the head owns none: `first` their first name. */
      newGroupName: ({ first }: { first: string }) => `Group ${first}`,
      newGroup: ({ head, name }: { head: string; name: string }) => `${head} has no group yet. Adding makes one: “${name}”.`,
      add: ({ n }: { n: number }) => (n === 0 ? 'Add' : `Add ${n}`),
      chooseOne: `Choose at least one ${kept('AB')}.`,
      added: ({ n, group }: { n: number; group: string }) => `${n} ${kept('AB')} added to ${group}`,
      failed: 'Nothing was added.',
    },
  },
};

const id: MessagesOf<typeof en> = {
  periods: { '7d': '7 hari terakhir', month: 'Bulan ini', year: 'Tahun ini' },
  period: 'Periode',
  prototype: {
    title: kept('Unit Dashboard'),
    roster: 'Roster tim Anda',
    updateProduction: 'Perbarui produksi',
    yourTeam: 'Tim Anda',
    directGroupProduction: 'Produksi Group',
    potentialActiveTile: 'Berpotensi aktif (Group)',
    potentialRecruitsTile: 'Potensi rekrut (Group)',
    yourUnitRecruits: `${kept('Unit')} Anda`,
    yourAabs: `${kept('AAB')} Anda`,
    aabUnits: `${kept('Unit')} ${kept('AAB')}`,
    yourUnitGroup: `${kept('Unit')} Anda`,
    yourUnitTotal: `${kept('Unit')} Anda — Total`,
    personal: 'Pribadi',
    newHire: kept('New hire'),
    noOneOnOne: `Belum ada ${kept('1:1')}`,
    statusInfo: 'Bagaimana status ditentukan?',
    statusRules: [
      'Dinilai untuk bulan kalender berjalan, apa pun periode yang dipilih di atas.',
      '1. Tidak diproyeksikan mengajukan ≥1 polis bulan ini? → Perlu perhatian, titik.',
      `2. Akan memenuhi syarat. Proyeksi laju ≥90% dari ${kept('target')}? → Sesuai ${kept('target')}.`,
      '3. Akan memenuhi syarat, tetapi laju di bawah 90%? → Perlu dipantau.',
    ].join('\n'),
    gap: 'Selisih',
    activityBreakdown: 'Rincian aktivitas',
    ratios: 'Rasio',
    salesOnly: kept('Sales-only'),
    followUp: `${kept('Follow-up')} yang ditandai (terdeteksi sistem)`,
    dialogHint: 'Masukkan angka bulan terbaru dari laporan perusahaan — angka tahun adalah jumlah bulan-bulannya.',
    dialogName: 'Nama',
    dialogMonth: ({ unit }) => `Pencapaian bulan (${unit})`,
    dialogYear: ({ unit }) => `Pencapaian tahun (${unit})`,
    yourDirectAgents: 'Agen langsung Anda',
    close: 'Tutup',
    cancel: 'Batal',
    saveAll: 'Simpan semua',
  },
  activity: { leads: kept('Set appointment'), appointments: kept('Sales meeting'), closings: kept('Submission polis') },
  statusTooltip: {
    on_track: `Berada di jalur untuk memenuhi syarat sebagai ${kept('Monthly Active Agent')}, pada atau di atas 90% dari laju ${kept('goal')} yang diharapkan.`,
    watch_closely: `Masih di jalur untuk memenuhi syarat sebagai ${kept('Monthly Active Agent')}, tetapi di bawah 90% dari laju ${kept('goal')} yang diharapkan — perlu dicek.`,
    needs_attention: `Tidak diproyeksikan mengajukan polis bulan ini — tidak akan memenuhi syarat sebagai ${kept('Monthly Active Agent')}.`,
    no_goal_set: `Belum ada ${kept('goal')} yang disimpan untuk tahun ini, jadi tidak ada laju untuk mengukur bulan ini.`,
  },
  columns: { name: 'Nama', goal: `Progres ${kept('goal')}`, leads: kept('Leads'), activity: 'Aktivitas', last: `${kept('1:1')} terakhir`, status: 'Status' },
  own: {
    loading: 'Memuat roster tim Anda…',
    tryAgain: 'Coba lagi',
    details: 'Detail',
    notUploaded: 'Belum diunggah',
    notUploadedTag: 'belum diunggah',
    noGoal: `${kept('Goal')} belum diatur`,
    targetMade: `${kept('Target')} tahun ini tercapai`,
    targetMadeNote: `${kept('Target')} tahun ini sudah tercapai sebelum bulan ini dimulai — bulan ini tidak perlu apa-apa lagi.`,
    thisMonth: 'bulan ini',
    produced: ({ sum }) => `produksi ${sum}`,
    proRated: 'prorata',
    // One form for one and many (§B.0 rule 8).
    goalActivities: () => `aktivitas ${kept('goal')}`,
    activityInfo: `Apa yang dihitung sebagai aktivitas ${kept('goal')}?`,
    activityRule: `Aktivitas yang menjadi dasar ${kept('goal')}: ${kept('Set appointment')}, ${kept('Sales meeting')}, ${kept('Submission polis')}. Bukan setiap aktivitas yang dicatat.`,
    ratiosEmpty: `Belum ada ${kept('ratio')} untuk peran ini.`,
    loadingRatios: `Menghitung ${kept('ratio')}…`,
    emptyTitle: `Belum ada siapa pun di ${kept('unit')} Anda.`,
    emptyLine: 'Halaman ini menampilkan orang-orang yang Anda pimpin, setelah ada yang bergabung dengan Anda. Angka Anda sendiri ada di layar berikut:',
    notFoundTitle: `Ini bukan ${kept('unit')} yang bisa Anda buka.`,
    notFoundLine: 'Mungkin dia belum memimpin siapa pun, berada di luar tim Anda, atau alamatnya salah ketik.',
    backToYours: `${kept('Unit Dashboard')} Anda`,
    saving: 'Menyimpan…',
    maaMark: `${kept('Monthly Active Agent')} potensial`,
    newHireMark: ', belum ada penjualan pertama',
    proposalsMade: ({ n }) => `${n} proposal`,
  },
  titleOf: ({ name }) => `${kept('Unit Dashboard')} ${name}`,
  unitOf: ({ name }) => `${kept('Unit')} ${name}`,
  unitTotalOf: ({ name }) => `${kept('Unit')} ${name} — Total`,
  unitLower: ({ name }) => `${kept('Unit')} ${name}`,
  aabsOf: ({ name }) => `${kept('AAB')} ${name}`,
  directAgentsOf: ({ name }) => `Agen langsung ${name}`,
  you: ({ first }) => `Anda (${first})`,
  viewDetails: ({ name }) => (name === null ? 'Lihat detail Anda' : `Lihat detail ${name}`),
  by: ({ name }) => `oleh ${name}`,
  // One form for one and many (§B.0 rule 8): *1 agent*, *12 agent* (§B.1 *+ Tambah agent*).
  agents: ({ n }) => `${n} agent`,
  agentsOf: ({ count, of }) => `${count} / ${of} agent`,
  candidates: ({ n }) => `${n} kandidat`,
  teamLine: ({ direct, under }) => `${direct} langsung · ${under} di bawah ${kept('AAB')}`,
  productionToast: ({ n }) => `Produksi diperbarui untuk ${n} agent.`,
  addedDetail: ({ name }) => `${name} sekarang ada di ${kept('unit')}.`,
  transferDetail: ({ name }) => `${name} pindah setelah ${kept('KPM')} menyetujuinya.`,
  onPace: ({ count, of }) => `Berpotensi aktif: ${count}/${of}`,
  goal: {
    over: ({ pct, sum }) => `${pct} · lebih ${sum}`,
    short: ({ pct, sum }) => `${pct} · kurang ${sum}`,
    ofTarget: ({ sum }) => `dari ${kept('target')} ${sum}`,
    of: 'dari',
  },
  leads: {
    sales: 'Penjualan:',
    recruit: 'Rekrut:',
    closing: ({ n }) => `· ${n} ${kept('closing')}`,
    nominated: ({ n }) => `· ${n} dinominasikan`,
    potentialRecruits: () => 'rekrut potensial',
  },
  touchesOf: ({ target, proRated }) => `/ ${target}${proRated ? ' prorata' : ''} aktivitas ${kept('goal')}`,
  countOf: ({ logged, target, proRated }) => `${logged}/${target}${proRated ? ' prorata' : ''}`,
  gap: {
    remaining: ({ sum }) => `Sisa ${sum}`,
    policies: ({ n, sum }) => `≈ perlu ${n} polis lagi, dengan rata-rata ukuran ${kept('case')}-nya ${sum}.`,
  },
  provenance: {
    yours: `Angka Anda sendiri, diisi di ${kept('Goal Settings')}`,
    theirs: `Angkanya sendiri, diisi di ${kept('Goal Settings')}`,
    typedBy: ({ name }) => `Diisi oleh ${name ?? kept('leader')}, bukan dari unggahan`,
    corrected: ({ month, span, by, day }) =>
      `Dikoreksi setelah unggahan produksi${month ? (span === 'year' ? `, sejak awal tahun per ${month}` : `, ${month}`) : ''}`
      + `${by ? `, oleh ${by}${day ? ` pada ${day}` : ''}` : ''}`,
  },
  marks: {
    missing: ({ who, n }) => `Belum diunggah untuk ${who ?? `${n} orang`}: dihitung dengan angka mereka sendiri.`,
    targetIsGoals: ({ n }) => `${kept('Target')} = ${kept('goal')} tahunan ${n} orang.`,
    newHires: ({ who, n }) => (who === null
      ? `Belum ada penjualan pertama untuk ${n} ${kept('new hire')}, jadi tidak dihitung dalam total ini.`
      : `Belum ada penjualan pertama untuk ${who}, ${kept('new hire')}, jadi tidak dihitung dalam total ini.`),
  },
  locked: ({ month }) => `Produksi untuk ${month} dikunci. ${kept('Owner')} atau ${kept('Admin')} dapat membukanya kembali.`,
  overdue: ({ n }) => `Terlambat ${n} hari`,
  v1: {
    tabs: { overview: kept('Overview'), activities: 'Aktivitas', potensi: kept('Potensi') },
    groupProduction: 'Produksi Group',
    activeAgent: ({ month }) => `${kept('Active Agent')} ${month}`,
    recruitment: ({ month }) => `${kept('Recruitment')} ${month}`,
    // One form for one and many (§B.0 rule 8), as *12 agent* (§B.1 *+ Tambah agent*).
    agentUnit: () => 'agent',
    candidateUnit: () => 'kandidat',
    direct: 'langsung',
    of: ({ of }) => `dari ${of}`,
    lastUpdated: ({ day }) => `${kept('Last updated')} ${day}`,
    filterLabel: 'Filter menurut status',
    all: ({ n }) => `Semua ${n}`,
    withCount: ({ status, n }) => `${status} ${n}`,
    unitCount: ({ label, n }) => `${label} · ${n}`,
    active: ({ count, of }) => `Aktif ${count}/${of}`,
    columns: {
      salesLeads: `${kept('Leads')} penjualan`,
      closing: kept('Closing'),
      recruitLeads: `${kept('Leads')} rekrut`,
      potentialRecruits: 'Potensi rekrut',
      leads: kept('Leads'),
      potensi: kept('Potensi'),
      proposal: 'Proposal',
    },
    span: { week: 'Minggu', month: 'Bulan' },
    scope: { unit: kept('Unit'), group: kept('Group') },
    scopeLabel: `${kept('Unit')} atau ${kept('Group')}`,
    previous: 'Periode sebelumnya',
    next: 'Periode berikutnya',
    pickDate: 'Pilih tanggal',
    total: 'Total',
    showSection: ({ label }) => `Tampilkan ${label}`,
    hideSection: ({ label }) => `Sembunyikan ${label}`,
    loadingActivities: 'Memuat aktivitas…',
    ratioFilter: 'Ratio untuk',
    // MOB UI-184, verbatim.
    perPerson: 'PER ORANG',
    rosterCount: ({ title, n }) => `${title} · ${n}`,
    allTile: 'Semua',
    lastUpdatedLabel: kept('Last updated'),
    activeAgentShort: kept('Active Agent'),
    recruitmentShort: kept('Recruitment'),
  },
  overview: {
    panelLabel: 'Produksi dan tim',
    activeAgentTitle: ({ month }) => `${kept('Active Agent')} · ${month}`,
    activeAgentLine: ({ count, of }) => `${count} dari ${of} · dari data produksi yang diunggah`,
    activeAgentNotUploaded: 'Produksi bulan ini belum diunggah',
    activeAgentNone: `Belum ada ${kept('Active Agent')} bulan ini.`,
    ape: ({ sum }) => `APE ${sum}`,
    policies: ({ n }) => `${n} polis`,
    recruitmentTitle: ({ month }) => `${kept('Recruitment')} · ${month}`,
    recruitmentLine: ({ n }) => `${n} agent baru bergabung bulan ini`,
    recruitmentNone: 'Belum ada agent baru yang bergabung bulan ini.',
    recruitedBy: 'Direkrut oleh',
    joined: ({ day }) => `Bergabung ${day}`,
    seeInNewHires: `Lihat di ${kept('New Hires')}`,
    people: ({ n }) => `${n} orang`,
    rosterInfo: 'Tentang roster ini',
    rosterRules: `Progres ${kept('goal')} berwarna navy di bawah 100% dan hijau mulai 100%. Akun tes tidak dihitung.`,
    salesLeads: `${kept('Leads')} sales`,
    recruitLeads: `${kept('Leads')} rekrut`,
    leadsOfPeriod: `${kept('Leads')} dalam periode ini`,
    cardSalesLeads: `${kept('Leads')} penjualan`,
    cardRecruitLeads: `${kept('Leads')} rekrut`,
    potensiCount: ({ n }) => `${n} potensi`,
    goalProgress: `Progres ${kept('goal')}`,
    activity: 'Aktivitas',
    last7: '7 hari terakhir',
    openProfile: 'Buka profil',
    whatsApp: 'WhatsApp',
    addAgent: '+ Tambah anggota',
  },
  coachingStatus: {
    never: `Belum pernah ${kept('coaching')}`,
    daysAgo: ({ n }) => (n === 0 ? `${kept('Coaching')} hari ini` : `${kept('Coaching')} ${n} hari lalu`),
    by: ({ name }) => `oleh ${name}`,
  },
  // The client's words, verbatim (11 November 2026, item 7).
  views: {
    label: 'Tampilan',
    unit: kept('Direct Unit'),
    direct: 'Grup langsung',
    informal: 'Grup informal',
    downline: `Semua ${kept('downline')}`,
    ab: kept('AB'),
    unled: `Belum punya ${kept('leader')}`,
    absNotInGroup: ({ n, name }) => `${n} ${kept('AB')} di bawah ${name ?? 'Anda'} belum masuk grup`,
    addToGroup: '+ Tambah ke grup',
    sheet: {
      title: 'Tambah ke grup',
      line: ({ name }) => `Tandai ${kept('AB')} di bawah ${name} ke grupnya. Grup hanya label: tidak ada yang melihat lebih banyak karenanya.`,
      people: `${kept('AB')} yang belum masuk grup`,
      group: 'Grup',
      newGroupName: ({ first }) => `Grup ${first}`,
      newGroup: ({ head, name }) => `${head} belum punya grup. Menambahkan akan membuatnya: “${name}”.`,
      add: ({ n }) => (n === 0 ? 'Tambahkan' : `Tambahkan ${n}`),
      chooseOne: `Pilih setidaknya satu ${kept('AB')}.`,
      added: ({ n, group }) => `${n} ${kept('AB')} ditambahkan ke ${group}`,
      failed: 'Tidak ada yang ditambahkan.',
    },
  },
};

export const unitDashboardMessages = defineMessages({ en, id });
