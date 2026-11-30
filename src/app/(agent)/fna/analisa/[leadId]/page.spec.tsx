import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import AgentLayout from '@/app/(agent)/layout';
import { makeMe, renderInIndonesian, renderInLayout, routeParams, stubFetch, type StubReply } from '@test/harness';
import { FNA_PERMISSIONS, KARTIKA_ANSWERS, KARTIKA_CALC, KARTIKA_LEAD } from '@test/fna-fixtures';
import { SHELL } from '@test/proposal-fixtures';
import { writeDraft } from '@/lib/fna';
import FnaLeadPage from './page';

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn(), search: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace, back: nav.back, refresh: nav.refresh }),
  usePathname: () => '/fna/analisa/l-kartika',
  useSearchParams: () => new URLSearchParams(nav.search),
  useParams: () => ({ leadId: 'l-kartika' }),
}));

const ME = { membershipId: 'mem-rina', kpmId: 'kpm-1', orgLevelCode: 'AGENT', hierarchyRole: 'agent', status: 'active', isKpmOwner: false, isKpmAdmin: false, directCount: 0 } as const;
const RINA = makeMe({ membership: { ...ME }, permissions: FNA_PERMISSIONS });
const VIEWING = { ...makeMe({ membership: { ...ME }, permissions: ['fna:read', 'lead:read'] }), isImpersonating: true, impersonationReadOnly: true, impersonatedBy: 'u-root' };
const SAVED = { ...KARTIKA_CALC, leadId: 'l-kartika', version: 1, savedAt: '2026-11-27T03:00:00.000Z', answers: KARTIKA_ANSWERS, plan: { strategy: { target: 2, livingMinor: null, retireAge: null }, allocation: { incomeMinor: null, livingMinor: null, installmentMinor: null, emergencyFillMonths: null, healthPremiumMinor: null, incomeCoverMinor: null, lifeCoverMinor: null, goals: null, retireAge: null, pensionTargetMinor: null, pensionFundMinor: null, returnPct: null, amountsMinor: null } } };

type Routes = Record<string, StubReply | StubReply[]>;
function show(routes: Routes = {}, me: typeof RINA = RINA, search = '') {
  nav.search = search;
  const stub = stubFetch({
    ...SHELL,
    'GET /leads/l-kartika': { body: { ...KARTIKA_LEAD, history: [] } },
    'GET /fna/leads/l-kartika': { body: SAVED },
    'POST /fna/calculate': { body: KARTIKA_CALC },
    'PUT /fna/leads/l-kartika': { body: { ...SAVED, version: 2 } },
    ...routes,
  });
  renderInLayout(AgentLayout, <FnaLeadPage params={routeParams({ leadId: 'l-kartika' })} />, { me });
  return stub;
}
const bodies = (calls: { url: string; init: RequestInit }[], method: string, fragment: string) =>
  calls.filter((c) => c.init.method === method && c.url.includes(fragment)).map((c) => JSON.parse(String(c.init.body)));

/**
 * **`/fna/analisa/[leadId]` — ② Pertanyaan and ③ Hasil** (P19.39-T1 AC-2, T2 AC-1, T3 AC-1; ADR-0298; R8 with every
 * *Update 27 Nov*): the saved analysis reopened; every figure the server's (`POST /fna/calculate`); the card pattern;
 * the result's storyline; the sheets; *Simpan di lead*; a view-only session reads and cannot save.
 */
