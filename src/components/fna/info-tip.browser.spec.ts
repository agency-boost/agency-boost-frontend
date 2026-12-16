import { createElement, type ComponentProps } from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CHROME, pageFor, startBrowser } from '@test/chrome-page';
import { atWidth, makeMe, renderInIndonesian } from '@test/harness';
import { FNA_PERMISSIONS, KARTIKA_ANSWERS, KARTIKA_CALC } from '@test/fna-fixtures';
import { FlowActionBar, FlowBarButton } from '@/components/flow/flow-action-bar';
import { DEFAULT_PLAN } from '@/lib/fna';
import { FnaResult } from './fna-result';
import { StepSheet } from './fna-sheets';
import { placeTip, TIP } from './info-tip';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/fna/analisa/l-kartika',
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));

const ME = makeMe({ permissions: FNA_PERMISSIONS });
const a = KARTIKA_CALC.analysis!;

/** **Lihat pilihan · Proteksi** as the agent opens it at 375px: the sheet over the page, its table of b and c with an ⓘ on each santunan and premium. */
function proteksiSheet(): string {
  atWidth(375);
  const sheet = createElement(StepSheet, {
    open: true, kind: 'protection', analysis: a, answers: KARTIKA_ANSWERS, patokan: KARTIKA_CALC.patokan, why: KARTIKA_CALC.why,
    fill: 12, onFill: () => undefined, onMove: () => undefined, readOnly: false, onClose: () => undefined,
  } as ComponentProps<typeof StepSheet>);
  const rendered = renderInIndonesian(sheet, { me: ME });
  const html = document.body.innerHTML;
  rendered.unmount();
  return html;
}

/** **③ Hasil** with its compact bar: the result long enough to put a row's ⓘ just above the bar. */
function hasil(): string {
  atWidth(375);
  const bar = createElement(FlowActionBar, { status: 'Laporan siap', sub: 'untuk IBU KARTIKA DEWANTI' } as ComponentProps<typeof FlowActionBar>,
    createElement(FlowBarButton, null, 'Simpan di lead'));
  const page = createElement('div', { className: 'px-4 pb-28' },
    createElement(FnaResult, {
      name: 'IBU KARTIKA DEWANTI', day: '2026-12-02', analysis: a, patokan: KARTIKA_CALC.patokan, why: KARTIKA_CALC.why,
      limits: KARTIKA_CALC.limits, answers: KARTIKA_ANSWERS, plan: DEFAULT_PLAN, onPlan: () => undefined, readOnly: false,
    } as ComponentProps<typeof FnaResult>),
    bar);
  const rendered = renderInIndonesian(page, { me: ME });
  const html = rendered.container.innerHTML;
  rendered.unmount();
  return html;
}

const SIZES = JSON.stringify({ maxWidth: TIP.MAX_WIDTH, edge: TIP.EDGE, gap: TIP.GAP, arrow: TIP.ARROW });
/** The screen's own placing function, run in the page as it runs on the phone. */
const PLACE = `const placeTip = ${placeTip.toString()};`;

/** Every row, cell and table of the sheet — their boxes, rounded to a tenth of a pixel. */
const BOXES = `(() => [...document.querySelectorAll('[data-fna-protection-table], [data-fna-protection-table] tr, [data-fna-protection-table] td, [data-fna-basis], [role="dialog"]')]
  .map((el) => { const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10).join(','); }))()`;

/** Open one ⓘ's popover in the top layer, place it, and say where it is against its ⓘ, the screen and the bar. */
const OPEN = (selector: string, index: number) => `(() => {
  ${PLACE}
  for (const open of document.querySelectorAll('[popover]')) { try { open.hidePopover(); } catch {} }
  const trigger = document.querySelectorAll('${selector} [data-info-tip]')[${index}];
  const tip = document.getElementById(trigger.getAttribute('popovertarget'));
  tip.showPopover();
  const side = placeTip(trigger, tip, ${SIZES});
  const r = tip.getBoundingClientRect();
  const t = trigger.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(20, r.height / 2));
  const bar = document.querySelector('[data-flow-bar] [data-floating-bar-pill]');
  return {
    side, open: tip.matches(':popover-open'), top: hit !== null && tip.contains(hit),
    tip: { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width },
    trigger: { top: t.top, bottom: t.bottom, width: t.width, height: t.height },
    innerWidth: window.innerWidth, barTop: bar ? bar.getBoundingClientRect().top : null,
    text: tip.textContent,
  };
})()`;

interface Opened {
  side: 'below' | 'above'; open: boolean; top: boolean;
  tip: { left: number; right: number; top: number; bottom: number; width: number };
  trigger: { top: number; bottom: number; width: number; height: number };
  innerWidth: number; barTop: number | null; text: string;
}

/**
 * **P19.44-T5 AC-2 — the ⓘ *Cara hitung* popover in a real browser** (P0-8 (2 Dec), *Look and behaviour*: *"It floats in
 * its own top layer, positioned from the ⓘ. It never goes into the page flow, so it must not push, wrap or resize any row,
 * grid cell, table, card, sheet or modal"* — the 2 Dec fix: the first version broke the Proteksi sheet). The sheet and the
 * result as React draws them, laid out by Chrome with the app's stylesheet at 375 × 812; the popover opened by the Popover
 * API and placed by the screen's own `placeTip`.
 */
