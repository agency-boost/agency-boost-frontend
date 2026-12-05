import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import AgentLayout from '@/app/(agent)/layout';
import { makeMe, renderInLayout, stubFetch } from '@test/harness';
import { ALONE_15_CALC, ALONE_EMPTY_CALC, FNA_PERMISSIONS } from '@test/fna-fixtures';
import { SHELL } from '@test/proposal-fixtures';
import FnaCalculatorPage from './page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/fna/kalkulator',
  useSearchParams: () => new URLSearchParams(''),
  useParams: () => ({}),
}));

const RINA = makeMe({
  membership: { membershipId: 'mem-rina', kpmId: 'kpm-1', orgLevelCode: 'AGENT', hierarchyRole: 'agent', status: 'active', isKpmOwner: false, isKpmAdmin: false, directCount: 0 },
  permissions: FNA_PERMISSIONS,
});
const bodies = (calls: { url: string; init: RequestInit }[]) =>
  calls.filter((c) => c.init.method === 'POST' && c.url.includes('/fna/calculate')).map((c) => JSON.parse(String(c.init.body)));
/** The server's whole answer — the Kalkulator, its *Cara hitung* (`why`) and `limits` — empty, or at 15 / 10 / 3 jt. */
const alone = (call: { body: unknown }) => ({
  body: (call.body as { plan: { allocation: { incomeMinor: number | null } } }).plan.allocation.incomeMinor ? ALONE_15_CALC : ALONE_EMPTY_CALC,
});

/**
 * **`/fna/kalkulator` — *Kalkulator alokasi* alone** (P19.39-T1 AC-1; ADR-0298 §1; R8 *(fields + entry)*): the page titled
 * *Kalkulator alokasi*, only the calculator, starting empty, worked out on the server with no answers; nothing saved.
 */
describe('/fna/kalkulator, the allocation calculator alone (P19.39-T1)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('P19.39-T1 AC-1 starts empty, asks with answers null, and recalculates as the income is typed; never saves', async () => {
    const { calls } = stubFetch({ ...SHELL, 'POST /fna/calculate': alone });
    renderInLayout(AgentLayout, <FnaCalculatorPage />, { me: RINA });
    expect(await screen.findByRole('heading', { level: 1, name: 'Allocation calculator' })).toBeInTheDocument();
    await screen.findByText('If my income is…');
    expect(bodies(calls)[0]).toMatchObject({ answers: null });
    const income = within(screen.getByRole('group', { name: 'Income' })).getByRole('textbox', { name: 'Income' });
    await userEvent.clear(income);
    await userEvent.type(income, '15');
    await waitFor(() => expect(bodies(calls).some((b) => b.plan.allocation.incomeMinor === 1_500_000_000)).toBe(true));
    // *Kebutuhan belum tertutup*: the server's 10,9 jt (ALONE_15_CALC: 6,5 + 0 + 0 + 6,4 − 2).
    expect(await screen.findByText('Rp 10.9 jt / mo')).toBeInTheDocument();
    expect(calls.filter((c) => c.init.method === 'PUT')).toEqual([]);
  });

  it('with nothing typed claims nothing: no ✓, no note — it asks for the income (walk 19.41, finding 5)', async () => {
    stubFetch({ ...SHELL, 'POST /fna/calculate': alone });
    renderInLayout(AgentLayout, <FnaCalculatorPage />, { me: RINA });
    expect(await screen.findByText('Enter the income to see how it divides.')).toBeInTheDocument();
    expect(document.querySelector('[data-fna-calculator-footer]')).toHaveAttribute('data-fna-calculator-footer', 'empty');
    expect(screen.queryByText(/✓/)).toBeNull();
    expect(screen.queryByText(/premium budget|premium table/)).toBeNull();

    const income = within(screen.getByRole('group', { name: 'Income' })).getByRole('textbox', { name: 'Income' });
    await userEvent.clear(income);
    await userEvent.type(income, '15');
    // With an income, the footer speaks — and the note says what is missing: a client's age, not the company's tables.
    // P19.44-T2 AC-7: no ±10% premium budget stands in for the tables.
    expect(await screen.findByText('No client chosen: premiums from the tables need the client’s age. Type the Health premium if needed.')).toBeInTheDocument();
    expect(screen.queryByText(/No premium table yet/)).toBeNull();
    expect(screen.queryByText(/budget/i)).toBeNull();
    expect(screen.queryByText('Enter the income to see how it divides.')).toBeNull();
    expect(document.querySelector('[data-fna-calculator-footer]')).toHaveAttribute('data-fna-calculator-footer', 'uncovered');
  });

  it('P19.39-T2 AC-1 a tangga opens its settings (one at a time); 1 Dana darurat offers 12 · 18 · 24 months', async () => {
    stubFetch({ ...SHELL, 'POST /fna/calculate': { body: ALONE_15_CALC } });
    renderInLayout(AgentLayout, <FnaCalculatorPage />, { me: RINA });
    // The row's button, named by the row; its ⓘ (*How 1 Emergency fund is worked out*) is a button of its own beside it.
    const toggle = await screen.findByRole('button', { name: /^1 Emergency fund/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(within(screen.getByRole('group', { name: 'Full within' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['12 months', '18 months', '24 months']);
    await userEvent.click(screen.getByRole('button', { name: /^2 Protection/ }));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect((await axe(document.body, { rules: { 'color-contrast': { enabled: false } } })).violations).toHaveLength(0);
  });
});
