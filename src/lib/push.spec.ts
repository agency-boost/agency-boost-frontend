import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  decide, deviceKindOf, inAppBrowserOf, isIpad, keyBytes, laterFrom, markOpened, openedThisSession, openingPopups, PUSH_ASK,
  readDeviceMemory, rememberOnDevice, systemBrowserLink, type DecisionInput, type OpeningInput,
} from './push';

const UA = {
  android: 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  ipadDesktop: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  laptop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0',
  whatsapp: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 WhatsApp/2.24',
  instagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0',
  facebook: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Mobile/15E148 [FBAN/FBIOS;FBAV/480.0]',
};

const NOW = new Date('2026-11-26T03:00:00Z');
const day = (n: number) => new Date(NOW.getTime() + n * 24 * 60 * 60 * 1000).toISOString();

/** An Android phone in Chrome, push on, never asked: situation A. */
const base = (over: Partial<DecisionInput> = {}, memory: Partial<DecisionInput['memory']> = {}): DecisionInput => ({
  pushOn: true, supported: true, permission: 'default', device: 'android', standalone: false, inApp: false, supportSession: false,
  memory: { askedCount: 0, nextAskAt: null, neverAsk: false, blockedHiddenUntil: null, installHiddenUntil: null, ...memory },
  now: NOW, ...over,
});

