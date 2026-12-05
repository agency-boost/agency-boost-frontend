import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AgentLayout from '@/app/(agent)/layout';
import { renderInLayout, stubFetch, type StubReply } from '@test/harness';
import {
  BUDI, CINTA_PACKAGE, cintaItem, lead, proposal, RINA_FLOW, ROSA, SELF_36, SHELL, TECT, VIEWING_RINA,
} from '@test/proposal-fixtures';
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
/** BUDI as `GET /leads/:id` answers him: his answers kept from the analysis (OD-618), *Diri sendiri*, 36. */
const BUDI_READ = { ...BUDI, history: [], clientAnswers: { age: 36, birthDate: null, gender: 'male', smoker: false, setAt: '2026-12-01T03:00:00.000Z', from: 'fna' } };

function show(routes: Routes = {}, me: typeof RINA_FLOW = RINA_FLOW, search = '') {
  nav.search = search;
  const stub = stubFetch({
    ...SHELL,
    'GET /leads?': page(),
    'GET /leads/l-budi': { body: BUDI_READ },
    '/proposals/catalog': { body: { products: [CINTA_PACKAGE, TECT] } },
    'POST /proposals': { status: 201, body: proposal({ id: 'p-new', leadId: 'l-budi', insured: SELF_36, items: [cintaItem()] }) },
    ...routes,
  });
  renderInLayout(AgentLayout, <NewProposalPage />, { me });
  return stub;
}

const bodies = (calls: { url: string; init: RequestInit }[], method: string, fragment: string) =>
  calls.filter((c) => c.init.method === method && c.url.includes(fragment)).map((c) => JSON.parse(String(c.init.body)));
const writes = (calls: { url: string; init: RequestInit }[]) => calls.filter((c) => c.init.method && c.init.method !== 'GET');

/**
 * **`/proposal/new` — ① ② ③ before anything is saved** (P19.43-T1 AC-1 to AC-5, AC-8, T3 AC-2; ADR-0303 §1, §4; §2 and
 * §1.3 (2 Dec)): the step bar right under the title — no *‹ Kembali* row; ① the lead list, no bar, a tap going straight
 * to ②; ② the small lead card and one numbered section card, *36 th · Laki-laki* / *Tidak merokok*, *Lanjut*; ③ the
 * *Tentang klien* card, *2 Pilih produk*, *Belum ada produk / pilih minimal 1* — and **nothing written until the first
 * product**, which makes the draft with ② in it. *Supersedes P19.38-T2 AC-1's draft made at ①'s Lanjut.*
 */