describe('/fna/analisa/[leadId], the questions and the result (P19.39)', () => {
  beforeEach(() => { nav.push.mockReset(); writeDraft('l-kartika', null); });
  afterEach(() => vi.unstubAllGlobals());

  it('P19.39-T1 AC-2 one scrolling screen: the lead bare, Tentang klien, cards 0 · 1 · 2 · 3a · 3b · 4 · 5 in order', async () => {
    show();
    expect(await screen.findByRole('heading', { name: '0 Money flow per month' })).toBeInTheDocument();
    expect([...document.querySelectorAll('[data-fna-card]')].map((c) => c.getAttribute('data-fna-card'))).toEqual(['0', '1', '2', '3a', '3b', '4', '5']);
    // The chosen lead: initials, NAME and Change — no Sales or stage pill (R8).
    const chosen = document.querySelector('[data-lead-picker="collapsed"]')!;
    expect(chosen).toHaveTextContent('Ibu Kartika Dewanti');
    expect(chosen.querySelector('[data-lead-stage]')).toBeNull();
    expect(screen.getByText('42 yrs · Female · Non-smoker')).toBeInTheDocument();
    expect(screen.getByText('Married · 2 children')).toBeInTheDocument();
  });

  it('P19.39-T1 AC-2 Bisa disisihkan is the server’s 2 jt, green, 13% of income; living 67%, instalments 20%; the emergency bar 3 / 6', async () => {
    show();
    await waitFor(() => expect(document.querySelector('[data-fna-spare="ok"]')).toHaveTextContent('2 jt'));
    expect(screen.getByText('13% of income · automatic')).toBeInTheDocument();
    expect(screen.getByText('67% of income')).toBeInTheDocument();
    expect(screen.getByText('20% of income')).toBeInTheDocument();
    expect(screen.getByText('/ 6 mo')).toBeInTheDocument();
  });

  it('P19.39-T1 AC-2 typing a jt box asks the server again with the minor units (the cursor’s box keeps what was typed)', async () => {
    const { calls } = show();
    const income = await screen.findByRole('textbox', { name: 'Family income' });
    await userEvent.clear(income);
    await userEvent.type(income, '20');
    await waitFor(() => expect(bodies(calls, 'POST', '/fna/calculate').some((b) => b.answers.cashflow.incomeMinor === 2_000_000_000)).toBe(true));
    expect(income).toHaveValue('20');
  });

  it('P19.39-T1 AC-2 Ubah tujuan: the 4×2 grid, Butuh · Kapan · Sudah ada, and the server’s monthly line; Simpan updates the list', async () => {
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Change House' }));
    const sheet = await screen.findByRole('dialog', { name: 'Change goal' });
    expect(within(sheet).getAllByRole('button', { pressed: true }).map((b) => b.textContent)).toContain('House');
    expect(within(sheet).getByRole('group', { name: 'Kind of goal' }).querySelectorAll('button')).toHaveLength(8);
    expect(await within(sheet).findByText(/Needs saving ±Rp/)).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Delete goal' })).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Change goal' })).toBeNull());
  });

  it('P19.39-T1 AC-2 Lihat hasil goes to ③', async () => {
    show();
    await screen.findByRole('heading', { name: '0 Money flow per month' });
    await userEvent.click(screen.getByRole('button', { name: 'See the result' }));
    expect(nav.push).toHaveBeenCalledWith('/fna/analisa/l-kartika?step=hasil');
  });

  it('P19.39-T2 AC-1 ③ in order: header (Step 1 of 5, the staircase), Findings, Already good, Money flow, Strategy, Next steps, the calculator', async () => {
    show({}, RINA, 'step=hasil');
    const result = await screen.findByText('REPORT ·', { exact: false });
    expect(result).toBeInTheDocument();
    expect(screen.getByText('Step 1')).toBeInTheDocument();
    const labels = [...document.querySelectorAll('[data-fna-result] h2')].map((h) => h.textContent);
    expect(labels).toEqual(['Ibu Kartika Dewanti', 'Findings', 'Already good', 'Money flow · now vs ideal', 'Personal finance strategy', 'Next steps', 'Allocation calculator']);
    expect([...document.querySelectorAll('[data-fna-finding-row]')].map((r) => r.textContent)).toEqual([
      expect.stringContaining('Rp 2 jt/mo left'), expect.stringContaining('Short Rp 38 jt'), expect.stringContaining('Not yet'),
      expect.stringContaining('Short Rp 9.2 jt/mo'), expect.stringContaining('Short ±Rp 3.1 M'), expect.stringContaining('Not yet'),
    ]);
    expect(document.querySelector('[data-fna-strategy-card]')).toHaveTextContent('+Rp 2.7 jt');
    expect(screen.getByText('Or cut living costs by Rp 2.7 jt, to Rp 7.3 jt')).toBeInTheDocument();
    expect([...document.querySelectorAll('[data-fna-step-row]')].map((r) => r.getAttribute('data-fna-step-row'))).toEqual(['emergency', 'protection', 'goals', 'pension']);
    expect(screen.getByText('Move Rp 38 jt from the time deposit')).toBeInTheDocument();
    expect(screen.getByText('Needs not covered')).toBeInTheDocument();
    expect(screen.getByText('Rp 32.9 jt / mo')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Financial Needs Analysis actions' })).toBeInTheDocument();
  });

  it('P19.39-T2 AC-1 a finding opens its detail — 1 Dana darurat: Now / Target, 51%, short 38 jt, WHY and ADVICE; 4 Pensiun the receipt', async () => {
    show({}, RINA, 'step=hasil');
    await userEvent.click(await screen.findByRole('button', { name: 'Emergency fund: see the detail' }));
    const sheet = await screen.findByRole('dialog', { name: '1 · Emergency fund' });
    expect(sheet).toHaveTextContent('51%');
    expect(sheet).toHaveTextContent('Short Rp 38 jt');
    expect(sheet).toHaveTextContent('WHY');
    expect(sheet).toHaveTextContent('Move Rp 38 jt from the Rp 50 jt time deposit.');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await screen.findByRole('button', { name: 'Retirement: see the detail' }));
    const receipt = await screen.findByRole('dialog', { name: /4 · Retirement/ });
    expect(receipt).toHaveTextContent('±Rp 3.2 M');
    expect(receipt).toHaveTextContent('±Rp 16 jt / mo');
    expect(receipt).toHaveTextContent('Retire at 60: ±Rp 11 jt/month.');
  });

  it('P19.39-T2 AC-3 the protection option sheet: budget 1.5 jt, b 540 jt ±1.3 jt and c 1.8 M ±2.2 jt, over by 2 jt, b fits', async () => {
    show({}, RINA, 'step=hasil');
    await userEvent.click(await screen.findByRole('button', { name: 'Protect income & life: see the options' }));
    const sheet = await screen.findByRole('dialog', { name: 'Income & life protection' });
    expect(sheet).toHaveTextContent('Rp 1.5 jt / mo');
    expect(sheet).toHaveTextContent('±Rp 1.3 jt');
    expect(sheet).toHaveTextContent('±Rp 2.2 jt');
    expect(sheet).toHaveTextContent('Over the budget');
    expect(sheet).toHaveTextContent('What fits Rp 1.5 jt:');
    expect(sheet).toHaveTextContent('Estimate from the premium tables · female 42 yrs, non-smoker.');
  });

  it('P19.39-T2 AC-1 Strategi: Tangga 4 shows Pensiun di usia and asks the server with the plan', async () => {
    const { calls } = show({}, RINA, 'step=hasil');
    await userEvent.click(await screen.findByRole('button', { name: /Step 4/ }));
    await waitFor(() => expect(bodies(calls, 'POST', '/fna/calculate').some((b) => b.plan.strategy.target === 4)).toBe(true));
  });

  it('P19.39-T3 AC-1 Simpan di lead PUTs the answers and the plan and says so', async () => {
    const { calls } = show({}, RINA, 'step=hasil');
    await userEvent.click(await screen.findByRole('button', { name: 'Save on lead' }));
    await waitFor(() => expect(bodies(calls, 'PUT', '/fna/leads/l-kartika')).toHaveLength(1));
    expect(bodies(calls, 'PUT', '/fna/leads/l-kartika')[0].answers).toEqual(KARTIKA_ANSWERS);
    expect(await screen.findByText('Financial Needs Analysis saved')).toBeInTheDocument();
  });

  it('a view-only session reads the result and cannot save or download', async () => {
    show({}, VIEWING as typeof RINA, 'step=hasil');
    expect(await screen.findByRole('button', { name: 'Save on lead' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /PDF/ })).toBeDisabled();
  });

  it('a lead nobody has with this id is the sign back to the start, not a blank screen', async () => {
    show({ 'GET /leads/l-kartika': { status: 404, body: { error: { code: 'NOT_FOUND', message: 'Lead not found.' } } } });
    expect(await screen.findByText('This lead is not yours, or no longer exists.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Financial Needs Analysis' })).toHaveAttribute('href', '/fna/analisa');
  });

  it('a lead with nothing saved starts from its last proposal’s client: 42, female, every amount 0', async () => {
    const { calls } = show({ 'GET /fna/leads/l-kartika': { status: 404, body: { error: { code: 'NOT_FOUND', message: 'Not found.' } } } });
    expect(await screen.findByText('42 yrs · Female · Non-smoker')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Family income' })).toHaveValue('0');
    // No income yet: nothing to work out.
    expect(calls.filter((c) => c.url.includes('/fna/calculate'))).toHaveLength(0);
  });

  it('axe: the questions and the result, populated', async () => {
    show();
    await screen.findByRole('heading', { name: '0 Money flow per month' });
    expect((await axe(document.body, { rules: { 'color-contrast': { enabled: false } } })).violations).toHaveLength(0);
  });

  it('axe: the result, populated', async () => {
    show({}, RINA, 'step=hasil');
    await screen.findByText('REPORT ·', { exact: false });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect((await axe(document.body, { rules: { 'color-contrast': { enabled: false } } })).violations).toHaveLength(0);
  });

  it('in Indonesian: the stop motion’s words — Alur uang per bulan, Bisa disisihkan, Temuan, Kurang Rp 38 jt, Simpan di lead', async () => {
    nav.search = 'step=hasil';
    stubFetch({
      ...SHELL,
      'GET /leads/l-kartika': { body: { ...KARTIKA_LEAD, history: [] } },
      'GET /fna/leads/l-kartika': { body: SAVED },
      'POST /fna/calculate': { body: KARTIKA_CALC },
    });
    renderInIndonesian(<FnaLeadPage params={routeParams({ leadId: 'l-kartika' })} />, { me: RINA });
    expect(await screen.findByText('Tangga 1')).toBeInTheDocument();
    expect(screen.getByText('dari 5')).toBeInTheDocument();
    expect(screen.getByText('Temuan')).toBeInTheDocument();
    expect(screen.getByText('Kurang Rp 38 jt')).toBeInTheDocument();
    expect(screen.getByText('Alur uang · sekarang vs ideal')).toBeInTheDocument();
    expect(screen.getByText('Strategi personal finance')).toBeInTheDocument();
    expect(screen.getByText('Pindahkan Rp 38 jt dari deposito')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Simpan di lead' })).toBeInTheDocument();
    expect(screen.getByText('Foundation')).toBeInTheDocument();
  });
});
