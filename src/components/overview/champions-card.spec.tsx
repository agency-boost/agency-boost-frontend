import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeMe, renderInIndonesian, stubFetch } from '@test/harness';
import { BOARD } from '@test/gamification-fixtures';
import { ChampionsCard } from './champions-card';

const OWNER = makeMe({ permissions: ['gamification:read', 'gamification:export'] });
const champions = (status: string) => ({
  champions: { period: 'month', from: '2026-11-01', to: '2026-11-30', status, finalOn: '2026-12-04', rows: BOARD.rows.slice(0, 3) },
});
const show = (body: unknown, me = OWNER) => {
  const stub = stubFetch({ '/gamification/leaderboard/champions': { body } } as never);
  renderInIndonesian(<ChampionsCard />, { me });
  return stub;
};

/** *Juara bulan lalu* on the Overview (UI-303). */
describe('ChampionsCard', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('a final month: its first three, Lihat on that month and Unduh over it', async () => {
    show(champions('final'));
    expect(await screen.findByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
    expect(document.querySelectorAll('[data-place]')).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'Lihat' })).toHaveAttribute('href', '/leaderboard?on=2026-11-01');
    expect(screen.getByRole('link', { name: 'Unduh' })).toHaveAttribute('href', '/leaderboard?on=2026-11-01&unduh=1');
  });

  it('while Sementara: one line with the day it is final, no podium, no Unduh', async () => {
    show(champions('provisional'));
    expect(await screen.findByText(/^Juara November final 4 Des/)).toBeInTheDocument();
    expect(screen.getByText(/^Sampai 3 Des/)).toBeInTheDocument();
    expect(document.querySelector('[data-place]')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Unduh' })).toBeNull();
  });

  it('no card after the 10th; and who may not export asks for nothing', async () => {
    const asked = show({ champions: null });
    await waitFor(() => expect(asked.calls).toHaveLength(1));
    expect(document.querySelector('[data-champions]')).toBeNull();
    vi.unstubAllGlobals();
    const none = show(champions('final'), makeMe({ permissions: ['gamification:read'] }));
    await Promise.resolve();
    expect(none.calls).toEqual([]);
  });
});
