import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AgentLayout from '@/app/(agent)/layout';
import { renderInLayout, routeParams, stubFetch, type StubReply } from '@test/harness';
import {
  BUDI, CINTA_PACKAGE, cintaItem, client, itemOf, proposal, RINA_FLOW, SELF_36, SHELL, TECT,
} from '@test/proposal-fixtures';
import ProposalStepsPage from './page';

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), search: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace, back: nav.back }),
  usePathname: () => '/proposal/p-1',
  useSearchParams: () => new URLSearchParams(nav.search),
  useParams: () => ({ proposalId: 'p-1' }),
}));

type Routes = Record<string, StubReply | StubReply[]>;
const rp = (rupiah: number) => rupiah * 100;
const BUDI_CLIENT = client({ name: 'Budi Contoh', age: 36, gender: 'male' });
const AT_THREE = proposal({ leadId: 'l-budi', client: BUDI_CLIENT, insured: SELF_36, items: [cintaItem()], totals: [{ currency: 'IDR', payFrequency: 'monthly', amountMinor: rp(558_000), items: 1 }] });

function show(step: string, routes: Routes = {}) {
  nav.search = `step=${step}`;
  const stub = stubFetch({
    ...SHELL,
    'GET /leads/l-budi': { body: BUDI },
    'GET /leads?': { body: { rows: [BUDI], total: 1, page: 1, pageSize: 50 } },
    'GET /proposals/catalog': { body: { products: [CINTA_PACKAGE, TECT] } },
    'GET /proposals/p-1': { body: AT_THREE },
    'GET /proposals/p-1/pdf': { body: new Blob(['%PDF-1.3'], { type: 'application/pdf' }) },
    ...routes,
  });
  renderInLayout(AgentLayout, <ProposalStepsPage params={routeParams({ proposalId: 'p-1' })} />, { me: RINA_FLOW });
  return stub;
}

const bodies = (calls: { url: string; init: RequestInit }[], method: string, fragment: string) =>
  calls.filter((c) => c.init.method === method && c.url.includes(fragment)).map((c) => (typeof c.init.body === 'string' ? JSON.parse(c.init.body) : c.init.body));

/**
 * **A stored proposal: ② *Data*, ③ *Produk* and the PDF** (P19.38-T2, T3; ADR-0297; UI-247, UI-248, UI-250, UI-254,
 * UI-255 (26 Nov); Cases 1, 2b, 3, 5, 6, 8, 10): the insured prefilled from the lead's last proposal and never written to
 * the lead; the one product card priced by the server, greying what the table lacks; *Hapus* with *Urungkan*; a product
 * with no table typed; *Rincian* and *Premi tidak sesuai?*; *Unduh* and *Kirim*.
 */