describe('lib/push — the device (P19.41-T1, T2; R11, R12)', () => {
  it('tells the device apart: Android, iPhone, an iPad that says Macintosh, a laptop', () => {
    expect(deviceKindOf(UA.android)).toBe('android');
    expect(deviceKindOf(UA.iphone)).toBe('ios');
    expect(deviceKindOf(UA.ipadDesktop, 5)).toBe('ios');
    expect(isIpad(UA.ipadDesktop, 5)).toBe(true);
    expect(deviceKindOf(UA.ipadDesktop, 0)).toBe('desktop');
    expect(deviceKindOf(UA.laptop)).toBe('desktop');
    expect(deviceKindOf('Nokia3310')).toBe('other');
  });

  it('Case 15 knows an app’s own browser: WhatsApp, Instagram, Facebook — and Chrome is none', () => {
    expect(inAppBrowserOf(UA.whatsapp)).toBe('whatsapp');
    expect(inAppBrowserOf(UA.instagram)).toBe('instagram');
    expect(inAppBrowserOf(UA.facebook)).toBe('facebook');
    expect(inAppBrowserOf(UA.android)).toBeNull();
    expect(inAppBrowserOf(UA.iphone)).toBeNull();
  });

  it('R11 opens the page in the system browser where it can: Chrome’s intent, Safari’s scheme', () => {
    const href = 'https://agencyboost.id/home?x=1';
    expect(systemBrowserLink(href, 'android')).toBe('intent://agencyboost.id/home?x=1#Intent;scheme=https;package=com.android.chrome;end');
    expect(systemBrowserLink(href, 'ios')).toBe('x-safari-https://agencyboost.id/home?x=1');
    expect(systemBrowserLink(href, 'desktop')).toBeNull();
    expect(systemBrowserLink('not a url', 'android')).toBeNull();
  });

  it('reads the VAPID key into the bytes applicationServerKey takes', () => {
    const bytes = keyBytes('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
    expect(bytes.length).toBe(65);
    expect(bytes[0]).toBe(4);
  });
});

describe('lib/push — R12’s situations A–E, decided for Home (P19.41-T2 AC-1)', () => {
  it('A — first time, permission default, never asked: the sheet, without Jangan tanya lagi (Case 16)', () => {
    expect(decide(base())).toEqual({ situation: 'A', sheet: { offerNever: false }, cards: ['install'] });
  });

  it('A on a laptop (Case 18): the sheet, and no install card — “di HP”', () => {
    expect(decide(base({ device: 'desktop' }))).toEqual({ situation: 'A', sheet: { offerNever: false }, cards: [] });
  });

  it('B — already allowed: never asked again (Case 19)', () => {
    expect(decide(base({ permission: 'granted', standalone: true }))).toEqual({ situation: 'B', sheet: null, cards: [] });
  });

  it('C — Nanti saja: nothing for seven days, then the sheet with Jangan tanya lagi; three times in all (Case 20)', () => {
    expect(decide(base({}, { askedCount: 1, nextAskAt: day(PUSH_ASK.LATER_DAYS) }))).toMatchObject({ situation: 'C', sheet: null });
    expect(decide(base({ now: new Date(day(PUSH_ASK.LATER_DAYS)) }, { askedCount: 1, nextAskAt: day(PUSH_ASK.LATER_DAYS) })))
      .toMatchObject({ situation: 'C', sheet: { offerNever: true } });
    expect(decide(base({ now: new Date(day(14)) }, { askedCount: 2, nextAskAt: day(14) }))).toMatchObject({ sheet: { offerNever: true } });
    // After the third time, never again.
    expect(decide(base({ now: new Date(day(30)) }, { askedCount: PUSH_ASK.MAX_ASKS, nextAskAt: day(21) })))
      .toMatchObject({ situation: 'C', sheet: null });
  });

  it('D — Jangan tanya lagi: the sheet never shows again', () => {
    expect(decide(base({ now: new Date(day(400)) }, { askedCount: 2, neverAsk: true }))).toMatchObject({ situation: 'D', sheet: null });
  });

  it('E — blocked: never asked; the red card, then not again for thirty days (Case 22)', () => {
    expect(decide(base({ permission: 'denied', standalone: true }))).toEqual({ situation: 'E', sheet: null, cards: ['blocked'] });
    const hidden = { blockedHiddenUntil: day(PUSH_ASK.BLOCKED_CARD_DAYS) };
    expect(decide(base({ permission: 'denied', standalone: true }, hidden)).cards).toEqual([]);
    expect(decide(base({ permission: 'denied', standalone: true, now: new Date(day(PUSH_ASK.BLOCKED_CARD_DAYS)) }, hidden)).cards)
      .toEqual(['blocked']);
  });

  it('Case 17 — an iPhone in Safari is never asked; its card is Mau dapat pengingat? while push is on', () => {
    expect(decide(base({ device: 'ios' }))).toEqual({ situation: 'ios-safari', sheet: null, cards: ['ios-install-first'] });
    // Installed (iOS 16.4+), opened from the icon: asked as anybody (R11: "continues with R12 situation A").
    expect(decide(base({ device: 'ios', standalone: true }))).toEqual({ situation: 'A', sheet: { offerNever: false }, cards: [] });
    // Push off: the plain install card.
    expect(decide(base({ device: 'ios', pushOn: false })).cards).toEqual(['install']);
  });

  it('Case 15 — inside WhatsApp: Buka di Chrome atau Safari, no install card, never asked', () => {
    expect(decide(base({ inApp: true }))).toEqual({ situation: 'in-app', sheet: null, cards: ['open-in-browser'] });
  });

  it('R11 — the install card: hidden from the Home Screen, and for seven days after Nanti saja', () => {
    expect(decide(base({ standalone: true })).cards).toEqual([]);
    expect(decide(base({}, { installHiddenUntil: day(PUSH_ASK.INSTALL_LATER_DAYS) })).cards).toEqual([]);
    expect(decide(base({ now: new Date(day(PUSH_ASK.INSTALL_LATER_DAYS)) }, { installHiddenUntil: day(PUSH_ASK.INSTALL_LATER_DAYS) })).cards)
      .toEqual(['install']);
  });

  it('OD-499 — push off: nothing is asked; a support session never asks; a browser without push is not asked', () => {
    expect(decide(base({ pushOn: false }))).toMatchObject({ situation: 'push-off', sheet: null });
    expect(decide(base({ supportSession: true }))).toMatchObject({ situation: 'support-session', sheet: null });
    expect(decide(base({ supported: false }))).toMatchObject({ situation: 'unsupported', sheet: null });
    expect(decide(base({ permission: 'unsupported' }))).toMatchObject({ situation: 'unsupported', sheet: null });
  });
});

/**
 * **The two popups on opening, by device** (P19.45-T1 AC-1 to AC-3; OD-617; ADR-0305): the plan `openingPopups` makes
 * from `decide`'s answer — install first, then the ask, each only where it may be.
 */
describe('lib/push — the popups when the app opens (P19.45-T1; OD-617)', () => {
  const opening = (over: Partial<DecisionInput> = {}, extra: Partial<OpeningInput> = {}, memory: Partial<OpeningInput['memory']> = {}) => {
    const input = base(over);
    return openingPopups({
      decision: decide(input),
      device: input.device,
      standalone: input.standalone,
      inApp: input.inApp,
      supportSession: input.supportSession,
      installOffered: true,
      memory: { installHiddenUntil: null, installPopupUntil: null, ...memory },
      openedThisSession: false,
      now: NOW,
      ...extra,
    });
  };

  it('Android in Chrome, never asked: the install sheet, then the ask — in that order (AC-3)', () => {
    expect(opening()).toEqual(['install', 'ask']);
  });

  it('Android without the browser’s install offer — installed already, or a browser that never offers: the ask alone', () => {
    expect(opening({}, { installOffered: false })).toEqual(['ask']);
  });

  it('an iPhone in Safari: the install sheet only — Safari cannot receive push (AC-3)', () => {
    expect(opening({ device: 'ios', supported: false, permission: 'unsupported' }, { installOffered: false })).toEqual(['install']);
    expect(opening({ device: 'ios' }, { installOffered: false })).toEqual(['install']);
  });

  it('an iPhone opened from its Home Screen icon: never the install sheet, and asked (situation A)', () => {
    expect(opening({ device: 'ios', standalone: true }, { installOffered: false })).toEqual(['ask']);
  });

  it('the installed app on Android: the ask alone; allowed already (B), nothing at all', () => {
    expect(opening({ standalone: true })).toEqual(['ask']);
    expect(opening({ standalone: true, permission: 'granted' })).toEqual([]);
  });

  it('inside WhatsApp, Instagram or Facebook: Buka di Chrome atau Safari, never the ask (AC-1)', () => {
    expect(opening({ inApp: true })).toEqual(['open-in-browser']);
    expect(opening({ inApp: true, device: 'ios' }, { installOffered: false })).toEqual(['open-in-browser']);
  });

  it('a laptop: no install sheet (OD-590) — the ask, in its tab (AC-3)', () => {
    expect(opening({ device: 'desktop' })).toEqual(['ask']);
    expect(opening({ device: 'desktop', permission: 'granted' })).toEqual([]);
  });

  it('push off: the install sheet still opens on a phone; nothing on a laptop', () => {
    expect(opening({ pushOn: false })).toEqual(['install']);
    expect(opening({ pushOn: false, device: 'desktop' })).toEqual([]);
  });

  it('seven days after the install sheet opened by itself, or after the card’s Nanti saja — the card’s own wait (AC-1)', () => {
    const wait = day(PUSH_ASK.INSTALL_LATER_DAYS);
    expect(opening({}, {}, { installPopupUntil: wait })).toEqual(['ask']);
    expect(opening({}, {}, { installHiddenUntil: wait })).toEqual(['ask']);
    expect(opening({}, { now: new Date(wait) }, { installPopupUntil: wait })).toEqual(['install', 'ask']);
  });

  it('each under 19.41’s caps: the ask after Nanti saja waits seven days, three times in all; D and E never (AC-2)', () => {
    expect(opening({}, {}, {})).toContain('ask');
    expect(opening({ memory: { askedCount: 1, nextAskAt: day(3), neverAsk: false, blockedHiddenUntil: null, installHiddenUntil: null } })).toEqual(['install']);
    expect(opening({ memory: { askedCount: PUSH_ASK.MAX_ASKS, nextAskAt: null, neverAsk: false, blockedHiddenUntil: null, installHiddenUntil: null } })).toEqual(['install']);
    expect(opening({ memory: { askedCount: 1, nextAskAt: null, neverAsk: true, blockedHiddenUntil: null, installHiddenUntil: null } })).toEqual(['install']);
    expect(opening({ permission: 'denied' })).toEqual(['install']);
  });

  it('once a session: a later Home in the same session opens nothing by itself; a support session never', () => {
    expect(opening({}, { openedThisSession: true })).toEqual([]);
    expect(opening({ supportSession: true })).toEqual([]);
  });

  it('remembers the session’s opening in sessionStorage, and a storage that throws reads as not opened', () => {
    window.sessionStorage.clear();
    expect(openedThisSession()).toBe(false);
    markOpened();
    expect(openedThisSession()).toBe(true);
    window.sessionStorage.clear();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('SecurityError'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('SecurityError'); });
    expect(() => markOpened()).not.toThrow();
    expect(openedThisSession()).toBe(false);
    vi.restoreAllMocks();
  });
});

