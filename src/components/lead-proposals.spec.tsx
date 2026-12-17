import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import AgentLayout from '@/app/(agent)/layout';
import LeadsPage from '@/app/(agent)/leads/page';
import { atWidth, makeMe, renderInIndonesian, renderInLayout, stubFetch } from '@test/harness';
import type { Lead } from '@/lib/leads';
import type { ProposalRow } from '@/lib/proposals';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/leads',
}));

/**
 * **P19.43-T2, T3 — the lead card's three rows, its document icon and the sheet of both tools** (ADR-0303 §2, §3, §5;
 * §4.1–§4.4 and *Done when* (2 Dec); the 2 December leads fna proposal mockup): MICHAEL's card three rows; SALIM (no
 * analysis, no proposal) WhatsApp only; the icon opening the sheet with both sections; a lead with only one of the two
 * the empty line and the *+* for the other; the lead sheet's top unchanged, the two sections above *Riwayat*, whose lines
 * say each save and send. **None of it on a downline's lead**: the server sends neither there (decision 4).
 *
 * *Supersedes P19.14-T4's pill and Buat proposal (ADR-0257 §1, §2) and the list of every proposal in the sheet (§3), and
 * P19.39's Financial Needs Analysis pill (ADR-0298 §6).* The filter (*Sudah ada proposal*) is P19.7-T2's, kept.
 */

const AGENT = makeMe({
  membership: {
    membershipId: 'mem-1', kpmId: 'kpm-1', orgLevelCode: 'AB', hierarchyRole: 'ab',
    status: 'active', isKpmOwner: false, isKpmAdmin: false, directCount: 0,
  },
  permissions: [
    'lead:read', 'lead:create', 'lead:update', 'lead:delete', 'lead:mark_outcome',
    'proposal:read', 'proposal:create', 'proposal:update', 'proposal:delete', 'fna:read', 'fna:save',
  ],
});

const stage = (pipeline: string, code: string, label: string, rank: number, over = {}) => ({
  id: code, pipeline, code, label, rank, isTerminal: false, isLateStage: false, version: 1, status: 'active', ...over,
});
const PIPELINES = [
  {
    pipeline: 'sales',
    statuses: [
      stage('sales', 'NOT_YET_APPROACHED', 'Not yet approached', 1),
      stage('sales', 'FOLLOW_UP', 'Follow-up', 2),
      stage('sales', 'POLICY_SUBMITTED', 'Policy submitted', 3),
      stage('sales', 'PAID_AND_ISSUED', 'Paid and issued', 4, { isTerminal: true }),
    ],
  },
  {
    pipeline: 'recruitment',
    statuses: [
      stage('recruitment', 'NOT_APPROACHED', 'Not yet approached', 1),
      stage('recruitment', 'NEW_ACTIVE_AGENT', 'New active agent', 2, { isTerminal: true }),
    ],
  },
];

const lead = (over: Partial<Lead> = {}): Lead => ({
  id: 'l1', ownerMembershipId: 'mem-1', type: 'sales', name: 'MICHAEL', contact: { phone: '+6281200000001', email: null },
  statusCode: 'NOT_YET_APPROACHED', thisMonth: false, committedMonths: [], lastEditedBy: null, remarks: null,
  nextActionDate: '2099-11-20', nextActionNote: 'Follow up', outcome: null, source: null,
  dateRegistered: '2026-10-20T03:00:00.000Z', version: 2, flags: [], overdueDays: null, proposals: null, fna: null, ...over,
});

const proposals = (count: number): Lead['proposals'] => ({ count, latest: { id: 'p1', products: ['PRUCinta'] }, done: 1, latestDone: { id: 'p3' }, client: null });
/** An analysis saved on 1 Dec 2026, its ladder at *Tangga 2* (the mockup's *Laporan 1 Des 2026 · Tangga 2 dari 5 · Foundation*). */
const FNA = { savedAt: '2026-12-01T03:00:00.000Z', ladder: { reached: 1, focus: 2 } };

