import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GuidesPage from '@/app/(agent)/panduan/page';
import { englishOnly, englishShown } from '@test/english-left';
import { makeMe, renderInIndonesian, stubFetch } from '@test/harness';
import { DEWI_AAB, RINA_AGENT } from '@test/home-fixtures';
import { tutorialMessages } from '@/i18n/messages/tutorials';
import { forgetTutorialLinks, readProgress } from '@/lib/tutorials';
import { TutorialButton } from './tutorial-button';
import { TutorialCard } from './tutorial-card';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/home',
  useSearchParams: () => new URLSearchParams(),
}));

const LINKS = {
  items: [
    { code: 'coaching', videoUrl: 'https://s/c.mp4', posterUrl: 'https://s/c.jpg' },
    { code: 'log-activity', videoUrl: 'https://s/l.mp4', posterUrl: 'https://s/l.jpg' },
  ],
};
const memOf = (me: typeof DEWI_AAB) => me.membership!.membershipId;
const STAFF = makeMe({ ...RINA_AGENT, membership: { ...RINA_AGENT.membership!, isStaff: true } });

beforeEach(() => { window.localStorage.clear(); forgetTutorialLinks(); stubFetch({ '/tutorials': { body: LINKS } }); });
afterEach(() => vi.unstubAllGlobals());

/**
 * **feat-tutorial-video — the guide card on Home, the *Panduan* page and *▶ Cara …*** (the prototype *kartu Home +
 * Panduan*, flows A–D; the owner's go-ahead of 23 Dec 2026).
 */
describe('feat-tutorial-video Home’s card', () => {
  it('a leader is offered Coaching first: Panduan untukmu · 1 dari 6', async () => {
    renderInIndonesian(<TutorialCard />, { me: DEWI_AAB });
    const card = await screen.findByRole('region', { name: 'Panduan untukmu' });
    expect(card).toHaveTextContent('1 dari 6');
    expect(card).toHaveTextContent('Cara memakai fitur Coaching');
    expect(within(card).getByRole('link', { name: /Lihat semua panduan/ })).toHaveAttribute('href', '/panduan');
  });

  it('an agent is offered Log Activity first: 1 dari 5, no Coaching', async () => {
    renderInIndonesian(<TutorialCard />, { me: RINA_AGENT });
    const card = await screen.findByRole('region', { name: 'Panduan untukmu' });
    expect(card).toHaveTextContent('1 dari 5');
    expect(card).toHaveTextContent('Cara memakai fitur Log Activity');
    expect(card).not.toHaveTextContent('Coaching');
  });

  it('after Coaching is watched, the card moves to the next video: 2 dari 6', async () => {
    window.localStorage.setItem(`ab.tutorials.${memOf(DEWI_AAB)}`, JSON.stringify({ watched: ['coaching'] }));
    renderInIndonesian(<TutorialCard />, { me: DEWI_AAB });
    const card = await screen.findByRole('region', { name: 'Panduan untukmu' });
    expect(card).toHaveTextContent('2 dari 6');
    expect(card).toHaveTextContent('Cara memakai fitur Log Activity');
  });

  it('every video watched: no card', async () => {
    window.localStorage.setItem(`ab.tutorials.${memOf(RINA_AGENT)}`, JSON.stringify({ watched: ['log-activity', 'calendar', 'leads', 'goal-setting', 'personal-summary'] }));
    const { container } = renderInIndonesian(<TutorialCard />, { me: RINA_AGENT });
    await waitFor(() => expect(container.querySelector('[data-tutorial-card]')).toBeNull());
  });

  it('Nanti saja › Besok snoozes it until tomorrow and the card leaves', async () => {
    const user = userEvent.setup();
    const { container } = renderInIndonesian(<TutorialCard />, { me: RINA_AGENT });
    await user.click(await screen.findByRole('button', { name: 'Nanti saja' }));
    const sheet = await screen.findByRole('dialog', { name: 'Kapan mau diingatkan lagi?' });
    expect(sheet).toHaveTextContent('Lainnya');
    expect(sheet).toHaveTextContent('Panduan');
    await user.click(within(sheet).getByRole('button', { name: /Besok/ }));
    expect(Date.parse(readProgress(memOf(RINA_AGENT)).snoozedUntil!)).toBeGreaterThan(Date.now());
    await waitFor(() => expect(container.querySelector('[data-tutorial-card]')).toBeNull());
  });

  it('a snooze still running keeps the card away', async () => {
    const later = new Date(Date.now() + 86_400_000).toISOString();
    window.localStorage.setItem(`ab.tutorials.${memOf(RINA_AGENT)}`, JSON.stringify({ snoozedUntil: later }));
    const { container } = renderInIndonesian(<TutorialCard />, { me: RINA_AGENT });
    await waitFor(() => expect(container.querySelector('[data-tutorial-card]')).toBeNull());
  });

  it('× asks first, then hides it for good; the path to Panduan is drawn with its icons', async () => {
    const user = userEvent.setup();
    const { container } = renderInIndonesian(<TutorialCard />, { me: RINA_AGENT });
    await user.click(await screen.findByRole('button', { name: 'Sembunyikan panduan dari Home' }));
    const sheet = await screen.findByRole('dialog', { name: 'Sembunyikan panduan dari Home?' });
    const path = sheet.querySelector('[data-guides-path]')!;
    expect(path).toHaveTextContent('Lainnya›Saya›Panduan');
    expect(path.querySelectorAll('svg')).toHaveLength(3);
    await user.click(within(sheet).getByRole('button', { name: 'Sembunyikan' }));
    expect(readProgress(memOf(RINA_AGENT)).hidden).toBe(true);
    await waitFor(() => expect(container.querySelector('[data-tutorial-card]')).toBeNull());
  });

  it.each([
    ['a staff admin', STAFF],
    ['a support session', makeMe({ ...RINA_AGENT, isImpersonating: true })],
  ])('%s is offered nothing', async (_who, me) => {
    const { container } = renderInIndonesian(<TutorialCard />, { me });
    await new Promise((r) => setTimeout(r, 20));
    expect(container.querySelector('[data-tutorial-card]')).toBeNull();
  });
});

