import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AgentLayout from '@/app/(agent)/layout';
import { renderInLayout, stubFetch } from '@test/harness';
import { BUDI, CINTA_PACKAGE, CINTA_QUOTE, proposal, RINA_FLOW, SHELL, TECT } from '@test/proposal-fixtures';
import SimulasiPage from './page';

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace, back: vi.fn() }),
  usePathname: () => '/simulasi',
  useSearchParams: () => new URLSearchParams(''),
  useParams: () => ({}),
}));

const rp = (rupiah: number) => rupiah * 100;
const bodies = (calls: { url: string; init: RequestInit }[], method: string, fragment: string) =>
  calls.filter((c) => c.init.method === method && c.url.includes(fragment)).map((c) => JSON.parse(String(c.init.body)));

function show() {
  const stub = stubFetch({
    ...SHELL,
    'GET /proposals/catalog': { body: { products: [CINTA_PACKAGE, TECT] } },
    'POST /premiums/calculate': ({ body }) => ({ body: (body as { frequency?: string }).frequency === 'annual' ? { ...CINTA_QUOTE, premiumMinor: rp(6_138_000), frequency: 'annual' } : CINTA_QUOTE }),
    'GET /leads?': { body: { rows: [BUDI], total: 1, page: 1, pageSize: 50 } },
    'POST /proposals': { status: 201, body: proposal({ id: 'p-sim', leadId: 'l-budi' }) },
  });
  renderInLayout(AgentLayout, <SimulasiPage />, { me: RINA_FLOW });
  return stub;
}

/**
 * **Simulasi premi** (P19.38-T3 AC-3; ADR-0297 §9; UI-256 (26 Nov), R5; Case 9): ② and ③ without a lead, the products
 * with a table in a dropdown above the same product card, a navy result with the table's date, every choice priced by the
 * server; *Jadikan proposal* → *Untuk siapa?* → Proposal's ③ with every choice carried over.
 */
describe('/simulasi, Simulasi premi (P19.38-T3 AC-3)', () => {
  beforeEach(() => { nav.push.mockReset(); });
  afterEach(() => vi.unstubAllGlobals());

  async function toProducts() {
    // P19.42-T4 AC-1: the shared Umur row — never a typed box. From no age + gives 30, then a year a tap: 36.
    const older = await screen.findByRole('button', { name: 'One year older' });
    for (let i = 0; i < 7; i += 1) await userEvent.click(older);
    await userEvent.click(screen.getByRole('radio', { name: 'Male' }));
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
  }

  it('P19.38-T3 AC-3 asks no lead and no Tertanggung; Continue waits for the age and the gender', async () => {
    show();
    const go = await screen.findByRole('button', { name: 'Continue' });
    expect(go).toBeDisabled();
    expect(screen.queryByText('Insured')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'My leads · Sales' })).not.toBeInTheDocument();
  });

  it('P19.38-T3 AC-3 only products with a premium table; the card’s result in navy with its date; a choice is the server’s', async () => {
    const { calls } = show();
    await toProducts();
    const picker = await screen.findByRole('button', { name: /Product/ });
    expect(picker).toHaveTextContent('PRUCinta');
    const result = await waitFor(() => {
      const el = document.querySelector('[data-card-result="navy"]');
      expect(el).toHaveTextContent('IDR 558,000');
      return el!;
    });
    expect(result).toHaveTextContent('Premium table 26 Nov 2026');
    expect(bodies(calls, 'POST', '/premiums/calculate')[0]).toEqual({ productId: 'prod-cinta', age: 36, gender: 'male', smoker: false, variant: null, plan: null, option: null, upMinor: null, payTerm: null, frequency: null });
    const card = screen.getByRole('heading', { name: 'PRUCinta' }).closest('article')!;
    await userEvent.click(within(card).getByRole('radio', { name: 'Yearly' }));
    await waitFor(() => expect(result).toHaveTextContent('IDR 6,138,000'));
    expect(bodies(calls, 'POST', '/premiums/calculate').at(-1)).toMatchObject({ frequency: 'annual' });
    // No ⇄ and no ✕ on Simulasi's card: the product is switched above it.
    expect(within(card).queryByRole('button', { name: /Remove/ })).not.toBeInTheDocument();
  });

  it('P19.38-T3 AC-3 Case 9: Make it a proposal → For whom? → the lead → Proposal’s ③ with the same choices', async () => {
    const { calls } = show();
    await toProducts();
    const make = await screen.findByRole('button', { name: 'Make it a proposal' });
    await waitFor(() => expect(make).toBeEnabled());
    await userEvent.click(make);
    const sheet = within(await screen.findByRole('dialog', { name: 'For whom?' }));
    await userEvent.click(await sheet.findByRole('button', { name: 'Choose Budi Contoh' }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/proposal/p-sim?step=produk'));
    expect(bodies(calls, 'POST', '/proposals')).toEqual([{
      leadId: 'l-budi', from: 'simulasi',
      insured: { relation: 'client', gender: 'male', smoker: false, age: 36 },
      items: [{ productId: 'prod-cinta', quote: { variant: null, plan: null, option: null, upMinor: null, payTerm: null, frequency: null } }],
    }]);
  });
});