const MICHAEL = lead({ fna: FNA, proposals: proposals(5) });
const SALIM = lead({ id: 'l2', name: 'SALIM', statusCode: 'FOLLOW_UP', nextActionDate: null, nextActionNote: null });
const ALIF = lead({ id: 'l3', name: 'ALIF', statusCode: 'POLICY_SUBMITTED', proposals: proposals(1) });
const JONI = lead({ id: 'l4', name: 'JONI', statusCode: 'PAID_AND_ISSUED', fna: { ...FNA, ladder: { reached: 5, focus: null } } });
const SITI = lead({ id: 'l5', name: 'SITI', type: 'recruitment', statusCode: 'NOT_APPROACHED' });
/** A downline's lead, as a leader's list holds it: the server sends neither `fna` nor `proposals` on it. */
const DOWNLINE = lead({ id: 'l6', name: 'Ibu Sinta Dewi', ownerMembershipId: 'mem-2' });
/** A stage name long enough to need the line it has, and no more (P19.43-T2 AC-1). */
const LONG = lead({ id: 'l7', name: 'KARTIKA DEWANTI', statusCode: 'POLICY_SUBMITTED', proposals: proposals(1) });

const page = (rows: unknown[]) => ({ rows, total: rows.length, page: 1, pageSize: 200 });

const row = (over: Partial<ProposalRow>): ProposalRow => ({
  id: 'p1', version: 1, client: { name: 'MICHAEL' }, date: '2026-12-02', fileName: 'Proposal-MICHAEL-2026-12-02.pdf',
  products: [{ name: 'PRUCinta', plan: null }], status: 'draft',
  totals: [{ currency: 'IDR', payFrequency: 'annual', amountMinor: 613_800_000, items: 1 }],
  leadId: 'l1', leadDeleted: false, updatedAt: '2026-12-02T03:00:00.000Z', sentAt: null, resumeStep: 'product', ...over,
});
const MICHAEL_ROWS = [
  row({}),
  row({ id: 'p2', date: '2026-12-01', products: [{ name: 'PRUWell Medical', plan: 'Gold' }], totals: [{ currency: 'IDR', payFrequency: 'monthly', amountMinor: 50_000_000, items: 1 }] }),
  row({ id: 'p3', date: '2026-11-23', status: 'done', sentAt: '2026-11-23T03:00:00.000Z', resumeStep: 'pdf', products: [{ name: 'PRUCinta', plan: null }, { name: 'PRUWell Medical', plan: 'Gold' }] }),
];

const BASE = {
  '/kpm/config': { body: { activity: [], ratios: [], leadPipelines: PIPELINES, version: 1 } },
  '/kpm/org-levels': { body: [] },
  // No draft of an analysis on any lead (R1, 14 Dec), but where a test says so.
  '/fna/leads/': { status: 404, body: { error: { code: 'NOT_FOUND', message: 'Not found.' } } },
  'outcome=won': { body: page([]) },
  'outcome=lost': { body: page([]) },
  'outcome=open': { body: page([MICHAEL, SITI, ALIF, SALIM, JONI, DOWNLINE, LONG]) },
  '/leads/l1': { body: { ...MICHAEL, history: [
    { kind: 'stage', at: '2026-10-20T03:00:00.000Z', fromStatusCode: null, toStatusCode: 'NOT_YET_APPROACHED' },
    { kind: 'proposal', at: '2026-11-23T02:00:00.000Z', proposalId: 'p3', products: ['PRUCinta'] },
    { kind: 'proposal_sent', at: '2026-11-23T03:00:00.000Z', proposalId: 'p3' },
    { kind: 'fna', at: '2026-12-01T03:00:00.000Z', proposalId: null },
    { kind: 'proposal_sent', at: '2026-12-02T03:00:00.000Z', proposalId: null },
  ] } },
  '/leads/l2': { body: { ...SALIM, history: [] } },
  '/leads/l6': { body: { ...DOWNLINE, history: [] } },
  '/proposals?leadId=l1': { body: { rows: MICHAEL_ROWS, total: 5, page: 1, pageSize: 3 } },
  '/proposals?leadId=l2': { body: { rows: [], total: 0, page: 1, pageSize: 3 } },
  '/proposals?leadId=l3': { body: { rows: [row({ id: 'p9', leadId: 'l3', client: { name: 'ALIF' } })], total: 1, page: 1, pageSize: 3 } },
  '/proposals?leadId=l4': { body: { rows: [], total: 0, page: 1, pageSize: 3 } },
};

