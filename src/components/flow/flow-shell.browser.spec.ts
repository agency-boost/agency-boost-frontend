import { createElement, type ComponentProps } from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CHROME, pageFor, startBrowser } from '@test/chrome-page';
import { atWidth, makeMe, renderWithSession } from '@test/harness';
import { AgentShell } from '@/components/agent-shell';
import { Page } from '@/components/page';
import { FLOW_EXIT } from '@/lib/flow-shell';
import type { Me } from '@/lib/session';
import { FLOW_BAR_ROOM, FlowActionBar, FlowBarButton, FlowBarIconButton } from './flow-action-bar';

const route = vi.hoisted(() => ({ path: '/fna/analisa/l-1' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => route.path,
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));

/** Rina, with Tanya Boost — the title row at its fullest: ‹, the title, Boost. */
const RINA: Me = makeMe({
  membership: {
    membershipId: 'mem-rina', kpmId: 'kpm-1', orgLevelCode: 'AGENT', hierarchyRole: 'agent', status: 'active',
    isKpmOwner: false, isKpmAdmin: false, directCount: 0,
  },
  permissions: ['proposal:read', 'fna:read', 'tanya_boost:ask'],
});

/** A flow step as the app draws it: the shell, ‹ by the title, a page longer than the screen, and the compact bar. */
function step(px: number, path: string, title: string, exitHref: string, icons: boolean): string {
  atWidth(px);
  route.path = path;
  const cards = Array.from({ length: 14 }, (_, i) => createElement('div', { key: i, className: 'mb-3 h-24 rounded-lg bg-card', 'data-card': '' }));
  const icon = (key: string, name: 'ti-download' | 'ti-share', label: string) => createElement(FlowBarIconButton, { key, icon: name, label });
  const bar = createElement(
    FlowActionBar, { status: 'Laporan siap', sub: 'untuk IBU KARTIKA DEWANTI' } as ComponentProps<typeof FlowActionBar>,
    ...(icons ? [icon('pdf', 'ti-download', 'PDF'), icon('share', 'ti-share', 'Bagikan')] : []),
    createElement(FlowBarButton, { key: 'main' } as unknown as ComponentProps<typeof FlowBarButton>, 'Simpan di lead'),
  );
  const page = createElement(
    Page, { title, flow: { exitHref } } as ComponentProps<typeof Page>,
    createElement('div', { className: FLOW_BAR_ROOM }, ...cards, createElement('p', { key: 'last', 'data-last': '' }, 'last line'), bar),
  );
  const rendered = renderWithSession(createElement(AgentShell, null, page), { me: RINA });
  const html = rendered.container.innerHTML;
  rendered.unmount();
  return html;
}

interface Measured {
  tabBar: boolean;
  title: { height: number; lineHeight: number; text: string };
  back: { width: number; height: number; background: string; borderRadius: string } | null;
  bar: { left: number; right: number; bottom: number; top: number };
  button: { width: number };
  innerWidth: number;
  innerHeight: number;
  lastBottom: number;
}

const MEASURE = `(() => {
  window.scrollTo(0, document.documentElement.scrollHeight);
  const h1 = document.querySelector('h1');
  const style = getComputedStyle(h1);
  const circle = document.querySelector('[data-flow-back] span');
  const bar = document.querySelector('[data-flow-bar] [data-floating-bar-pill]').getBoundingClientRect();
  const button = document.querySelector('[data-flow-bar-button]').getBoundingClientRect();
  const last = document.querySelector('[data-last]').getBoundingClientRect();
  return {
    tabBar: document.querySelector('[data-tab-bar]') !== null,
    title: { height: h1.getBoundingClientRect().height, lineHeight: parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.25, text: h1.textContent },
    back: circle ? (() => { const r = circle.getBoundingClientRect(); const s = getComputedStyle(circle); return { width: r.width, height: r.height, background: s.backgroundColor, borderRadius: s.borderRadius }; })() : null,
    bar: { left: bar.left, right: bar.right, bottom: bar.bottom, top: bar.top },
    button: { width: button.width },
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    lastBottom: last.bottom,
  };
})()`;

/**
 * **P19.42-T3 AC-2, AC-5 — the flow shell in a real browser** (§1 *Done when* (2 Dec): *"on a 375 px phone, no step of
 * either flow shows the navbar, every step has ‹ by the title, nothing is hidden behind the action bar at the bottom, and
 * the button is not full-width"*; §1.2: *"so 'Financial Needs Analysis' fits on one line next to the ‹"*). The shell's
 * own markup, drawn by React and laid out by Chrome with the app's stylesheet (`chrome-page.ts`), at 360, 375 and 768px:
 * the title row at its fullest (‹, the title, Boost), a page longer than the screen, the bar with two icons and its button.
 * Each step's own screen is 19.43's and 19.44's to measure as they restyle it.
 */
describe.skipIf(!CHROME)('P19.42-T3 AC-5 the flow shell, in a real browser', () => {
  let browser: Awaited<ReturnType<typeof startBrowser>>;
  beforeAll(async () => { browser = await startBrowser(); }, process.env.CI ? 120_000 : 30_000);
  afterAll(async () => { await browser?.stop(); });

  it.each([
    [360, '/fna/analisa/l-1', 'Financial Needs Analysis', FLOW_EXIT.fna],
    [375, '/fna/analisa/l-1', 'Financial Needs Analysis', FLOW_EXIT.fna],
    [375, '/proposal/p-1', 'Proposal', FLOW_EXIT.proposal],
    [768, '/fna/analisa', 'Financial Needs Analysis', FLOW_EXIT.fna],
  ])('P19.42-T3 AC-1, AC-2, AC-3 at %ipx on %s: no navbar, ‹ %s on one line, a compact bar that hides nothing', async (px, path, title, exit) => {
    await browser.show(await pageFor(step(px, path, title, exit, true)), px, px < 768 ? 812 : 1024);
    const m = await browser.tab.evaluate<Measured>(MEASURE);
    expect(m.tabBar).toBe(false);
    expect(m.title.text).toBe(title);
    // One line: the title no taller than one line and a half of its own leading.
    expect(m.title.height).toBeLessThan(m.title.lineHeight * 1.5);
    expect(m.back).toMatchObject({ width: 32, height: 32 });
    expect(['rgb(255, 255, 255)', 'color(srgb 1 1 1)']).toContain(m.back!.background);
    // 12px from the sides and the bottom (no home indicator in a headless window), never full width.
    expect(Math.round(m.bar.left)).toBe(12);
    if (px < 768) expect(Math.round(m.innerWidth - m.bar.right)).toBe(12);
    expect(Math.round(m.innerHeight - m.bar.bottom)).toBe(12);
    expect(m.button.width).toBeLessThan((m.bar.right - m.bar.left) / 2);
    // Scrolled to its end, the page's last line clears the bar.
    expect(m.lastBottom).toBeLessThanOrEqual(m.bar.top);
  });
});
