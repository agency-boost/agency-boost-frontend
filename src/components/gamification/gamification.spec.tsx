import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { renderInIndonesian, renderWithSession, stubFetch } from '@test/harness';
import { BOARD, myPoints, RECOGNITIONS, SHEET, strip } from '@test/gamification-fixtures';
import { podiumOrder, trackFill, byNewTier } from '@/lib/gamification';
import { PoinCard } from './poin-card';
import { LeaderboardRows, Podium } from './podium';
import { BintangKpm, NaikTierCard } from './recognitions';
import { StreakSheet } from './streak-sheet';
import { StreakStrip } from './streak-strip';
import { TierCelebration } from './tier-celebration';
import { TierMedal } from './tier-medal';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/achievements',
}));

afterEach(() => vi.unstubAllGlobals());

/**
 * **The shared pieces** (P19.35-T2, T3; UI-240 to UI-243 (24 Nov); stop motion P, Q, R): one component each, drawn on
 * Pencapaian and Leaderboard now and on Home by 19.36. The brief's Indonesian, verbatim.
 */
describe('the Poin card (UI-240, UI-241)', () => {
  it('Home’s: the tier’s colour, medal and name, · Poin 2026, the points, the bar, and the whole card a link to Pencapaian', () => {
    renderInIndonesian(<PoinCard view={myPoints()} />);
    const card = screen.getByRole('link', { name: 'Gold, 820 poin tahun ini. Buka Pencapaian' });
    expect(card).toHaveAttribute('href', '/achievements');
    expect(card).toHaveAttribute('data-poin-card', 'GOLD');
    expect(card).toHaveClass('from-tier-gold-from', 'to-tier-gold-to');
    expect(card).toHaveTextContent('Gold· Poin 2026820poin680 poin lagi ke Platinum');
  });

  it('Pencapaian’s: larger, with the five-step track and the medal on the current tier', () => {
    renderInIndonesian(<PoinCard view={myPoints()} variant="large" />);
    const steps = screen.getByRole('list', { name: 'Lima tier' });
    expect(within(steps).getAllByRole('listitem').map((li) => li.getAttribute('data-track-step'))).toEqual([
      'open', 'open', 'current', 'locked', 'locked',
    ]);
    expect(within(steps).getAllByRole('listitem')[2]).toHaveAttribute('aria-current', 'step');
    expect(within(steps).getAllByRole('listitem')[2].querySelector('[data-tier-medal="GOLD"]')).not.toBeNull();
    expect(screen.getByText('1.500')).toBeInTheDocument();
  });

  it('Diamond says it is the highest tier; Platinum and Diamond are white on their dark cards', () => {
    renderInIndonesian(<PoinCard view={myPoints({ points: 3200, tier: { code: 'DIAMOND', name: 'Diamond', min: 3000 }, next: null, toNext: null, percent: 100 })} />);
    expect(screen.getByRole('link')).toHaveTextContent('Tier tertinggi');
    expect(screen.getByRole('link')).toHaveClass('text-card');
  });

  it('the track’s fill: a quarter per tier passed, and the way through the current one', () => {
    expect(trackFill(myPoints())).toBe(58);
    expect(trackFill({ ...myPoints(), percent: 0, tiers: myPoints().tiers.map((t, i) => ({ ...t, status: i === 0 ? 'current' : 'locked' })) })).toBe(0);
  });
});

