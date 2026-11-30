import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HomePage from '@/app/(agent)/home/page';
import { atWidth, renderWithSession, stubFetch, wears } from '@test/harness';
import { AGENT_VIEW, AGUS, LEADER } from '@test/home-fixtures';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/home',
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => vi.unstubAllGlobals());

/**
 * **Home's tiles at every size** (P19.1-T1 AC-5, ADR-0196; UI-124 — superseded by **P19.36-T1 AC-2, AC-4** (UI-240 (24
 * Nov), section R; ADR-0295 §3): the 84px tiles two by two on a phone; on a tablet an agent's four in a row and a
 * leader's six three in a row; on a laptop three in a row in the left column. *Rewritten 2026-11-30:* the tiles were two
 * by two at every size, across both of the tablet's columns.
 */
describe('P19.36-T1 AC-4 Home’s tiles by size (was P19.1-T1 AC-5)', () => {
  const open = async (px: number, view = LEADER) => {
    atWidth(px);
    stubFetch({ '/home': { body: view } });
    renderWithSession(<HomePage />, { me: AGUS });
    await screen.findByRole('heading', { level: 1 });
    await waitFor(() => expect(document.querySelector('[data-home-tiles]')).not.toBeNull());
    return document.querySelector('[data-home-tiles]') as HTMLElement;
  };

  it('P19.36-T1 AC-4 at 768px a leader’s six tiles three in a row, across the page', async () => {
    const tiles = await open(768);
    expect(tiles.querySelectorAll(':scope > a')).toHaveLength(6);
    const worn = wears(tiles, 768).split(' ');
    expect(worn).toContain('grid-cols-3');
    expect(worn).not.toContain('col-span-2');
  });

  it('P19.36-T1 AC-4 at 768px an agent’s four tiles four in a row', async () => {
    const tiles = await open(768, AGENT_VIEW);
    expect(tiles.querySelectorAll(':scope > a')).toHaveLength(4);
    expect(wears(tiles, 768).split(' ')).toContain('grid-cols-4');
  });

  it.each([1024, 1280])('P19.36-T1 AC-4 at %ipx a leader’s tiles three in a row; an agent’s two by two', async (px) => {
    expect(wears(await open(px), px).split(' ')).toContain('grid-cols-3');
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    const agent = wears(await open(px, AGENT_VIEW), px).split(' ');
    expect(agent).toContain('grid-cols-2');
    expect(agent).not.toContain('grid-cols-4');
  });

  it('P19.36-T1 AC-4 at 375px two by two, 8px apart', async () => {
    const worn = wears(await open(375), 375).split(' ');
    expect(worn).toEqual(expect.arrayContaining(['grid-cols-2', 'gap-2']));
  });

  /*
   * The browser walk of 2026-11-30, finding D: in a leader's three-a-row tiles at 1024 and 1280, *7 meeting · 2 t…* and
   * *dari 13 · …* were cut mid-word. The small line now wraps between words, two lines at most, growing upward from the
   * number's baseline, so the tile stays 84px and each number stays level with its row's.
   */
  it.each([375, 768, 1024, 1280])('at %ipx a tile’s small line wraps between words, never cut mid-word; the tile stays 84px', async (px) => {
    const tiles = await open(px, { ...LEADER, schedule: { meetings: 7, tasks: 2 } });
    for (const tile of tiles.querySelectorAll<HTMLElement>(':scope > a')) {
      expect(wears(tile, px).split(' ')).toContain('h-[84px]');
    }
    const figure = tiles.querySelector<HTMLElement>('[data-home-tile="schedule"] [data-tile-figure]')!;
    expect(figure).toHaveTextContent('7meetings · 2 tasks');
    const row = wears(figure, px).split(' ');
    expect(row).toEqual(expect.arrayContaining(['flex', 'h-6', 'items-end']));
    expect(row).not.toContain('truncate');
    const small = figure.querySelector('small')!;
    expect(small.className.split(' ')).toEqual(expect.arrayContaining(['line-clamp-2', 'leading-[15px]']));
    expect(small.className).not.toMatch(/\btruncate\b|whitespace-nowrap|break-all/);
  });
});
