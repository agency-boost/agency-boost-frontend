import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AgentLayout from '@/app/(agent)/layout';
import { renderInLayout, stubFetch, type StubReply } from '@test/harness';
import { BUDI, client, cintaItem, proposal, RINA_FLOW, row, SELF_36, SHELL, VIEWING_RINA } from '@test/proposal-fixtures';
import ProposalPage from './page';

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace, back: vi.fn() }),
  usePathname: () => '/proposal',
  useSearchParams: () => new URLSearchParams(''),
  useParams: () => ({}),
}));

const DRAFT = row({
  id: 'p-draft', status: 'draft', client: { name: 'Budi Contoh' }, leadId: 'l-budi', products: [{ name: 'PRUCinta', plan: null }],
  date: '2026-11-28', sentAt: null, resumeStep: 'product',
});
const DATA_DRAFT = row({ id: 'p-data', status: 'draft', client: { name: 'Pak Surya Dharma' }, products: [], sentAt: null, resumeStep: 'data' });
const SENT = row({
  id: 'p-sent', status: 'done', client: { name: 'Ibu Kartika Dewanti' }, leadId: 'l-budi', products: [{ name: 'PRUWell Medical', plan: 'Gold' }],
  date: '2026-11-24', sentAt: '2026-11-24T03:00:00.000Z', resumeStep: 'pdf',
});
const pageOf = (rows: unknown[], total = rows.length) => ({ body: { rows, total, page: 1, pageSize: 20 } });

function show(routes: Record<string, StubReply | StubReply[]> = {}, me: typeof RINA_FLOW = RINA_FLOW) {
  const stub = stubFetch({
    ...SHELL,
    'GET /proposals?box=draft&pageSize=1': pageOf([DRAFT], 2),
    'GET /proposals?box=sent&pageSize=1': pageOf([SENT], 1),
    'GET /proposals?box=draft&page': pageOf([DRAFT, DATA_DRAFT]),
    'GET /proposals?box=sent&page': pageOf([SENT]),
    ...routes,
  });
  renderInLayout(AgentLayout, <ProposalPage />, { me });
  return stub;
}

/**
 * ***Proposal saya*** (P19.38-T3 AC-1; ADR-0297 §8; UI-254 (26 Nov), R4; Case 8): *Draf n · Terkirim n*, rows *NAME ·
 * product · date*, a draft resuming at its step, a sent one at its PDF with the green WhatsApp button, *+ Proposal baru*.
 */
describe('/proposal, Proposal saya (P19.38-T3)', () => {
  beforeEach(() => { nav.push.mockReset(); });
  afterEach(() => vi.unstubAllGlobals());

  it('P19.38-T3 AC-1 the two tabs, each counted; drafts first, each resuming at its step (Case 8)', async () => {
    show();
    const tabs = await screen.findByRole('tablist', { name: 'My proposals' });
    await waitFor(() => expect(within(tabs).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Drafts 2', 'Sent 1']));
    expect(within(tabs).getByRole('tab', { name: 'Drafts 2' })).toHaveAttribute('aria-selected', 'true');
    const budi = await screen.findByRole('link', { name: 'Open the proposal for Budi Contoh' });
    expect(budi).toHaveAttribute('href', '/proposal/p-draft?step=produk');
    expect(budi).toHaveTextContent('PRUCinta · 28 Nov 2026');
    expect(screen.getByRole('link', { name: 'Open the proposal for Pak Surya Dharma' })).toHaveAttribute('href', '/proposal/p-data?step=data');
    // P19.43-T1 AC-9 (§1.3, *Proposal saya*): *n proposal* / *n draf · n terkirim*, *+ Proposal baru*, never full width.
    const bar = document.querySelector('[data-proposal-bar="mine"]') as HTMLElement;
    expect(bar).toHaveTextContent('3 proposals');
    expect(bar).toHaveTextContent('2 drafts · 1 sent');
    await userEvent.click(within(bar).getByRole('button', { name: /New proposal/ }));
    expect(nav.push).toHaveBeenCalledWith('/proposal/new');
  });

  it('P19.38-T3 AC-1 Sent: the PDF on a tap, and the green WhatsApp button sends it again (the short link)', async () => {
    const tab = { opener: {}, location: { href: '' }, close: vi.fn() };
    vi.stubGlobal('open', vi.fn(() => tab));
    const full = proposal({ id: 'p-sent', leadId: 'l-budi', client: client({ name: 'Ibu Kartika Dewanti', gender: 'female', age: 42 }), insured: { ...SELF_36, age: 42, gender: 'female' }, status: 'done', sentAt: SENT.sentAt, items: [cintaItem()] });
    const { calls } = show({
      'GET /proposals/p-sent': { body: full },
      'GET /leads/l-budi': { body: BUDI },
      'POST /proposals/p-sent/send': { body: { ...full, version: 5, link: { url: 'https://agencyboost.id/p/T', expiresAt: '2026-12-29T00:00:00.000Z' } } },
    });
    await userEvent.click(await screen.findByRole('tab', { name: /Sent/ }));
    const link = await screen.findByRole('link', { name: 'Open the proposal for Ibu Kartika Dewanti' });
    expect(link).toHaveAttribute('href', '/proposal/p-sent?step=pdf');
    await userEvent.click(screen.getByRole('button', { name: 'Send again to Ibu Kartika Dewanti on WhatsApp' }));
    await waitFor(() => expect(calls.some((c) => c.init.method === 'POST' && c.url.includes('/p-sent/send'))).toBe(true));
    await waitFor(() => expect(tab.location.href).toMatch(/^https:\/\/wa\.me\/6281234567890\?text=Halo%20Bu%20Kartika/));
  });

  it('P19.38-T3 AC-1 the search is kept: over the client’s and the products’ names', async () => {
    const { calls } = show();
    await userEvent.type(await screen.findByRole('searchbox', { name: 'Search proposals' }), 'Budi');
    await waitFor(() => expect(calls.some((c) => c.url.includes('search=Budi') && c.url.includes('box=draft'))).toBe(true));
  });

  it('P19.38-T3 AC-1 with nothing at all: one large button to make the first', async () => {
    show({
      'GET /proposals?box=draft&pageSize=1': pageOf([], 0),
      'GET /proposals?box=sent&pageSize=1': pageOf([], 0),
      'GET /proposals?box=draft&page': pageOf([]),
    });
    expect(await screen.findByRole('link', { name: 'Make your first proposal' })).toHaveAttribute('href', '/proposal/new');
  });

  it('P19.38-T3 AC-1 a view-only session reads, and is offered no New proposal and no resend', async () => {
    show({}, VIEWING_RINA as unknown as typeof RINA_FLOW);
    await screen.findByRole('link', { name: 'Open the proposal for Budi Contoh' });
    expect(screen.queryByRole('link', { name: /New proposal/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /Sent/ }));
    await screen.findByRole('link', { name: 'Open the proposal for Ibu Kartika Dewanti' });
    expect(screen.queryByRole('button', { name: /Send again/ })).not.toBeInTheDocument();
  });
});