describe('lib/push — what the device remembers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('makes a device id once, and keeps the ask’s three', () => {
    const first = readDeviceMemory();
    expect(first.deviceId).toMatch(/^[a-f0-9]{32}$/);
    expect(readDeviceMemory().deviceId).toBe(first.deviceId);
    rememberOnDevice({ askedCount: 2, nextAskAt: laterFrom(NOW, 7), neverAsk: true });
    expect(readDeviceMemory()).toMatchObject({ askedCount: 2, nextAskAt: day(7), neverAsk: true, deviceId: first.deviceId });
  });

  it('P19.45 keeps when the install sheet may open by itself again', () => {
    expect(readDeviceMemory().installPopupUntil).toBeNull();
    rememberOnDevice({ installPopupUntil: laterFrom(NOW, PUSH_ASK.INSTALL_LATER_DAYS) });
    expect(readDeviceMemory().installPopupUntil).toBe(day(7));
    window.localStorage.setItem('ab.push.device', JSON.stringify({ deviceId: 'abcdef0123456789', installPopupUntil: 7 }));
    expect(readDeviceMemory().installPopupUntil).toBeNull();
  });

  it('storage that throws reads as a device never asked, and a write that fails is forgotten (try/catch)', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('SecurityError'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
    expect(readDeviceMemory()).toMatchObject({ askedCount: 0, nextAskAt: null, neverAsk: false });
    expect(() => rememberOnDevice({ neverAsk: true })).not.toThrow();
  });

  it('a stored value of the wrong shape is read as nothing', () => {
    window.localStorage.setItem('ab.push.device', JSON.stringify({ deviceId: '../x', askedCount: -4, neverAsk: 'yes' }));
    expect(readDeviceMemory()).toMatchObject({ askedCount: 0, neverAsk: false });
    expect(readDeviceMemory().deviceId).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  });
});

describe('lib/push — the ask’s numbers are the server’s (invariant §7)', () => {
  it('PUSH_ASK mirrors the backend’s domain/constants/push.ts', () => {
    const source = readFileSync(join(__dirname, '..', '..', '..', 'backend', 'src', 'domain', 'constants', 'push.ts'), 'utf8');
    const block = /export const PUSH_ASK = Object\.freeze\(\{([\s\S]*?)\}/.exec(source)?.[1] ?? '';
    const server = Object.fromEntries([...block.matchAll(/(\w+): (\d+)/g)].map(([, key, value]) => [key, Number(value)]));
    expect(server).toEqual({ ...PUSH_ASK });
  });
});
