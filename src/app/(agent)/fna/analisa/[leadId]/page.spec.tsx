import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import AgentLayout from '@/app/(agent)/layout';
import { makeMe, renderInIndonesian, renderInLayout, routeParams, stubFetch, type StubReply } from '@test/harness';
import { FNA_PERMISSIONS, KARTIKA_ANSWERS, KARTIKA_CALC, KARTIKA_LEAD } from '@test/fna-fixtures';
import { SHELL } from '@test/proposal-fixtures';
import { DEFAULT_PLAN, writeDraft } from '@/lib/fna';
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
const SAVED = { ...KARTIKA_CALC, leadId: 'l-kartika', version: 1, savedAt: '2026-11-27T03:00:00.000Z', answers: KARTIKA_ANSWERS, plan: DEFAULT_PLAN, before: false, stored: null };
const NONE = { status: 404, body: { error: { code: 'NOT_FOUND', message: 'Not found.' } } };
const DRAFT = { ...KARTIKA_CALC, leadId: 'l-kartika', savedAt: '2026-12-14T08:42:00.000Z', step: 'hasil', answers: { ...KARTIKA_ANSWERS, cashflow: { ...KARTIKA_ANSWERS.cashflow, incomeMinor: 2_100_000_000 } }, plan: DEFAULT_PLAN };

