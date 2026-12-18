import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { englishOnly, englishShown } from '@test/english-left';
import { gamificationMessages } from '@/i18n/messages/gamification';
import AgentLayout from '@/app/(agent)/layout';
import { atWidth, makeMe, renderInLayout, stubFetch, withLanguage } from '@test/harness';
import { SHELL_STUBS } from '@test/activation-fixtures';
import { BOARD, myPoints, RECOGNITIONS, row } from '@test/gamification-fixtures';
import LeaderboardPage from './page';

const address = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/leaderboard',
  useSearchParams: () => new URLSearchParams(address.search),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  address.search = '';
});

const ME = makeMe({ permissions: ['gamification:read', 'gamification:acknowledge'] });

const STARS = { period: 'month', month: '2026-11', from: BOARD.from, to: BOARD.to, status: 'running', finalOn: BOARD.finalOn, recognitions: RECOGNITIONS.recognitions };

const show = (routes: Record<string, unknown> = {}) => {
  const stub = stubFetch({
    ...SHELL_STUBS,
    '/gamification/me': { body: myPoints() },
    '/gamification/leaderboard?period=month': { body: BOARD },
    '/gamification/leaderboard/stars?month=2026-11': { body: STARS },
    '/gamification/leaderboard?period=week': {
      body: { ...BOARD, period: 'week', from: '2026-11-23', to: '2026-11-29', rows: [row(1, 'Bill S', 40, true), row(2, 'Felicia Elvina', 12, false, true)], me: row(2, 'Felicia Elvina', 12, false, true) },
    },
    ...routes,
  } as never);
  renderInLayout(AgentLayout, withLanguage(<LeaderboardPage />, 'id'), { me: ME });
  return stub;
};