describe.skipIf(!CHROME)('P19.44-T5 AC-2 the ⓘ popover, in a real browser', () => {
  let browser: Awaited<ReturnType<typeof startBrowser>>;
  beforeAll(async () => { browser = await startBrowser(); }, process.env.CI ? 120_000 : 30_000);
  afterAll(async () => { await browser?.stop(); });

  it('P19.44-T5 AC-2 opening each ⓘ of the Proteksi sheet changes no row, cell, table or the sheet itself; the popover is in the top layer, 8px inside the screen', async () => {
    await browser.show(await pageFor(proteksiSheet()), 375, 812);
    const before = await browser.tab.evaluate<string[]>(BOXES);
    expect(before.length).toBeGreaterThan(5);
    const count = await browser.tab.evaluate<number>(`document.querySelectorAll('[role="dialog"] [data-info-tip]').length`);
    // The Butuh line's, then b and c: santunan and premium each.
    expect(count).toBeGreaterThanOrEqual(5);
    for (let i = 0; i < count; i += 1) {
      const o = await browser.tab.evaluate<Opened>(OPEN('[role="dialog"]', i));
      expect(o.open).toBe(true);
      // On top of the sheet and everything else: what is under the popover is the popover.
      expect(o.top).toBe(true);
      expect(o.tip.width).toBeLessThanOrEqual(TIP.MAX_WIDTH + 0.5);
      expect(o.tip.left).toBeGreaterThanOrEqual(TIP.EDGE - 0.5);
      expect(o.innerWidth - o.tip.right).toBeGreaterThanOrEqual(TIP.EDGE - 0.5);
      expect(o.text).not.toMatch(/CARA HITUNG/);
      if (o.side === 'below') expect(o.tip.top).toBeGreaterThanOrEqual(o.trigger.bottom);
      else expect(o.tip.bottom).toBeLessThanOrEqual(o.trigger.top);
      // Nothing moved, wrapped or grew.
      expect(await browser.tab.evaluate<string[]>(BOXES)).toEqual(before);
    }
  });

  it('P19.44-T5 AC-1 the ⓘ is a 16px circle with a 44px tap area', async () => {
    await browser.show(await pageFor(proteksiSheet()), 375, 812);
    const m = await browser.tab.evaluate<{ circle: number[]; area: number[] }>(`(() => {
      const b = document.querySelector('[role="dialog"] [data-info-tip]');
      const r = b.getBoundingClientRect();
      const area = b.lastElementChild.getBoundingClientRect();
      return { circle: [r.width, r.height], area: [area.width, area.height] };
    })()`);
    expect(m.circle).toEqual([16, 16]);
    expect(m.area).toEqual([44, 44]);
  });

  it('P19.44-T5 AC-2 near the bottom it flips above, clear of the compact bar; near the top it opens below', async () => {
    await browser.show(await pageFor(hasil()), 375, 812);
    // A Langkah row's ⓘ brought to just above the bar, then a Temuan row's at the top of the screen.
    const last = await browser.tab.evaluate<number>(`(() => {
      const all = document.querySelectorAll('[data-fna-step-row]');
      const row = all[all.length - 1].parentElement;
      const bar = document.querySelector('[data-flow-bar] [data-floating-bar-pill]').getBoundingClientRect();
      window.scrollTo(0, row.getBoundingClientRect().top + window.scrollY - (bar.top - row.getBoundingClientRect().height - 4));
      return [...document.querySelectorAll('[data-info-tip]')].indexOf(row.querySelector('[data-info-tip]'));
    })()`);
    const low = await browser.tab.evaluate<Opened>(OPEN('body', last));
    expect(low.side).toBe('above');
    expect(low.tip.bottom).toBeLessThanOrEqual(low.trigger.top);
    expect(low.barTop).not.toBeNull();
    expect(low.tip.bottom).toBeLessThan(low.barTop!);
    const first = await browser.tab.evaluate<number>(`(() => {
      const row = document.querySelector('[data-fna-finding-row="cashflow"]').parentElement;
      window.scrollTo(0, row.getBoundingClientRect().top + window.scrollY - 60);
      return [...document.querySelectorAll('[data-info-tip]')].indexOf(row.querySelector('[data-info-tip]'));
    })()`);
    const high = await browser.tab.evaluate<Opened>(OPEN('body', first));
    expect(high.side).toBe('below');
    expect(high.tip.top).toBeGreaterThanOrEqual(high.trigger.bottom);
    expect(high.text).toContain('Penghasilan Rp 15 jt − hidup Rp 10 jt − cicilan Rp 3 jt = Rp 2 jt (13%).');
  });

  it('P19.44-T5 AC-2 one open at a time: opening a second ⓘ closes the first (popover="auto")', async () => {
    await browser.show(await pageFor(proteksiSheet()), 375, 812);
    const both = await browser.tab.evaluate<boolean[]>(`(() => {
      const triggers = document.querySelectorAll('[role="dialog"] [data-info-tip]');
      const tips = [...triggers].slice(0, 2).map((t) => document.getElementById(t.getAttribute('popovertarget')));
      tips[0].showPopover();
      tips[1].showPopover();
      return tips.map((t) => t.matches(':popover-open'));
    })()`);
    expect(both).toEqual([false, true]);
  });
});
