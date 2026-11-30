import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import HomePage from '@/app/(agent)/home/page';
import { Page } from '@/components/page';
import type { TourView } from '@/lib/home';
import type { Me } from '@/lib/session';
import { atWidth, makeMe, renderInIndonesian, renderWithSession, stubFetch, wears } from '@test/harness';
import { AGENT_VIEW, RINA_AGENT } from '@test/home-fixtures';
import { TourProvider } from './tour-context';

const nav = vi.hoisted(() => ({ pathname: '/home', push: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: vi.fn() }),
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(() => { nav.pathname = '/home'; nav.push.mockClear(); });
afterEach(() => vi.unstubAllGlobals());

/**
 * **P19.36-T2 — the welcome tour** (R10; UI-237 (24 Nov); stop motion A, B; ADR-0295 §5): the popup on Home after
 * verification, the thin navy guide bar on each real page, *Lewati*, *Nanti* and Home's strip — the state the server's.
 */

const NEW_MEMBER: Me = makeMe({
  ...RINA_AGENT,
  permissions: [...RINA_AGENT.permissions, 'tour:read', 'tour:update'],
});
const FIVE: TourView['steps'] = ['goal', 'activity', 'leads', 'calendar', 'activation'];
const tour = (over: Partial<TourView> = {}): TourView => ({ state: 'offered', step: null, steps: FIVE, leaderName: 'Stefan Kurniawan', ...over });
const RULES = { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } };

async function openHome(view: TourView, { me = NEW_MEMBER, routes = {} }: { me?: Me; routes?: Parameters<typeof stubFetch>[0] } = {}) {
  atWidth(375);
  const stub = stubFetch({ '/home': { body: AGENT_VIEW }, '/home/tour': { body: view }, ...routes });
  renderInIndonesian(<TourProvider><HomePage /></TourProvider>, { me });
  await waitFor(() => expect(document.querySelector('[data-home-chart]')).not.toBeNull());
  return stub;
}