/** ***Leaderboard*** (`/leaderboard`; P19.35-T3 AC-1; UI-242 (24 Nov); stop motion Q, R), wired to `GET /gamification/leaderboard`. */
describe('Leaderboard (UI-242)', () => {
  it('AC-1 Bulan ini: the podium — #1 raised with the crown — the list from #4, the reader’s row highlighted', async () => {
    show();
    expect(await screen.findByRole('heading', { name: 'Leaderboard', level: 1 })).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Minggu ini', 'Bulan ini', 'Tahun ini']);
    await screen.findByText('Anda');
    expect(document.querySelector('[data-podium="page"]')).not.toBeNull();
    expect([...document.querySelectorAll('[data-place]')].map((p) => p.getAttribute('aria-label'))).toEqual([
      'Juara 2: Stefan Kurniawan, 137 poin', 'Juara 1: Agus Setiawan, 148 poin', 'Juara 3: Tan Irene Sutanto, 121 poin',
    ]);
    const list = document.querySelector('[data-leaderboard-rows]') as HTMLElement;
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    expect(within(list).getByText('Anda').closest('li')).toHaveAttribute('aria-current', 'true');
  });

  it('AC-1 Minggu ini reads the week', async () => {
    const stub = show();
    await userEvent.click(await screen.findByRole('tab', { name: 'Minggu ini' }));
    expect(await screen.findByLabelText('Juara 1: Bill S, 40 poin')).toBeInTheDocument();
    expect(stub.calls.some((c) => c.url.includes('/gamification/leaderboard?period=week'))).toBe(true);
  });

  it('AC-1 laptop: a 720px reading column and the larger podium', async () => {
    atWidth(1280);
    show();
    await screen.findAllByRole('tab');
    await screen.findByText('Anda');
    expect(document.querySelector('[data-leaderboard]')).toHaveClass('lg:max-w-form');
    expect(document.querySelector('[data-podium="wide"]')).not.toBeNull();
  });

  it('nobody with points yet in a running period: says so, with no podium (the server ranks who has points)', async () => {
    show({ '/gamification/leaderboard?period=month': { body: { ...BOARD, rows: [], me: null, around: [] } } });
    expect(await screen.findByText('Belum ada poin di periode ini.')).toBeInTheDocument();
    expect(document.querySelector('[data-podium]')).toBeNull();
  });

  const FINAL = {
    ...BOARD, status: 'final', today: '2026-12-17', next: '2026-12-01', breakdown: 'all', canExport: true,
    rows: [...BOARD.rows.slice(0, 5), { ...row(6, 'Sella Kumalasari', 96), tie: 'later' }, { ...row(7, 'Jarot', 12), active: false }], me: null,
  };
  const owner = { '/gamification/leaderboard?period=month&on=2026-11-01': { body: FINAL } };

  it('UI-300, UI-301 the period row: its name, its status with the dates, and arrows that stop at the ends', async () => {
    show({
      '/gamification/leaderboard?period=month': { body: { ...BOARD, from: '2026-12-01', to: '2026-12-31', today: '2026-12-17', finalOn: '2027-01-04', previous: '2026-11-01' } },
      ...owner,
    });
    expect(await screen.findByRole('heading', { name: 'Desember 2026' })).toBeInTheDocument();
    expect(screen.getByText(/^Berjalan · 1–17 Des/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Periode berikutnya' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Periode sebelumnya' }));
    expect(await screen.findByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
    expect(screen.getByText(/^Final · dikunci 4 Des/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Periode sebelumnya' })).toBeDisabled();
    expect(screen.getByText('Seri 96 · lebih lambat')).toBeInTheDocument();
    expect(screen.getByText('tidak aktif lagi')).toBeInTheDocument();
  });

  it('a period before points were counted: Belum ada data, since when they are, and no Unduh', async () => {
    show({ '/gamification/leaderboard?period=month': { body: { ...BOARD, status: 'empty', rows: [], me: null, around: [], canExport: true } } });
    expect(await screen.findByText(/mulai dihitung 24 Nov 2026/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Unduh' })).toBeNull();
  });

  it('UI-302 an agent opens their own points alone, and has no Unduh', async () => {
    show({
      '/gamification/leaderboard/breakdown?period=month&on=2026-11-01&membershipId=m-7': {
        body: { ...BOARD, person: BOARD.me, lines: [{ source: 'closing', count: 4, each: 20, points: 80 }, { source: 'lead', count: 2, each: 2, points: 4 }] },
      },
    });
    await screen.findByText('Anda');
    expect(screen.getAllByRole('button', { name: /^Buka rincian poin/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Buka rincian poin Felicia Elvina']);
    expect(screen.queryByRole('button', { name: 'Unduh' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Buka rincian poin Felicia Elvina' }));
    const sheet = await screen.findByRole('dialog', { name: 'Rincian poin Anda' });
    expect(await within(sheet).findByText('4× · +20')).toBeInTheDocument();
    expect(within(sheet).getByText('November 2026 · peringkat #7')).toBeInTheDocument();
  });

  it('UI-303 the Owner opens anybody’s, and ?on=…&unduh=1 opens that month’s download', async () => {
    address.search = 'on=2026-11-01&unduh=1';
    const stub = show({ ...owner, '/gamification/leaderboard/file?period=month&on=2026-11-01&format=xlsx&stars=no': { status: 500, body: { error: { code: 'INTERNAL', message: 'x', requestId: 'r' } } } });
    const sheet = await screen.findByRole('dialog', { name: 'Unduh · November 2026' });
    expect(screen.getAllByRole('button', { name: /^Buka rincian poin/, hidden: true })).toHaveLength(7);
    await userEvent.click(within(sheet).getByRole('radio', { name: /Excel/ }));
    await userEvent.click(within(sheet).getByRole('checkbox'));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Unduh Excel' }));
    expect(await within(sheet).findByRole('alert')).toBeInTheDocument();
    expect(stub.calls.some((c) => c.url.endsWith('format=xlsx&stars=no'))).toBe(true);
  });

  it('ⓘ says the order on the same points, and when a result is final', async () => {
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Cara peringkat' }));
    const sheet = await screen.findByRole('dialog', { name: 'Cara peringkat' });
    expect(within(sheet).getAllByRole('listitem').slice(0, 4).map((li) => li.textContent)).toEqual([
      'Poin terbanyak', 'Kalau sama: closing terbanyak', 'Masih sama: rekrut terbanyak', 'Masih sama: yang lebih dulu mencapai poin itu',
    ]);
  });

  it('passes axe, populated', async () => {
    show();
    await screen.findByText('Anda');
    const rules = { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } };
    expect((await axe(document.body, rules)).violations).toEqual([]);
  });

  it('reads in Indonesian, with none of the module’s English left (P18.10-T7)', async () => {
    show();
    await screen.findByText('Anda');
    // The page's own words (the shell around it has its own Indonesian spec).
    expect(englishShown(screen.getByRole('main'), englishOnly(gamificationMessages))).toEqual([]);
  });
});