describe('/proposal/new, ① ② ③ before the first product (P19.43)', () => {
  beforeEach(() => { nav.push.mockReset(); nav.replace.mockReset(); });
  afterEach(() => vi.unstubAllGlobals());

  describe('① Klien (T1 AC-1, AC-2)', () => {
    it('P19.43-T1 AC-1 the step bar sits under the title — Client · Data · Product — and no Back row; ‹ by the title leaves', async () => {
      show();
      const steps = await screen.findByRole('list', { name: 'Proposal steps' });
      expect(within(steps).getAllByRole('listitem').map((s) => s.textContent)).toEqual(['11 Client', '22 Data', '33 Product']);
      // The ‹ by the title alone: the step row's *‹ Kembali* is gone (§1.2 (2 Dec)).
      expect(screen.getAllByRole('link', { name: 'Back' }).map((b) => b.getAttribute('href'))).toEqual(['/proposal']);
      expect(document.querySelector('[data-flow-back]')).toHaveAttribute('href', '/proposal');
    });

    it('P19.38-T2 AC-1 lists the reader’s own Sales leads, searched on the server, in the leads card’s design', async () => {
      const { calls } = show();
      expect(await screen.findByRole('heading', { name: 'My leads · Sales' })).toBeInTheDocument();
      const card = (await screen.findByText('Budi Contoh')).closest('li')!;
      expect(card).toHaveTextContent('Sales');
      expect(card.querySelector('[data-next-action="missing"]')).not.toBeNull();
      expect(within(card).getByRole('link', { name: /WhatsApp/ })).toBeInTheDocument();
      const url = calls.find((c) => c.url.includes('/leads?'))!.url;
      expect(url).toMatch(/owner=mem-rina/);
      expect(url).toMatch(/type=sales/);
      await userEvent.type(screen.getByRole('searchbox', { name: 'Search leads' }), 'Budi');
      await waitFor(() => expect(calls.some((c) => c.url.includes('search=Budi'))).toBe(true));
    });

    it('P19.43-T1 AC-2 no bar on ①: tapping a lead goes straight to ②, and nothing is saved (T3 AC-2)', async () => {
      const { calls } = show();
      await userEvent.click(await screen.findByRole('button', { name: 'Choose Budi Contoh' }));
      expect(nav.push).toHaveBeenCalledWith('/proposal/new?leadId=l-budi');
      expect(document.querySelector('[data-flow-bar]')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument();
      expect(writes(calls)).toEqual([]);
    });

    it('P19.38-T2 AC-1 Case 2: Add a new lead saves a Sales lead at the first stage and goes on to ② with it', async () => {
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
      await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/proposal/new?leadId=l-new'));
      // A lead, never a proposal.
      expect(calls.some((c) => c.init.method === 'POST' && /\/proposals$/.test(c.url))).toBe(false);
    });
  });

  describe('② Data (T1 AC-3, AC-4)', () => {
    it('P19.43-T1 AC-3, AC-4 the small lead card, one numbered section card, its rows, starting from the lead’s answers', async () => {
      show({}, RINA_FLOW, 'leadId=l-budi');
      // The analysis' small card: initial, NAME, Ganti — no Sales or stage pill, no follow-up.
      const chosen = (await screen.findByRole('button', { name: 'Change the lead: Budi Contoh' })).closest('li')!;
      expect(chosen.querySelector('[data-next-action]')).toBeNull();
      expect(chosen).not.toHaveTextContent('Sales');
      const card = document.querySelector('[data-section-card="1"]')!;
      expect(within(card as HTMLElement).getByRole('heading', { name: '1 Insured' })).toBeInTheDocument();
      expect(card).toHaveTextContent('Who is insured');
      expect(card).toHaveClass('px-3.5', 'py-3', 'rounded-lg');
      // Label left, control right: Tertanggung, Umur, Kelamin, Merokok — no separate birth-date row.
      const rows = [...card.querySelectorAll('[data-client-row]')].map((r) => r.querySelector('span span')?.textContent);
      expect(rows).toEqual(['Insured', 'Age', 'Gender', 'Smoker']);
      expect(screen.queryByRole('button', { name: /Fill in the birth date/ })).toBeNull();
      expect(await screen.findByText('36')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Client details/ })).toBeInTheDocument();
    });

    it('P19.43-T1 AC-4 anyone but Diri sendiri adds a Nama row under Tertanggung', async () => {
      show({}, RINA_FLOW, 'leadId=l-budi');
      await screen.findByText('36');
      await userEvent.click(screen.getByRole('button', { name: /Insured/ }));
      await userEvent.click(await screen.findByRole('option', { name: 'Child' }));
      const card = document.querySelector('[data-section-card="1"]')!;
      const rows = [...card.querySelectorAll('[data-client-row]')].map((r) => r.querySelector('span span')?.textContent);
      expect(rows).toEqual(['Insured', 'Name', 'Age', 'Gender', 'Smoker']);
      expect(screen.getByRole('textbox', { name: 'Name' })).toHaveAttribute('placeholder', 'Child’s name');
    });

    it('P19.43-T1 AC-4 the bar: 36 y · Male / Non-smoker, Continue — to ③, saving nothing', async () => {
      const { calls } = show({}, RINA_FLOW, 'leadId=l-budi');
      await screen.findByText('36');
      const bar = document.querySelector('[data-flow-bar]') as HTMLElement;
      expect(bar.querySelector('[data-flow-bar-status]')).toHaveTextContent('36 y · MaleNon-smoker');
      await userEvent.click(within(bar).getByRole('button', { name: 'Continue' }));
      expect(nav.push).toHaveBeenCalledWith('/proposal/new?leadId=l-budi&step=produk');
      expect(writes(calls)).toEqual([]);
    });

    it('P19.43-T1 AC-2 with no answers on the lead, ② starts from its last proposal’s insured (Case 1)', async () => {
      const child = { relation: 'child', name: 'ALYA', age: 8, ageSetOn: '2026-12-05', birthDate: null, gender: 'female', smoker: false };
      show({
        'GET /leads/l-budi': { body: { ...BUDI, history: [], clientAnswers: null, proposals: { count: 1, latest: { id: 'p', products: ['PRUFuture'] }, done: 0, latestDone: null, client: null, insured: child } } },
      }, RINA_FLOW, 'leadId=l-budi');
      expect(await screen.findByDisplayValue('ALYA')).toBeInTheDocument();
      expect(screen.getByText('8')).toBeInTheDocument();
    });

    it('P19.38-T2 AC-1 a view-only session browses: no Add a new lead, Continue held to what it can read', async () => {
      show({}, VIEWING_RINA as unknown as typeof RINA_FLOW, 'leadId=l-budi');
      expect(await screen.findByRole('button', { name: 'Change the lead: Budi Contoh' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Add a new lead' })).not.toBeInTheDocument();
    });
  });

  describe('③ before the first product (T1 AC-5, AC-8, T3 AC-2)', () => {
    it('P19.43-T1 AC-5, AC-8 ③: Tentang klien with Ubah, 2 Choose a product, the bar No product yet / choose at least 1', async () => {
      show({}, RINA_FLOW, 'leadId=l-budi&step=produk');
      // Opened straight at ③ (a reload): ② is read off the lead, so ③ draws.
      const about = (await screen.findByRole('heading', { name: 'About the client' })).closest('section')!;
      expect(about).toHaveTextContent('Myself · 36 y · Male');
      expect(about).toHaveTextContent('Non-smoker');
      expect(within(about).getByRole('link', { name: 'Edit the data' })).toHaveAttribute('href', '/proposal/new?leadId=l-budi');
      expect(screen.getByRole('heading', { name: '2 Choose a product' })).toBeInTheDocument();
      expect(screen.getByText('Only products with a premium table')).toBeInTheDocument();
      const bar = document.querySelector('[data-flow-bar]') as HTMLElement;
      expect(bar).toHaveTextContent('No product yet');
      expect(bar).toHaveTextContent('choose at least 1');
      expect(within(bar).getByRole('button', { name: 'View proposal' })).toBeDisabled();
    });

    it('P19.43-T1 AC-11 no product without a table can be picked: the grid draws none', async () => {
      show({}, RINA_FLOW, 'leadId=l-budi&step=produk');
      await screen.findByRole('heading', { name: '2 Choose a product' });
      expect(await screen.findByRole('button', { name: /PRUCinta/ })).toBeEnabled();
      expect(screen.queryByRole('button', { name: /PRUTect Care/ })).toBeNull();
      expect(screen.queryByText('No premium table yet')).toBeNull();
    });

    it('P19.43-T3 AC-2 the first product makes the draft — the lead, ②, the details and that product, once — and opens it at ③', async () => {
      const { calls } = show({}, RINA_FLOW, 'leadId=l-budi&step=produk');
      expect(writes(calls)).toEqual([]);
      await userEvent.click(await screen.findByRole('button', { name: /PRUCinta/ }));
      await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/proposal/p-new?step=produk'));
      const sent = bodies(calls, 'POST', '/proposals');
      expect(sent).toEqual([{
        leadId: 'l-budi', insured: { relation: 'client', gender: 'male', smoker: false, age: 36 },
        client: { details: { status: null, dependants: null, occupation: null, city: null, needs: [], needsOther: null } },
        items: [{ productId: 'prod-cinta' }],
      }]);
      expect(writes(calls)).toHaveLength(1);
    });

    it('P19.43-T3 AC-2 a refused first product leaves nothing and says why', async () => {
      show({
        'POST /proposals': { status: 422, body: { error: { code: 'PROPOSAL_PRODUCT_WITHDRAWN', message: 'This product has no premium table yet.', details: { reason: 'no_table' } } } },
      }, RINA_FLOW, 'leadId=l-budi&step=produk');
      await userEvent.click(await screen.findByRole('button', { name: /PRUCinta/ }));
      expect(await screen.findByText('This product has no premium table yet.')).toBeInTheDocument();
      expect(nav.replace).not.toHaveBeenCalled();
    });
  });
});
