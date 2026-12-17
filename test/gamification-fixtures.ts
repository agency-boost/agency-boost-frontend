import type {
  Leaderboard, LeaderboardRow, MyPoints, PointRules, PointsHistory, Recognitions, StreakSheet, StreakStrip, TierCard,
} from '@/lib/gamification';

/**
 * **Gamification's answers, as the API gives them** (P19.35; ADR-0294): Felicia's year — 820 points, Gold, a 12-day
 * streak safe today — the KPM's month, and the running month's *Bintang KPM*. Numbers are the stop motion's (section Q).
 */
const TIERS = [
  { code: 'BRONZE', name: 'Bronze', min: 0 },
  { code: 'SILVER', name: 'Silver', min: 100 },
  { code: 'GOLD', name: 'Gold', min: 500 },
  { code: 'PLATINUM', name: 'Platinum', min: 1500 },
  { code: 'DIAMOND', name: 'Diamond', min: 3000 },
] as const;

export const BANDS = [
  { band: 'grey', from: 0 }, { band: 'yellow', from: 7 }, { band: 'orange', from: 14 }, { band: 'red', from: 30 },
  { band: 'purple', from: 60 },
] as MyPoints['bands'];

export const strip = (over: Partial<StreakStrip> = {}): StreakStrip => ({
  state: 'safe', current: 12, record: 21, loggedToday: true, flame: 'yellow', hoursLeft: null, ...over,
});

export function myPoints(over: Partial<MyPoints> = {}): MyPoints {
  const points = over.points ?? 820;
  const tiers: TierCard[] = TIERS.map((t, i) => ({
    ...t,
    status: i < 2 ? 'open' : i === 2 ? 'current' : 'locked',
    toReach: i > 2 ? t.min - points : null,
  }));
  return {
    year: 2026,
    points,
    tier: { ...TIERS[2] },
    next: { ...TIERS[3] },
    toNext: 1500 - points,
    percent: 32,
    tiers,
    streak: strip(),
    celebration: null,
    bands: BANDS,
    ...over,
  };
}

export const HISTORY: PointsHistory = {
  days: [
    {
      date: '2026-11-24', total: 8,
      rows: [
        { source: 'event_check_in', detail: null, subject: 'Kickoff 2026', count: 1, points: 5 },
        { source: 'lead', detail: null, subject: 'Sella', count: 1, points: 2 },
        { source: 'activity_day', detail: null, subject: null, count: 1, points: 1 },
      ],
    },
    {
      date: '2026-11-23', total: 7,
      rows: [
        { source: 'sales_meeting', detail: null, subject: null, count: 1, points: 3 },
        { source: 'coaching', detail: 'attended', subject: 'Stefan Kurniawan', count: 1, points: 3 },
        { source: 'activity_day', detail: null, subject: null, count: 1, points: 1 },
      ],
    },
  ],
  nextBefore: null,
};

export const RULES: PointRules = {
  year: 2026,
  rules: [
    { source: 'activity_day', points: 1, per: 'day', count: 79, earned: 79 },
    { source: 'lead', points: 2, per: 'lead', count: 38, earned: 76 },
    { source: 'sales_meeting', points: 3, per: 'meeting', count: 52, earned: 156 },
    { source: 'coaching', points: 3, per: 'session', count: 18, earned: 54 },
    { source: 'event_check_in', points: 5, per: 'event', count: 9, earned: 45 },
    { source: 'training_module', points: 5, per: 'module', count: 14, earned: 70 },
    { source: 'closing', points: 20, per: 'closing', count: 15, earned: 300 },
    { source: 'recruit', points: 20, per: 'recruit', count: 2, earned: 40 },
  ],
};

export const person = (membershipId: string, name: string, leader = false) => ({
  membershipId, name, rungCode: leader ? 'AB' : 'AGENT', leader, photoUrl: null,
});

export const row = (rank: number, name: string, points: number, leader = false, me = false): LeaderboardRow => ({
  ...person(`m-${rank}`, name, leader), rank, points, closings: 0, recruits: 0, tie: null, active: true, tier: null, me,
});

export const BOARD: Leaderboard = {
  period: 'month', from: '2026-11-01', to: '2026-11-30', status: 'running', finalOn: '2026-12-04', today: '2026-11-26',
  startedOn: '2026-11-24', previous: null, next: null, breakdown: 'own', canExport: false,
  rows: [
    row(1, 'Agus Setiawan', 148, true), row(2, 'Stefan Kurniawan', 137, true), row(3, 'Tan Irene Sutanto', 121, true),
    row(4, 'Bill S', 110, true), row(5, 'Grace Greina', 96), row(6, 'Sella Kumalasari', 88), row(7, 'Felicia Elvina', 84, false, true),
  ],
  me: row(7, 'Felicia Elvina', 84, false, true),
  around: [row(6, 'Sella Kumalasari', 88), row(7, 'Felicia Elvina', 84, false, true)],
};

export const SHEET: StreakSheet = {
  me: strip(),
  month: '2026-11',
  days: Array.from({ length: 30 }, (_, i) => ({
    date: `2026-11-${String(i + 1).padStart(2, '0')}`,
    state: i + 1 < 13 ? 'missed' : i + 1 < 26 ? 'logged' : i + 1 === 26 ? 'today' : 'future',
  })),
  bands: BANDS,
  team: {
    safeToday: 1, total: 2,
    people: [
      { ...person('m-sella', 'Sella Kumalasari'), current: 0, loggedToday: false, state: 'at_risk', flame: 'grey' },
      { ...person('m-bill', 'Bill S', true), current: 22, loggedToday: true, state: 'safe', flame: 'orange' },
    ],
  },
  kpm: [{ ...person('m-stefan', 'Stefan Kurniawan', true), current: 31, loggedToday: true, state: 'safe', flame: 'red' }],
};

export const RECOGNITIONS: Recognitions = {
  month: '2026-11',
  recognitions: [
    { code: 'MOST_CLOSINGS', value: 5, winner: person('m-agus', 'Agus Setiawan', true) },
    { code: 'MOST_PRESENTATIONS', value: 14, winner: person('m-sella', 'Sella Kumalasari') },
    { code: 'MOST_RECRUITS', value: 2, winner: person('m-tan', 'Tan Irene Sutanto', true) },
    { code: 'MOST_RECRUIT_PRESENTATIONS', value: 0, winner: null },
    { code: 'BEST_COACH', value: 6, winner: person('m-bill', 'Bill S', true) },
    { code: 'LONGEST_STREAK', value: 31, winner: person('m-stefan', 'Stefan Kurniawan', true) },
  ],
  naikTier: {
    total: 5,
    people: [
      { ...person('m-grace', 'Grace Greina'), tier: { code: 'GOLD', name: 'Gold', min: 500 } },
      { ...person('m-fe', 'Felicia Elvina'), tier: { code: 'SILVER', name: 'Silver', min: 100 } },
      { ...person('m-jarot', 'Jarot'), tier: { code: 'SILVER', name: 'Silver', min: 100 } },
      { ...person('m-vito', 'Vito'), tier: { code: 'SILVER', name: 'Silver', min: 100 } },
      { ...person('m-jasper', 'Jasper Sugiharto'), tier: { code: 'SILVER', name: 'Silver', min: 100 } },
    ],
  },
};