describe('feat-tutorial-video the Panduan page', () => {
  it('a leader: progress, then Untuk leader and Untuk semua, each with its state', async () => {
    window.localStorage.setItem(`ab.tutorials.${memOf(DEWI_AAB)}`, JSON.stringify({ watched: ['coaching'] }));
    renderInIndonesian(<GuidesPage />, { me: DEWI_AAB });
    expect(await screen.findByText('1 dari 6 sudah ditonton')).toBeInTheDocument();
    expect(screen.getByText('Berikutnya: Cara memakai fitur Log Activity')).toBeInTheDocument();
    expect(screen.getByText(/Untuk leader/i)).toBeInTheDocument();
    expect(screen.getByText(/Untuk semua/i)).toBeInTheDocument();
    expect(screen.getByText('Sudah ditonton')).toBeInTheDocument();
    expect(screen.getAllByText('Belum ditonton')).toHaveLength(5);
    expect(englishShown(document.body, englishOnly(tutorialMessages))).toEqual([]);
  });

  it('an agent: one group, every video but Coaching', async () => {
    renderInIndonesian(<GuidesPage />, { me: RINA_AGENT });
    expect(await screen.findByText('Cara memakai fitur Log Activity')).toBeInTheDocument();
    expect(screen.getByText('Cara memakai fitur Personal Summary')).toBeInTheDocument();
    expect(screen.queryByText('Cara memakai fitur Coaching')).toBeNull();
    expect(screen.queryByText(/Untuk leader/i)).toBeNull();
  });
});

describe('feat-tutorial-video a feature page’s ▶ Cara …', () => {
  it('a leader has ▶ Cara coaching; an agent has none', async () => {
    const leader = renderInIndonesian(<TutorialButton code="coaching" />, { me: DEWI_AAB });
    expect(await screen.findByRole('button', { name: /Cara coaching/ })).toBeInTheDocument();
    leader.unmount();
    const { container } = renderInIndonesian(<TutorialButton code="coaching" />, { me: RINA_AGENT });
    expect(container.querySelector('[data-tutorial-button]')).toBeNull();
  });

  it('▶ Cara mencatat opens the player for everybody', async () => {
    const user = userEvent.setup();
    renderInIndonesian(<TutorialButton code="log-activity" />, { me: RINA_AGENT });
    await user.click(await screen.findByRole('button', { name: /Cara mencatat/ }));
    expect(await screen.findByRole('dialog', { name: /Cara memakai fitur Log Activity/ })).toBeInTheDocument();
  });
});
