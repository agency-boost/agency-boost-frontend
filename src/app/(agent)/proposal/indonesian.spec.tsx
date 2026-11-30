import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import AgentLayout from '@/app/(agent)/layout';
import { renderInIndonesian, renderInLayout, routeParams, stubFetch } from '@test/harness';
import { englishOnly, englishShown } from '@test/english-left';
import {
  BUDI, CINTA_PACKAGE, CINTA_QUOTE, cintaItem, client, proposal, RINA_FLOW, row, SELF_36, SHELL, TECT,
} from '@test/proposal-fixtures';
import { proposalFlowMessages } from '@/i18n/messages/proposal-flow';
import ProposalPage from './page';
import NewProposalPage from './new/page';
import ProposalStepsPage from './[proposalId]/page';
import SimulasiPage from '../simulasi/page';
import FnaPage from '../fna/page';

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), search: '', pathname: '/proposal' }));
vi.mock('@/lib/pdf-pages', () => ({
  openPdf: async () => ({
    pages: 1,
    draw: async (_n: number, _c: HTMLCanvasElement, cssWidth: number) => ({ cssWidth, cssHeight: cssWidth * 1.414, text: 'Proposal' }),
    close: () => {},
  }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace, back: nav.back }),
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useParams: () => ({}),
}));

