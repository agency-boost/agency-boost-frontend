import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import AgentLayout from '@/app/(agent)/layout';
import FnaLeadPage from '@/app/(agent)/fna/analisa/[leadId]/page';
import { makeMe, renderInIndonesian, routeParams, stubFetch, type StubReply } from '@test/harness';
import {
  BUDI_ANSWERS, BUDI_CALC, DEWI_ANSWERS, DEWI_CALC, DEWI_MOVED_CALC, FNA_PERMISSIONS, KARTIKA_ANSWERS, KARTIKA_CALC, KARTIKA_LEAD, VICTOR_ANSWERS, VICTOR_CALC, VICTOR_GOALS_FIRST_CALC,
  RINA_ANSWERS, RINA_CALC, SLAMET_ANSWERS, SLAMET_CALC, STEFAN_ANSWERS, STEFAN_CALC,
} from '@test/fna-fixtures';
import { BUDI, lead, SHELL } from '@test/proposal-fixtures';
import { DEFAULT_PLAN, writeDraft, type FnaAnswers, type FnaCalculation, type FnaPlan } from '@/lib/fna';
import type { Lead } from '@/lib/leads';
import { FnaClientStep, FnaLeadFlow } from './fna-screens';

const nav = vi.hoisted(() => ({ push: vi.fn(), search: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/fna/analisa',
  useSearchParams: () => new URLSearchParams(nav.search),
  useParams: () => ({}),
}));

const AGENT = makeMe({
  membership: { membershipId: 'mem-rina', kpmId: 'kpm-1', orgLevelCode: 'AGENT', hierarchyRole: 'agent', status: 'active', isKpmOwner: false, isKpmAdmin: false, directCount: 0 },
  permissions: FNA_PERMISSIONS,
});

/**
 * One acceptance case: the lead, what was answered, the plan saved with it, and what `POST /fna/calculate` answers for it
 * (the backend's formulas).
 */
interface Case { who: Lead; answers: FnaAnswers; calc: FnaCalculation; plan?: FnaPlan }
const KARTIKA: Case = { who: KARTIKA_LEAD, answers: KARTIKA_ANSWERS, calc: KARTIKA_CALC };
const BUDI_CASE: Case = { who: BUDI, answers: BUDI_ANSWERS, calc: BUDI_CALC };
const DEWI: Case = { who: lead({ id: 'l-dewi', name: 'Ibu Dewi Anggraini' }), answers: DEWI_ANSWERS, calc: DEWI_CALC };
const SLAMET: Case = { who: lead({ id: 'l-slamet', name: 'Pak Slamet Riyadi' }), answers: SLAMET_ANSWERS, calc: SLAMET_CALC };
const RINA: Case = { who: lead({ id: 'l-rina', name: 'Rina Puspita' }), answers: RINA_ANSWERS, calc: RINA_CALC };
/** STEFAN KURNIAWAN as the owner's case saves him: the extra moved to the DP goal, Strategi at Tangga 4. */
const STEFAN: Case = {
  who: lead({ id: 'l-stefan', name: 'Stefan Kurniawan' }), answers: STEFAN_ANSWERS, calc: STEFAN_CALC,
  plan: { ...DEFAULT_PLAN, emergencyMove: 'goals' },
};

/**
 * **PAK SLAMET where no table prices a Kesehatan** — the server's shape for a needed layer it cannot price (the 2 Dec tables
 * price every fixture's missing layer, so none has it): `premiumJt: null`, counted 0 in the need as `fna.formulas.ts`
 * counts it, and its ⓘ the server's own *no table* words — SLAMET's b, which no table prices at 64.
 */
const NO_PRODUCT: Case = (() => {
  const calc = structuredClone(SLAMET_CALC);
  const pr = calc.analysis!.protection;
  pr.layers = pr.layers.map((l) => (l.key === 'health' ? { ...l, premiumJt: null, rate: null } : l));
  pr.missing = pr.missing.map((m) => ({ ...m, premiumJt: null }));
  pr.needJt = pr.missing.reduce((sum, m) => sum + (m.premiumJt ?? 0), 0);
  calc.why = { ...calc.why, 'premium.health': SLAMET_CALC.why['premium.income'] };
  return { ...SLAMET, calc };
})();

const VICTOR: Case = { who: lead({ id: 'l-victor', name: 'Victor' }), answers: VICTOR_ANSWERS, calc: VICTOR_CALC };

const SAVED_AT = '2026-12-02T03:00:00.000Z';
const CASES = [KARTIKA, BUDI_CASE, DEWI, SLAMET, RINA, STEFAN, VICTOR];

/**
 * ② or ③ for a case, in Indonesian: the lead, its saved analysis, and the server's answer to every recalculation. `inPage`
 * draws it as a reader meets it — the page in the agent's shell, its landmarks with it — for axe.
 */
function show(c: Case, step: 'pertanyaan' | 'hasil', routes: Record<string, StubReply> = {}, inPage = false) {
  const stub = stubFetch({
    ...SHELL,
    [`GET /leads/${c.who.id}`]: { body: { ...c.who, history: [] } },
    [`GET /fna/leads/${c.who.id}`]: { body: { ...c.calc, leadId: c.who.id, version: 1, savedAt: SAVED_AT, answers: c.answers, plan: c.plan ?? DEFAULT_PLAN, before: false, stored: null } },
    [`GET /fna/leads/${c.who.id}/draft`]: { status: 404, body: { error: { code: 'NOT_FOUND', message: 'Not found.' } } },
    [`PUT /fna/leads/${c.who.id}/draft`]: { body: { leadId: c.who.id, savedAt: SAVED_AT } },
    'POST /fna/calculate': { body: c.calc },
    [`PUT /leads/${c.who.id}/client-answers`]: { body: { clientAnswers: null } },
    ...routes,
  });
  nav.search = step === 'hasil' ? 'step=hasil' : '';
  renderInIndonesian(inPage
    ? <AgentLayout><FnaLeadPage params={routeParams({ leadId: c.who.id })} /></AgentLayout>
    : <FnaLeadFlow leadId={c.who.id} step={step} />, { me: AGENT });
  return stub;
}
const posted = (calls: { url: string; init: RequestInit }[]) => calls
  .filter((c) => c.init.method === 'POST' && c.url.includes('/fna/calculate'))
  .map((c) => JSON.parse(String(c.init.body)) as { answers: FnaAnswers; plan: FnaPlan });
