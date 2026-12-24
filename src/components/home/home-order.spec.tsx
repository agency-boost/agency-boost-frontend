import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import HomePage from '@/app/(agent)/home/page';
import type { HomeView } from '@/lib/home';
import type { Me } from '@/lib/session';
import { atWidth, makeMe, renderInIndonesian, renderWithSession, stubFetch, wears } from '@test/harness';
import type { PushState } from '@/lib/push';
import { BOARD, RECOGNITIONS, myPoints, strip } from '@test/gamification-fixtures';
import { AGENT_VIEW, AGUS_AB, LEADER, NEW_AGENT_VIEW, NEW_LEADER, RINA_AGENT } from '@test/home-fixtures';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/home',
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => vi.unstubAllGlobals());

/**
 * **P19.36-T1 — Home's new order** (UI-240, UI-243, UI-244 (24 Nov); stop motion P, R; ADR-0295): the phone's order 8px
 * apart, the Poin card and the streak strip, the buttons, the tiles by role, *Aksi hari ini*, *Aktivitas 7 hari terakhir*
 * with its average and its empty days, the team report, the leaderboard and *Bintang KPM* — and the tablet and the laptop.
 */

const GAME = ['gamification:read'];
const AB: Me = makeMe({ ...AGUS_AB, permissions: [...AGUS_AB.permissions, ...GAME] });
const AGENT: Me = makeMe({ ...RINA_AGENT, permissions: [...RINA_AGENT.permissions, ...GAME] });

const ROUTES = {
  '/gamification/me': { body: myPoints({ streak: strip({ state: 'at_risk', loggedToday: false, current: 12, hoursLeft: 9 }) }) },
  '/gamification/leaderboard': { body: BOARD },
  '/gamification/recognitions': { body: RECOGNITIONS },
};

const ORDER = ['quote', 'points', 'buttons', 'tiles', 'actions', 'chart', 'team', 'leaderboard', 'recognitions'] as const;
const block = (name: string) => document.querySelector<HTMLElement>(`[data-home-${name}]`);
const tiles = () => [...block('tiles')!.querySelectorAll<HTMLElement>('[data-home-tile]')];
const tileKeys = () => tiles().map((t) => t.getAttribute('data-home-tile'));
const RULES = { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } };

async function open(view: HomeView, { px = 375, me = AB, id = true }: { px?: number; me?: Me; id?: boolean } = {}) {
  atWidth(px);
  const stub = stubFetch({ '/home': { body: view }, ...ROUTES });
  (id ? renderInIndonesian : renderWithSession)(<HomePage />, { me });
  await waitFor(() => expect(block('chart')).not.toBeNull());
  await waitFor(() => expect(block('recognitions')).not.toBeNull());
  // A leader's *Laporan aktivitas tim* is fetched when Home first draws (the bundle, 2026-11-30): wait for it as for the rest.
  if (view.leader) await waitFor(() => expect(document.querySelector('[data-home-team]')).not.toBeNull());
  return stub;
}