const ENGLISH = englishOnly(proposalFlowMessages);
const noEnglishLeft = () => expect(englishShown(document.body, ENGLISH)).toEqual([]);
/** axe, as `screens.a11y.spec.tsx` runs it: jsdom samples no pixels, so contrast is the tokens' spec's. */
const clean = async () => {
  const results = await axe(document.body, { rules: { 'color-contrast': { enabled: false } } });
  expect(results.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.html.slice(0, 160)).join(' | ')}`)).toEqual([]);
};
const rp = (rupiah: number) => rupiah * 100;
const AT_THREE = proposal({
  leadId: 'l-budi', client: client({ name: 'Budi Contoh', age: 36, gender: 'male' }), insured: SELF_36,
  items: [cintaItem()], totals: [{ currency: 'IDR', payFrequency: 'monthly', amountMinor: rp(558_000), items: 1 }],
});

const stubs = () => stubFetch({
  ...SHELL,
  'GET /proposals?box=draft&pageSize=1': { body: { rows: [], total: 1, page: 1, pageSize: 1 } },
  'GET /proposals?box=sent&pageSize=1': { body: { rows: [], total: 1, page: 1, pageSize: 1 } },
  'GET /proposals?box=draft&page': { body: { rows: [row({ id: 'p-1', status: 'draft', client: { name: 'Budi Contoh' }, sentAt: null, resumeStep: 'product' })], total: 1, page: 1, pageSize: 20 } },
  'GET /leads?': { body: { rows: [BUDI], total: 1, page: 1, pageSize: 50 } },
  'GET /leads/l-budi': { body: BUDI },
  'GET /proposals/p-1': { body: AT_THREE },
  'GET /proposals/catalog': { body: { products: [CINTA_PACKAGE, TECT] } },
  'GET /proposals/p-1/pdf': { body: new Blob(['%PDF-1.3'], { type: 'application/pdf' }) },
  'POST /premiums/calculate': { body: CINTA_QUOTE },
});

/**
 * **P19.38 the proposal and Simulasi premi in Indonesian** (P18.10-T7 AC-1; the 26 Nov package's words verbatim):
 * *Proposal saya · Draf · Terkirim · Proposal baru*, *Leads saya · Sales · Cari lead · Tambah lead baru*, *Tertanggung ·
 * Umur ulang tahun berikutnya · Isi tanggal lahir · Merokok*, *Cara bayar · Bulanan · 3 bulan · 6 bulan · Tahunan · Masa
 * bayar · Uang pertanggungan · Premi per bulan*, *Rincian · Manfaat · Ketentuan · Premi tidak sesuai?*, *Unduh · Kirim*,
 * *Simulasi premi · Jadikan proposal* — no English of ours left, and each clean under axe.
 */
describe('P19.38 the proposal and Simulasi premi in Indonesian, under axe', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('Proposal saya (id)', async () => {
    nav.pathname = '/proposal';
    stubs();
    renderInIndonesian(<AgentLayout><ProposalPage /></AgentLayout>, { me: RINA_FLOW });
    expect(await screen.findByRole('tab', { name: 'Draf 1' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Terkirim 1' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Proposal baru/ })).toBeInTheDocument();
    await screen.findByText('Budi Contoh');
    noEnglishLeft();
    await clean();
  });

  it('① Klien (id): Leads saya · Sales, Cari lead, Tambah lead baru, Lanjut', async () => {
    nav.pathname = '/proposal/new';
    nav.search = '';
    stubs();
    renderInIndonesian(<AgentLayout><NewProposalPage /></AgentLayout>, { me: RINA_FLOW });
    expect(await screen.findByRole('heading', { name: 'Leads saya · Sales' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Cari lead' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tambah lead baru' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lanjut' })).toBeInTheDocument();
    await screen.findByText('Budi Contoh');
    noEnglishLeft();
    await clean();
  });

  it('② Data (id): Tertanggung, Umur ulang tahun berikutnya, Isi tanggal lahir, Jenis kelamin, Merokok', async () => {
    nav.pathname = '/proposal/p-1';
    nav.search = 'step=data';
    stubs();
    renderInIndonesian(<AgentLayout><ProposalStepsPage params={routeParams({ proposalId: 'p-1' })} /></AgentLayout>, { me: RINA_FLOW });
    expect((await screen.findAllByText('Tertanggung')).length).toBeGreaterThan(0);
    expect(screen.getByRole('textbox', { name: 'Umur ulang tahun berikutnya' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Isi tanggal lahir' })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Merokok' })).toBeInTheDocument();
    noEnglishLeft();
    await clean();
  });

  it('③ Produk (id): the product card, Rincian and Premi tidak sesuai?', async () => {
    nav.pathname = '/proposal/p-1';
    nav.search = 'step=produk';
    stubs();
    renderInIndonesian(<AgentLayout><ProposalStepsPage params={routeParams({ proposalId: 'p-1' })} /></AgentLayout>, { me: RINA_FLOW });
    const card = (await screen.findByRole('heading', { name: 'PRUCinta' })).closest('article')!;
    expect(within(within(card).getByRole('radiogroup', { name: 'Cara bayar' })).getAllByRole('radio').map((r) => r.textContent))
      .toEqual(['Bulanan', '3 bulan', '6 bulan', 'Tahunan']);
    expect(within(card).getByRole('radiogroup', { name: 'Masa bayar' })).toBeInTheDocument();
    expect(within(card).getByRole('radiogroup', { name: 'Uang pertanggungan' })).toBeInTheDocument();
    expect(card).toHaveTextContent('Premi per bulan');
    expect(card).toHaveTextContent('Rp 558.000');
    expect(screen.getByRole('button', { name: 'Lihat proposal' })).toBeInTheDocument();
    noEnglishLeft();
    await clean();
    await userEvent.click(screen.getByRole('button', { name: 'Rincian PRUCinta' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'PRUCinta' }));
    expect(sheet.getByText('Manfaat')).toBeInTheDocument();
    expect(sheet.getByText('Ketentuan')).toBeInTheDocument();
    expect(sheet.getByRole('button', { name: 'Premi tidak sesuai?' })).toBeInTheDocument();
    await clean();
  });

  it('the PDF (id): Unduh and Kirim', async () => {
    nav.pathname = '/proposal/p-1';
    nav.search = 'step=pdf';
    stubs();
    renderInIndonesian(<AgentLayout><ProposalStepsPage params={routeParams({ proposalId: 'p-1' })} /></AgentLayout>, { me: RINA_FLOW });
    expect(await screen.findByRole('button', { name: 'Unduh' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kirim' })).toBeInTheDocument();
    noEnglishLeft();
    await clean();
  });

  it('Simulasi premi (id): data, then the product card with its navy result and Jadikan proposal', async () => {
    nav.pathname = '/simulasi';
    stubs();
    renderInIndonesian(<AgentLayout><SimulasiPage /></AgentLayout>, { me: RINA_FLOW });
    await userEvent.type(await screen.findByRole('textbox', { name: 'Umur ulang tahun berikutnya' }), '36');
    await userEvent.click(screen.getByRole('radio', { name: 'Laki-laki' }));
    expect(screen.queryByText('Tertanggung')).not.toBeInTheDocument();
    noEnglishLeft();
    await clean();
    await userEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    expect(await screen.findByRole('button', { name: 'Jadikan proposal' })).toBeInTheDocument();
    expect(await screen.findByText('Rp 558.000')).toBeInTheDocument();
    noEnglishLeft();
    await clean();
  });

  // *Since P19.39 (ADR-0298):* the sign is gone — `/fna` is the analysis' *Mau mulai dari mana?*, under `fna:read`.
  it('Financial Needs Analysis (id): in full, where to start', async () => {
    nav.pathname = '/fna';
    stubs();
    renderInIndonesian(<AgentLayout><FnaPage /></AgentLayout>, { me: { ...RINA_FLOW, permissions: [...RINA_FLOW.permissions, 'fna:read'] } });
    expect(await screen.findByRole('link', { name: /Analisa untuk klien/ })).toHaveAttribute('href', '/fna/analisa');
    expect(screen.getByRole('link', { name: /Kalkulator alokasi/ })).toHaveAttribute('href', '/fna/kalkulator');
    noEnglishLeft();
    await clean();
  });

  it('the pages in English pass axe too (Proposal saya, ③)', async () => {
    nav.pathname = '/proposal';
    stubs();
    const { unmount } = renderInLayout(AgentLayout, <ProposalPage />, { me: RINA_FLOW });
    await screen.findByText('Budi Contoh');
    await clean();
    unmount();
    nav.search = 'step=produk';
    renderInLayout(AgentLayout, <ProposalStepsPage params={routeParams({ proposalId: 'p-1' })} />, { me: RINA_FLOW });
    await screen.findByRole('heading', { name: 'PRUCinta' });
    await clean();
  });
});