/** ③ drawn: the header's *LAPORAN · date*. */
const result = () => screen.findByText(/^LAPORAN ·/, undefined, { timeout: 3000 });
/** ② drawn (its code is fetched when drawn) with the server's first answer in — the bar's figure, and `limits` with it. */
const questions = () => waitFor(() => {
  expect(document.querySelector('[data-fna-questions]')).not.toBeNull();
  expect(document.querySelector('[data-fna-bar] [data-flow-bar-status] strong')).not.toBeNull();
}, { timeout: 3000 });
const stepRows = () => [...document.querySelectorAll('[data-fna-next-row]')];
const kinds = () => stepRows().map((r) => r.getAttribute('data-fna-next-row'));
const stepRow = (kind: string) => stepRows().find((r) => r.getAttribute('data-fna-next-row') === kind)!;
const flowRow = (key: string) => document.querySelector<HTMLElement>(`[data-fna-flow-row="${key}"]`)!;
const findingRow = (key: string) => document.querySelector(`[data-fna-finding-row="${key}"]`)!;
const optionNames = (sheet: HTMLElement) => [...sheet.querySelectorAll('[data-fna-option]')].map((o) => o.querySelector('b')!.textContent);
const optionValues = (sheet: HTMLElement) => [...sheet.querySelectorAll('[data-fna-option]')].map((o) => o.querySelectorAll('b')[1]!.textContent);

/**
 * **The Financial Needs Analysis P0** (P19.44; ADR-0304; the P0 spec of 2 December) on the
 * screens, with the acceptance profiles the backend's own formulas answer (`test/fna-fixtures.ts`): the bars, *Tentang
 * klien*, the layer states, the retired path, one protection number, *Langkah 0*, the dana darurat above its target and
 * its move, the Kalkulator below zero, the cicilan by type, the jt guard and the ⓘ *Cara hitung*. In Indonesian — the
 * spec pins the words.
 */