const follows = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('P19.36-T1 AC-1 the order on a phone, 8px apart', () => {
  it.each([375, 360])('P19.36-T1 AC-1 at %ipx an AB: quote · Poin + streak · buttons · tiles · Aksi · Aktivitas 7 hari · Laporan · Leaderboard · Bintang KPM + Naik tier', async (px) => {
    await open(LEADER, { px });
    const drawn = ORDER.map(block);
    expect(drawn.every((el) => el !== null)).toBe(true);
    for (let i = 1; i < drawn.length; i += 1) expect(follows(drawn[i - 1]!, drawn[i]!)).toBe(true);
    // One column, 8px between the blocks.
    const page = document.querySelector('[data-home]')!.firstElementChild!;
    expect(wears(page, px).split(' ')).toEqual(expect.arrayContaining(['flex', 'flex-col', 'gap-2']));
    // The streak strip under the Poin card.
    const points = block('points')!;
    expect(follows(points.querySelector('[data-poin-card]')!, points.querySelector('[data-streak-strip]')!)).toBe(true);
  });

  it('P19.36-T1 AC-1 an agent: no Laporan aktivitas tim, the leaderboard and Bintang KPM still last', async () => {
    await open(AGENT_VIEW, { me: AGENT });
    expect(block('team')).toBeNull();
    expect(follows(block('chart')!, block('leaderboard')!)).toBe(true);
    expect(follows(block('leaderboard')!, block('recognitions')!)).toBe(true);
  });

  it('P19.36-T1 AC-1 the Poin card opens Pencapaian; the strip opens the Streak sheet, its Log opens Log Activity today', async () => {
    await open(LEADER);
    expect(block('points')!.querySelector('[data-poin-card]')).toHaveAttribute('href', '/achievements');
    expect(block('points')!.querySelector('[data-streak-log]')).toHaveAttribute('href', '/activity/log');
    expect(within(block('points')!).getByRole('button', { name: /hari streak/ })).toHaveAttribute('aria-haspopup', 'dialog');
    expect(block('points')).toHaveTextContent('Belum aman');
  });

  it('P19.36-T1 AC-1 the buttons: an AB’s Buat proposal orange and Tambah user white; an agent’s Buat proposal alone, across the row', async () => {
    await open(LEADER);
    const make = screen.getByRole('link', { name: 'Buat proposal' });
    const add = screen.getByRole('link', { name: 'Tambah anggota' });
    expect(make.className.split(' ')).toEqual(expect.arrayContaining(['bg-primary', 'text-primary-contrast', 'min-h-11']));
    expect(add.className.split(' ')).toEqual(expect.arrayContaining(['bg-card', 'text-navy', 'min-h-11']));
    expect(follows(make, add)).toBe(true);
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    await open(AGENT_VIEW, { me: AGENT });
    expect(screen.queryByRole('link', { name: 'Tambah anggota' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Buat proposal' }).className).toContain('bg-primary');
    expect(wears(block('buttons')!, 375).split(' ')).toContain('grid-cols-1');
  });

  it('P19.36-T1 AC-1 Leaderboard · Bulan ini: the small podium, the rows around the reader’s, Semua › to the Leaderboard', async () => {
    await open(LEADER);
    const board = block('leaderboard')!;
    expect(board).toHaveTextContent('Leaderboard · Bulan ini');
    expect(within(board).getByRole('link', { name: 'Seluruh Leaderboard' })).toHaveAttribute('href', '/leaderboard');
    expect(board.querySelector('[data-podium="mini"]')).not.toBeNull();
    expect(board.querySelector('[data-me]')).toHaveTextContent('Felicia Elvina· Anda84');
  });

  it('P19.36-T1 AC-1 Bintang KPM and Naik tier close the page, six on a tablet', async () => {
    await open(LEADER);
    const stars = block('recognitions')!;
    expect(stars.querySelectorAll('[data-recognition]')).toHaveLength(6);
    expect(stars).toHaveTextContent('Naik tier');
    const grid = stars.querySelector('[data-recognition]')!.parentElement!;
    expect(wears(grid, 768).split(' ')).toContain('grid-cols-6');
    expect(wears(grid, 1280).split(' ')).toContain('grid-cols-3');
  });

  it('P19.36-T1 AC-1 with no gamification read the cards are simply not drawn; Home still is', async () => {
    atWidth(375);
    stubFetch({ '/home': { body: LEADER } });
    renderInIndonesian(<HomePage />, { me: AB });
    await waitFor(() => expect(block('chart')).not.toBeNull());
    expect(block('points')).toBeNull();
    expect(block('leaderboard')).toBeNull();
    expect(block('recognitions')).toBeNull();
  });
});

describe('P19.36-T1 AC-1 UI-244 the quote card: a tap for the next', () => {
  it('P19.36-T1 AC-1 UI-244 a tap turns to the next of the approved quotes, fading in, and Boost changes pose', async () => {
    const user = userEvent.setup();
    await open(LEADER);
    const card = block('quote')!;
    expect(card.querySelector('[data-boost="thinking"]')).not.toBeNull();
    await user.click(within(card).getByRole('button', { name: /Tampilkan kutipan berikutnya/ }));
    expect(card.querySelector('[data-quote-text]')).toHaveTextContent('Gantungkan cita-citamu setinggi langit.');
    expect(card.querySelector('[data-quote-text]')).toHaveAttribute('lang', 'id');
    expect(card.querySelector('[data-quote-text]')!.className).toContain('ab-quote-up');
    expect(card.querySelector('[data-boost="celebrating"]')).not.toBeNull();
    // The list wraps: past the last, the first.
    await user.click(within(card).getByRole('button', { name: /Tampilkan kutipan berikutnya/ }));
    expect(card.querySelector('[data-quote-text]')).toHaveTextContent('Well done is better than well said.');
    expect(card.querySelector('[data-boost="pointing"]')).not.toBeNull();
  });
});

describe('P19.36-T1 AC-2 the tiles: 84px, one target each, by role', () => {
  it('P19.36-T1 AC-2 an AB: Aktivitas saya · Jadwal hari ini · Active Agent · Coaching 7 hari · Leads · New hires', async () => {
    await open(LEADER);
    expect(tiles().map((t) => [t.getAttribute('data-home-tile'), t.getAttribute('href')])).toEqual([
      ['activity', '/activity/log'],
      ['schedule', '/calendar?view=agenda&date=2026-10-30'],
      ['activeAgent', '/unit/dashboard'],
      ['coached', '/coaching'],
      ['leads', '/leads'],
      ['newHires', '/new-hires'],
    ]);
    expect(tiles()[2]).toHaveTextContent('Active Agent4dari 12 · Okt');
    expect(tiles()[3]).toHaveTextContent('Coaching 7 hari2dari 12');
    expect(tiles()[1]).toHaveTextContent('Jadwal hari ini2meeting · 3 tugas');
    for (const tile of tiles()) {
      expect(tile.className.split(' ')).toEqual(expect.arrayContaining(['h-[84px]', 'rounded-2xl', 'bg-card']));
      // One target: the tile is the one link, nothing inside it is another.
      expect(tile.querySelectorAll('a, button')).toHaveLength(0);
    }
  });

  it('P19.36-T1 AC-2 Aktivitas saya: the orange ＋ Log across the tile at 0, no ›; n hari ini and the › otherwise', async () => {
    await open(LEADER);
    expect(tiles()[0].querySelector('[data-log-pill]')).toHaveTextContent('Log');
    expect(tiles()[0].querySelector('.-rotate-90')).toBeNull();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    await open({ ...LEADER, activity: { ...LEADER.activity, today: 2 } });
    expect(tiles()[0]).toHaveTextContent('Aktivitas saya2hari ini');
    expect(tiles()[0].querySelector('[data-log-pill]')).toBeNull();
    expect(tiles()[0].querySelector('.-rotate-90')).not.toBeNull();
  });

  it('P19.36-T1 AC-2 a new agent: Aktivitas saya · Jadwal hari ini · Leads · 90 hari 14 / 15, to their activation', async () => {
    await open(NEW_AGENT_VIEW, { me: AGENT });
    expect(tileKeys()).toEqual(['activity', 'schedule', 'leads', 'activation']);
    expect(tiles()[3]).toHaveTextContent('90 hari14/ 15');
    expect(tiles()[3]).toHaveAttribute('href', '/activation');
  });

  it('P19.36-T1 AC-2 a senior agent (≥ 1 year): Goal tahun ini 42% dari target, to Personal Summary’s Tahunan', async () => {
    await open(AGENT_VIEW, { me: AGENT });
    expect(tileKeys()).toEqual(['activity', 'schedule', 'leads', 'goal']);
    expect(tiles()[3]).toHaveTextContent('Goal tahun ini42%dari target');
    expect(tiles()[3]).toHaveAttribute('href', '/summary');
  });

  it('P19.36-T1 AC-2 Goal tahun ini with no goal to measure reads –, never 0%', async () => {
    await open({ ...AGENT_VIEW, agentTile: { kind: 'goal', done: 0, total: 0, percent: null, senior: true } }, { me: AGENT });
    expect(tiles()[3]).toHaveTextContent(/^Goal tahun ini–$/);
  });

  it('P19.36-T1 AC-2 an AAB with nobody: the six at zero, 0 dari – on the leader tiles', async () => {
    await open(NEW_LEADER);
    expect(tiles()).toHaveLength(6);
    expect(tiles()[2]).toHaveTextContent('0dari – · Okt');
    expect(tiles()[3]).toHaveTextContent('0dari –');
  });
});

describe('P19.36-T1 AC-3 Aktivitas 7 hari terakhir', () => {
  it('P19.36-T1 AC-3 solid orange bars, the value on each, a navy ✕ box for a day with nothing — never 0 — and Hari ini in bold orange', async () => {
    await open(LEADER);
    const chart = block('chart')!;
    const days = [...chart.querySelectorAll<HTMLElement>('[data-chart-day]')];
    expect(days).toHaveLength(7);
    // 0 · 0 · 3 · 6 · 4 · 5 · 0: three days of nothing are boxes, four are bars.
    expect(days.map((d) => (d.querySelector('[data-chart-nothing]') ? '✕' : d.querySelector('[data-chart-bar]') ? 'bar' : '?')))
      .toEqual(['✕', '✕', 'bar', 'bar', 'bar', 'bar', '✕']);
    expect(days[3]).toHaveTextContent('6');
    expect(days[0].textContent).not.toMatch(/0/);
    for (const bar of chart.querySelectorAll('[data-chart-bar]')) expect(bar.className.split(' ')).toContain('bg-primary');
    const box = days[0].querySelector('[data-chart-nothing]')!;
    expect(box.className.split(' ')).toEqual(expect.arrayContaining(['border-dashed', 'bg-secondary-50']));
    expect((box as HTMLElement).style.height).toBe('30px');
    /*
     * The browser walk of 2026-11-30, finding C: the stop motion's `.c7b` corners — 8px over 3px on a bar, 8px on the ✕ box
     * — never the card's 16px, which made a short bar a dome and the box a circle.
     */
    for (const bar of chart.querySelectorAll('[data-chart-bar]')) {
      expect(bar.className.split(' ')).toEqual(expect.arrayContaining(['rounded-t-md', 'rounded-b-[3px]', 'w-full', 'max-w-8']));
      expect(bar.className).not.toMatch(/rounded-(t-)?(lg|xl|full)/);
    }
    expect(box.className.split(' ')).toEqual(expect.arrayContaining(['rounded-md', 'w-full', 'max-w-8']));
    expect(box.className).not.toMatch(/rounded-(lg|xl|full)/);
    expect(days[6]).toHaveAttribute('data-today', 'true');
    expect(days[6]).toHaveTextContent('Hari ini');
  });

  it('P19.36-T1 AC-3 every day’s column is a button to Log Activity on that date, named for a screen reader', async () => {
    await open(LEADER);
    const chart = block('chart')!;
    const days = [...chart.querySelectorAll<HTMLElement>('[data-chart-day]')];
    expect(days.map((d) => d.getAttribute('href'))).toEqual(LEADER.activity.days.map((d) => `/activity/log?date=${d.date}`));
    expect(days[0]).toHaveAccessibleName(/belum dilaporkan\. Catat aktivitas di hari ini/);
    expect(days[3]).toHaveAccessibleName(/: 6\. Catat aktivitas di hari ini/);
    expect(days[0].className.split(' ')).toEqual(expect.arrayContaining(['h-full', 'min-h-11']));
  });

  it('P19.36-T1 AC-3 the dashed 7-day average with its key, rata-rata 2,6; the header’s n aktivitas › opens the dashboard', async () => {
    await open(LEADER);
    const chart = block('chart')!;
    expect(chart.querySelector('[data-chart-key]')).toHaveTextContent('rata-rata 2,6');
    expect(chart.querySelector('[data-chart-average]')!.className).toContain('border-dashed');
    const total = chart.querySelector('[data-chart-total]')!;
    expect(total).toHaveTextContent('18 aktivitas');
    expect(total).toHaveAttribute('href', '/activity/dashboard');
  });

  it('P19.36-T1 AC-3 OD-546 a week of nothing: seven ✕, each its day’s way in, and no average', async () => {
    await open(NEW_LEADER);
    const chart = block('chart')!;
    expect(chart.querySelectorAll('[data-chart-nothing]')).toHaveLength(7);
    expect(chart.querySelectorAll('a[data-chart-day]')).toHaveLength(7);
    expect(chart.querySelector('[data-chart-key]')).toBeNull();
    expect(chart.querySelector('[data-chart-average]')).toBeNull();
  });
});

describe('P19.36-T1 AC-4 a tablet and a laptop (section R)', () => {
  it('P19.36-T1 AC-4 at 768px: the phone’s order in one column; Poin + streak side by side; an agent’s tiles four in a row', async () => {
    await open(NEW_AGENT_VIEW, { px: 768, me: AGENT });
    expect(wears(document.querySelector('[data-home]')!.firstElementChild!, 768).split(' ')).toEqual(expect.arrayContaining(['flex', 'flex-col']));
    expect(wears(block('points')!, 768).split(' ')).toContain('grid-cols-2');
    expect(wears(block('tiles')!, 768).split(' ')).toContain('grid-cols-4');
    expect(wears(block('points')!, 375).split(' ')).not.toContain('grid-cols-2');
  });

  it('P19.36-T1 AC-4 at 768px an AB’s six tiles three in a row', async () => {
    await open(LEADER, { px: 768 });
    expect(wears(block('tiles')!, 768).split(' ')).toContain('grid-cols-3');
  });

  it.each([1024, 1280])('P19.36-T1 AC-4 at %ipx two columns: the reader’s day on the left, the team and the KPM on the right', async (px) => {
    await open(LEADER, { px });
    const grid = document.querySelector('[data-home]')!.firstElementChild!;
    expect(wears(grid, px).split(' ')).toEqual(expect.arrayContaining(['grid', 'grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]']));
    const left = document.querySelector('[data-home-column="me"]')!;
    const right = document.querySelector('[data-home-column="team"]')!;
    for (const name of ['quote', 'points', 'buttons', 'tiles', 'actions', 'chart']) expect(left.contains(block(name))).toBe(true);
    for (const name of ['team', 'leaderboard', 'recognitions']) expect(right.contains(block(name))).toBe(true);
    expect(wears(block('tiles')!, px).split(' ')).toContain('grid-cols-3');
    // Poin + streak one under the other in the left column.
    expect(wears(block('points')!, px).split(' ')).not.toContain('grid-cols-2');
  });

  it.each([375, 768, 1280])('P19.36-T1 AC-1 AC-4 at %ipx Home passes axe with every block drawn', async (px) => {
    await open(LEADER, { px });
    expect((await axe(document.body, RULES)).violations).toEqual([]);
  });
});

describe('P19.36-T1 Home in Indonesian', () => {
  it('P19.36-T1 the brief’s words, verbatim', async () => {
    await open(NEW_AGENT_VIEW, { me: AGENT });
    for (const words of ['Aktivitas saya', 'Jadwal hari ini', '90 hari', 'Aktivitas 7 hari terakhir', 'rata-rata 2,6', 'Leaderboard · Bulan ini', 'Semua', 'Buat proposal']) {
      expect(document.body).toHaveTextContent(words);
    }
  });

  it('P19.36-T1 in English, its own words', async () => {
    await open(AGENT_VIEW, { me: AGENT, id: false });
    for (const words of ['Goal this year', 'of target', 'Activity, last 7 days', 'average 2.6', 'Leaderboard · This month']) {
      expect(document.body).toHaveTextContent(words);
    }
  });
});

/*
 * **19.41's cards on Home** (P19.36-T1 AC-1; ADR-0290 §2, ADR-0300; the 26 Nov stop motion 4, OD-547): `PhoneAppCards`
 * under the greeting and above the quote; its *Nyalakan notifikasi?* once Home has read itself.
 */
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const PUSH: PushState = {
  push: 'on',
  publicKey: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  member: true,
  switches: [{ code: 'morning', on: true, at: '07:30', dayOfMonth: null, minutesBefore: null }] as PushState['switches'],
  quietHours: { on: true, from: '21:00', until: '07:00' },
  device: { subscribed: false, askedCount: 0, nextAskAt: null, neverAsk: false },
};

/** A phone's browser tab, as the push spec draws one: Chrome on Android, notifications not yet asked. */
function androidTab() {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ANDROID);
  Object.defineProperty(navigator, 'standalone', { value: false, configurable: true });
  const registration = { pushManager: { getSubscription: vi.fn(async () => null), subscribe: vi.fn() } };
  Object.defineProperty(navigator, 'serviceWorker', {
    value: { register: vi.fn(async () => registration), ready: Promise.resolve(registration) }, configurable: true,
  });
  vi.stubGlobal('Notification', { permission: 'default', requestPermission: vi.fn(async () => 'default') });
  vi.stubGlobal('PushManager', function PushManager() {});
}

describe('P19.36-T1 AC-1 OD-547 the phone’s cards (Phase 19.41) on Home', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('P19.36-T1 AC-1 Instal aplikasi di HP stands under the greeting and above the quote; the ask follows Home’s read', async () => {
    window.localStorage.clear();
    androidTab();
    atWidth(375);
    stubFetch({ '/home': { body: AGENT_VIEW }, ...ROUTES, 'GET /notifications/push': { body: PUSH } });
    renderInIndonesian(<HomePage />, { me: AGENT });
    const install = await screen.findByRole('region', { name: 'Instal aplikasi di HP' });
    const cards = install.closest('[data-phone-cards]')!;
    expect(follows(screen.getByRole('heading', { level: 1 }), cards)).toBe(true);
    expect(follows(cards, block('quote')!)).toBe(true);
    expect(await screen.findByRole('dialog', { name: 'Nyalakan notifikasi?' })).toBeInTheDocument();
  });

  it('P19.36-T1 AC-1 nothing of theirs when the device has nothing to say, and Home is unchanged', async () => {
    atWidth(375);
    stubFetch({ '/home': { body: AGENT_VIEW }, ...ROUTES });
    renderInIndonesian(<HomePage />, { me: AGENT });
    await waitFor(() => expect(block('chart')).not.toBeNull());
    expect(document.querySelector('[data-phone-cards]')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

