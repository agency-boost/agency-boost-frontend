import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { englishOnly, englishShown } from '@test/english-left';
import { gamificationMessages } from '@/i18n/messages/gamification';
import AgentLayout from '@/app/(agent)/layout';
import { atWidth, makeMe, renderInLayout, stubFetch, withLanguage } from '@test/harness';
import { SHELL_STUBS } from '@test/activation-fixtures';
import { HISTORY, myPoints, RULES, SHEET, strip } from '@test/gamification-fixtures';
import AchievementsPage from './page';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/achievements',
  useSearchParams: () => new URLSearchParams(''),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  router.replace.mockClear();
});

const FELICIA = makeMe({
  user: { ...makeMe().user, fullName: 'Felicia Elvina', preferredName: 'Felicia', initials: 'FE' },
  permissions: ['gamification:read', 'gamification:acknowledge'],
});

const show = (routes: Record<string, unknown> = {}, me = FELICIA) => {
  const stub = stubFetch({
    ...SHELL_STUBS,
    '/gamification/me': { body: myPoints() },
    '/gamification/me/history': { body: HISTORY },
    '/gamification/me/rules': { body: RULES },
    '/gamification/streak': { body: SHEET },
    ...routes,
  } as never);
  renderInLayout(AgentLayout, withLanguage(<AchievementsPage />, 'id'), { me });
  return stub;
};

/**
 * ***Pencapaian*** (`/achievements`; P19.35-T2; UI-241 (24 Nov); stop motion Q, R): the Poin card, the strip, *Riwayat ·
 * Tier · Cara* — wired to `GET /gamification/me`, `/me/history`, `/me/rules` and `/streak`.
 */
