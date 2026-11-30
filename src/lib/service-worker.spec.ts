import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const SOURCE = readFileSync(join(__dirname, '..', '..', 'public', 'sw.js'), 'utf8');

type Handler = (event: Record<string, unknown>) => void;

/** `public/sw.js` in a worker's scope of its own: its listeners, `registration` and `clients` recorded. */
function worker(windows: Array<{ url: string; focus: () => Promise<unknown>; navigate?: (url: string) => Promise<unknown> }> = []) {
  const handlers: Record<string, Handler> = {};
  const shown: Array<{ title: string; options: Record<string, unknown> }> = [];
  const opened: string[] = [];
  const self = {
    location: { origin: 'https://agencyboost.id' },
    addEventListener: (type: string, fn: Handler) => { handlers[type] = fn; },
    skipWaiting: vi.fn(),
    registration: { showNotification: async (title: string, options: Record<string, unknown>) => { shown.push({ title, options }); } },
    clients: {
      claim: vi.fn(async () => undefined),
      matchAll: async () => windows,
      openWindow: async (url: string) => { opened.push(url); },
    },
  };
  const commonjs = { exports: {} as { appPath: (v: unknown) => string } };
  runInNewContext(SOURCE, { self, module: commonjs, URL });
  /** Fire an event and wait for what it asked to be waited for. */
  const fire = async (type: string, event: Record<string, unknown>) => {
    let waited: Promise<unknown> = Promise.resolve();
    handlers[type]({ ...event, waitUntil: (p: Promise<unknown>) => { waited = p; } });
    await waited;
  };
  return { fire, shown, opened, appPath: commonjs.exports.appPath };
}

const data = (body: unknown) => ({ json: () => (typeof body === 'string' ? JSON.parse(body) : body) });

describe('public/sw.js — the service worker (P19.41-T3; ADR-0300 §6)', () => {
  it('shows a push: its title, its line, its tag, the app’s icon, and the page a tap opens', async () => {
    const sw = worker();
    await sw.fire('push', { data: data({ title: 'Isi aktivitas hari ini', body: 'Belum ada aktivitas tercatat.', url: '/activity/log', tag: 'N2:2026-11-26' }) });
    expect(sw.shown).toEqual([{
      title: 'Isi aktivitas hari ini',
      options: { body: 'Belum ada aktivitas tercatat.', tag: 'N2:2026-11-26', icon: '/icons/icon-192.png', lang: 'id', data: { url: '/activity/log' } },
    }]);
  });

  it('a push with no payload, or one that is not JSON, still shows the app’s name and opens Home', async () => {
    const sw = worker();
    await sw.fire('push', { data: null });
    await sw.fire('push', { data: { json: () => { throw new SyntaxError('not json'); } } });
    expect(sw.shown.map((s) => [s.title, (s.options.data as { url: string }).url])).toEqual([['AgencyBoost', '/home'], ['AgencyBoost', '/home']]);
  });

  it('opens only a path of this app: another origin, //host or a backslash is Home', () => {
    const { appPath } = worker();
    expect(appPath('/events/66f0')).toBe('/events/66f0');
    expect(appPath('https://evil.example/x')).toBe('/home');
    expect(appPath('//evil.example/x')).toBe('/home');
    expect(appPath('/\\evil.example')).toBe('/home');
    expect(appPath(42)).toBe('/home');
  });

  it('a tap focuses the app’s open window and takes it to the page', async () => {
    const navigate = vi.fn(async () => undefined);
    const open = { url: 'https://agencyboost.id/home', focus: vi.fn(async () => open), navigate };
    const sw = worker([{ url: 'https://elsewhere.example/', focus: vi.fn(async () => undefined) }, open]);
    const close = vi.fn();
    await sw.fire('notificationclick', { notification: { close, data: { url: '/events/66f0' } } });
    expect(close).toHaveBeenCalledOnce();
    expect(open.focus).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith('https://agencyboost.id/events/66f0');
    expect(sw.opened).toEqual([]);
  });

  it('with no window open, a tap opens one on the page', async () => {
    const sw = worker();
    await sw.fire('notificationclick', { notification: { close: vi.fn(), data: { url: '/surveys/run-1' } } });
    expect(sw.opened).toEqual(['https://agencyboost.id/surveys/run-1']);
  });

  it('keeps no cache and answers no fetch: it never serves a stale screen', () => {
    expect(SOURCE).not.toMatch(/addEventListener\(\s*'fetch'/);
    expect(SOURCE).not.toMatch(/caches\./);
  });
});