const render = (routes: Record<string, unknown> = {}, width = 375, me = AGENT) => {
  atWidth(width);
  const stub = stubFetch({ ...BASE, ...routes } as Parameters<typeof stubFetch>[0]);
  renderInLayout(AgentLayout, <LeadsPage />, { me });
  return stub;
};

const list = () => screen.findByRole('list', { name: 'Your leads' });
const cardOf = async (name: string) => within(await list()).getByRole('button', { name }).closest('li')!;
const icon = (card: HTMLElement) => card.querySelector<HTMLButtonElement>('[data-lead-tools-icon]');
const openTools = async (name: string) => {
  await userEvent.click(icon(await cardOf(name))!);
  return within(await screen.findByRole('dialog', { name }));
};

describe('P19.43 the lead card and the sheet of both tools', () => {
  afterEach(() => vi.unstubAllGlobals());

  describe('the card (T2 AC-1, AC-2)', () => {
    it('P19.43-T2 AC-1 MICHAEL’s card is three rows: NAME, Sales › stage on one line, the follow-up — no pill, no count', async () => {
      render();
      const card = await cardOf('MICHAEL');
      const body = within(card).getByRole('button', { name: 'MICHAEL' }).parentElement!;
      expect(body.children).toHaveLength(3);
      const line = card.querySelector('[data-lead-pills]')!;
      expect(line).toHaveAttribute('data-lead-pills', 'one-line');
      expect(line).toHaveClass('flex-nowrap');
      expect(line).not.toHaveClass('flex-wrap');
      expect(line).toHaveTextContent('Sales›Not yet approached');
      expect(card.querySelector('[data-next-action]')).toHaveTextContent('Follow up');
      // No product name, no count, no word about an analysis or a proposal on the card.
      for (const gone of ['[data-lead-proposal]', '[data-lead-fna]', '[data-make-proposal]']) expect(card.querySelector(gone)).toBeNull();
      expect(card.textContent).not.toMatch(/PRUCinta|Financial Needs Analysis|\+\d/);
    });

    it('P19.43-T2 AC-1 the stage truncates rather than wrap: the type pill whole, the stage shrinking', async () => {
      render();
      const card = await cardOf('KARTIKA DEWANTI');
      const stage = card.querySelector('[data-lead-stage]')!;
      expect(stage).toHaveClass('shrink', 'min-w-0');
      expect(stage.querySelector('[data-tone]')).toHaveClass('truncate');
      expect(stage.previousElementSibling).toHaveClass('shrink-0');
    });

    it('P19.43-T2 AC-2 SALIM (no analysis, no proposal) shows WhatsApp only; the icon sits before WhatsApp where a lead has either', async () => {
      render();
      for (const name of ['SALIM', 'SITI', 'Ibu Sinta Dewi']) expect(icon(await cardOf(name))).toBeNull();
      for (const name of ['MICHAEL', 'ALIF', 'JONI']) {
        const card = await cardOf(name);
        const button = icon(card)!;
        expect(button).toHaveAccessibleName('Financial Needs Analysis & Proposal');
        expect(button).toHaveAttribute('title', 'Financial Needs Analysis & Proposal');
        const whatsapp = within(card).getByLabelText(/WhatsApp/);
        expect(button.compareDocumentPosition(whatsapp) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        // A round 30px icon, the orange line on the orange tint, in a 44px target.
        expect(button).toHaveClass('h-11', 'w-11');
        expect(button.firstElementChild).toHaveClass('h-[30px]', 'w-[30px]', 'rounded-full', 'bg-primary-50', 'text-primary-ink');
      }
    });

    it('P19.43-T2 AC-2 no icon for a reader who may open neither section', async () => {
      render({}, 375, makeMe({ ...AGENT, permissions: ['lead:read', 'lead:update'] }));
      await list();
      expect(document.querySelector('[data-lead-tools-icon]')).toBeNull();
    });
  });

  describe('the sheet (T2 AC-3, AC-4; Done when)', () => {
    it('P19.43-T2 AC-3 the icon opens the sheet: NAME, stage · Sales, ×, the Financial Needs Analysis card to the saved result', async () => {
      render();
      const sheet = await openTools('MICHAEL');
      const dialog = screen.getByRole('dialog', { name: 'MICHAEL' });
      expect(dialog).toHaveAccessibleDescription('Not yet approached · Sales');
      expect(sheet.getByRole('button', { name: 'Close' })).toBeInTheDocument();
      const fna = sheet.getByRole('heading', { name: 'Financial Needs Analysis' }).closest('section')!;
      const report = within(fna).getByRole('link', { name: /Report 1 Dec 2026/ });
      expect(report).toHaveAttribute('href', '/fna/analisa/l1?step=hasil');
      expect(report).toHaveTextContent('Step 2 of 5 · Foundation');
      expect(report.querySelector('[data-mini-stairs]')).toHaveAttribute('data-mini-stairs', '2');
      expect(within(fna).getByRole('link', { name: 'New analysis' })).toHaveAttribute('href', '/fna/analisa/l1');
    });

    it('R1 (14 Dec) a draft left: Draft · not saved yet with Continue at its step, in place of New analysis', async () => {
      render({ '/fna/leads/l3/draft': { body: { leadId: 'l3', step: 'hasil', savedAt: '2026-12-14T08:42:00.000Z' } } });
      const sheet = await openTools('ALIF');
      expect(await sheet.findByText('Draft · not saved yet')).toBeInTheDocument();
      expect(sheet.getByRole('link', { name: 'Continue' })).toHaveAttribute('href', '/fna/analisa/l3?step=hasil');
      expect(sheet.queryByRole('link', { name: 'New analysis' })).toBeNull();
      expect(sheet.queryByText('No analysis for this lead yet.')).toBeNull();
    });

    it('P19.43-T2 AC-4 the three newest proposals — products · date · premium, Draf or Terkirim — and Lihat semua (5)', async () => {
      const { calls } = render();
      const sheet = await openTools('MICHAEL');
      const section = sheet.getByRole('heading', { name: /^Proposal/ }).closest('section')!;
      const rows = await within(section).findAllByRole('link').then((links) => links.filter((a) => a.hasAttribute('data-lead-tools-proposal')));
      expect(new URL(calls.find((c) => /\/proposals\?leadId=l1/.test(c.url))!.url).searchParams.get('pageSize')).toBe('3');
      // A draft resumes at its step; a sent one opens its PDF, with *Kirim ulang*.
      expect(rows.map((a) => a.getAttribute('href'))).toEqual(['/proposal/p1?step=produk', '/proposal/p2?step=produk', '/proposal/p3?step=pdf']);
      expect(rows[0]).toHaveTextContent('PRUCinta');
      expect(rows[0]).toHaveTextContent(/2 Dec · IDR 6,138,000 \/ year/);
      expect(rows[2]).toHaveTextContent('PRUCinta, PRUWell Medical');
      expect(within(rows[0]).getByText('Draft')).toHaveAttribute('data-tone', 'grey');
      expect(within(rows[2]).getByText('Sent')).toHaveAttribute('data-tone', 'green');
      expect(within(section).getByRole('link', { name: 'See all (5)' })).toHaveAttribute('href', '/proposal');
      expect(within(section).getByRole('link', { name: 'Make a proposal' })).toHaveAttribute('href', '/proposal/new?leadId=l1');
    });

    it('P19.43-T2 AC-3, AC-4 a lead with only one of the two shows the empty line and the + for the other', async () => {
      render();
      let sheet = await openTools('ALIF');
      expect(await sheet.findByText('No analysis for this lead yet.')).toBeInTheDocument();
      expect(sheet.getByRole('link', { name: 'New analysis' })).toHaveAttribute('href', '/fna/analisa/l3');
      expect(await sheet.findByRole('link', { name: /PRUCinta/ })).toBeInTheDocument();
      expect(sheet.queryByRole('link', { name: /See all/ })).toBeNull();
      await userEvent.click(sheet.getByRole('button', { name: 'Close' }));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'ALIF' })).toBeNull());

      sheet = await openTools('JONI');
      expect(await sheet.findByText('No proposal for this lead yet.')).toBeInTheDocument();
      expect(sheet.getByRole('link', { name: 'Make a proposal' })).toHaveAttribute('href', '/proposal/new?leadId=l4');
      // All five done: *Kelima tangga sudah terpenuhi*, the top layer, every step lit.
      const report = sheet.getByRole('link', { name: /Report 1 Dec 2026/ });
      expect(report).toHaveTextContent('All five steps in place · Freedom');
      expect(report.querySelector('[data-mini-stairs]')).toHaveAttribute('data-mini-stairs', '5');
    });

    it('P19.43-T2 AC-3 has no axe violations', async () => {
      render();
      await openTools('MICHAEL');
      const dialog = screen.getByRole('dialog', { name: 'MICHAEL' });
      await within(dialog).findAllByRole('link', { name: /PRUCinta/ });
      const results = await axe(dialog, { rules: { 'color-contrast': { enabled: false } } });
      expect(results.violations.map((v) => v.id)).toEqual([]);
    });
  });

  describe('the lead sheet (T3 AC-1, AC-4)', () => {
    const open = async (name = 'MICHAEL') => {
      await userEvent.click(within(await cardOf(name)).getByRole('button', { name }));
      return within(await screen.findByRole('dialog', { name }));
    };

    it('P19.43-T3 AC-1 the top stays; the two sections stand above Riwayat in place of the list of every proposal', async () => {
      render();
      const sheet = await open();
      const order = [...document.querySelectorAll('[data-lead-section]')].map((s) => s.getAttribute('data-lead-section'));
      expect(order.indexOf('tools')).toBeGreaterThan(-1);
      expect(order.indexOf('tools')).toBe(order.indexOf('history') - 1);
      expect(order.slice(0, order.indexOf('tools')).length).toBeGreaterThan(3);
      expect(await sheet.findByRole('link', { name: /Report 1 Dec 2026/ })).toBeInTheDocument();
      expect(document.querySelector('[data-proposal-row]')).toBeNull();
      expect(document.querySelector('[data-lead-proposals]')).toBeNull();
    });

    it('P19.43-T3 AC-4 Riwayat says each save and each send — Financial Needs Analysis disimpan, Proposal dikirim — linked while it exists', async () => {
      render();
      const sheet = await open();
      const history = (await sheet.findByRole('heading', { name: 'History' })).closest('section')!;
      await within(history).findByText(/Financial Needs Analysis saved/);
      const sent = within(history).getAllByText(/Proposal sent on WhatsApp/);
      expect(sent).toHaveLength(2);
      expect(within(history).getByRole('link', { name: 'Proposal sent on WhatsApp' })).toHaveAttribute('href', '/proposal/p3?step=pdf');
      expect(within(history).getByRole('link', { name: 'Proposal made · PRUCinta' })).toHaveAttribute('href', '/proposal/p3?step=pdf');
      // Newest first.
      const lines = [...history.querySelectorAll('li')].map((li) => li.textContent ?? '');
      expect(lines.findIndex((l) => /Financial Needs Analysis saved/.test(l))).toBeLessThan(lines.findIndex((l) => /Proposal made/.test(l)));
    });

    it('P19.43-T3 AC-1 a downline’s lead has neither section, and the screen asks for none (decision 4)', async () => {
      const { calls } = render();
      const sheet = await open('Ibu Sinta Dewi');
      await sheet.findByRole('heading', { name: 'History' });
      expect(document.querySelector('[data-lead-tools]')).toBeNull();
      expect(calls.some((c) => /\/proposals/.test(c.url))).toBe(false);
    });

    it('P19.43-T3 AC-1 a Sales lead with neither still offers both + (SALIM)', async () => {
      render();
      const sheet = await open('SALIM');
      expect(await sheet.findByText('No analysis for this lead yet.')).toBeInTheDocument();
      expect(await sheet.findByText('No proposal for this lead yet.')).toBeInTheDocument();
      expect(sheet.getByRole('link', { name: 'Make a proposal' })).toHaveAttribute('href', '/proposal/new?leadId=l2');
    });
  });

  describe('the filter (P19.7-T2 AC-12, kept)', () => {
    it('P19.7-T2 AC-12 Has a proposal and No proposal yet ask the server (hasProposal), a second tap clears it', async () => {
      const { calls } = render();
      await list();
      await userEvent.click(screen.getByRole('button', { name: 'Filter and sort' }));
      const sheet = within(await screen.findByRole('dialog', { name: 'Filter and sort' }));
      const group = within(sheet.getByRole('group', { name: 'Proposal' }));
      await userEvent.click(group.getByRole('button', { name: 'Has a proposal' }));
      await waitFor(() => expect(calls.some((c) => /outcome=open/.test(c.url) && /hasProposal=true/.test(c.url))).toBe(true));
      await userEvent.click(group.getByRole('button', { name: 'No proposal yet' }));
      await waitFor(() => expect(calls.some((c) => /outcome=open/.test(c.url) && /hasProposal=false/.test(c.url))).toBe(true));
    });
  });

  it('P19.43-T2, T3 in Indonesian: the icon’s name, Laporan, Tangga, Lihat semua, Belum ada …, Analisa baru, Riwayat’s lines', async () => {
    atWidth(375);
    stubFetch(BASE as Parameters<typeof stubFetch>[0]);
    renderInIndonesian(<AgentLayout><LeadsPage /></AgentLayout>, { me: AGENT });
    const card = (await screen.findByRole('button', { name: 'MICHAEL' })).closest('li')!;
    expect(icon(card)).toHaveAccessibleName('Financial Needs Analysis & Proposal');
    await userEvent.click(icon(card)!);
    const sheet = within(await screen.findByRole('dialog', { name: 'MICHAEL' }));
    const report = sheet.getByRole('link', { name: /Laporan 1 Des 2026/ });
    expect(report).toHaveTextContent('Tangga 2 dari 5 · Foundation');
    expect(sheet.getByRole('link', { name: 'Analisa baru' })).toBeInTheDocument();
    expect(await sheet.findByRole('link', { name: 'Lihat semua (5)' })).toBeInTheDocument();
    expect(sheet.getAllByText('Draf').length).toBeGreaterThan(0);
    expect(sheet.getByText('Terkirim')).toBeInTheDocument();
    expect(sheet.getAllByText(/Rp 6\.138\.000 \/ tahun/).length).toBeGreaterThan(0);
    expect(sheet.getByRole('link', { name: 'Buat proposal' })).toBeInTheDocument();
    await userEvent.click(sheet.getByRole('button', { name: 'Tutup' }));
    await userEvent.click(within(card).getByRole('button', { name: 'MICHAEL' }));
    const lead = within(await screen.findByRole('dialog', { name: 'MICHAEL' }));
    expect(await lead.findByText(/Financial Needs Analysis disimpan/)).toBeInTheDocument();
    expect(lead.getAllByText(/Proposal dikirim lewat WhatsApp/)).toHaveLength(2);
    // Never "FNA" (§4.4).
    expect(document.body.textContent).not.toMatch(/\bFNA\b/);
  });
});
