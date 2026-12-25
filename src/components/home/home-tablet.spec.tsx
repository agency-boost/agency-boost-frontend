import { waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import AgentLayout from '@/app/(agent)/layout';
import HomePage from '@/app/(agent)/home/page';
import type { HomeView } from '@/lib/home';
import { atWidth, digestAt, makeMe, renderInLayout, renderWithSession, stubFetch, wears } from '@test/harness';
import { AGENT_VIEW, AGUS_AB, LEADER, NEW_LEADER } from '@test/home-fixtures';
import { SHELL_STUBS } from '@test/events-fixtures';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/home',
  useSearchParams: () => new URLSearchParams(),
}));

/**
 * **Home on a tablet** (P19.1-T5 AC-3; UI-113: *Home: quote full width, the 4 tiles 2×2, then Laporan tim | Aktivitas 7
 * hari side by side*; the `home-tablet` mockup). The phone's blocks in the phone's order, in two columns where two fit.
 * *Tim saya* (P19-T4) and *Aksi hari ini*, which the mockup's empty account does not draw, keep their place in that order,
 * full width. A phone and a laptop draw what they drew, to the byte.
 *
 * *Changed 2026-11-07 (P19.8-T2 AC-1; ADR-0228 §1, §2; MOB UI-164 — content order All sizes):* *Tim saya* is gone and the
 * button row stands above the tiles, full width; *Laporan aktivitas tim* is every leader's, so a leader with nobody has
 * it beside the chart, and only an Agent's chart is full width. The tablet's columns are as they were.
 */

/**
 * Home's markup from `LEADER`, read with `AGUS_AB` — his writes draw the button row (`digestAt`). *Re-recorded 2026-11-07 (P19.8-T2):* the order, the removal
 * of *Tim saya*, the 64px *Aksi hari ini* rows, *Laporan aktivitas tim* and the header-control *Unit | Group* change it at
 * every size, as MOB UI-164 (*content order All sizes*), UI-163 and UI-169 are scoped; it was the build before P19.1-T5,
 * recorded 2026-11-05. *Re-recorded 2026-11-10 (P19.11-T1 AC-3; UX-2):* *Aksi hari ini* draws the Calendar's own rows —
 * `TaskRow` and the Agenda's `AgendaItem`, today's alone — at every size, where it drew Home's 64px rows; recorded with
 * the working tree of Phase 19.11 as it stood (its *Laporan aktivitas tim* without level tags, P19.11-T6).
 */
/*
 * *Re-recorded 2026-11-12 (P19.13-T1, T4 AC-2; UI-192, UI-194, UI-195, ADR-0252):* **1024 and 1280 only** — the frame's
 * dashboard grid, 2/3 + 1/3 with both columns stretched and each column's last card filling it, 16px between the cards,
 * and no 1200px cap. **375 is unchanged** (T1 AC-6).
 */
/*
 * *Re-recorded 2026-11-30 (P19.36-T1 AC-1, AC-2, AC-3, AC-4; UI-240, UI-244 (24 Nov), section R; ADR-0295):* **every
 * size** — the new order, the quote card a button, the orange *Buat proposal*, the 84px tiles, the chart's seven buttons
 * with its ✕ boxes and its average, and from 1024px the two columns of section R — and 19.41's `PhoneAppCards` above the
 * quote (its toast region, outside a shell; no card on this browser).
 */
/*
 * *Re-recorded 2026-11-30 (the browser walk of Phases 19.32–19.41, findings C and D):* **every size** — the chart's bars
 * and ✕ boxes take the stop motion's 8px corners, and a tile's small line wraps between words beside its number. Nothing
 * else moved: with those two put back, the earlier digests come out again.
 */
/*
 * *Re-recorded 2026-11-30 (CI's real-browser walk; UI-240's *"Laptop (sidebar, D-40 frame)"*, UI-192, ADR-0252 §1):*
 * **1024 and 1280 only** — Home's 1040px cap from 1024px is undone (`lg:max-w-none`), so its two columns fill the frame
 * as every page does. **375 is unchanged**: the class is `lg:` alone.
 */