describe('Pencapaian (UI-241)', () => {
  it('AC-1 the large Poin card, the strip, and Riwayat: points per day with the day’s total', async () => {
    show();
    expect(await screen.findByRole('heading', { name: 'Pencapaian', level: 1 })).toBeInTheDocument();
    const card = await screen.findByRole('region', { name: 'Gold, 820 poin tahun ini. Buka Pencapaian' });
    expect(within(card).getByRole('list', { name: 'Lima tier' })).toBeInTheDocument();
    expect(document.querySelector('[data-streak-strip="safe"]')).toHaveTextContent('✓ Aman hari ini · rekor 21 hari');
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Riwayat', 'Tier', 'Cara']);
    const day = await screen.findByRole('region', { name: /24 Nov/ });
    expect(day).toHaveTextContent('+8');
    expect(day).toHaveTextContent(/Check-in event \(QR\) · Kickoff 2026\+5/);
    expect(day).toHaveTextContent(/Lead baru · SELLA\+2/);
    const coached = await screen.findByRole('region', { name: /23 Nov/ });
    expect(coached).toHaveTextContent(/Coaching dengan STEFAN KURNIAWAN\+3/);
  });

  it('AC-1 Tier: five cards in their colours, the status of each, the perks as examples', async () => {
    show();
    await userEvent.click(await screen.findByRole('tab', { name: 'Tier' }));
    const cards = [...document.querySelectorAll('[data-tier-card]')];
    expect(cards.map((c) => c.getAttribute('data-tier-card'))).toEqual(['open', 'open', 'current', 'locked', 'locked']);
    expect(cards[2]).toHaveTextContent('TIER 3 · 500 POINGoldAnda di sini');
    expect(cards[3]).toHaveTextContent('680 poin lagi');
    expect(cards[0]).toHaveTextContent('Terbuka');
    expect(cards[4]).toHaveClass('text-card');
    expect(screen.getByText('Hadiah tiap tier = contoh, ditentukan KPM owner.')).toBeInTheDocument();
  });

  it('AC-1 Cara: each action with {n}× tahun ini · {points} poin and +{x} per …, the same for every KPM', async () => {
    show();
    await userEvent.click(await screen.findByRole('tab', { name: 'Cara' }));
    const rules = await screen.findAllByRole('listitem');
    const closing = rules.find((r) => r.textContent?.includes('Closing (dari unggahan KPM)'))!;
    expect(closing).toHaveTextContent('Closing (dari unggahan KPM)15× tahun ini · 300 poin+20 per closing');
    expect(screen.getByText('Sama untuk semua KPM.')).toBeInTheDocument();
  });

  it('AC-2 the strip opens the Streak sheet', async () => {
    show({ '/gamification/me': { body: myPoints({ streak: strip({ state: 'at_risk', loggedToday: false, hoursLeft: 9 }) }) } });
    const strip_ = await screen.findByText('Belum aman');
    await userEvent.click(strip_.closest('button')!);
    expect(await screen.findByRole('dialog', { name: 'Streak' })).toBeInTheDocument();
  });

  it('AC-1 tablet: the card and the strip side by side; laptop: a left column that stays in place', async () => {
    atWidth(1280);
    show();
    await screen.findByRole('region', { name: /820 poin/ });
    const root = document.querySelector('[data-achievements]')!;
    expect(root).toHaveClass('lg:grid-cols-[340px_minmax(0,1fr)]');
    expect(root.firstElementChild).toHaveClass('md:max-lg:grid-cols-2', 'lg:sticky');
  });

  it('the error state, and a try again that reads again', async () => {
    const stub = show({
      '/gamification/me': [
        { status: 500, body: { error: { code: 'INTERNAL', message: 'Boom', requestId: 'r-1' } } },
        { body: myPoints() },
      ],
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Coba lagi' }));
    await screen.findByRole('region', { name: /820 poin/ });
    expect(stub.calls.filter((c) => c.url.endsWith('/gamification/me')).length).toBeGreaterThanOrEqual(2);
  });

  it('refuses somebody without gamification:read, as the API does', async () => {
    show({}, makeMe({ permissions: [] }));
    await waitFor(() => expect(screen.queryByRole('tab', { name: 'Riwayat' })).toBeNull());
  });

  it('passes axe, populated', async () => {
    show();
    await screen.findByRole('region', { name: /24 Nov/ });
    const rules = { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } };
    expect((await axe(document.body, rules)).violations).toEqual([]);
  });

  it('reads in Indonesian, with none of the module’s English left (P18.10-T7)', async () => {
    show();
    await screen.findByRole('region', { name: /24 Nov/ });
    // The page's own words (the shell around it has its own Indonesian spec).
    expect(englishShown(screen.getByRole('main'), englishOnly(gamificationMessages))).toEqual([]);
  });

  /*
   * OD-600 (ADR-0291 §4; the browser walk of Phases 19.32–19.41): a KPM's staff admin is not an agent and earns no points —
   * every list leaves them out — so *Pencapaian* is not theirs: they are taken to their landing and nothing is read.
   */
  it('OD-600 a KPM’s staff admin is taken to the KPM Overview: no Poin card, no reads of points or streak', async () => {
    const staff = makeMe({
      ...FELICIA,
      membership: {
        membershipId: 'mem-staf', kpmId: 'kpm-1', orgLevelCode: 'AGENT', hierarchyRole: 'agent', status: 'active',
        isKpmOwner: false, isKpmAdmin: true, directCount: 0, isStaff: true,
      },
    });
    const stub = show({}, staff);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/kpm/overview'));
    expect(screen.queryByRole('heading', { name: 'Pencapaian', level: 1 })).toBeNull();
    expect(document.querySelector('[data-streak-strip]')).toBeNull();
    expect(stub.calls.some((c) => c.url.includes('/gamification/'))).toBe(false);
  });

  it('OD-600 an Admin who stands on a rung keeps Pencapaian', async () => {
    show({}, makeMe({ ...FELICIA, membership: { ...FELICIA.membership!, isKpmAdmin: true } }));
    expect(await screen.findByRole('heading', { name: 'Pencapaian', level: 1 })).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });
});