describe('the streak strip — four states, one component (R4)', () => {
  const draw = (over: Parameters<typeof strip>[0], variant: 'home' | 'achievements' = 'home') => {
    const onOpen = vi.fn();
    renderInIndonesian(<StreakStrip streak={strip(over)} onOpen={onOpen} variant={variant} />);
    return onOpen;
  };

  it('no streak yet: white, Mulai streak hari ini, and Log', () => {
    draw({ state: 'none', current: 0, record: 0, loggedToday: false, flame: 'grey' });
    expect(document.querySelector('[data-streak-strip="none"]')).toHaveClass('bg-card');
    expect(screen.getByText('Mulai streak hari ini')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Catat aktivitas hari ini' })).toHaveAttribute('href', '/activity/log');
  });

  it('Case 6: not logged by 15.00 — warm orange, red edge, {n} hari streak · Belum aman · sisa 9 jam, and Log', () => {
    draw({ state: 'at_risk', current: 12, loggedToday: false, hoursLeft: 9 });
    const el = document.querySelector('[data-streak-strip="at_risk"]')!;
    expect(el).toHaveClass('bg-streak-risk', 'border-l-signal-red');
    expect(el).toHaveTextContent('12 hari streakBelum aman · sisa 9 jam');
    expect(screen.getByRole('link', { name: 'Catat aktivitas hari ini' })).toBeInTheDocument();
  });

  it('logged today: soft green, ✓ Aman hari ini · lanjut besok — on Pencapaian with the record — and no Log', () => {
    draw({});
    expect(document.querySelector('[data-streak-strip="safe"]')).toHaveTextContent('✓ Aman hari ini · lanjut besok');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('logged today, on Pencapaian: the record instead of tomorrow', () => {
    draw({}, 'achievements');
    expect(screen.getByText('✓ Aman hari ini · rekor 21 hari')).toBeInTheDocument();
  });

  it('Case 7: broken — grey-blue, dashed, the blue flame, Yah, streak terhenti · Rekor {r} hari', () => {
    draw({ state: 'broken', current: 0, record: 21, loggedToday: false, flame: 'blue' });
    const el = document.querySelector('[data-streak-strip="broken"]')!;
    expect(el).toHaveClass('border-dashed', 'bg-streak-off');
    expect(el).toHaveTextContent('Yah, streak terhenti');
    expect(el).toHaveTextContent('Rekor 21 hari · catat hari ini untuk mulai lagi');
    expect(el.querySelector('[data-flame="blue"]')).toHaveAttribute('aria-label', 'api biru, streak terhenti');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('the rest of the strip opens the Streak sheet; Log goes to Log Activity', async () => {
    const onOpen = draw({ state: 'at_risk', current: 3, loggedToday: false, hoursLeft: 4, flame: 'grey' });
    await userEvent.click(screen.getByRole('button'));
    expect(onOpen).toHaveBeenCalledOnce();
  });
});

describe('the Streak sheet — Saya · Tim saya · KPM, the same height (R4)', () => {
  it('Saya: the flame and the days, the record, the month (logged, missed) and the colours’ key; then the team, not logged first', async () => {
    stubFetch({ '/gamification/streak': { body: SHEET } });
    renderInIndonesian(<StreakSheet open onClose={vi.fn()} />);
    const dialog = await screen.findByRole('dialog', { name: 'Streak' });
    await within(dialog).findByText('12 hari');
    expect(within(dialog).getByText('Rekor 21 hari')).toBeInTheDocument();
    expect(within(dialog).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Saya', 'Tim saya', 'KPM']);
    expect(dialog.querySelector('[data-streak-panel="me"]')).toHaveClass('h-[460px]');
    expect(within(dialog).getByRole('gridcell', { name: '13, tercatat' })).toHaveAttribute('data-day', 'logged');
    expect(within(dialog).getByRole('gridcell', { name: '12, terlewat' })).toHaveAttribute('data-day', 'missed');
    expect(within(dialog).getByText('Warna api')).toBeInTheDocument();
    expect(within(dialog).getByText('<7 hari')).toBeInTheDocument();
    expect(within(dialog).getByText('60+ hari')).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('tab', { name: 'Tim saya' }));
    expect(dialog.querySelector('[data-streak-panel="team"]')).toHaveClass('h-[460px]');
    expect(within(dialog).getByText('1 dari 2 aman hari ini')).toBeInTheDocument();
    const rows = dialog.querySelectorAll('[data-streak-person]');
    expect(rows[0]).toHaveTextContent('Sella KumalasariBelum aman hari ini–');
    expect(rows[1]).toHaveTextContent('ABBill S✓ Aman hari ini22 hari');
    expect(rows[1].querySelector('.uppercase')).not.toBeNull();

    await userEvent.click(within(dialog).getByRole('tab', { name: 'KPM' }));
    expect(within(dialog).getByText('Streak terpanjang saat ini')).toBeInTheDocument();
    expect(dialog.querySelector('[data-streak-person]')).toHaveTextContent('ABStefan Kurniawan31 hari');
  });

  it('somebody who leads nobody has no Tim saya tab', async () => {
    stubFetch({ '/gamification/streak': { body: { ...SHEET, team: null } } });
    renderInIndonesian(<StreakSheet open onClose={vi.fn()} />);
    const dialog = await screen.findByRole('dialog', { name: 'Streak' });
    await within(dialog).findByText('12 hari');
    expect(within(dialog).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Saya', 'KPM']);
  });
});

describe('the podium and the list (R7)', () => {
  it('#2 left, #1 raised in the middle with the crown, #3 right; names in capitals with the orange label', () => {
    renderInIndonesian(<Podium rows={BOARD.rows} />);
    const places = [...document.querySelectorAll('[data-place]')].map((li) => li.getAttribute('data-place'));
    expect(places).toEqual(['2', '1', '3']);
    const first = document.querySelector('[data-place="1"]')!;
    expect(first.querySelector('svg.fill-podium-1')).not.toBeNull();
    expect(first).toHaveAttribute('aria-label', 'Juara 1: Agus Setiawan, 148 poin');
    expect(first.querySelector('[data-rung-label]')).toHaveTextContent('AB');
    expect(podiumOrder(BOARD.rows.slice(0, 1)).map((p) => p.place)).toEqual([1]);
  });

  it('the list from #4, the reader’s row highlighted; their row added when it is not among the rows', () => {
    renderInIndonesian(<LeaderboardRows rows={BOARD.rows.slice(0, 5)} me={BOARD.me} />);
    const items = screen.getAllByRole('listitem');
    // The avatar's initials, the rank, the label and the NAME (capitals by its class), the points.
    expect(items.map((li) => li.textContent)).toEqual([
      'Peringkat 44BSABBill S110', 'Peringkat 55GGGrace Greina96', 'Peringkat 77FEFelicia Elvina· Anda84',
    ]);
    expect(items[2]).toHaveAttribute('aria-current', 'true');
    expect(items[2]).toHaveClass('bg-primary-50');
  });
});

describe('Bintang KPM and Naik tier (R8; UI-243)', () => {
  it('six navy tiles in the brief’s order — a recognition nobody won says Belum ada', () => {
    renderInIndonesian(<BintangKpm data={RECOGNITIONS} />);
    expect(screen.getByRole('heading', { name: 'Bintang KPM · November' })).toBeInTheDocument();
    const tiles = [...document.querySelectorAll('[data-recognition]')];
    expect(tiles.map((t) => t.getAttribute('data-recognition'))).toEqual([
      'MOST_CLOSINGS', 'MOST_PRESENTATIONS', 'MOST_RECRUITS', 'MOST_RECRUIT_PRESENTATIONS', 'BEST_COACH', 'LONGEST_STREAK',
    ]);
    expect(tiles[0]).toHaveTextContent('Closing terbanyakASABAgus Setiawan5 polis');
    expect(tiles[3]).toHaveTextContent('Presentasi rekrut terbanyakBelum ada');
    expect(tiles[5]).toHaveTextContent('Streak terpanjangSKABStefan Kurniawan31 hari');
    // fix-brand-colors: the tiles are the KPM's secondary, so their words read its tokens, never on-navy or white.
    expect(tiles[0]).toHaveClass('text-secondary-contrast');
    expect(screen.getAllByText('Belum ada')[0]).toHaveClass('text-secondary-muted');
    for (const tile of tiles) expect(tile.outerHTML).not.toMatch(/on-navy-|text-card\b/);
  });

  it('Naik tier: four on the card, Semua (n) opens everybody grouped by the new tier', async () => {
    renderInIndonesian(<NaikTierCard data={RECOGNITIONS} />);
    expect(document.querySelectorAll('[data-raised]')).toHaveLength(4);
    await userEvent.click(screen.getByRole('button', { name: 'Semua (5)' }));
    const sheet = await screen.findByRole('dialog', { name: 'Naik tier · November' });
    expect(within(sheet).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Gold · 1', 'Silver · 4']);
    expect(byNewTier(RECOGNITIONS.naikTier.people).map((g) => g.tier.code)).toEqual(['GOLD', 'SILVER']);
  });

  /*
   * The browser walk of Phases 19.32–19.41 (2026-11-30), finding B: the soft per-person tints are see-through, and on the
   * navy tiles the initials (IP, SP, MH) vanished. Stop motion P draws a filled light circle with navy initials.
   */
  it('on the navy the initials sit on a filled light circle, navy on white, for everybody; the sheet’s white keeps the tints', async () => {
    renderInIndonesian(<><BintangKpm data={RECOGNITIONS} /><NaikTierCard data={RECOGNITIONS} /></>);
    const onNavy = [
      ...document.querySelectorAll('[data-recognition] span[aria-hidden="true"]'),
      ...document.querySelectorAll('[data-raised] span[aria-hidden="true"].rounded-full'),
    ].filter((el) => /^[A-Z?]{1,2}$/.test(el.textContent ?? ''));
    expect(onNavy.length).toBe(5 + 4);
    for (const avatar of onNavy) {
      expect(avatar).toHaveClass('bg-card', 'text-navy');
      expect(avatar.className).not.toMatch(/bg-(primary|lavender|teal)\/|bg-pill-/);
    }
    // The sheet is white: its avatars keep each person's tint (UI-059), as every list's do.
    await userEvent.click(screen.getByRole('button', { name: 'Semua (5)' }));
    const sheet = await screen.findByRole('dialog', { name: 'Naik tier · November' });
    const listed = [...sheet.querySelectorAll('li span[aria-hidden="true"].rounded-full')];
    expect(listed.length).toBeGreaterThan(0);
    for (const avatar of listed) expect(avatar).not.toHaveClass('bg-card');
  });
});

describe('the tier celebration (R6; Case 10)', () => {
  it('TIER BARU, Selamat! Anda naik ke Gold, the line, and both buttons record it seen, once', async () => {
    const stub = stubFetch({ 'POST /gamification/me/celebration': { body: { celebratedTier: 'GOLD' } } });
    const onDone = vi.fn();
    renderInIndonesian(
      <TierCelebration
        celebration={{ tier: { code: 'GOLD', name: 'Gold', min: 500 }, points: 503, next: { code: 'PLATINUM', name: 'Platinum', min: 1500 }, toNext: 997 }}
        onDone={onDone}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Selamat! Anda naik ke Gold' });
    expect(dialog).toHaveTextContent('TIER BARU');
    expect(dialog).toHaveTextContent('503 poin tahun ini · 997 lagi ke Platinum');
    expect(within(dialog).getByRole('img', { name: 'Gold' })).toHaveAttribute('data-tier-medal', 'GOLD');
    expect(within(dialog).getByRole('button', { name: 'Lihat Pencapaian' })).toHaveFocus();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lanjut' }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(undefined));
    expect(stub.calls.filter((c) => c.url.includes('/gamification/me/celebration')).map((c) => JSON.parse(String(c.init.body)))).toEqual([{ tier: 'GOLD' }]);
  });

  it('Lihat Pencapaian goes to Pencapaian', async () => {
    stubFetch({ 'POST /gamification/me/celebration': { body: { celebratedTier: 'SILVER' } } });
    const onDone = vi.fn();
    renderWithSession(
      <TierCelebration celebration={{ tier: { code: 'SILVER', name: 'Silver', min: 100 }, points: 120, next: { code: 'GOLD', name: 'Gold', min: 500 }, toNext: 380 }} onDone={onDone} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'See Achievements' }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('/achievements'));
  });

  it('draws each tier’s medal in its own tokens', () => {
    renderWithSession(<TierMedal tier="PLATINUM" label="Platinum" />);
    expect(screen.getByRole('img', { name: 'Platinum' }).querySelector('.fill-tier-platinum-medal')).not.toBeNull();
  });
});

describe('accessibility, populated', () => {
  it('the card, the strip, the podium, the list and the recognitions have no axe violation', async () => {
    const { container } = renderInIndonesian(
      <div>
        <PoinCard view={myPoints()} />
        <StreakStrip streak={strip({ state: 'at_risk', loggedToday: false, hoursLeft: 9 })} onOpen={vi.fn()} />
        <Podium rows={BOARD.rows} />
        <LeaderboardRows rows={BOARD.rows} me={BOARD.me} />
        <BintangKpm data={RECOGNITIONS} />
        <NaikTierCard data={RECOGNITIONS} />
      </div>,
    );
    const rules = { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } };
    expect((await axe(container, rules)).violations).toEqual([]);
  });
});