// feat-tutorial-video (24 Dec): re-recorded with Home's guide card under Agency Update; with the card hidden Home is
// byte for byte the earlier recording (5c22f094… at 375px, fda9f717… from 1024px).
// Owner, 24 Dec 2026: re-recorded for *Tambah user* → *Tambah anggota* and *Tambah anggota pertama →*, nothing else.
// Owner, 25 Dec 2026: re-recorded for the guide card's count with six videos (*1 dari 6*, was *1 dari 2*), nothing else.
const BEFORE_T5: Record<375 | 1024 | 1280, string> = {
  375: '62f0eb6ed3d95bd1e407662a231c04c9d8bc0e5aee24e6a579a1d96cb0004453',
  1024: '47a87581cb657c2a05bb0252196aa8954191d273a29604a0db343402651b9f74',
  1280: '47a87581cb657c2a05bb0252196aa8954191d273a29604a0db343402651b9f74',
};

// P19.36-T1 AC-1: the chart before the team report now (UI-240's order).
const BLOCKS = ['quote', 'buttons', 'tiles', 'actions', 'chart', 'team'] as const;
const block = (name: (typeof BLOCKS)[number]) => document.querySelector<HTMLElement>(`[data-home-${name}]`);

async function open(px: number, view: HomeView = LEADER, me = AGUS_AB) {
  atWidth(px);
  stubFetch({ '/home': { body: view } });
  renderWithSession(<HomePage />, { me });
  await waitFor(() => expect(block('chart')).not.toBeNull());
  // A leader's *Laporan aktivitas tim* is fetched when Home first draws (the bundle, 2026-11-30): wait for it as for the rest.
  if (view.leader) await waitFor(() => expect(block('team')).not.toBeNull());
  return document.querySelector('[data-home]') as HTMLElement;
}

const spans = (el: HTMLElement | null, px: number) => wears(el!, px).split(' ').includes('col-span-2');

afterEach(() => vi.unstubAllGlobals());

describe('P19.1-T5 AC-3 Home on a tablet (UI-113, home-tablet) — as P19.36-T1 AC-4 (section R) redraws it', () => {
  /*
   * *Rewritten 2026-11-30 (P19.36-T1 AC-4; UI-240 (24 Nov), section R; ADR-0295 §1):* the tablet is **the phone's order
   * in one column, with its bottom bar** — the two columns of UI-113 (*Laporan tim | Aktivitas 7 hari* side by side) give
   * way; the Poin card and the streak are side by side instead (`home-order.spec.tsx`).
   */
  it.each([768, 1023])('P19.36-T1 AC-4 at %ipx: the phone’s blocks in the phone’s order, one column', async (px) => {
    const home = await open(px);
    const drawn = BLOCKS.map(block);
    expect(drawn.every((el) => el !== null)).toBe(true);
    for (let i = 1; i < drawn.length; i += 1) {
      expect(drawn[i - 1]!.compareDocumentPosition(drawn[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    const worn = wears(home.firstElementChild!, px).split(' ');
    expect(worn).toEqual(expect.arrayContaining(['flex', 'flex-col']));
    expect(worn).not.toContain('grid-cols-2');
    for (const name of BLOCKS) expect(spans(block(name), px)).toBe(false);
  });

  it('P19.36-T1 AC-4 at 768px: a leader with nobody keeps Laporan aktivitas tim after the chart; an Agent has none', async () => {
    // P19.8-T2 AC-9: the team report is every leader's by role — with nobody, its one line.
    await open(768, NEW_LEADER);
    expect(block('team')).not.toBeNull();
    expect(block('chart')!.compareDocumentPosition(block('team')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    await open(768, AGENT_VIEW, makeMe({ user: { ...makeMe().user, fullName: 'Rina Wijaya' }, permissions: ['personal_summary:read'] }));
    expect(block('team')).toBeNull();
  });

  it('P19.1-T5 AC-3 at 768px: the tab bar is at most 470px, centred', async () => {
    atWidth(768);
    stubFetch({ ...SHELL_STUBS, '/home': { body: LEADER } });
    renderInLayout(AgentLayout, <HomePage />, { me: AGUS_AB });
    await waitFor(() => expect(block('chart')).not.toBeNull());
    const bar = document.querySelector('[data-tab-bar]')!;
    expect(wears(bar, 768).split(' ')).toEqual(expect.arrayContaining(['max-w-[470px]', 'mx-auto']));
  });

  it.each([375, 1024, 1280] as const)('P19.1-T5 AC-3 at %ipx Home is drawn as recorded, to the byte', async (px) => {
    const home = await open(px);
    expect(digestAt(home, px)).toBe(BEFORE_T5[px]);
  });

  it('P19.1-T5 AC-3 passes axe at 768px', async () => {
    await open(768);
    const rules = { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } };
    expect((await axe(document.body, rules)).violations).toEqual([]);
  });
});