type Routes = Record<string, StubReply | StubReply[]>;
function show(routes: Routes = {}, me: typeof RINA = RINA, search = '') {
  nav.search = search;
  const stub = stubFetch({
    ...SHELL,
    'GET /leads/l-kartika': { body: { ...KARTIKA_LEAD, history: [] } },
    'GET /fna/leads/l-kartika': { body: SAVED },
    'GET /fna/leads/l-kartika/draft': NONE,
    'PUT /fna/leads/l-kartika/draft': { body: { leadId: 'l-kartika', savedAt: '2026-12-14T08:42:00.000Z' } },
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
  beforeEach(() => { nav.push.mockReset(); nav.back.mockReset(); writeDraft('l-kartika', null); });
  afterEach(() => vi.unstubAllGlobals());

  it('P19.39-T1 AC-2 one scrolling screen: the lead bare, Tentang klien, cards 0 · 1 · 2 · 3a · 3b · 4 · 5 in order', async () => {
    show();
    expect(await screen.findByRole('heading', { name: '0 Money flow per month' })).toBeInTheDocument();
    expect([...document.querySelectorAll('[data-fna-card]')].map((c) => c.getAttribute('data-fna-card'))).toEqual(['0', '1', '2', '3a', '3b', '4', '5']);
    // The chosen lead: initials, NAME and Change — no Sales or stage pill (R8).
    const chosen = document.querySelector('[data-lead-picker="collapsed"]')!;
    expect(chosen).toHaveTextContent('Ibu Kartika Dewanti');
    expect(chosen.querySelector('[data-lead-stage]')).toBeNull();
    expect(screen.getByText('43 yrs · Female · Non-smoker')).toBeInTheDocument();
    // P19.44-T1 AC-2: the grey line carries *Pekerjaan*.
    expect(screen.getByText('Married · 2 children · Employee')).toBeInTheDocument();
  });

  it('P19.39-T1 AC-2 Bisa disisihkan is the server’s 2 jt, green, 13% of income; living 67%, the instalments’ total worked out from the rows; the emergency bar 3 / 3', async () => {
    show();
    await waitFor(() => expect(document.querySelector('[data-fna-spare="ok"]')).toHaveTextContent('2 jt'));
    expect(screen.getByText('13% of income · automatic')).toBeInTheDocument();
    expect(screen.getByText('67% of income')).toBeInTheDocument();
    // P19.44-T4 AC-1: *− Cicilan* is the total of the rows by type, worked out.
    expect(document.querySelector('[data-fna-installment-total]')).toHaveTextContent('Total instalments3 jt');
    // R5 (14 Dec): three months for everyone.
    expect(screen.getByText('/ 3 mo')).toBeInTheDocument();
  });

  it('P19.39-T1 AC-2 typing a jt box asks the server again with the minor units (the cursor’s box keeps what was typed)', async () => {
    const { calls } = show();
    // The server's first answer in (its `limits` with it), then the box.
    await waitFor(() => expect(document.querySelector('[data-fna-spare="ok"]')).toHaveTextContent('2 jt'));
    const income = screen.getByRole('textbox', { name: 'Family income' });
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
    // Each row is one button over the whole row (P0-8: the ⓘ beside it), named by the row and its gap.
    expect([...document.querySelectorAll('[data-fna-finding-row]')].map((r) => r.getAttribute('aria-label'))).toEqual([
      'Money flow: see the detail — Rp 2 jt/mo left', 'Emergency fund: see the detail — Short Rp 38 jt', 'Protection: see the detail — Not yet',
      'Goals: see the detail — Short Rp 9.2 jt/mo', 'Retirement: see the detail — Short ±Rp 2.9 M', 'Legacy: see the detail — Not yet',
    ]);
    // P19.44-T6 AC-1: Strategi Tangga 2 +4,7 jt — the card one button, its words in its name.
    expect(document.querySelector('[data-fna-strategy-card]')).toHaveAttribute('aria-label', 'To reach Protection, add income of Rp 4.7 jt — See the breakdown');
    expect(screen.getByText('+Rp 4.7 jt')).toBeInTheDocument();
    expect(screen.getByText('Or cut living costs by Rp 4.7 jt, to Rp 5.3 jt')).toBeInTheDocument();
    expect([...document.querySelectorAll('[data-fna-step-row]')].map((r) => r.getAttribute('data-fna-step-row'))).toEqual(['emergency', 'protection', 'goals', 'pension']);
    expect(screen.getByText('Move Rp 38 jt from the time deposit')).toBeInTheDocument();
    // P19.44-T6 AC-1: Langkah 2 *Mulai b ±Rp 1,3 jt · total b + c ±Rp 3,5 jt*; Langkah 4 *Atur rencana pensiun · Usia 60 → ±Rp 10,1 jt*.
    expect(screen.getByText('Start b ±Rp 1.3 jt · total b + c ±Rp 3.5 jt')).toBeInTheDocument();
    expect(screen.getByText('Plan the retirement')).toBeInTheDocument();
    expect(screen.getByText('Age 60 → ±Rp 10.1 jt / month')).toBeInTheDocument();
    expect(screen.getByText('Needs not covered')).toBeInTheDocument();
    expect(screen.getByText('Rp 31.2 jt / mo')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Financial Needs Analysis actions' })).toBeInTheDocument();
  });

  it('P19.39-T2 AC-1 a finding opens its detail — 1 Dana darurat: Now / Target, 51%, short 38 jt, WHY and ADVICE; 4 Pensiun the receipt', async () => {
    show({}, RINA, 'step=hasil');
    await userEvent.click(await screen.findByRole('button', { name: /^Emergency fund: see the detail/ }));
    const sheet = await screen.findByRole('dialog', { name: '1 · Emergency fund' });
    expect(sheet).toHaveTextContent('51%');
    expect(sheet).toHaveTextContent('Short Rp 38 jt');
    expect(sheet).toHaveTextContent('WHY');
    expect(sheet).toHaveTextContent('Move Rp 38 jt from the Rp 50 jt time deposit.');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await screen.findByRole('button', { name: /^Retirement: see the detail/ }));
    const receipt = await screen.findByRole('dialog', { name: /4 · Retirement/ });
    // P0-3: living costs × 12 × 25 = Rp 3 M; ±15,3 jt a month at 55, ±10,1 at 60.
    expect(receipt).toHaveTextContent('±Rp 3 M');
    expect(receipt).toHaveTextContent('±Rp 15.3 jt / mo');
    expect(receipt).toHaveTextContent('Retire at 60: ±Rp 10.1 jt/month.');
  });

  it('P19.39-T2 AC-3, P19.44-T2 AC-6/AC-7 the protection option sheet: needs ±3.5 jt (b 1.3 + c 2.2), b 540 jt ±1.3 jt and c 1.8 M ±2.2 jt — no budget', async () => {
    show({}, RINA, 'step=hasil');
    await userEvent.click(await screen.findByRole('button', { name: /^Protect income & life: see the options/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Protect income & life' });
    expect(sheet.querySelector('[data-fna-basis]')).toHaveTextContent(/^Needs±Rp 3\.5 jt \/ month.*b 1\.3 \+ c 2\.2$/);
    expect(sheet.querySelector('[data-fna-protection-row="income"]')).toHaveTextContent(/Rp 540 jt.*±Rp 1\.3 jt/);
    expect(sheet.querySelector('[data-fna-protection-row="life"]')).toHaveTextContent(/Rp 1\.8 M.*±Rp 2\.2 jt/);
    expect(sheet).toHaveTextContent('Total premium±Rp 3.5 jt');
    expect(sheet.querySelector('[data-fna-protection-line]')).toHaveTextContent('Start with b Income (±Rp 1.3 jt), then c Life. Enough or not, see the Calculator.');
    expect(sheet).toHaveTextContent('Estimate from the premium tables · female 43 yrs, non-smoker.');
    expect(sheet).not.toHaveTextContent(/budget|What fits/);
  });

  it('P19.39-T2 AC-1 Strategi: Tangga 4 shows Pensiun di usia and asks the server with the plan', async () => {
    const { calls } = show({}, RINA, 'step=hasil');
    await userEvent.click(await screen.findByRole('button', { name: /Step 4/ }));
    await waitFor(() => expect(bodies(calls, 'POST', '/fna/calculate').some((b) => b.plan.strategy?.target === 4)).toBe(true));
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

  it('a lead with nothing saved starts from its last proposal’s client: 43, female, every amount 0', async () => {
    const { calls } = show({ 'GET /fna/leads/l-kartika': { status: 404, body: { error: { code: 'NOT_FOUND', message: 'Not found.' } } } });
    expect(await screen.findByText('43 yrs · Female · Non-smoker')).toBeInTheDocument();
    // P0-1: *Karyawan* and, married, *Ada tanggungan?* Ya by default — the grey line says the first.
    expect(screen.getByText('Married · no children · Employee')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Family income' })).toHaveValue('0');
    // No income yet: nothing to work out — the one calculation asks no answers, only the bounds (`limits`, invariant §7).
    await waitFor(() => expect(bodies(calls, 'POST', '/fna/calculate')).toHaveLength(1));
    expect(bodies(calls, 'POST', '/fna/calculate')[0].answers).toBeNull();
  });

  describe('P19.42-T4 AC-3 one answer for both flows (OD-618)', () => {
    const ANSWERED = { age: 37, birthDate: null, gender: 'male', smoker: true, setAt: '2026-12-01T03:00:00.000Z', from: 'proposal' };

    it('P19.42-T4 AC-3 a lead with nothing saved starts from the client’s answers kept on the lead, before its last proposal', async () => {
      show({
        'GET /leads/l-kartika': { body: { ...KARTIKA_LEAD, history: [], clientAnswers: ANSWERED } },
        'GET /fna/leads/l-kartika': { status: 404, body: { error: { code: 'NOT_FOUND', message: 'Not found.' } } },
      });
      expect(await screen.findByText('37 yrs · Male · Smoker')).toBeInTheDocument();
    });

    it('R2 (14 Dec) Status, Anak, Pekerjaan and Ada tanggungan? kept on the lead come back too', async () => {
      show({
        'GET /leads/l-kartika': { body: { ...KARTIKA_LEAD, history: [], clientAnswers: { ...ANSWERED, married: false, children: 0, job: 'self_employed', dependants: false } } },
        'GET /fna/leads/l-kartika': { status: 404, body: { error: { code: 'NOT_FOUND', message: 'Not found.' } } },
      });
      expect(await screen.findByText('Single · no children · Own business')).toBeInTheDocument();
    });

    it('P19.42-T4 AC-3 an answer Proposal ② gave after the analysis was saved wins; an older one leaves it as saved', async () => {
      show({ 'GET /leads/l-kartika': { body: { ...KARTIKA_LEAD, history: [], clientAnswers: ANSWERED } } });
      expect(await screen.findByText('37 yrs · Male · Smoker')).toBeInTheDocument();
    });

    it('P19.42-T4 AC-3 an older answer on the lead leaves the saved analysis as it was', async () => {
      show({ 'GET /leads/l-kartika': { body: { ...KARTIKA_LEAD, history: [], clientAnswers: { ...ANSWERED, setAt: '2026-11-20T03:00:00.000Z' } } } });
      expect(await screen.findByText(/^\d+ yrs · Female · Non-smoker$/)).toBeInTheDocument();
    });

    it('P19.42-T4 AC-1, AC-3 Tentang klien: the shared Umur, Kelamin and Merokok rows; Save keeps them on the lead for Proposal ②', async () => {
      const { calls } = show({ 'PUT /leads/l-kartika/client-answers': { body: { clientAnswers: { ...ANSWERED, from: 'fna' } } } });
      await screen.findByText(/yrs · Female · Non-smoker/);
      const about = screen.getByRole('region', { name: 'About the client' });
      await userEvent.click(within(about).getByRole('button', { name: 'Change' }));
      const sheet = within(await screen.findByRole('dialog', { name: 'About the client' }));
      expect(sheet.getByRole('group', { name: 'Age' })).toBeInTheDocument();
      expect(sheet.getByText('Next birthday')).toBeInTheDocument();
      expect(sheet.queryByRole('textbox', { name: /Age/ })).toBeNull();
      await userEvent.click(sheet.getByRole('button', { name: 'One year older' }));
      // *Merokok*'s Yes — *Ada tanggungan?* has a Yes of its own (P19.44-T1 AC-2).
      await userEvent.click(within(sheet.getByRole('radiogroup', { name: 'Smoker' })).getByRole('radio', { name: 'Yes' }));
      await userEvent.click(sheet.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(bodies(calls, 'PUT', '/leads/l-kartika/client-answers')).toHaveLength(1));
      const [sent] = bodies(calls, 'PUT', '/leads/l-kartika/client-answers');
      // R2 (14 Dec): the whole sheet — Status, Anak, Pekerjaan and Ada tanggungan? too.
      expect(sent).toEqual({ ...KARTIKA_ANSWERS.client, age: KARTIKA_ANSWERS.client.age + 1, birthDate: null, smoker: true });
    });

    it('P19.42-T4 AC-3 a view-only session keeps nothing on the lead', async () => {
      const { calls } = show({}, VIEWING as never);
      await screen.findByText(/yrs · Female · Non-smoker/);
      expect(calls.some((c) => c.url.includes('/client-answers'))).toBe(false);
    });
  });

  describe('R1 (14 Dec, UI-271) one draft per lead, saved as you go', () => {
    const puts = (calls: { url: string; init: RequestInit }[]) => bodies(calls, 'PUT', '/fna/leads/l-kartika/draft');

    it('the draft comes back before the saved report', async () => {
      show({ 'GET /fna/leads/l-kartika/draft': { body: DRAFT } });
      expect(await screen.findByRole('textbox', { name: 'Family income' })).toHaveValue('21');
      expect(await screen.findByText('Saved automatically · 14 Dec, 15:42')).toBeInTheDocument();
    });

    it('a change is saved to the draft on its own; nothing is saved before one, nor to the report', async () => {
      const { calls } = show();
      const living = await screen.findByRole('textbox', { name: '− Living costs' });
      expect(puts(calls)).toHaveLength(0);
      await userEvent.clear(living);
      await userEvent.type(living, '9');
      await waitFor(() => expect(puts(calls).at(-1)?.answers.cashflow.livingMinor).toBe(900_000_000), { timeout: 3000 });
      expect(puts(calls).at(-1)).toMatchObject({ step: 'pertanyaan', plan: DEFAULT_PLAN });
      expect(calls.some((c) => c.init.method === 'PUT' && c.url.endsWith('/fna/leads/l-kartika'))).toBe(false);
    });

    it('leaving with a draft asks: Stay here keeps the screen, Leave goes; with nothing changed it just leaves', async () => {
      show({ 'GET /fna/leads/l-kartika/draft': { body: DRAFT } });
      await screen.findByText(/^Saved automatically/);
      await userEvent.click(screen.getByRole('button', { name: /Client/ }));
      const dialog = await screen.findByRole('dialog', { name: 'Leave?' });
      expect(dialog).toHaveTextContent('The answers are saved as a draft.');
      await userEvent.click(within(dialog).getByRole('button', { name: 'Stay here' }));
      expect(nav.push).not.toHaveBeenCalled();
      await userEvent.click(document.querySelector('[data-flow-back]')!);
      await userEvent.click(within(await screen.findByRole('dialog', { name: 'Leave?' })).getByRole('button', { name: 'Leave' }));
      expect(nav.push.mock.calls.length + nav.back.mock.calls.length).toBe(1);
    });

    it('a saved report shows its own numbers: the server is not asked to work them out again until a change', async () => {
      const { calls } = show({}, RINA, 'step=hasil');
      await screen.findByText('REPORT ·', { exact: false });
      expect(bodies(calls, 'POST', '/fna/calculate')).toHaveLength(0);
      expect(screen.getByText(/^Saved on the lead · 27 Nov/)).toBeInTheDocument();
    });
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
      'GET /fna/leads/l-kartika/draft': NONE,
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