describe('P19.36-T2 AC-1 the popup on Home', () => {
  it('P19.36-T2 AC-1 Selamat datang di tim STEFAN · Siapkan 5 hal, ±5 menit. · Mulai / Nanti', async () => {
    await openHome(tour());
    const dialog = await screen.findByRole('dialog', { name: 'Selamat datang di tim STEFAN' });
    expect(dialog).toHaveTextContent('Siapkan 5 hal, ±5 menit.');
    const [start, later] = within(dialog).getAllByRole('button').filter((b) => /Mulai|Nanti/.test(b.textContent ?? ''));
    expect(start).toHaveTextContent('Mulai');
    expect(later).toHaveTextContent('Nanti');
    expect((await axe(document.body, RULES)).violations).toEqual([]);
  });

  it('P19.36-T2 AC-1 OD-543 a senior agent’s four steps: Siapkan 4 hal', async () => {
    await openHome(tour({ steps: ['goal', 'activity', 'leads', 'calendar'] }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('Siapkan 4 hal, ±5 menit.');
  });

  it('P19.36-T2 AC-1 Mulai runs it on the server and opens Goal Setting, step 1', async () => {
    const user = userEvent.setup();
    const { calls } = await openHome(tour(), {
      routes: { 'POST /home/tour': { body: tour({ state: 'running', step: 1 }) } },
    });
    await user.click(await screen.findByRole('button', { name: 'Mulai' }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/goals'));
    const post = calls.find((c) => c.init.method === 'POST')!;
    expect(JSON.parse(post.init.body as string)).toEqual({ action: 'start' });
  });

  it('P19.36-T2 AC-1 Nanti keeps it on the server; Home’s strip offers it again with Mulai ›', async () => {
    const user = userEvent.setup();
    const { calls } = await openHome(tour(), {
      routes: { 'POST /home/tour': { body: tour({ state: 'later' }) } },
    });
    await user.click(await screen.findByRole('button', { name: 'Nanti' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(JSON.parse(calls.find((c) => c.init.method === 'POST')!.init.body as string)).toEqual({ action: 'later' });
    const strip = document.querySelector('[data-tour-resume="later"]')!;
    expect(strip).toHaveTextContent('Siapkan 5 hal, ±5 menit');
    expect(within(strip as HTMLElement).getByRole('button', { name: 'Mulai ›' })).toBeInTheDocument();
  });

  it('P19.36-T2 AC-1 the strip after Nanti starts the tour from Home', async () => {
    const user = userEvent.setup();
    await openHome(tour({ state: 'later' }), { routes: { 'POST /home/tour': { body: tour({ state: 'running', step: 1 }) } } });
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Mulai ›' }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/goals'));
  });

  it('P19.36-T2 AC-1 mid-tour, Home’s strip names the step and opens its page without moving it on', async () => {
    const user = userEvent.setup();
    const { calls } = await openHome(tour({ state: 'running', step: 3 }));
    const strip = await waitFor(() => document.querySelector('[data-tour-resume="running"]')!);
    expect(strip).toHaveTextContent('Langkah 3 dari 5 · Lainnya › Leads');
    await user.click(within(strip as HTMLElement).getByRole('button', { name: 'Lanjut ›' }));
    expect(nav.push).toHaveBeenCalledWith('/leads');
    expect(calls.some((c) => c.init.method === 'POST')).toBe(false);
  });

  it('P19.36-T2 AC-1 not before the email is verified; Escape closes it for this visit only, writing nothing', async () => {
    await openHome(tour(), { me: makeMe({ ...NEW_MEMBER, user: { ...NEW_MEMBER.user, emailVerified: false } }) });
    await waitFor(() => expect(document.querySelector('[data-home-tiles]')).not.toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    const user = userEvent.setup();
    const { calls } = await openHome(tour());
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(calls.some((c) => c.init.method === 'POST')).toBe(false);
  });

  /*
   * *Changed 2026-11-30 (OD-600; the browser walk of Phases 19.32–19.41, finding A):* a staff admin has no Home at all —
   * `/home` takes them to the KPM Overview — so neither Home nor the tour is read for them.
   */
  it('P19.36-T2 AC-1 OD-600 a staff admin (R2) is never asked: Home and the tour are not even read', async () => {
    const staff = makeMe({ ...NEW_MEMBER, membership: { ...NEW_MEMBER.membership!, isKpmAdmin: true, isStaff: true } });
    atWidth(375);
    const { calls } = stubFetch({ '/home': { body: AGENT_VIEW }, '/home/tour': { body: tour() } });
    renderInIndonesian(<TourProvider><HomePage /></TourProvider>, { me: staff });
    await screen.findByText('Membuka halaman kerja Anda…');
    expect(calls.some((c) => c.url.includes('/home'))).toBe(false);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each([
    ['a support session', makeMe({ ...NEW_MEMBER, isImpersonating: true, impersonationReadOnly: true })],
    ['somebody without tour:read', RINA_AGENT],
  ])('P19.36-T2 AC-1 %s is never asked: the tour is not even read', async (_who, me) => {
    const { calls } = await openHome(tour(), { me });
    expect(calls.some((c) => c.url.includes('/home/tour'))).toBe(false);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('P19.36-T2 AC-1 none, skipped or done: nothing on Home', async () => {
    for (const state of ['none', 'skipped', 'done'] as const) {
      await openHome(tour({ state }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.querySelector('[data-tour-resume]')).toBeNull();
      vi.unstubAllGlobals();
      document.body.innerHTML = '';
    }
  });
});

/*
 * **19.41's ask never opens over the welcome** (R12: *"never during sign-in/onboarding"*): Home holds *Nyalakan
 * notifikasi?* back while the popup is up, and lets it ask once *Nanti* is chosen.
 */
describe('P19.36-T2 AC-1 the notification ask waits for the welcome popup', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('P19.36-T2 AC-1 while Selamat datang is up there is no Nyalakan notifikasi?; after Nanti it asks', async () => {
    window.localStorage.clear();
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
    );
    Object.defineProperty(navigator, 'standalone', { value: false, configurable: true });
    const registration = { pushManager: { getSubscription: vi.fn(async () => null), subscribe: vi.fn() } };
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { register: vi.fn(async () => registration), ready: Promise.resolve(registration) }, configurable: true,
    });
    vi.stubGlobal('Notification', { permission: 'default', requestPermission: vi.fn(async () => 'default') });
    vi.stubGlobal('PushManager', function PushManager() {});
    const user = userEvent.setup();
    await openHome(tour(), {
      routes: {
        'POST /home/tour': { body: tour({ state: 'later' }) },
        'GET /notifications/push': {
          body: {
            push: 'on', publicKey: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', member: true,
            switches: [{ code: 'morning', on: true, at: '07:30', dayOfMonth: null, minutesBefore: null }],
            quietHours: { on: true, from: '21:00', until: '07:00' },
            device: { subscribed: false, askedCount: 0, nextAskAt: null, neverAsk: false },
          },
        },
      },
    });
    await screen.findByRole('dialog', { name: 'Selamat datang di tim STEFAN' });
    await screen.findByRole('region', { name: 'Instal aplikasi di HP' });
    expect(screen.queryByRole('dialog', { name: 'Nyalakan notifikasi?' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Nanti' }));
    expect(await screen.findByRole('dialog', { name: 'Nyalakan notifikasi?' })).toBeInTheDocument();
  });
});

/** A step's real page: its frame (`Page`) under the tour's state, at the address the step is on. */
async function openStep(view: TourView, path: string, { px = 375, id = true, routes = {} }: { px?: number; id?: boolean; routes?: Parameters<typeof stubFetch>[0] } = {}) {
  nav.pathname = path;
  atWidth(px);
  const stub = stubFetch({ '/home/tour': { body: view }, ...routes });
  (id ? renderInIndonesian : renderWithSession)(
    <TourProvider><Page title="Goal Setting"><p>The page as it always is.</p></Page></TourProvider>, { me: NEW_MEMBER },
  );
  return stub;
}

describe('P19.36-T2 AC-1 the guide bar on the real pages', () => {
  it('P19.36-T2 AC-1 Langkah 1 dari 5 · Lainnya › Goal Setting, five segments, Lewati and Lanjut › — under the title, on the page', async () => {
    await openStep(tour({ state: 'running', step: 1 }), '/goals');
    const bar = await screen.findByRole('navigation', { name: 'Tur perkenalan' });
    expect(bar).toHaveTextContent('Langkah 1 dari 5 · Lainnya › Goal Setting');
    expect(bar.querySelectorAll('i')).toHaveLength(5);
    expect(within(bar).getByRole('button', { name: 'Lewati' })).toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: 'Lanjut ›' })).toBeInTheDocument();
    expect(bar.className.split(' ')).toEqual(expect.arrayContaining(['bg-secondary', 'text-secondary-contrast']));
    expect(screen.getByRole('heading', { level: 1 }).compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('The page as it always is.')).toBeInTheDocument();
    expect((await axe(document.body, RULES)).violations).toEqual([]);
  });

  it('P19.36-T2 AC-1 OD-544 from 1024px the bar names the sidebar, below it the phone’s menus', async () => {
    await openStep(tour({ state: 'running', step: 2 }), '/activity/log', { px: 1280 });
    const bar = await screen.findByRole('navigation', { name: 'Tur perkenalan' });
    const phone = bar.querySelector('[data-where="phone"]')!;
    const laptop = bar.querySelector('[data-where="laptop"]')!;
    expect(phone).toHaveTextContent('Menu bawah › Activity');
    expect(laptop).toHaveTextContent('Menu samping › Activity');
    expect(wears(phone, 1280).split(' ')).toContain('hidden');
    expect(wears(laptop, 375).split(' ')).toContain('hidden');
  });

  it('P19.36-T2 AC-1 only on the step’s own page: elsewhere the page is as it always is', async () => {
    await openStep(tour({ state: 'running', step: 1 }), '/leads');
    await screen.findByText('The page as it always is.');
    await waitFor(() => expect(screen.queryByRole('navigation', { name: 'Tur perkenalan' })).toBeNull());
  });

  it('P19.36-T2 AC-1 Lanjut › moves the server’s tour on and opens the next real page', async () => {
    const user = userEvent.setup();
    const { calls } = await openStep(tour({ state: 'running', step: 1 }), '/goals', {
      routes: { 'POST /home/tour': { body: tour({ state: 'running', step: 2 }) } },
    });
    await user.click(await screen.findByRole('button', { name: 'Lanjut ›' }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/activity/log'));
    expect(JSON.parse(calls.find((c) => c.init.method === 'POST')!.init.body as string)).toEqual({ action: 'next' });
  });

  it('P19.36-T2 AC-1 the last step’s Selesai ends it and opens Home: Selesai! STEFAN bisa melihat progres Anda.', async () => {
    const user = userEvent.setup();
    await openStep(tour({ state: 'running', step: 5 }), '/activation', {
      routes: { 'POST /home/tour': { body: tour({ state: 'done', step: 5 }) } },
    });
    expect(await screen.findByRole('navigation', { name: 'Tur perkenalan' })).toHaveTextContent('Langkah 5 dari 5 · Home › 90-Day Activation');
    await user.click(screen.getByRole('button', { name: 'Selesai' }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/home'));
    expect(await screen.findByText('Selesai! STEFAN bisa melihat progres Anda.')).toBeInTheDocument();
  });

  it('P19.36-T2 AC-1 a senior agent’s tour ends at step 4: Langkah 4 dari 4 · Menu bawah › Calendar, then Selesai', async () => {
    await openStep(tour({ state: 'running', step: 4, steps: ['goal', 'activity', 'leads', 'calendar'] }), '/calendar');
    const bar = await screen.findByRole('navigation', { name: 'Tur perkenalan' });
    expect(bar).toHaveTextContent('Langkah 4 dari 4 · Menu bawah › Calendar');
    expect(within(bar).getByRole('button', { name: 'Selesai' })).toBeInTheDocument();
  });

  it('P19.36-T2 AC-1 Lewati ends it: the bar goes, the page stays', async () => {
    const user = userEvent.setup();
    const { calls } = await openStep(tour({ state: 'running', step: 3 }), '/leads', {
      routes: { 'POST /home/tour': { body: tour({ state: 'skipped', step: 3 }) } },
    });
    await user.click(await screen.findByRole('button', { name: 'Lewati' }));
    await waitFor(() => expect(screen.queryByRole('navigation', { name: 'Tur perkenalan' })).toBeNull());
    expect(JSON.parse(calls.find((c) => c.init.method === 'POST')!.init.body as string)).toEqual({ action: 'skip' });
    expect(nav.push).not.toHaveBeenCalled();
    expect(screen.getByText('The page as it always is.')).toBeInTheDocument();
  });

  it('P19.36-T2 AC-1 a refusal stays under the bar, in the reader’s words', async () => {
    const user = userEvent.setup();
    await openStep(tour({ state: 'running', step: 1 }), '/goals', {
      routes: { 'POST /home/tour': { status: 409, body: { error: { code: 'TOUR_NOT_OFFERED', message: 'Tur perkenalan sudah selesai.', requestId: 'r1' } } } },
    });
    await user.click(await screen.findByRole('button', { name: 'Lanjut ›' }));
    expect(await screen.findByText(/Tur perkenalan sudah selesai\./)).toBeInTheDocument();
    expect(nav.push).not.toHaveBeenCalled();
  });

  it('P19.36-T2 AC-1 in English: Step 1 of 5 · More › Goal Setting, Skip, Next ›', async () => {
    await openStep(tour({ state: 'running', step: 1 }), '/goals', { id: false });
    const bar = await screen.findByRole('navigation', { name: 'Welcome tour' });
    expect(bar).toHaveTextContent('Step 1 of 5 · More › Goal Setting');
    expect(within(bar).getByRole('button', { name: 'Skip' })).toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: 'Next ›' })).toBeInTheDocument();
  });
});
