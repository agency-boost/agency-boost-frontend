import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { CHROME, pageFor, startBrowser } from '@test/chrome-page';
import { atWidth, renderInLayout, routeParams, stubFetch } from '@test/harness';
import { BUDI, CINTA_PACKAGE, cintaItem, proposal, RINA_FLOW, SELF_36, SHELL, TECT, client } from '@test/proposal-fixtures';
import AgentLayout from '@/app/(agent)/layout';
import LeadsPage from '@/app/(agent)/leads/page';
import ProposalStepsPage from '@/app/(agent)/proposal/[proposalId]/page';
import NewProposalPage from '@/app/(agent)/proposal/new/page';
import type { Lead } from '@/lib/leads';

const nav = vi.hoisted(() => ({ path: '/proposal/new', search: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => nav.path,
  useParams: () => ({ proposalId: 'p-1' }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const rp = (rupiah: number) => rupiah * 100;
/** BUDI with his answers kept (OD-618): ② opens on *Diri sendiri · 36 · Laki-laki · Tidak merokok*. */
const BUDI_READ = { ...BUDI, history: [], clientAnswers: { age: 36, birthDate: null, gender: 'male', smoker: false, setAt: '2026-12-01T03:00:00.000Z', from: 'fna' } };
const STORED = proposal({
  id: 'p-1', leadId: 'l-budi', client: client({ name: 'Budi Contoh', age: 36, gender: 'male' }), insured: SELF_36, items: [cintaItem()],
  totals: [{ currency: 'IDR', payFrequency: 'monthly', amountMinor: rp(558_000), items: 1 }],
  perYear: [{ currency: 'IDR', amountMinor: rp(6_696_000), items: 1 }],
});

const ROUTES = {
  ...SHELL,
  'GET /leads?': { body: { rows: [BUDI], total: 1, page: 1, pageSize: 50 } },
  'GET /leads/l-budi': { body: BUDI_READ },
  '/proposals/catalog': { body: { products: [CINTA_PACKAGE, TECT] } },
  'GET /proposals/p-1': { body: STORED },
};

/** A step of Proposal as the app draws it, settled, for Chrome to lay out with the app's stylesheet. */
async function proposalAt(path: string, search: string, page: 'new' | 'stored', ready: () => Promise<unknown>): Promise<string> {
  atWidth(375);
  nav.path = path;
  nav.search = search;
  stubFetch(ROUTES as never);
  const ui = page === 'new'
    ? createElement(NewProposalPage)
    : createElement(ProposalStepsPage, { params: routeParams({ proposalId: 'p-1' }) });
  const rendered = renderInLayout(AgentLayout, ui, { me: RINA_FLOW });
  await ready();
  const html = rendered.container.innerHTML;
  rendered.unmount();
  vi.unstubAllGlobals();
  return html;
}

interface StepMeasure {
  scrollHeight: number;
  innerHeight: number;
  innerWidth: number;
  tabBar: boolean;
  bar: { left: number; right: number; bottom: number; top: number } | null;
  button: number;
  lastBottom: number;
  chosen: { height: number; className: string } | null;
}

const MEASURE_STEP = `(() => {
  const pill = document.querySelector('[data-flow-bar] [data-floating-bar-pill]');
  const bar = pill ? pill.getBoundingClientRect() : null;
  const button = document.querySelector('[data-flow-bar-button]');
  const chosen = document.querySelector('[data-lead-picker="collapsed"] li');
  const blocks = [...document.querySelectorAll('[data-proposal-step] > *')].filter((el) => !el.hasAttribute('data-flow-bar'));
  const last = blocks.length ? blocks[blocks.length - 1].getBoundingClientRect() : { bottom: 0 };
  return {
    scrollHeight: document.documentElement.scrollHeight,
    innerHeight: window.innerHeight,
    innerWidth: window.innerWidth,
    tabBar: document.querySelector('[data-tab-bar]') !== null,
    bar: bar ? { left: bar.left, right: bar.right, bottom: bar.bottom, top: bar.top } : null,
    button: button ? button.getBoundingClientRect().width : 0,
    lastBottom: last.bottom,
    chosen: chosen ? { height: chosen.getBoundingClientRect().height, className: chosen.className } : null,
  };
})()`;

/**
 * **P19.43 — Proposal and the lead card in a real browser at 375×812** (ADR-0303; §2 and §4 *Done when* (2 Dec)): the app's
 * own markup, drawn by React and laid out by Chrome with the app's stylesheet (`chrome-page.ts`). ② fits one phone screen
 * without scrolling, its bar compact; the small lead card the same on ② and ③; ③ offers no product without a table;
 * MICHAEL's card three rows, SALIM's WhatsApp only; the document icon's sheet sized to its content with both sections.
 */
describe.skipIf(!CHROME)('P19.43 Proposal and Leads, in a real browser at 375×812', () => {
  let browser: Awaited<ReturnType<typeof startBrowser>>;
  beforeAll(async () => { browser = await startBrowser(); }, process.env.CI ? 120_000 : 30_000);
  afterAll(async () => { await browser?.stop(); });
  afterEach(() => vi.unstubAllGlobals());

  it('P19.43-T1 AC-11 ② fits one 375×812 screen without scrolling; its bar is the compact pill; no navbar', async () => {
    const html = await proposalAt('/proposal/new', 'leadId=l-budi', 'new', () => screen.findByText('36'));
    await browser.show(await pageFor(html), 375, 812);
    const m = await browser.tab.evaluate<StepMeasure>(MEASURE_STEP);
    expect(m.tabBar).toBe(false);
    expect(m.scrollHeight).toBeLessThanOrEqual(m.innerHeight);
    expect(m.bar).not.toBeNull();
    expect(Math.round(m.bar!.left)).toBe(12);
    expect(Math.round(m.innerWidth - m.bar!.right)).toBe(12);
    expect(m.button).toBeLessThan((m.bar!.right - m.bar!.left) / 2);
    // Nothing under the bar: *+ Detail klien* clears it.
    expect(m.lastBottom).toBeLessThanOrEqual(m.bar!.top);
  });

  it('P19.43-T1 AC-3, AC-11 the small lead card is the same on ② and ③ — the Financial Needs Analysis’ own', async () => {
    const two = await proposalAt('/proposal/new', 'leadId=l-budi', 'new', () => screen.findByText('36'));
    await browser.show(await pageFor(two), 375, 812);
    const atTwo = await browser.tab.evaluate<StepMeasure>(MEASURE_STEP);
    const three = await proposalAt('/proposal/p-1', 'step=produk', 'stored', () => screen.findByRole('heading', { name: '2 PRUCinta' }));
    await browser.show(await pageFor(three), 375, 812);
    const atThree = await browser.tab.evaluate<StepMeasure>(MEASURE_STEP);
    expect(atTwo.chosen).not.toBeNull();
    expect(atThree.chosen).toEqual(atTwo.chosen);
    // The analysis draws this one (`LeadPicker`, collapsed and bare): an initial, the NAME, *Ganti*, at most 72px.
    expect(atTwo.chosen!.height).toBeLessThanOrEqual(72);
  });

  it('P19.43-T1 AC-11 ③ offers no product without a table, and its bar is the compact pill with the total per year', async () => {
    const html = await proposalAt('/proposal/new', 'leadId=l-budi&step=produk', 'new', () => screen.findByRole('button', { name: /PRUCinta/ }));
    expect(html).not.toContain('PRUTect Care');
    await browser.show(await pageFor(html), 375, 812);
    const m = await browser.tab.evaluate<StepMeasure>(MEASURE_STEP);
    expect(m.tabBar).toBe(false);
    expect(m.button).toBeLessThan((m.bar!.right - m.bar!.left) / 2);
    const stored = await proposalAt('/proposal/p-1', 'step=produk', 'stored', () => screen.findByRole('heading', { name: '2 PRUCinta' }));
    expect(stored).toContain('IDR 6,696,000');
    expect(stored).toContain('per year · 1 product');
  });

  describe('the lead card and its sheet (T2, T3 AC-5)', () => {
    const lead = (over: Partial<Lead>): Lead => ({
      id: 'l1', ownerMembershipId: 'mem-rina', type: 'sales', name: 'MICHAEL', contact: { phone: '+6281200000001', email: null },
      statusCode: 'NOT_YET_APPROACHED', thisMonth: false, committedMonths: [], lastEditedBy: null, remarks: null,
      nextActionDate: '2026-11-20', nextActionNote: 'Follow up', outcome: null, source: null,
      dateRegistered: '2026-10-20T03:00:00.000Z', version: 2, flags: ['overdue'], overdueDays: 15, proposals: null, fna: null, ...over,
    });
    const MICHAEL = lead({
      fna: { savedAt: '2026-12-01T03:00:00.000Z', ladder: { reached: 1, focus: 2 } },
      proposals: { count: 5, latest: { id: 'p1', products: ['PRUCinta'] }, done: 1, latestDone: { id: 'p3' }, client: null },
    });
    const SALIM = lead({ id: 'l2', name: 'SALIM', statusCode: 'APPROVED_NOT_PAID', nextActionDate: null, nextActionNote: null, flags: [] });
    const LEADS_ROUTES = {
      '/kpm/config': {
        body: {
          activity: [], ratios: [], version: 1,
          leadPipelines: [{
            pipeline: 'sales',
            statuses: [
              { id: 'a', code: 'NOT_YET_APPROACHED', label: 'Belum didekati', status: 'active', rank: 1, isTerminal: false, isLateStage: false, version: 1 },
              { id: 'b', code: 'APPROVED_NOT_PAID', label: 'Disetujui, belum dibayar', status: 'active', rank: 2, isTerminal: false, isLateStage: true, version: 1 },
            ],
          }],
        },
      },
      '/kpm/org-levels': { body: [] },
      'outcome=won': { body: { rows: [], total: 0, page: 1, pageSize: 200 } },
      'outcome=lost': { body: { rows: [], total: 0, page: 1, pageSize: 200 } },
      'outcome=open': { body: { rows: [MICHAEL, SALIM], total: 2, page: 1, pageSize: 200 } },
      '/proposals?leadId=l1': {
        body: {
          rows: ['p1', 'p2', 'p3'].map((id, i) => ({
            id, version: 1, client: { name: 'MICHAEL' }, date: `2026-12-0${3 - i}`, fileName: 'x.pdf', products: [{ name: i === 1 ? 'PRUWell Medical' : 'PRUCinta', plan: null }],
            status: i === 2 ? 'done' : 'draft', sentAt: i === 2 ? '2026-12-01T03:00:00.000Z' : null, resumeStep: 'product',
            totals: [{ currency: 'IDR', payFrequency: 'annual', amountMinor: rp(6_138_000), items: 1 }], leadId: 'l1', leadDeleted: false, updatedAt: '2026-12-03T03:00:00.000Z',
          })),
          total: 5, page: 1, pageSize: 3,
        },
      },
    };

    const leadsPage = async (open: boolean): Promise<string> => {
      atWidth(375);
      nav.path = '/leads';
      nav.search = '';
      stubFetch(LEADS_ROUTES as never);
      const rendered = renderInLayout(AgentLayout, createElement(LeadsPage), { me: { ...RINA_FLOW, permissions: [...RINA_FLOW.permissions, 'fna:read', 'fna:save'] } });
      const card = (await screen.findByRole('button', { name: 'MICHAEL' })).closest('li')!;
      if (open) {
        await userEvent.click(card.querySelector<HTMLElement>('[data-lead-tools-icon]')!);
        const dialog = await screen.findByRole('dialog', { name: 'MICHAEL' });
        await within(dialog).findAllByRole('link', { name: /PRUCinta/ });
      }
      const html = document.body.innerHTML;
      rendered.unmount();
      vi.unstubAllGlobals();
      return html;
    };

    it('P19.43-T3 AC-5 MICHAEL’s card is three rows — Sales › stage on one line — and SALIM shows WhatsApp only', async () => {
      await browser.show(await pageFor(await leadsPage(false)), 375, 812);
      const m = await browser.tab.evaluate<{ rows: number[]; pills: number; icons: number[]; iconSize: number[] }>(`(() => {
        const cards = [...document.querySelectorAll('[data-lead-card]')];
        const lineOf = (el) => el.getBoundingClientRect().height;
        return {
          rows: cards.map((c) => c.querySelector('[data-lead-pills]').parentElement.children.length),
          pills: lineOf(document.querySelector('[data-lead-card="l1"] [data-lead-pills]')),
          icons: cards.map((c) => c.querySelectorAll('[data-lead-tools-icon]').length),
          iconSize: (() => { const r = document.querySelector('[data-lead-tools-icon] span').getBoundingClientRect(); return [r.width, r.height]; })(),
        };
      })()`);
      expect(m.rows).toEqual([3, 3]);
      // One line: no taller than a pill (20px leading and its padding).
      expect(m.pills).toBeLessThanOrEqual(26);
      expect(m.icons).toEqual([1, 0]);
      expect(m.iconSize).toEqual([30, 30]);
    });

    it('P19.43-T3 AC-5 the document icon opens a sheet sized to its content, both sections on the screen', async () => {
      await browser.show(await pageFor(await leadsPage(true)), 375, 812);
      const m = await browser.tab.evaluate<{ dialog: { top: number; height: number }; sections: number[]; innerHeight: number }>(`(() => {
        const dialog = document.querySelector('[role="dialog"]').getBoundingClientRect();
        return {
          dialog: { top: dialog.top, height: dialog.height },
          sections: [...document.querySelectorAll('[data-lead-tools-section]')].map((s) => s.getBoundingClientRect().bottom),
          innerHeight: window.innerHeight,
        };
      })()`);
      expect(m.sections).toHaveLength(2);
      for (const bottom of m.sections) expect(bottom).toBeLessThanOrEqual(m.innerHeight);
      // Sized to its content: it does not take the whole screen.
      expect(m.dialog.height).toBeLessThan(m.innerHeight * 0.9);
    });
  });
});