describe('/proposal/[proposalId], ② ③ and the PDF (P19.38)', () => {
  beforeEach(() => { nav.push.mockReset(); nav.replace.mockReset(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  describe('② Data (T2 AC-2)', () => {
    it('P19.38-T2 AC-2 Case 1: starts from the lead’s last proposal (prefill), and saves the insured — never the lead', async () => {
      const { calls } = show('data', {
        'GET /proposals/p-1': { body: proposal({ leadId: 'l-budi', client: client({ name: 'Budi Contoh', age: null, gender: null }), prefill: SELF_36 }) },
        'PATCH /proposals/p-1': { body: { ...AT_THREE, removedItemIds: [] } },
      });
      expect(await screen.findByRole('textbox', { name: 'Age at next birthday' })).toHaveValue('36');
      expect(screen.getByRole('radio', { name: 'Male' })).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByRole('radio', { name: 'No' })).toHaveAttribute('aria-checked', 'true');
      await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
      await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/proposal/p-1?step=produk'));
      expect(bodies(calls, 'PATCH', '/proposals/p-1')[0]).toMatchObject({
        expectedVersion: 4, insured: { relation: 'client', age: 36, gender: 'male', smoker: false },
      });
      expect(calls.some((c) => c.init.method === 'PATCH' && c.url.includes('/leads/'))).toBe(false);
    });

    it('P19.38-T2 AC-2 Case 2b: Tertanggung Anak asks the child’s name; the age, gender and Merokok are the child’s', async () => {
      const { calls } = show('data', {
        'GET /proposals/p-1': { body: proposal({ leadId: 'l-budi', client: client({ name: 'Budi Contoh', age: null, gender: null }) }) },
        'PATCH /proposals/p-1': { body: { ...AT_THREE, removedItemIds: [] } },
      });
      await userEvent.click(await screen.findByRole('button', { name: /Insured/ }));
      await userEvent.click(await screen.findByRole('option', { name: 'Child' }));
      const go = screen.getByRole('button', { name: 'Continue' });
      expect(go).toBeDisabled();
      expect(go).toHaveAccessibleDescription('Fill in the insured’s name to continue.');
      await userEvent.type(screen.getByRole('textbox', { name: 'Child’s name' }), 'ALYA');
      await userEvent.type(screen.getByRole('textbox', { name: 'Age at next birthday' }), '8');
      await userEvent.click(screen.getByRole('radio', { name: 'Female' }));
      await userEvent.click(go);
      await waitFor(() => expect(bodies(calls, 'PATCH', '/proposals/p-1')).toHaveLength(1));
      expect(bodies(calls, 'PATCH', '/proposals/p-1')[0].insured).toEqual({ relation: 'child', name: 'ALYA', age: 8, gender: 'female', smoker: false });
    });

    it('P19.38-T2 AC-2 Case 3: a birth date instead of the age — 14 May 1991 is 36 on 26 November 2026', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-11-26T03:00:00Z'));
      const { calls } = show('data', {
        'GET /proposals/p-1': { body: proposal({ leadId: 'l-budi', client: client({ name: 'Budi Contoh', age: null, gender: 'male' }) }) },
        'PATCH /proposals/p-1': { body: { ...AT_THREE, removedItemIds: [] } },
      });
      await userEvent.click(await screen.findByRole('button', { name: 'Fill in the birth date' }));
      const date = screen.getByLabelText('Birth date');
      await userEvent.type(date, '1991-05-14');
      expect(await screen.findByText('Age at next birthday: 36')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('radio', { name: 'Male' }));
      await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
      await waitFor(() => expect(bodies(calls, 'PATCH', '/proposals/p-1')).toHaveLength(1));
      expect(bodies(calls, 'PATCH', '/proposals/p-1')[0].insured).toMatchObject({ birthDate: '1991-05-14' });
    });
  });

  describe('③ Produk: the one product card (T2 AC-3, AC-4)', () => {
    it('P19.38-T2 AC-3 the card: Cara bayar four, 3 and 6 bulan greyed; Masa bayar; the UP buttons; the premium the server answered', async () => {
      show('produk');
      const card = (await screen.findByRole('heading', { name: 'PRUCinta' })).closest('article')!;
      const freq = within(card).getByRole('radiogroup', { name: 'Payment frequency' });
      expect(within(freq).getAllByRole('radio').map((r) => [r.textContent, r.getAttribute('aria-disabled')])).toEqual([
        ['Monthly', null], ['3 months', 'true'], ['6 months', 'true'], ['Yearly', null],
      ]);
      expect(within(freq).getByRole('radio', { name: 'Monthly' })).toHaveAttribute('aria-checked', 'true');
      const term = within(card).getByRole('radiogroup', { name: 'Payment term' });
      expect(within(term).getByRole('radio', { name: '10 y' })).toHaveAttribute('aria-checked', 'true');
      expect(within(term).getByRole('radio', { name: '5 y' })).toHaveAttribute('aria-disabled', 'true');
      const ups = within(card).getByRole('radiogroup', { name: 'Sum assured' });
      expect(within(ups).getAllByRole('radio').map((r) => r.textContent)).toEqual(['250M', '500M', '1B', '2.5B']);
      expect(card).toHaveTextContent('Premium per month');
      expect(card).toHaveTextContent('IDR 558,000');
      expect(card).toHaveTextContent('Premium table 26 Nov 2026');
      // The client line, with Edit back to ②; the total and View proposal.
      expect(screen.getByText('Budi Contoh').closest('[data-client-line]')).toHaveTextContent('Myself · 36 y · Male · Non-smoker');
      expect(screen.getByRole('link', { name: 'Edit the data' })).toHaveAttribute('href', '/proposal/p-1?step=data');
      expect(screen.getByRole('button', { name: 'View proposal' })).toBeEnabled();
    });

    it('P19.38-T2 AC-3 Case 5: Yearly is a choice the server prices — the card sends it and nothing else', async () => {
      const { calls } = show('produk', { 'PATCH /proposals/p-1/items/i-cinta': { body: AT_THREE } });
      const card = (await screen.findByRole('heading', { name: 'PRUCinta' })).closest('article')!;
      await userEvent.click(within(card).getByRole('radio', { name: 'Yearly' }));
      await waitFor(() => expect(bodies(calls, 'PATCH', '/items/i-cinta')).toEqual([{ expectedVersion: 4, quote: { frequency: 'annual' } }]));
      // A greyed choice is not sent.
      await userEvent.click(within(card).getByRole('radio', { name: '3 months' }));
      expect(bodies(calls, 'PATCH', '/items/i-cinta')).toHaveLength(1);
    });

    it('P19.38-T2 AC-3 Hapus removes at once, and Undo brings it back with the same choices', async () => {
      const { calls } = show('produk', {
        'DELETE /proposals/p-1/items/i-cinta': { body: { ...AT_THREE, items: [], version: 5 } },
        'POST /proposals/p-1/items': { status: 201, body: { ...AT_THREE, version: 6 } },
      });
      await userEvent.click(await screen.findByRole('button', { name: 'Remove PRUCinta' }));
      await waitFor(() => expect(calls.some((c) => c.init.method === 'DELETE')).toBe(true));
      await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
      await waitFor(() => expect(bodies(calls, 'POST', '/proposals/p-1/items')).toEqual([{
        expectedVersion: 5, productId: 'prod-cinta', quote: { variant: null, plan: null, option: null, upMinor: rp(500_000_000), payTerm: null, frequency: 'monthly' },
      }]));
    });

    it('P19.38-T2 AC-4 Case 6: a product with no premium table says so, and its premium is typed', async () => {
      show('produk', { 'GET /proposals/p-1': { body: { ...AT_THREE, items: [itemOf(TECT, { itemId: 'i-tect' })] } } });
      const card = (await screen.findByRole('heading', { name: 'PRUTect Care' })).closest('article')!;
      expect(card).toHaveTextContent('No premium table yet');
      expect(within(card).getByRole('textbox', { name: 'Premium (type it from the official illustration)' })).toBeInTheDocument();
    });

    it('P19.38-T2 AC-3 ⇄ Change shows the product cards, the current one outlined; a product with no table says so', async () => {
      show('produk');
      await userEvent.click(await screen.findByRole('button', { name: 'Change PRUCinta for another product' }));
      const grid = await screen.findByRole('heading', { name: 'Choose a product' });
      const section = grid.closest('section')!;
      expect(within(section).getByRole('button', { name: /PRUCinta/ })).toHaveAttribute('aria-current', 'true');
      expect(within(section).getByRole('button', { name: /PRUTect Care/ })).toHaveTextContent('No premium table yet');
      expect(within(section).getByRole('button', { name: /PRUCinta/ })).toHaveTextContent('Santunan meninggal dunia 100% UP');
    });

    it('P19.38-T2 AC-3 Rincian: benefits, terms, materials, and Premium not right? last → the report (T3 AC-4)', async () => {
      const { calls } = show('produk', { 'POST /premium-reports': { status: 201, body: { id: 'r-1' } } });
      await userEvent.click(await screen.findByRole('button', { name: 'Details of PRUCinta' }));
      const sheet = within(await screen.findByRole('dialog', { name: 'PRUCinta' }));
      expect(sheet.getByText('Santunan meninggal dunia 100% UP')).toBeInTheDocument();
      expect(sheet.getByText('21 – 60 y')).toBeInTheDocument();
      expect(sheet.getByText('same premium')).toBeInTheDocument();
      expect(sheet.getByRole('button', { name: /Benefit illustration/ })).toBeInTheDocument();
      const buttons = sheet.getAllByRole('button');
      expect(buttons[buttons.length - 1]).toHaveTextContent('Premium not right?');
      await userEvent.click(sheet.getByRole('button', { name: 'Premium not right?' }));
      const report = within(await screen.findByRole('dialog', { name: 'Premium not right?' }));
      expect(report.getByText('IDR 558,000 / month')).toBeInTheDocument();
      await userEvent.click(report.getByRole('button', { name: 'Send' }));
      expect(report.getByRole('alert')).toHaveTextContent('Type the premium in the official illustration.');
      await userEvent.type(report.getByRole('textbox', { name: 'In the official illustration' }), '541000');
      await userEvent.click(report.getByRole('button', { name: 'Send' }));
      await waitFor(() => expect(calls.some((c) => c.url.includes('/premium-reports'))).toBe(true));
      const form = calls.find((c) => c.url.includes('/premium-reports'))!.init.body as FormData;
      expect(JSON.parse(String(form.get('report')))).toEqual({
        productId: 'prod-cinta', rateTableId: 't-cinta',
        inputs: { variant: null, plan: null, option: null, age: 36, gender: 'male', smoker: false, upMinor: rp(500_000_000), payTerm: '10', frequency: 'monthly' },
        appPremiumMinor: rp(558_000), officialPremiumMinor: rp(541_000),
      });
      expect(await screen.findByText('Sent to the product team')).toBeInTheDocument();
    });
  });

  describe('the PDF: Download and Send (T3 AC-2)', () => {
    it('P19.38-T3 AC-2 Send without file sharing: WhatsApp to the lead with the message and the short link; then Terkirim', async () => {
      const tab = { opener: {}, location: { href: '' }, close: vi.fn() };
      vi.stubGlobal('open', vi.fn(() => tab));
      const sent = { ...AT_THREE, status: 'done', sentAt: '2026-11-26T03:00:00.000Z', version: 5, link: { url: 'https://agencyboost.id/p/TOKEN', expiresAt: '2026-12-26T03:00:00.000Z' } };
      const { calls } = show('pdf', { 'POST /proposals/p-1/send': { body: sent } });
      const send = await screen.findByRole('button', { name: 'Send' });
      await waitFor(() => expect(send).toBeEnabled());
      await userEvent.click(send);
      await waitFor(() => expect(bodies(calls, 'POST', '/send')).toEqual([{ expectedVersion: 4, link: true }]));
      await waitFor(() => expect(tab.location.href).toMatch(/^https:\/\/wa\.me\/6281234567890\?text=/));
      const text = decodeURIComponent(tab.location.href.split('?text=')[1]);
      expect(text).toBe('Halo Pak Budi, ini proposal PRUCinta yang kita bahas. Ada pertanyaan, kabari saya ya. – Rina\nhttps://agencyboost.id/p/TOKEN');
      expect(await screen.findByText('Sent to BUDI CONTOH')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Send again' })).toBeInTheDocument();
    });

    it('P19.38-T3 AC-2 no number on the lead: Isi nomor WhatsApp first, nothing sent yet', async () => {
      vi.stubGlobal('open', vi.fn(() => ({ opener: {}, location: { href: '' }, close: vi.fn() })));
      const { calls } = show('pdf', { 'GET /leads/l-budi': { body: { ...BUDI, contact: { phone: null, email: null } } } });
      const send = await screen.findByRole('button', { name: 'Send' });
      await waitFor(() => expect(send).toBeEnabled());
      await userEvent.click(send);
      expect(await screen.findByRole('dialog', { name: /WhatsApp/ })).toBeInTheDocument();
      expect(calls.some((c) => c.url.includes('/send'))).toBe(false);
    });

    it('P19.38-T3 AC-2 Download finishes the draft and saves the file; it stays a draft until sent', async () => {
      const { calls } = show('pdf', { 'POST /proposals/p-1/done': { body: { ...AT_THREE, status: 'done', version: 5 } } });
      const download = await screen.findByRole('button', { name: 'Download' });
      await waitFor(() => expect(download).toBeEnabled());
      await userEvent.click(download);
      await waitFor(() => expect(bodies(calls, 'POST', '/done')).toEqual([{ expectedVersion: 4 }]));
      expect(await screen.findByText('PDF downloaded')).toBeInTheDocument();
    });

    it('says Proposal once: the page’s title, the section named for a screen reader only (walk 19.41, finding 4)', async () => {
      show('pdf');
      await screen.findByRole('button', { name: 'Download' });
      const section = document.querySelector('[data-proposal-pdf]') as HTMLElement;
      const name = document.getElementById(section.getAttribute('aria-labelledby')!)!;
      expect(name).toHaveClass('sr-only');
      expect(screen.getByRole('region', { name: name.textContent! })).toBe(section);
    });
  });

  it('P19.38 another member’s proposal is the API’s 404, said as the step’s error', async () => {
    show('produk', { 'GET /proposals/p-1': { status: 404, body: { error: { code: 'PROPOSAL_NOT_FOUND', message: 'No proposal of yours has that id.', requestId: 'r' } } } });
    expect(await screen.findByText('No proposal of yours has that id.')).toBeInTheDocument();
  });
});
