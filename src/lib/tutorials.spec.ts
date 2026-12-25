import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  forgetTutorialLinks, markWatched, offersTutorials, readProgress, readTutorialLinks, snoozeUntil, TUTORIAL_PROGRESS_EVENT, tutorialsFor,
  writeProgress,
} from './tutorials';
import { makeMe } from '@test/harness';

/** **feat-tutorial-video — the list, the links and this device's progress** (the prototype *kartu Home + Panduan*). */
describe('feat-tutorial-video tutorialsFor: who is offered which video, in which order', () => {
  it('a leader gets the leader video first, then everybody’s', () => {
    expect(tutorialsFor(true).map((t) => t.code)).toEqual(['coaching', 'log-activity', 'calendar', 'leads', 'goal-setting', 'personal-summary']);
  });

  it('an agent gets only everybody’s: no Coaching', () => {
    expect(tutorialsFor(false).map((t) => t.code)).toEqual(['log-activity', 'calendar', 'leads', 'goal-setting', 'personal-summary']);
  });
});

describe('feat-tutorial-video the progress, per membership, on this device', () => {
  beforeEach(() => window.localStorage.clear());

  it('starts empty: nothing watched, not snoozed, not hidden', () => {
    expect(readProgress('mem-1')).toEqual({ watched: [], snoozedUntil: null, hidden: false });
  });

  it('keeps each membership’s own: two people on one phone', () => {
    markWatched('mem-1', 'coaching');
    expect(readProgress('mem-1').watched).toEqual(['coaching']);
    expect(readProgress('mem-2').watched).toEqual([]);
  });

  it('marks a video watched once, however often it is played', () => {
    markWatched('mem-1', 'log-activity');
    markWatched('mem-1', 'log-activity');
    expect(readProgress('mem-1').watched).toEqual(['log-activity']);
  });

  it('tells every screen when it changes', () => {
    const heard = vi.fn();
    window.addEventListener(TUTORIAL_PROGRESS_EVENT, heard);
    writeProgress('mem-1', (p) => ({ ...p, hidden: true }));
    window.removeEventListener(TUTORIAL_PROGRESS_EVENT, heard);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(readProgress('mem-1').hidden).toBe(true);
  });

  it('reads broken storage as empty, never throws', () => {
    window.localStorage.setItem('ab.tutorials.mem-1', '{not json');
    expect(readProgress('mem-1')).toEqual({ watched: [], snoozedUntil: null, hidden: false });
  });
});

describe('feat-tutorial-video snoozeUntil: Besok and 3 hari lagi, at midnight on this device', () => {
  const now = new Date(2026, 11, 24, 15, 30);

  it('Besok is tomorrow at 00:00', () => {
    expect(new Date(snoozeUntil(1, now))).toEqual(new Date(2026, 11, 25));
  });

  it('3 hari lagi is three days on at 00:00, across the month', () => {
    expect(new Date(snoozeUntil(3, new Date(2026, 11, 30, 9)))).toEqual(new Date(2027, 0, 2));
  });
});

describe('feat-tutorial-video readTutorialLinks', () => {
  const env = process.env.NEXT_PUBLIC_APP_ENV;
  beforeEach(() => forgetTutorialLinks());
  afterEach(() => { process.env.NEXT_PUBLIC_APP_ENV = env; vi.unstubAllGlobals(); });
  const answer = (status: number, body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json' },
  })));

  it('keys the server’s signed links by code', async () => {
    answer(200, { items: [{ code: 'coaching', videoUrl: 'https://s/v', posterUrl: 'https://s/p' }] });
    expect(await readTutorialLinks()).toEqual({ coaching: { code: 'coaching', videoUrl: 'https://s/v', posterUrl: 'https://s/p' } });
  });

  it('in development, a server with no bucket falls back to the local copies', async () => {
    process.env.NEXT_PUBLIC_APP_ENV = 'development';
    answer(503, { error: { code: 'STORAGE_NOT_CONFIGURED', message: 'x' } });
    const links = await readTutorialLinks();
    expect(links['log-activity']).toEqual({
      code: 'log-activity', videoUrl: '/dev-tutorials/log-activity.mp4', posterUrl: '/dev-tutorials/log-activity.jpg',
    });
  });

  it('anywhere else the refusal stands: no local copies on staging or production', async () => {
    process.env.NEXT_PUBLIC_APP_ENV = 'staging';
    answer(503, { error: { code: 'STORAGE_NOT_CONFIGURED', message: 'x' } });
    await expect(readTutorialLinks()).rejects.toBeTruthy();
  });
});

describe('feat-tutorial-video readTutorialLinks is one read for the card, the page and the player', () => {
  beforeEach(() => forgetTutorialLinks());
  afterEach(() => vi.unstubAllGlobals());

  it('shares one request for most of the links’ hour, then reads again', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ items: [] }), { headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetch);
    await Promise.all([readTutorialLinks(1_000), readTutorialLinks(2_000)]);
    await readTutorialLinks(1_000 + 49 * 60_000);
    expect(fetch).toHaveBeenCalledTimes(1);
    await readTutorialLinks(1_000 + 51 * 60_000);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe('feat-tutorial-video offersTutorials: one rule for the card, the menu and the page', () => {
  const me = makeMe();
  it('a member in the office on a field rung', () => {
    expect(offersTutorials(me)).toBe(me.membership?.status === 'active' && me.membership.isStaff !== true);
  });
  it.each([
    ['nobody signed in', null],
    ['somebody in no office', makeMe({ membership: null })],
    ['a staff admin', makeMe({ membership: { ...me.membership!, isStaff: true } })],
    ['a pending membership', makeMe({ membership: { ...me.membership!, status: 'pending' } })],
    ['a support session', makeMe({ isImpersonating: true })],
  ])('not %s', (_who, reader) => {
    expect(offersTutorials(reader)).toBe(false);
  });
});
