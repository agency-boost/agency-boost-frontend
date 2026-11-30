import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AgentLayout from '@/app/(agent)/layout';
import { renderInLayout, stubFetch, type StubReply } from '@test/harness';
import { BUDI, lead, proposal, RINA_FLOW, ROSA, SHELL, VIEWING_RINA } from '@test/proposal-fixtures';
import NewProposalPage from './page';

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), search: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace, back: nav.back }),
  usePathname: () => '/proposal/new',
  useSearchParams: () => new URLSearchParams(nav.search),
  useParams: () => ({}),
}));

type Routes = Record<string, StubReply | StubReply[]>;
const page = (rows = [BUDI, ROSA]) => ({ body: { rows, total: rows.length, page: 1, pageSize: 50 } });

function show(routes: Routes = {}, me: typeof RINA_FLOW = RINA_FLOW, search = '') {
  nav.search = search;
  const stub = stubFetch({
    ...SHELL,
    'GET /leads?': page(),
    'POST /proposals': { status: 201, body: proposal({ id: 'p-new', leadId: 'l-budi' }) },
    ...routes,
  });
  renderInLayout(AgentLayout, <NewProposalPage />, { me });
  return stub;
}

const bodies = (calls: { url: string; init: RequestInit }[], method: string, fragment: string) =>
  calls.filter((c) => c.init.method === method && c.url.includes(fragment)).map((c) => JSON.parse(String(c.init.body)));

/**
 * **`/proposal/new` — ① *Klien*** (P19.38-T2 AC-1; ADR-0297 §3; UI-249 (26 Nov), R2 ①): the step bar *Klien · Data ·
 * Produk*; the shared lead picker — the reader's own Sales leads in the /leads card's design, *Tambah lead baru* last;
 * a tap chooses, the chosen card *Ganti*; *Lanjut* makes the draft with the lead alone and goes to ②.
 */
describe('/proposal/new, ① Klien (P19.38-T2)', () => {
  beforeEach(() => { nav.push.mockReset(); nav.replace.mockReset(); });
  afterEach(() => vi.unstubAllGlobals());

  it('P19.38-T2 AC-1 the step bar reads Client · Data · Product, on Client; Back goes to My proposals', async () => {
    show();
    const steps = await screen.findByRole('list', { name: 'Proposal steps' });
    expect(within(steps).getAllByRole('listitem').map((s) => s.textContent)).toEqual(['11 Client', '22 Data', '33 Product']);
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/proposal');
  });

  it('P19.38-T2 AC-1 lists the reader’s own Sales leads, searched on the server, in the leads card’s design', async () => {
    const { calls } = show();
    expect(await screen.findByRole('heading', { name: 'My leads · Sales' })).toBeInTheDocument();
    const card = (await screen.findByText('Budi Contoh')).closest('li')!;
    expect(card).toHaveTextContent('Sales');
    // The next action line, red without one, and the round WhatsApp button.
    expect(card.querySelector('[data-next-action="missing"]')).not.toBeNull();
    expect(within(card).getByRole('link', { name: /WhatsApp/ })).toBeInTheDocument();
    const url = calls.find((c) => c.url.includes('/leads?'))!.url;
    expect(url).toMatch(/owner=mem-rina/);
    expect(url).toMatch(/type=sales/);
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search leads' }), 'Budi');
    await waitFor(() => expect(calls.some((c) => c.url.includes('search=Budi'))).toBe(true));
  });

  it('P19.38-T2 AC-1 a tap chooses: the chosen card is outlined and says Change; Continue makes the draft with the lead alone', async () => {
    const { calls } = show();
    const go = await screen.findByRole('button', { name: 'Continue' });
    expect(go).toBeDisabled();
    await userEvent.click(await screen.findByRole('button', { name: 'Choose Budi Contoh' }));
    const card = screen.getByText('Budi Contoh').closest('li')!;
    expect(within(card).getByRole('button', { name: 'Change the lead: Budi Contoh' })).toHaveTextContent('Change');
    expect(within(card).queryByRole('link', { name: /WhatsApp/ })).not.toBeInTheDocument();
    await userEvent.click(go);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/proposal/p-new?step=data'));
    expect(bodies(calls, 'POST', '/proposals')).toEqual([{ leadId: 'l-budi' }]);
    // Nothing is written to the lead.
    expect(calls.some((c) => c.init.method === 'PATCH' && c.url.includes('/leads/'))).toBe(false);
  });

  it('P19.38-T2 AC-1 Case 2: Add a new lead saves a Sales lead at the first stage and chooses it in one go', async () => {
    const saved = lead({ id: 'l-new', name: 'Pak Andi', contact: { phone: '+6281299990000', email: null } });
    const { calls } = show({
      'POST /leads': { status: 201, body: saved },
      'PATCH /leads/l-new/status': { body: { ...saved, statusCode: 'NOT_YET_APPROACHED', version: 4 } },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Add a new lead' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Pak Andi');
    await userEvent.type(screen.getByRole('textbox', { name: 'Phone (optional)' }), '081299990000');
    await userEvent.click(screen.getByRole('button', { name: 'Save lead' }));
    await waitFor(() => expect(bodies(calls, 'POST', '/leads')).toEqual([{ name: 'Pak Andi', type: 'sales', contact: { phone: '+6281299990000', email: null } }]));
    expect(bodies(calls, 'PATCH', '/leads/l-new/status')[0]).toMatchObject({ statusCode: 'NOT_YET_APPROACHED' });
    expect(await screen.findByRole('button', { name: 'Change the lead: Pak Andi' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
  });

  it('P19.38-T2 AC-1 ?leadId= chooses that lead', async () => {
    show({}, RINA_FLOW, 'leadId=l-budi');
    expect(await screen.findByRole('button', { name: 'Change the lead: Budi Contoh' })).toBeInTheDocument();
  });

  it('P19.38-T2 AC-1 a view-only session browses: no Add a new lead, and Continue stays off', async () => {
    show({}, VIEWING_RINA as unknown as typeof RINA_FLOW, 'leadId=l-budi');
    await screen.findByText('Budi Contoh');
    expect(screen.queryByRole('button', { name: 'Add a new lead' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
  });
});
