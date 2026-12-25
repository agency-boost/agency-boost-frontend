import { api } from './api-client';
import type { Me } from './session';

/**
 * **The tutorial videos** (feat-tutorial-video; the owner's go-ahead of 23 Dec 2026; the prototype *kartu Home +
 * Panduan* of 17 Dec): one short silent video per feature, offered one at a time on Home's card, all of them on the
 * *Panduan* page, and each on its own feature's page behind *▶ Cara …*.
 *
 * **One list, here.** The server signs a link to each file (`GET /tutorials`); who is offered which video, in which
 * order, and what it is called are this list's. A leader by role gets the leader videos too (the prototype: *"leader
 * mendapat semua video agent ditambah video leader"*), and a leader's card starts with them.
 */
export type TutorialCode = 'coaching' | 'log-activity' | 'calendar' | 'leads' | 'goal-setting' | 'personal-summary';
export type TutorialAudience = 'leader' | 'all';

export interface Tutorial {
  code: TutorialCode;
  audience: TutorialAudience;
  /** The feature's page, for the end screen's *Buka …* and to put *▶ Cara …* on. */
  href: string;
  /** The kept page name, the same in both languages. */
  feature: string;
}

export const TUTORIALS: readonly Tutorial[] = [
  { code: 'coaching', audience: 'leader', href: '/coaching', feature: 'Coaching' },
  { code: 'log-activity', audience: 'all', href: '/activity/log', feature: 'Log Activity' },
  { code: 'calendar', audience: 'all', href: '/calendar', feature: 'Calendar' },
  { code: 'leads', audience: 'all', href: '/leads', feature: 'Leads' },
  { code: 'goal-setting', audience: 'all', href: '/goals', feature: 'Goal Setting' },
  { code: 'personal-summary', audience: 'all', href: '/summary', feature: 'Personal Summary' },
];

/** The videos a reader is offered: a leader all of them (leader videos are listed first), anyone else everybody's. */
export function tutorialsFor(leader: boolean): Tutorial[] {
  return TUTORIALS.filter((t) => leader || t.audience === 'all');
}

/**
 * **Who is offered the videos** — the card, the *Panduan* tile and page, *▶ Cara …*: somebody in the office on a field
 * rung, not a staff admin, and not a support session (it only watches; nothing it does should count as the member's).
 */
export function offersTutorials(me: Me | null | undefined): boolean {
  const membership = me?.membership;
  return membership?.status === 'active' && membership.isStaff !== true && me?.isImpersonating !== true;
}

export interface TutorialLink {
  code: TutorialCode;
  videoUrl: string;
  posterUrl: string;
}

/**
 * `GET /tutorials`: a signed link to each video and its poster, valid an hour. **A developer's API has no bucket** and
 * answers `503 STORAGE_NOT_CONFIGURED`; in development the screens then play the copies in `public/dev-tutorials/`
 * (not in the repository), so the flow can be seen on a laptop. Anywhere else the refusal stands.
 */
async function fetchTutorialLinks(): Promise<Record<string, TutorialLink>> {
  try {
    const { items } = await api<{ items: TutorialLink[] }>('/tutorials');
    return Object.fromEntries(items.map((i) => [i.code, i]));
  } catch (err) {
    if (process.env.NEXT_PUBLIC_APP_ENV !== 'development') throw err;
    return Object.fromEntries(TUTORIALS.map((t) => [t.code, {
      code: t.code, videoUrl: `/dev-tutorials/${t.code}.mp4`, posterUrl: `/dev-tutorials/${t.code}.jpg`,
    }]));
  }
}

/** Kept a little under the links' hour, so the card, the page and the player share one read. */
const LINKS_KEPT_MS = 50 * 60 * 1000;
let kept: { at: number; links: Promise<Record<string, TutorialLink>> } | null = null;

export function readTutorialLinks(now = Date.now()): Promise<Record<string, TutorialLink>> {
  if (kept && now - kept.at < LINKS_KEPT_MS) return kept.links;
  const links = fetchTutorialLinks();
  kept = { at: now, links };
  links.catch(() => { if (kept?.links === links) kept = null; });
  return links;
}

/** For the specs: forget the links read so far. */
export function forgetTutorialLinks(): void {
  kept = null;
}

/**
 * **What the reader did with the videos, on this device** (the owner, 23 Dec: localStorage first). Per membership, so
 * two people on one phone keep their own. `snoozedUntil` — *Nanti saja*'s *Besok* or *3 hari lagi*; `hidden` — the
 * card's ×, which keeps every video on the *Panduan* page.
 */
export interface TutorialProgress {
  watched: TutorialCode[];
  snoozedUntil: string | null;
  hidden: boolean;
}

const EMPTY: TutorialProgress = { watched: [], snoozedUntil: null, hidden: false };
const keyOf = (membershipId: string) => `ab.tutorials.${membershipId}`;
export const TUTORIAL_PROGRESS_EVENT = 'ab-tutorial-progress';

export function readProgress(membershipId: string): TutorialProgress {
  try {
    const raw = window.localStorage.getItem(keyOf(membershipId));
    return raw ? { ...EMPTY, ...(JSON.parse(raw) as Partial<TutorialProgress>) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function writeProgress(membershipId: string, change: (p: TutorialProgress) => TutorialProgress): TutorialProgress {
  const next = change(readProgress(membershipId));
  try {
    window.localStorage.setItem(keyOf(membershipId), JSON.stringify(next));
  } catch {
    // A private window without storage: the card simply comes back next time.
  }
  window.dispatchEvent(new Event(TUTORIAL_PROGRESS_EVENT));
  return next;
}

export const markWatched = (membershipId: string, code: TutorialCode) =>
  writeProgress(membershipId, (p) => (p.watched.includes(code) ? p : { ...p, watched: [...p.watched, code] }));

/** *Besok* is tomorrow at 00:00; *3 hari lagi* three days on, at 00:00 — both on this device's clock. */
export function snoozeUntil(days: 1 | 3, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return d.toISOString();
}