describe('P19.44 the Financial Needs Analysis P0, on the screens', () => {
  beforeEach(() => nav.push.mockReset());
  afterEach(() => { vi.unstubAllGlobals(); for (const c of CASES) writeDraft(c.who.id, null); });

  describe('P19.44-T1 the bars and Tentang klien (P0-0, P0-1)', () => {
    it('P19.44-T1 AC-1 ① Klien has no bar: tapping a lead goes straight to ②', async () => {
      stubFetch({ ...SHELL, 'GET /leads?': { body: { rows: [KARTIKA_LEAD, BUDI], total: 2, page: 1, pageSize: 50 } } });
      renderInIndonesian(<FnaClientStep leadId={null} />, { me: AGENT });
      const pick = await screen.findByRole('button', { name: 'Pilih Ibu Kartika Dewanti' });
      expect(document.querySelector('[data-flow-bar]')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Lanjut' })).toBeNull();
      await userEvent.click(pick);
      expect(nav.push).toHaveBeenCalledWith('/fna/analisa/l-kartika');
    });

    it('P19.44-T1 AC-1 ② the bar: Bisa disisihkan 2 jt / per bulan, the server’s live sisa, and Lihat hasil', async () => {
      show(KARTIKA, 'pertanyaan');
      await questions();
      const bar = document.querySelector<HTMLElement>('[data-fna-bar="pertanyaan"]')!;
      const status = bar.querySelector('[data-flow-bar-status] strong')!;
      expect(status).toHaveTextContent('Bisa disisihkan 2 jt');
      expect(status).not.toHaveClass('text-alert');
      expect(bar.querySelector('[data-flow-bar-status]')).toHaveTextContent('per bulan');
      await userEvent.click(within(bar).getByRole('button', { name: 'Lihat hasil' }));
      expect(nav.push).toHaveBeenCalledWith('/fna/analisa/l-kartika?step=hasil');
    });

    it('P19.44-T1 AC-1 ② the bar’s sisa is red when it is minus (BUDI, −1 jt)', async () => {
      show(BUDI_CASE, 'pertanyaan');
      await questions();
      const status = document.querySelector('[data-fna-bar="pertanyaan"] [data-flow-bar-status] strong')!;
      expect(status.textContent).toMatch(/^Bisa disisihkan [−-]1 jt per bulan$/);
      expect(status).toHaveClass('text-alert');
      expect(document.querySelector('[data-fna-spare="bad"]')).toHaveTextContent(/[−-]1 jt/);
    });

    it('P19.44-T1 AC-1 ③ the bar: Laporan siap / untuk NAME, round PDF and Bagikan, then Simpan di lead', async () => {
      show(KARTIKA, 'hasil');
      await result();
      const bar = screen.getByRole('group', { name: 'Aksi Financial Needs Analysis' });
      expect(within(bar).getByText('Laporan siap')).toBeInTheDocument();
      expect(within(bar).getByText('untuk Ibu Kartika Dewanti')).toBeInTheDocument();
      expect(within(bar).getByRole('button', { name: 'PDF' })).toHaveAttribute('data-flow-bar-icon');
      expect(within(bar).getByRole('button', { name: 'Bagikan' })).toHaveAttribute('data-flow-bar-icon');
      expect(within(bar).getByRole('button', { name: 'Simpan di lead' })).toHaveAttribute('data-flow-bar-button', 'primary');
      // ③ asks nothing: no *Lihat hasil* bar under the result.
      expect(document.querySelector('[data-fna-bar="pertanyaan"]')).toBeNull();
    });

    it('P19.44-T1 AC-2 Tentang klien: the summary carries Pekerjaan; Ubah opens Status, Anak, the three Pekerjaan cards and Ada tanggungan?', async () => {
      show(KARTIKA, 'pertanyaan');
      const about = await screen.findByRole('region', { name: 'Tentang klien' }, { timeout: 3000 });
      expect(within(about).getByText('43 th · Perempuan · Tidak merokok')).toBeInTheDocument();
      expect(within(about).getByText('Menikah · 2 anak · Karyawan')).toBeInTheDocument();
      await userEvent.click(within(about).getByRole('button', { name: 'Ubah' }));
      const sheet = within(await screen.findByRole('dialog', { name: 'Tentang klien' }));
      expect(sheet.getByRole('group', { name: 'Umur' })).toBeInTheDocument();
      expect(sheet.getByRole('radiogroup', { name: 'Kelamin' })).toBeInTheDocument();
      expect(sheet.getByRole('radiogroup', { name: 'Merokok' })).toBeInTheDocument();
      expect(within(sheet.getByRole('radiogroup', { name: 'Status' })).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Lajang', 'Menikah']);
      expect(sheet.getByRole('group', { name: 'Anak' })).toHaveTextContent('2');
      const jobs = within(sheet.getByRole('radiogroup', { name: 'PEKERJAAN' })).getAllByRole('radio');
      expect(jobs).toHaveLength(3);
      expect(jobs[0]).toHaveTextContent(/^Karyawangaji tetap$/);
      expect(jobs[1]).toHaveTextContent(/^Wiraswastapenghasilan tidak tetap$/);
      expect(jobs[2]).toHaveTextContent(/^Sudah pensiuntidak bekerja lagi$/);
      expect(jobs[0]).toHaveAttribute('aria-checked', 'true');
      const dependants = sheet.getByRole('radiogroup', { name: 'Ada tanggungan?' });
      expect(within(dependants).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Tidak', 'Ya']);
      expect(within(dependants).getByRole('radio', { name: 'Ya' })).toHaveAttribute('aria-checked', 'true');
      expect(sheet.getByText('pasangan, anak, orang tua yang dibiayai')).toBeInTheDocument();
    });

    it('P19.44-T1 AC-2 Ada tanggungan? is Ya when Menikah or Anak ≥ 1 until it is answered; Simpan sends the household and Pekerjaan', async () => {
      const { calls } = show(KARTIKA, 'pertanyaan');
      await questions();
      await userEvent.click(within(screen.getByRole('region', { name: 'Tentang klien' })).getByRole('button', { name: 'Ubah' }));
      const sheet = within(await screen.findByRole('dialog', { name: 'Tentang klien' }));
      const status = within(sheet.getByRole('radiogroup', { name: 'Status' }));
      const anak = within(sheet.getByRole('group', { name: 'Anak' }));
      const dependants = within(sheet.getByRole('radiogroup', { name: 'Ada tanggungan?' }));
      const answer = () => dependants.getAllByRole('radio').find((r) => r.getAttribute('aria-checked') === 'true')?.textContent;

      await userEvent.click(status.getByRole('radio', { name: 'Lajang' }));
      expect(answer()).toBe('Ya'); // Lajang, 2 anak
      await userEvent.click(anak.getByRole('button', { name: 'Kurangi' }));
      await userEvent.click(anak.getByRole('button', { name: 'Kurangi' }));
      expect(answer()).toBe('Tidak'); // Lajang, 0 anak
      await userEvent.click(anak.getByRole('button', { name: 'Tambah' }));
      expect(answer()).toBe('Ya'); // Lajang, 1 anak
      await userEvent.click(anak.getByRole('button', { name: 'Kurangi' }));
      await userEvent.click(status.getByRole('radio', { name: 'Menikah' }));
      expect(answer()).toBe('Ya'); // Menikah, 0 anak

      // Answered: the default no longer moves it.
      await userEvent.click(dependants.getByRole('radio', { name: 'Tidak' }));
      await userEvent.click(status.getByRole('radio', { name: 'Lajang' }));
      await userEvent.click(status.getByRole('radio', { name: 'Menikah' }));
      await userEvent.click(anak.getByRole('button', { name: 'Tambah' }));
      expect(answer()).toBe('Tidak');

      await userEvent.click(sheet.getByRole('radio', { name: /^Wiraswasta/ }));
      await userEvent.click(sheet.getByRole('button', { name: 'Simpan' }));
      expect(await screen.findByText('Menikah · 1 anak · Wiraswasta')).toBeInTheDocument();
      await waitFor(() => expect(posted(calls).some((b) => b.answers.client.job === 'self_employed')).toBe(true));
      expect(posted(calls).at(-1)!.answers.client).toMatchObject({ married: true, children: 1, job: 'self_employed', dependants: false });
    });
  });

  describe('P19.44-T2 protection, the pension and the retired path (P0-2, P0-3, P0-6)', () => {
    it('R14 RINA, no tanggungan: c Jiwa a dashed Belum perlu in the Proteksi sheet and grey in the segitiga; + Tambah asks for it in the plan', async () => {
      const { calls } = show(RINA, 'hasil');
      await result();
      expect(kinds()).not.toContain('life');
      await userEvent.click(findingRow('protection'));
      const sheet = await screen.findByRole('dialog', { name: '2 · Proteksi' });
      const life = sheet.querySelector<HTMLElement>('[data-fna-layer="life"]')!;
      expect(life).toHaveAttribute('data-state', 'not_needed');
      expect(life).toHaveClass('border-dashed');
      expect(life).toHaveTextContent('Belum perlu · tidak ada tanggungan');
      const svg = sheet.querySelector('svg[data-segitiga]')!;
      expect(svg).toHaveAttribute('viewBox', '0 0 320 120');
      expect(svg).toHaveAttribute('aria-label', 'a Kesehatan: Sudah, b Penghasilan: Belum, c Jiwa: Belum perlu');
      const layer = (key: string) => svg.querySelector(`[data-segitiga-layer="${key}"]`)!;
      expect(layer('life')).toHaveTextContent('c Jiwa · belum perlu');
      expect(layer('income')).toHaveAttribute('data-state', 'missing');
      expect(layer('health')).toHaveTextContent('a Kesehatan ✓');
      // b alone, c in no premium total.
      expect(sheet.querySelector('[data-fna-sheet-result]')).toHaveTextContent('± Rp 0,4 jt / bln');
      await userEvent.click(within(life).getByRole('button', { name: '+ Tambah' }));
      await waitFor(() => expect(posted(calls).at(-1)!.plan.jiwaOptional).toBe(true));
    });

    it('R14 a layer with no product says so — never blank, never 0, and no Buat proposal', async () => {
      show(NO_PRODUCT, 'hasil');
      await result();
      expect(stepRow('health')).toHaveAttribute('aria-label', 'Proteksi kesehatan — Belum ada produk di katalog Prudential Indonesia · Rawat inap');
      await userEvent.click(stepRow('health'));
      const sheet = await screen.findByRole('dialog', { name: '2 · Proteksi' });
      expect(sheet).toHaveTextContent('Belum ada produk kesehatan di katalog Prudential Indonesia');
      expect(sheet).not.toHaveTextContent(/± Rp 0 jt/);
      expect(within(sheet).queryByRole('link', { name: /Buat proposal/ })).toBeNull();
    });

    it('P19.44-T2 AC-5 SLAMET, Sudah pensiun, ②: Penghasilan pensiun / bulan and Tabungan untuk hari tua — no Pensiun di usia', async () => {
      show(SLAMET, 'pertanyaan');
      await questions();
      expect(screen.getByText('Menikah · 3 anak · Sudah pensiun')).toBeInTheDocument();
      const card = document.querySelector<HTMLElement>('[data-fna-card="4"]')!;
      expect(card).toHaveTextContent('Sudah pensiun: penghasilan dan tabungan yang ada');
      expect(within(card).getByRole('textbox', { name: 'Penghasilan pensiun / bulan' })).toHaveValue('7');
      expect(within(card).getByRole('textbox', { name: 'Tabungan untuk hari tua' })).toHaveValue('150');
      expect(screen.queryByText('Pensiun di usia')).toBeNull();
      expect(screen.queryByRole('group', { name: 'Pensiun di usia' })).toBeNull();
    });

    it('P19.44-T2 AC-5, AC-1 SLAMET ③: Penghasilan pensiun menutup biaya hidup; no saving, no Atur rencana pensiun, no Usia pensiun; b Tidak perlu, c Opsional', async () => {
      show(SLAMET, 'hasil');
      await result();
      expect(findingRow('pension')).toHaveAttribute('aria-label', 'Pensiun: lihat detail — Penghasilan pensiun menutup biaya hidup');
      expect(document.querySelector('[data-fna-gap="pension"]')).toHaveClass('text-success');
      expect(kinds()).toEqual(['cashflow', 'extra', 'health', 'legacy']);
      expect(document.body).not.toHaveTextContent(/Usia pensiun|[Pp]ensiun di usia/);

      await userEvent.click(findingRow('pension'));
      const pension = await screen.findByRole('dialog', { name: '4 · Pensiun' });
      expect(pension).toHaveTextContent('Penghasilan pensiun menutup biaya hidup');
      expect(pension.querySelector('[data-fna-product]')).toBeNull();
      await userEvent.keyboard('{Escape}');

      await userEvent.click(findingRow('protection'));
      const protection = await screen.findByRole('dialog', { name: '2 · Proteksi' });
      expect(protection.querySelector('[data-fna-layer="income"]')).toHaveTextContent('Tidak perlu: sudah tidak bekerja');
      expect(protection.querySelector('[data-fna-layer="life"]')).toHaveAttribute('data-state', 'optional');
      expect(protection.querySelector('[data-segitiga-layer="income"]')).toHaveTextContent('b Penghasilan · tidak perlu');
      expect(protection.querySelector('[data-segitiga-layer="life"]')).toHaveTextContent('c Jiwa · opsional');
      expect(within(protection).queryByRole('button', { name: '+ Tambah' })).toBeNull();
    });

    it('P19.44-T2 AC-6 one protection number, 5,9 jt, in Alur uang and the sheet; one layer open at a time, with its product and Buat proposal', async () => {
      show(KARTIKA, 'hasil');
      await result();
      expect(flowRow('protection')).toHaveTextContent('Premi b + premi c2,2 + 3,7 = 5,9 jt');
      await userEvent.click(stepRow('income'));
      const sheet = await screen.findByRole('dialog', { name: '2 · Proteksi' });
      expect(sheet.querySelector('[data-fna-sheet-result]')).toHaveTextContent('± Rp 5,9 jt / bln');
      expect(sheet.querySelector('[data-fna-premium-strip]')).toHaveTextContent('Total premi · 39% dari gaji');
      expect(sheet.querySelectorAll('[data-fna-product]')).toHaveLength(1);
      expect(sheet).toHaveTextContent('Gaji setahun × 5180 jt × 5 = 900 jt');
      const propose = within(sheet).getByRole('link', { name: /Buat proposal/ });
      const url = new URL(propose.getAttribute('href')!, 'http://x');
      const rate = KARTIKA_CALC.analysis!.protection.layers.find((l) => l.key === 'income')!.rate!;
      expect(url.pathname).toBe('/proposal/new');
      expect(Object.fromEntries(url.searchParams)).toMatchObject({ leadId: 'l-kartika', step: 'produk', productId: rate.productId, up: '900' });

      await userEvent.click(within(sheet).getByRole('button', { name: /Jiwa/ }));
      expect(sheet.querySelectorAll('[data-fna-product]')).toHaveLength(1);
      expect(sheet.querySelector('[data-fna-product]')).toHaveTextContent('PRUCinta± Rp 3,7 jt / bln');
      // R15: no ⓘ in a sheet.
      expect(sheet.querySelector('[data-info-tip]')).toBeNull();
      expect(document.body).not.toHaveTextContent(/anggaran/i);
    });
  });

  describe('P19.44-T3 money short, the emergency fund and the Kalkulator (P0-4, P0-5, P0-7)', () => {
    it('P19.44-T3 AC-2 DEWI above her target: Lebih Rp 111 jt in green, the bar never past 100% — never Kurang Rp −', async () => {
      show(DEWI, 'hasil');
      await result();
      expect(findingRow('emergency')).toHaveAttribute('aria-label', 'Dana darurat: lihat detail — Lebih Rp 111 jt');
      expect(document.querySelector('[data-fna-gap="emergency"]')).toHaveClass('text-success');
      expect(findingRow('emergency').closest('li')).toHaveTextContent('Ada 11 dari 3 bulan');
      await userEvent.click(findingRow('emergency'));
      const sheet = await screen.findByRole('dialog', { name: '1 · Dana darurat' });
      const fills = [...sheet.querySelectorAll<HTMLElement>('span[style*="width"]')].map((el) => parseFloat(el.style.width));
      expect(fills).toEqual([100]);
      expect(sheet).toHaveTextContent('Rp 150 jt dari Rp 39 jt');
      expect(sheet).toHaveTextContent('Simpan Rp 39 jt di tabungan atau reksa dana pasar uang.');
      expect(sheet).not.toHaveTextContent(/Kurang Rp [−-]/);
    });

    it('P19.44-T3 AC-3 DEWI Pindahkan kelebihan dana darurat: the line, the options, nothing moves until Pakai saran ini — then the langkah goes (R3)', async () => {
      const { calls } = show(DEWI, 'hasil', {
        'POST /fna/calculate': (call) => ({ body: (call.body as { plan: FnaPlan }).plan.emergencyMove === 'goals' ? DEWI_MOVED_CALC : DEWI_CALC }),
      });
      await result();
      expect(stepRow('extra')).toHaveAttribute('aria-label', 'Pindahkan kelebihan dana darurat — Ke dana pendidikan: 1,9 → 1 jt / bln · 111 jt');
      await userEvent.click(stepRow('extra'));
      const sheet = await screen.findByRole('dialog', { name: '1 · Dana darurat' });
      expect(optionNames(sheet)).toEqual(['Ke tujuan pendidikan', 'Ke dana pensiun', 'Sebagian ke premi proteksi tahun pertama']);
      expect(optionValues(sheet)).toEqual(['1,9 jt → 1 jt / bln', '11,1 jt → 10,3 jt / bln', '5,5 jt → 0 jt / bln']);
      const choices = within(within(sheet).getByRole('radiogroup', { name: 'Pindahkan kelebihan dana darurat' }));
      expect(choices.getByRole('radio', { name: /^Ke tujuan pendidikan/ })).toHaveAttribute('aria-checked', 'true');

      // A choice alone moves nothing.
      await userEvent.click(choices.getByRole('radio', { name: /^Ke dana pensiun/ }));
      await userEvent.click(choices.getByRole('radio', { name: /^Ke tujuan pendidikan/ }));
      await new Promise((r) => setTimeout(r, 400));
      expect(posted(calls).every((b) => b.plan.emergencyMove === null)).toBe(true);

      await userEvent.click(within(sheet).getByRole('button', { name: 'Pakai saran ini' }));
      await waitFor(() => expect(posted(calls).at(-1)!.plan.emergencyMove).toBe('goals'));
      await waitFor(() => expect(kinds()).not.toContain('extra'));
      expect(document.querySelector('[data-fna-gap="emergency"]')).toHaveTextContent('Rp 111 jt dipindah ke dana pendidikan');
      expect(within(sheet).getByRole('button', { name: 'Dipakai' })).toBeDisabled();
      expect(within(sheet).getByRole('button', { name: 'Jangan pakai' })).toBeInTheDocument();
    });

    it('P19.44-T3 AC-4 BUDI, money short: red Fokus sekarang: 0 · Alur uang, Minus Rp 1 jt / bln, Langkah 0 first, Dana darurat awal 1 bulan; Alur uang says the minus in words', async () => {
      show(BUDI_CASE, 'hasil');
      await result();
      const focus = document.querySelector<HTMLElement>('[data-fna-focus="0"]')!;
      expect(focus).toHaveTextContent('Fokus sekarang:0 · Alur uang');
      expect(within(focus).getByText('0 · Alur uang')).toHaveClass('text-alert');
      const strip = document.querySelector('[data-fna-strip]')!;
      expect(strip).toHaveAttribute('data-fna-strip', 'minus');
      expect(strip).toHaveTextContent('Minus Rp 1 jt / bln');
      expect(findingRow('cashflow')).toHaveAttribute('aria-label', 'Alur uang: lihat detail — Kurang Rp 1 jt/bln');
      expect(kinds().slice(0, 3)).toEqual(['cashflow', 'starter', 'health']);
      expect(stepRow('cashflow')).toHaveAttribute('aria-label', 'Atur ulang cicilan — Hidup 67% · Cicilan 42% · Maks 30%');
      expect(stepRow('starter')).toHaveAttribute('aria-label', 'Dana darurat awal 1 bulan — Rp 13 jt · kurang Rp 8 jt · 2,8 jt/bln');
      expect(flowRow('left')).toHaveTextContent('−1 jt');
      expect(document.querySelector('[data-fna-flow-over]')).toHaveTextContent('Hidup dan cicilan lebih Rp 1 jt dari penghasilan.');

      await userEvent.click(stepRow('cashflow'));
      const sheet = await screen.findByRole('dialog', { name: '0 · Alur uang' });
      expect(optionNames(sheet)).toEqual(['Lunasi cicilan terkecil dulu · Kendaraan', 'Perpanjang tenor / refinance · KPR', 'Potong 1–2 pengeluaran rutin']);
      expect(optionValues(sheet)).toEqual(['+Rp 1,5 jt / bln sisa', '+Rp 1,4 jt / bln sisa', '+Rp 2,2 jt / bln sisa']);
      expect(sheet.querySelector('[data-fna-advice]')).toHaveTextContent('Target: cicilan ≤ 30% dan sisa ≥ 10%.');
      await userEvent.keyboard('{Escape}');

      await userEvent.click(stepRow('starter'));
      const fund = await screen.findByRole('dialog', { name: '1 · Dana darurat' });
      expect(fund.querySelector('[data-fna-sheet-result]')).toHaveTextContent('Rp 13 jt');
      expect(fund).toHaveTextContent('(Hidup + cicilan) × 113 × 1 = 13 jt');
    });
  });

  describe('14 Dec: Hasil on lead VICTOR (R9–R16)', () => {
    it('R10 the first five langkah, Lihat semua for the rest, Prioritas 1; each with its product', async () => {
      show(VICTOR, 'hasil');
      await result();
      const total = VICTOR_CALC.analysis!.next.length;
      expect(total).toBeGreaterThan(5);
      expect(stepRows()).toHaveLength(5);
      expect(document.querySelector('[data-fna-priority-chip]')).toHaveTextContent('Prioritas 1');
      expect(stepRow('health')).toHaveAttribute('aria-label', 'Proteksi kesehatan — PRUWell Medical · ±1,1 jt/bln · Rawat inap');
      expect(stepRow('life')).toHaveAttribute('aria-label', 'Proteksi jiwa — PRUCinta · ±5,3 jt/bln · ± 16,2 M');
      await userEvent.click(screen.getByRole('button', { name: `Lihat semua (${total})` }));
      expect(stepRows()).toHaveLength(total);
    });

    it('R11 Ubah prioritas: 0, 1 and 5 locked; ↑ moves Tujuan first; only Simpan asks again, and every section follows', async () => {
      const { calls } = show(VICTOR, 'hasil', {
        'POST /fna/calculate': (call) => ({ body: (call.body as { plan: FnaPlan }).plan.priorityOrder[0] === 'tujuan' ? VICTOR_GOALS_FIRST_CALC : VICTOR_CALC }),
      });
      await result();
      expect(screen.queryByText('Prioritas diubah')).toBeNull();
      expect(document.querySelector('[data-fna-bands]')).toHaveAttribute('data-fna-bands', '3');
      await userEvent.click(screen.getByRole('button', { name: 'Ubah prioritas' }));
      const sheet = within(await screen.findByRole('dialog', { name: 'Ubah prioritas' }));
      expect(sheet.getAllByText('terkunci')).toHaveLength(3);
      await userEvent.click(sheet.getByRole('button', { name: 'Naikkan Tujuan' }));
      expect(posted(calls)).toHaveLength(0);
      await userEvent.click(sheet.getByRole('button', { name: 'Simpan' }));
      await waitFor(() => expect(posted(calls).at(-1)!.plan.priorityOrder).toEqual(['tujuan', 'proteksi', 'pensiun']));
      expect(await screen.findByText('Prioritas diubah')).toBeInTheDocument();
      const order = ['cashflow', 'emergency', 'goals', 'protection', 'pension', 'legacy'];
      expect([...document.querySelectorAll('[data-fna-finding-row]')].map((r) => r.getAttribute('data-fna-finding-row'))).toEqual(order);
      expect([...document.querySelectorAll('[data-fna-strategy-row]')].map((r) => r.getAttribute('data-fna-strategy-row'))).toEqual(order);
      expect([...document.querySelectorAll('[data-fna-flow-row]')].map((r) => r.getAttribute('data-fna-flow-row'))).toEqual(['income', 'living', 'installment', ...order.slice(1), 'left']);
      expect(kinds()[0]).toBe('goal');
      expect(document.querySelector('[data-fna-bands]')).toBeNull();
      // Tujuan done at place 2, Proteksi the focus at place 3: `done` and `focus` name the tangga, not the place.
      expect(document.querySelector('[data-fna-focus]')).toHaveTextContent('Tangga 3dari 5');
      await userEvent.click(findingRow('protection'));
      expect(await screen.findByRole('dialog', { name: '3 · Proteksi' })).toBeInTheDocument();
    });

    it('R12 the pencils: Hidup is Pertanyaan’s own answer, a tangga’s amount the agent’s until Reset; Esc and an empty box change nothing', async () => {
      const held = structuredClone(VICTOR_CALC);
      const row = held.analysis!.ideal.rows.find((r) => r.key === 'pension')!;
      Object.assign(row, { amountJt: 20, manual: true });
      held.analysis!.ideal.leftJt = -20;
      const { calls } = show(VICTOR, 'hasil', {
        'POST /fna/calculate': (call) => ({ body: (call.body as { plan: FnaPlan }).plan.overrides.pension === null ? VICTOR_CALC : held }),
      });
      await result();
      const edit = async (name: string, text: string) => {
        await userEvent.click(within(document.querySelector<HTMLElement>('[aria-labelledby="fna-flow"]')!).getByRole('button', { name: new RegExp(`^Ubah ${name}:`) }));
        const box = screen.getByRole('textbox', { name });
        expect(box).toHaveFocus();
        await userEvent.clear(box);
        await userEvent.type(box, text);
      };
      await edit('Hidup', '45{Escape}');
      await edit('Hidup', '{Enter}');
      expect(posted(calls)).toHaveLength(0);
      await edit('Hidup', '45{Enter}');
      await waitFor(() => expect(posted(calls).at(-1)!.answers.cashflow.livingMinor).toBe(4_500_000_000));
      await edit('Pensiun', '20{Enter}');
      await waitFor(() => expect(posted(calls).at(-1)!.plan.overrides.pension).toBe(2_000_000_000));
      expect(await screen.findByText('Lebih Rp 20 jt dari yang bisa disisihkan.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Reset semua angka' })).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Reset Pensiun' }));
      await waitFor(() => expect(posted(calls).at(-1)!.plan.overrides.pension).toBeNull());
    });

    it('17 Dec the prototype’s icons: Penghasilan, each langkah, the goal’s own kind, Usia pensiun, Asumsi; the levers in a block of their own', async () => {
      show(VICTOR, 'hasil', {}, true);
      await result();
      const glyph = (at: string) => document.querySelector(`${at} [data-fna-icon]`)?.getAttribute('data-fna-icon');
      expect(glyph('[data-fna-flow-row="income"]')).toBe('ti-cash');
      expect(glyph('[data-fna-link="assumptions"]')).toBe('ti-adjustments');
      expect(document.querySelector('[data-fna-link="calculator"] svg')).not.toBeNull();
      expect(stepRow('health').parentElement!.querySelector('[data-fna-icon="ti-first-aid-kit"]')).not.toBeNull();
      expect(stepRow('pension').parentElement!.querySelector('[data-fna-icon="ti-beach"]')).not.toBeNull();
      const levers = document.querySelector('[data-fna-levers]')!;
      expect([...levers.querySelectorAll('[data-fna-icon]')].map((x) => x.getAttribute('data-fna-icon'))).toEqual(['ti-cash', 'ti-beach']);
      expect(levers.querySelector('[data-fna-strategy-row]')).toBeNull();
      // The page's own edges, as every other page's: no narrower column round the flow.
      expect(document.querySelector('[data-fna-flow]')!.closest('[class*="max-w-[720px]"]')).toBeNull();
    });

    it('R16 Strategi: Tangga 4, Tambah Rp 24,4 jt, each tangga’s income, Usia pensiun with its pencil, hemat, and Kesimpulan', async () => {
      const { calls } = show(VICTOR, 'hasil');
      await result();
      expect(within(screen.getByRole('group', { name: 'Mau sampai tangga mana?' })).getByRole('button', { pressed: true })).toHaveTextContent('Tangga 4 · Pensiun');
      expect(document.querySelector('[data-fna-strategy-result]')).toHaveTextContent('Tambah Rp 24,4 jt / bln');
      expect(document.querySelector('[data-fna-strategy-row="protection"]')).toHaveTextContent('Butuh penghasilan 93,2 jt');
      expect(document.querySelector('[data-fna-strategy-row="pension"]')).toHaveTextContent('Butuh penghasilan 124,4 jt+24,4 jt');
      expect(document.querySelector('[data-fna-strategy-row="legacy"]')).toHaveAttribute('data-beyond', 'true');
      expect(screen.getByText(/^Atau hemat biaya hidup/)).toHaveTextContent('jadi Rp 25,6 jt');
      expect(document.querySelector('[data-fna-conclusion]')).toHaveTextContent(VICTOR_CALC.conclusion!.map((l) => l.map((x) => x.text).join('')).join(''));
      await userEvent.click(screen.getByRole('button', { name: /^Ubah Usia pensiun: 55 th/ }));
      const box = screen.getByRole('textbox', { name: 'Usia pensiun' });
      await userEvent.clear(box);
      await userEvent.type(box, '60{Enter}');
      await waitFor(() => expect(posted(calls).at(-1)!.answers.pension.retireAge).toBe(60));
    });

    it('R8, UI-296 the link rows: Asumsi opens the five patokan; Kalkulator asks first, then opens on this lead', async () => {
      show(VICTOR, 'hasil');
      await result();
      expect(document.querySelector('[data-fna-calculator]')).toBeNull();
      await userEvent.click(document.querySelector<HTMLElement>('[data-fna-link="assumptions"]')!);
      const sheet = await screen.findByRole('dialog', { name: 'Asumsi' });
      expect(sheet).toHaveTextContent('Hasil investasi7% / th');
      expect(sheet).toHaveTextContent('Contoh: dana Rp 100 jt → hasil 7 jt / th → 3 jt kembali ke dana (ikut inflasi), 4 jt untuk hidup. Dana tidak pernah habis.');
      expect(sheet).toHaveTextContent('Perkiraan, bukan janji hasil.');
      await userEvent.keyboard('{Escape}');
      await userEvent.click(document.querySelector<HTMLElement>('[data-fna-link="calculator"]')!);
      const ask = await screen.findByRole('dialog', { name: 'Buka Kalkulator alokasi?' });
      expect(ask).toHaveTextContent('Hasil analisa Victor tetap ada. Kembali ke sini kapan saja.');
      expect(nav.push).not.toHaveBeenCalled();
      await userEvent.click(within(ask).getByRole('button', { name: 'Buka Kalkulator' }));
      expect(nav.push).toHaveBeenCalledWith('/fna/kalkulator?leadId=l-victor');
    });

    it('a report of the rules before 14 Dec keeps its own numbers until Hitung ulang', async () => {
      const old = structuredClone(VICTOR_CALC.analysis!);
      old.pension.gapJt = 9_999;
      const { calls } = show(VICTOR, 'hasil', {
        'GET /fna/leads/l-victor': { body: { ...VICTOR_CALC, leadId: 'l-victor', version: 1, savedAt: SAVED_AT, answers: VICTOR_ANSWERS, plan: DEFAULT_PLAN, before: true, stored: { patokan: VICTOR_CALC.patokan, result: old } } },
      });
      expect(await screen.findByRole('button', { name: 'Hitung ulang dengan aturan sekarang' }, { timeout: 3000 })).toBeInTheDocument();
      expect(document.querySelector('[data-fna-gap="pension"]')).toHaveTextContent('Kurang ±Rp 10 M');
      expect(screen.getByRole('button', { name: 'Simpan di lead' })).toBeDisabled();
      expect(posted(calls)).toHaveLength(0);
      await userEvent.click(screen.getByRole('button', { name: 'Hitung ulang dengan aturan sekarang' }));
      expect(await screen.findByText('Langkah berikutnya')).toBeInTheDocument();
      expect(document.querySelector('[data-fna-gap="pension"]')).not.toHaveTextContent('10 M');
      await waitFor(() => expect(posted(calls)).toHaveLength(1));
    });
  });

  describe('P19.44-T4 questions that capture a real client (P0-10)', () => {
    it('R4 (14 Dec) − Cicilan is one table: KPR · Kendaraan · Kartu kredit & paylater, Per bulan and Sisa utang in jt; the total worked out', async () => {
      show(KARTIKA, 'pertanyaan');
      await questions();
      expect([...document.querySelectorAll('[data-fna-installment]')].map((r) => r.getAttribute('data-fna-installment'))).toEqual(['mortgage', 'vehicle', 'card']);
      const table = document.querySelector('[data-fna-installments]')!;
      expect(table).toHaveTextContent(/^− Cicilan3 jtPer bulanSisa utang/);
      expect(document.querySelector('[data-fna-installments]')).toHaveTextContent('− Cicilan3 jt');
      expect(screen.getByRole('textbox', { name: 'KPR: per bulan' })).toHaveValue('3');
      for (const name of ['Kendaraan', 'Kartu kredit & paylater']) {
        for (const column of ['per bulan', 'sisa utang']) {
          const box = screen.getByRole('textbox', { name: `${name}: ${column}` });
          expect(box).toHaveValue('');
          expect(box).toHaveAttribute('placeholder', '0');
          expect(box.parentElement).toHaveTextContent('jt');
        }
      }
      expect(table).not.toHaveTextContent(/Lainnya|th/);
    });

    it('R4 an older analysis with a Lainnya amount keeps its row: it counts in the total', async () => {
      const answers = structuredClone(KARTIKA_ANSWERS);
      answers.cashflow.installments.other = { amountMinor: 50_000_000, debtMinor: null };
      show({ ...KARTIKA, answers }, 'pertanyaan');
      await questions();
      expect(screen.getByRole('textbox', { name: 'Lainnya: per bulan' })).toHaveValue('0,5');
    });

    it('P19.44-T4 AC-1, AC-2 the asuransi jiwa kredit question closes − Cicilan once the KPR has an amount; Properti takes a sisa utang', async () => {
      const { calls } = show(KARTIKA, 'pertanyaan');
      await questions();
      const cover = () => screen.queryByRole('radiogroup', { name: 'KPR sudah dilindungi asuransi jiwa kredit?' });
      expect(within(cover()!).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Sudah', 'Belum', 'Tidak tahu']);
      expect(within(cover()!).getByRole('radio', { name: 'Sudah' })).toHaveAttribute('aria-checked', 'true');
      expect(document.querySelector('[data-fna-credit-cover]')!.contains(cover())).toBe(true);

      const kpr = screen.getByRole('textbox', { name: 'KPR: per bulan' });
      await userEvent.clear(kpr);
      expect(cover()).toBeNull();
      await waitFor(() => expect(posted(calls).at(-1)!.answers.cashflow.installments.mortgage.amountMinor).toBeNull());
      await userEvent.type(kpr, '2');
      expect(cover()).not.toBeNull();
      await waitFor(() => expect(posted(calls).at(-1)!.answers.cashflow.installments.mortgage.amountMinor).toBe(200_000_000));

      expect(screen.getByRole('textbox', { name: 'Properti' })).toHaveValue('900');
      expect(screen.getByRole('textbox', { name: 'Properti: sisa utang' })).toHaveAttribute('placeholder', '0');
    });

    it('P19.44-T4 AC-5 the goal sheet’s Pakai KPR? adds Pinjaman, Tenor and Bunga — 8%, the Super Admin’s default', async () => {
      show(KARTIKA, 'pertanyaan');
      await questions();
      await userEvent.click(screen.getByRole('button', { name: 'Ubah Rumah' }));
      const sheet = within(await screen.findByRole('dialog', { name: 'Ubah tujuan' }));
      expect(sheet.queryByRole('textbox', { name: 'Pinjaman' })).toBeNull();
      await userEvent.click(within(sheet.getByRole('group', { name: 'Pakai KPR?' })).getByRole('button', { name: 'Ya' }));
      expect(sheet.getByRole('textbox', { name: 'Pinjaman' })).toBeInTheDocument();
      expect(sheet.getByRole('group', { name: 'Tenor' })).toHaveTextContent('15');
      expect(sheet.getByRole('textbox', { name: 'Bunga' })).toHaveValue('8');
    });

    it('P19.44-T4 AC-6 the jt guard: 1400 typed in the income asks “Maksud Anda Rp 1,4 M?” — and nothing is refused or capped', async () => {
      const { calls } = show(KARTIKA, 'pertanyaan');
      await questions();
      const income = screen.getByRole('textbox', { name: 'Penghasilan keluarga' });
      expect(screen.queryByText(/^Maksud Anda/)).toBeNull();
      await userEvent.clear(income);
      await userEvent.type(income, '1000');
      expect(screen.queryByText(/^Maksud Anda/)).toBeNull(); // the threshold itself asks nothing
      await userEvent.clear(income);
      await userEvent.type(income, '1400');
      expect(await screen.findByText('Maksud Anda Rp 1,4 M?')).toHaveAttribute('data-jt-guard');
      expect(screen.getByText('Maksud Anda Rp 1,4 M?')).toHaveAttribute('role', 'status');
      expect(income).toHaveValue('1400');
      await waitFor(() => expect(posted(calls).at(-1)!.answers.cashflow.incomeMinor).toBe(140_000_000_000));
    });
  });

  describe('P19.44-T6 the owner’s case (STEFAN KURNIAWAN)', () => {
    it('P19.44-T6 AC-3 STEFAN: Lebih Rp 260 jt moved to the DP goal, b ± perkiraan, pensiun aman, Tangga 4 Sudah cukup', async () => {
      show(STEFAN, 'hasil');
      await result();
      expect(findingRow('emergency')).toHaveAttribute('aria-label', 'Dana darurat: lihat detail — Rp 260 jt dipindah ke dana DP rumah kedua');
      expect(kinds()).toEqual(['income', 'goal', 'pension', 'legacy']);
      // The move covers the goal: it reads *aman*, green, as the pension does (brand review, 23 Dec).
      expect(stepRow('goal')).toHaveAttribute('aria-label', 'Tabung DP rumah kedua: aman — Sisihkan ±Rp 6,7 jt / bulan');
      expect(stepRow('pension')).toHaveAttribute('aria-label', 'Pensiun usia 45: aman — Investasikan ±Rp 35,4 jt / bulan');
      expect(document.querySelector('[data-fna-strategy-result]')).toHaveTextContent('Sudah cukup');
      await userEvent.click(stepRow('income'));
      const sheet = await screen.findByRole('dialog', { name: '2 · Proteksi' });
      expect(sheet.querySelector('[data-fna-above-table]')).toHaveTextContent('± perkiraan · di atas tabel, perlu cek underwriting');
    });
  });

  describe('axe on P0’s new states', () => {
    const clean = async () => expect((await axe(document.body, { rules: { 'color-contrast': { enabled: false } } })).violations).toEqual([]);

    it('BUDI’s ③ — the red header, the minus strip, Langkah 0 — and its options sheet', async () => {
      show(BUDI_CASE, 'hasil', {}, true);
      await result();
      await clean();
      await userEvent.click(stepRows()[0]);
      await screen.findByRole('dialog', { name: '0 · Alur uang' });
      await clean();
    });

    it('RINA’s protection finding — the segitiga and the layer states', async () => {
      show(RINA, 'hasil', {}, true);
      await result();
      await userEvent.click(findingRow('protection'));
      await screen.findByRole('dialog', { name: '2 · Proteksi' });
      await clean();
    });

    it('SLAMET’s ② — the retired path’s Pensiun card — and the Tentang klien sheet', async () => {
      show(SLAMET, 'pertanyaan', {}, true);
      await questions();
      await clean();
      await userEvent.click(within(screen.getByRole('region', { name: 'Tentang klien' })).getByRole('button', { name: 'Ubah' }));
      await screen.findByRole('dialog', { name: 'Tentang klien' });
      await clean();
    });
  });

  describe('P19.44-T5 Cara hitung (P0-8)', () => {
    it('P19.44-T5 AC-1 every Temuan gap has its ⓘ, named Cara hitung … and described by the server’s words; Warisan, calculating nothing, has none', async () => {
      show(KARTIKA, 'hasil');
      await result();
      const named = { cashflow: 'Alur uang', emergency: 'Dana darurat', protection: 'Proteksi', goals: 'Tujuan', pension: 'Pensiun' } as const;
      for (const [key, name] of Object.entries(named)) {
        const li = findingRow(key).closest('li') as HTMLElement;
        const tip = within(li).getByRole('button', { name: `Cara hitung ${name}` });
        const words = document.getElementById(tip.getAttribute('aria-describedby')!)!;
        expect(words).toHaveAttribute('role', 'tooltip');
        // R7 (14 Dec): the result, the story, the formula in words, then in numbers — no *CARA HITUNG*.
        const w = KARTIKA_CALC.why[`finding.${key}`];
        expect(words.textContent).toBe([w.result, w.story, w.words, w.numbers].join(''));
      }
expect(KARTIKA_CALC.why['finding.pension'].words).toBe('Biaya hidup × 12 × 25 − sudah punya');
      expect(findingRow('legacy').closest('li')!.querySelector('[data-info-tip]')).toBeNull();
    });

    it('P19.44-T5 AC-1 never on a number the client typed: ② has no ⓘ', async () => {
      show(KARTIKA, 'pertanyaan');
      await questions();
      expect(document.querySelectorAll('[data-info-tip]')).toHaveLength(0);
    });
  });
});
