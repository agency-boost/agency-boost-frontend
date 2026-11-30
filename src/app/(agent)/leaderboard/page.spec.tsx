import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { englishOnly, englishShown } from '@test/english-left';
import { gamificationMessages } from '@/i18n/messages/gamification';
import AgentLayout from '@/app/(agent)/layout';
import { atWidth, makeMe, renderInLayout, stubFetch, withLanguage } from '@test/harness';
import { SHELL_STUBS } from '@test/activation-fixtures';
import { BOARD, myPoints, row } from '@test/gamification-fixtures';
import LeaderboardPage from './page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/leaderboard',
  useSearchParams: () => new URLSearchParams(''),
}));

afterEach(() => vi.unstubAllGlobals());

const ME = makeMe({ permissions: ['gamification:read', 'gamification:acknowledge'] });

const show = (routes: Record<string, unknown> = {}) => {
  const stub = stubFetch({
    ...SHELL_STUBS,
    '/gamification/me': { body: myPoints() },
    '/gamification/leaderboard?period=month': { body: BOARD },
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
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Bulan ini', 'Minggu ini']);
    await screen.findByText('· Anda');
    expect(document.querySelector('[data-podium="page"]')).not.toBeNull();
    expect([...document.querySelectorAll('[data-place]')].map((p) => p.getAttribute('aria-label'))).toEqual([
      'Juara 2: Stefan Kurniawan, 137 poin', 'Juara 1: Agus Setiawan, 148 poin', 'Juara 3: Tan Irene Sutanto, 121 poin',
    ]);
    const list = document.querySelector('[data-leaderboard-rows]') as HTMLElement;
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    expect(within(list).getByText('· Anda').closest('li')).toHaveAttribute('aria-current', 'true');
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
    await screen.findByText('· Anda');
    expect(document.querySelector('[data-leaderboard]')).toHaveClass('lg:max-w-form');
    expect(document.querySelector('[data-podium="wide"]')).not.toBeNull();
  });

  it('nobody with points yet: says so, and still lists the reader', async () => {
    show({ '/gamification/leaderboard?period=month': { body: { ...BOARD, rows: [row(1, 'Felicia Elvina', 0, false, true)], me: row(1, 'Felicia Elvina', 0, false, true), around: [] } } });
    expect(await screen.findByText('Belum ada poin di periode ini.')).toBeInTheDocument();
  });

  it('passes axe, populated', async () => {
    show();
    await screen.findByText('· Anda');
    const rules = { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } };
    expect((await axe(document.body, rules)).violations).toEqual([]);
  });

  it('reads in Indonesian, with none of the module’s English left (P18.10-T7)', async () => {
    show();
    await screen.findByText('· Anda');
    // The page's own words (the shell around it has its own Indonesian spec).
    expect(englishShown(screen.getByRole('main'), englishOnly(gamificationMessages))).toEqual([]);
  });
});
