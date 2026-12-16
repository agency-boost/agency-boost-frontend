import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import AgentLayout from '@/app/(agent)/layout';
import FnaLeadPage from '@/app/(agent)/fna/analisa/[leadId]/page';
import { makeMe, renderInIndonesian, routeParams, stubFetch, type StubReply } from '@test/harness';
import {
  BUDI_ANSWERS, BUDI_CALC, DEWI_ANSWERS, DEWI_CALC, DEWI_MOVED_CALC, FNA_PERMISSIONS, KARTIKA_ANSWERS, KARTIKA_CALC, KARTIKA_LEAD,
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

const SAVED_AT = '2026-12-02T03:00:00.000Z';
const CASES = [KARTIKA, BUDI_CASE, DEWI, SLAMET, RINA, STEFAN];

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
const stepRows = () => [...document.querySelectorAll('[data-fna-step-row]')];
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
      expect(status.textContent).toMatch(/^Bisa disisihkan [−-]1 jt$/);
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
    it('P19.44-T2 AC-1 RINA, no tanggungan: c Jiwa Belum perlu, grey, in the protection finding and the segitiga — and in no premium total', async () => {
      show(RINA, 'hasil');
      await result();
      await userEvent.click(screen.getByRole('button', { name: /^Proteksi: lihat detail/ }));
      const sheet = await screen.findByRole('dialog', { name: '2 · Proteksi' });
      const life = sheet.querySelector('[data-fna-layer="life"]')!;
      expect(life).toHaveAttribute('data-state', 'not_needed');
      expect(within(life as HTMLElement).getByText('Belum perlu')).toHaveClass('bg-pill-grey');
      expect(life).toHaveTextContent('belum ada yang bergantung pada penghasilan');
      // Never life cover Rp 720 jt in red: a layer not needed has no target.
      expect(life).not.toHaveTextContent(/Target|720/);
      // The segitiga: one SVG, each layer by its state.
      const svg = sheet.querySelector('svg[data-segitiga]')!;
      expect(svg).toHaveAttribute('viewBox', '0 0 320 120');
      expect(svg).toHaveAttribute('aria-label', 'a Kesehatan: Sudah, b Penghasilan: Belum, c Jiwa: Belum perlu');
      const layer = (key: string) => svg.querySelector(`[data-segitiga-layer="${key}"]`)!;
      expect(layer('life')).toHaveAttribute('data-state', 'not_needed');
      expect(layer('life')).toHaveTextContent('c Jiwa · belum perlu');
      expect(layer('life').querySelector('polygon')).toHaveAttribute('points', '160,4 205,40 115,40');
      expect(layer('income')).toHaveAttribute('data-state', 'missing');
      expect(layer('health')).toHaveAttribute('data-state', 'covered');
      expect(layer('health')).toHaveTextContent('a Kesehatan ✓');
      await userEvent.keyboard('{Escape}');

      // Langkah 2 and its options: b alone, c in no premium total.
      const step = stepRows().find((r) => r.getAttribute('data-fna-step-row') === 'protection')!;
      expect(step).toHaveAttribute('aria-label', 'Proteksi penghasilan: lihat pilihan — Mulai b ±Rp 0,3 jt');
      await userEvent.click(step);
      const options = await screen.findByRole('dialog', { name: 'Proteksi penghasilan' });
      expect(options.querySelector('[data-fna-protection-row="life"]')).toBeNull();
      expect(options.querySelector('[data-fna-basis]')).toHaveTextContent(/b 0,3$/);
      expect(options).toHaveTextContent('Total premi±Rp 0,3 jt');
    });

    it('P19.44-T2 AC-2 a layer no table prices reads Tidak ada produk untuk usia ini — never blank, never 0', async () => {
      show(NO_PRODUCT, 'hasil');
      await result();
      const step = stepRows().find((r) => r.getAttribute('data-fna-step-row') === 'protection')!;
      expect(step).toHaveAttribute('aria-label', 'Proteksi kesehatan: lihat pilihan — Tidak ada produk untuk usia ini');
      expect(screen.getByText('Tidak ada produk untuk usia ini')).toBeInTheDocument();
      await userEvent.click(step);
      const sheet = await screen.findByRole('dialog', { name: 'Proteksi kesehatan' });
      const premium = sheet.querySelector<HTMLElement>('[data-fna-no-product]')!;
      expect(premium).toHaveTextContent('Tidak ada produk untuk usia ini');
      expect(sheet.querySelector('[data-fna-protection-row="health"]')).not.toHaveTextContent(/±Rp 0 jt/);
      // Its ⓘ: the server's words for a premium no table gives.
      const tip = within(premium).getByRole('button', { name: 'Cara hitung a Kesehatan' });
      expect(document.getElementById(tip.getAttribute('aria-describedby')!)).toHaveTextContent(SLAMET_CALC.why['premium.income'].result);
    });

    it('P19.44-T2 AC-4 Langkah 4 Atur rencana pensiun: lebih lambat, lebih hemat, pakai aset, Tambah penghasilan last', async () => {
      show(KARTIKA, 'hasil');
      await result();
      const step = stepRows().find((r) => r.getAttribute('data-fna-step-row') === 'pension')!;
      expect(step).toHaveAttribute('aria-label', 'Atur rencana pensiun: lihat pilihan — Usia 60 → ±Rp 10,1 jt / bulan');
      await userEvent.click(step);
      const sheet = await screen.findByRole('dialog', { name: 'Atur rencana pensiun' });
      expect(optionNames(sheet)).toEqual(['Pensiun lebih lambat (usia 60)', 'Hidup pensiun lebih hemat (Rp 9 jt)', 'Pakai aset (Rp 900 jt)', 'Tambah penghasilan']);
      expect(optionValues(sheet)).toEqual(['±Rp 10,1 jt / bln', '±Rp 13,7 jt / bln', '±Rp 8,3 jt / bln', '+Rp 15,3 jt / bln']);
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

    it('P19.44-T2 AC-5, AC-1 SLAMET ③: Penghasilan pensiun menutup biaya hidup; no saving, no Atur rencana pensiun; b Tidak perlu, c Opsional', async () => {
      show(SLAMET, 'hasil');
      await result();
      expect(findingRow('pension')).toHaveAttribute('aria-label', 'Pensiun: lihat detail — Penghasilan pensiun menutup biaya hidup');
      expect(document.querySelector('[data-fna-gap="pension"]')).toHaveClass('text-success');
      expect(stepRows().map((r) => r.getAttribute('data-fna-step-row'))).toEqual(['emergency', 'protection']);
      expect(screen.queryByText('Atur rencana pensiun')).toBeNull();
      expect(screen.queryByText(/Tambah penghasilan/)).toBeNull();
      // Alur uang: the ideal living cost is today's — no *Hemat* to 50%.
      const living = document.querySelector('[data-fna-flow-row="living"]')!;
      expect(living).toHaveTextContent('Sudah pensiun: tetap');
      expect(living).not.toHaveTextContent('Hemat');

      await userEvent.click(findingRow('pension'));
      const pension = await screen.findByRole('dialog', { name: '4 · Pensiun · sudah pensiun' });
      expect(pension).toHaveTextContent('Penghasilan pensiun menutup biaya hidup');
      expect(pension.querySelector('[data-fna-receipt]')).toBeNull();
      await userEvent.keyboard('{Escape}');

      await userEvent.click(findingRow('protection'));
      const protection = await screen.findByRole('dialog', { name: '2 · Proteksi' });
      expect(protection.querySelector('[data-fna-layer="income"]')).toHaveAttribute('data-state', 'not_needed');
      expect(protection.querySelector('[data-fna-layer="income"]')).toHaveTextContent('Tidak perlu — sudah tidak bekerja');
      expect(protection.querySelector('[data-fna-layer="life"]')).toHaveAttribute('data-state', 'optional');
      expect(protection.querySelector('[data-fna-layer="life"]')).toHaveTextContent('Opsional');
      expect(protection.querySelector('[data-segitiga-layer="income"]')).toHaveTextContent('b Penghasilan · tidak perlu');
      expect(protection.querySelector('[data-segitiga-layer="life"]')).toHaveTextContent('c Jiwa · opsional');
    });

    it('P19.44-T2 AC-6, AC-7 one protection number, ±Rp 3,5 jt, everywhere on ③ — and no anggaran anywhere', async () => {
      show(KARTIKA, 'hasil');
      await result();
      // Langkah 2, Alur uang's Ideal and the Kalkulator's *butuh*.
      expect(stepRows().find((r) => r.getAttribute('data-fna-step-row') === 'protection'))
        .toHaveAttribute('aria-label', 'Proteksi penghasilan & jiwa: lihat pilihan — Mulai b ±Rp 1,3 jt · total b + c ±Rp 3,5 jt');
      expect(document.querySelector('[data-fna-flow-row="protection"]')).toHaveTextContent('Butuh 3,5 jt · dapat 1,3 jt dari sisa');
      const calcRow = screen.getByRole('button', { name: '2 Proteksi · butuh 3,5 jt' });
      await userEvent.click(calcRow);
      // A layer already *Sudah* costs nothing in the Kalkulator.
      expect(calcRow.closest('li')).toHaveTextContent('✓ sudah ada · tidak dihitung');

      // Strategi's Rincian: the full need, by the layers not yet there.
      await userEvent.click(document.querySelector<HTMLElement>('[data-fna-strategy-card]')!);
      const breakdown = await screen.findByRole('dialog', { name: 'Rincian sampai tangga 2' });
      expect(breakdown).toHaveTextContent('premi lapisan yang belum ada: b 1,3 + c 2,2 jt');
      await userEvent.keyboard('{Escape}');

      await userEvent.click(stepRows().find((r) => r.getAttribute('data-fna-step-row') === 'protection')!);
      const sheet = await screen.findByRole('dialog', { name: 'Proteksi penghasilan & jiwa' });
      expect(sheet.querySelector('[data-fna-basis]')).toHaveTextContent(/^Butuh±Rp 3,5 jt \/ bulan.*b 1,3 \+ c 2,2$/);
      expect(within(sheet.querySelector('[data-fna-basis]') as HTMLElement).getByRole('button', { name: 'Cara hitung Butuh' })).toBeInTheDocument();
      expect(sheet.querySelector('[data-fna-protection-row="income"]')).toHaveTextContent(/Rp 540 jt.*±Rp 1,3 jt/);
      expect(sheet.querySelector('[data-fna-protection-row="life"]')).toHaveTextContent(/Rp 1,8 M.*±Rp 2,2 jt/);
      expect(sheet).toHaveTextContent('Total premi±Rp 3,5 jt');
      expect(sheet.querySelector('[data-fna-protection-line]')).toHaveTextContent('Mulai dari b Penghasilan (±Rp 1,3 jt), lalu c Jiwa. Cukup atau tidak, lihat Kalkulator.');
      expect(document.body).not.toHaveTextContent(/anggaran/i);
    });
  });

  describe('P19.44-T3 money short, the emergency fund and the Kalkulator (P0-4, P0-5, P0-7)', () => {
    it('P19.44-T3 AC-2 DEWI above her target: Lebih Rp 72 jt in green, the bar at 100% with +92% di atas target — never Kurang Rp −72 jt', async () => {
      show(DEWI, 'hasil');
      await result();
      expect(findingRow('emergency')).toHaveAttribute('aria-label', 'Dana darurat: lihat detail — Lebih Rp 72 jt');
      expect(document.querySelector('[data-fna-gap="emergency"]')).toHaveClass('text-success');
      expect(findingRow('emergency').closest('li')).toHaveTextContent('Ada 11 dari 6 bulan');
      await userEvent.click(findingRow('emergency'));
      const sheet = await screen.findByRole('dialog', { name: '1 · Dana darurat' });
      // The bar capped at 100% — never 192% — with the small *+92% di atas target* under it.
      expect(within(sheet).getByText('100%')).toBeInTheDocument();
      const fills = [...sheet.querySelectorAll<HTMLElement>('span[style*="width"]')].map((el) => el.style.width).filter((w) => w.endsWith('%'));
      expect(fills).toContain('100%');
      expect(fills.every((w) => parseFloat(w) <= 100)).toBe(true);
      expect(sheet.querySelector('[data-fna-above]')).toHaveTextContent('+92% di atas target');
      expect(sheet).toHaveTextContent('Lebih Rp 72 jt');
      expect(sheet).toHaveTextContent('Uang di tabungan biasa kalah dengan inflasi.');
      expect(sheet).toHaveTextContent('Simpan Rp 78 jt di tabungan / RDPU. Pindahkan Rp 72 jt ke dana pendidikan.');
      expect(sheet).not.toHaveTextContent(/Kurang Rp [−-]|192%/);
    });

    it('P19.44-T3 AC-3 DEWI Pindahkan kelebihan dana darurat: the line, the options, and nothing moves until Pakai saran ini', async () => {
      const { calls } = show(DEWI, 'hasil', {
        'POST /fna/calculate': (call) => ({ body: (call.body as { plan: FnaPlan }).plan.emergencyMove === 'goals' ? DEWI_MOVED_CALC : DEWI_CALC }),
      });
      await result();
      const row = () => stepRows().find((r) => r.getAttribute('data-fna-step-row') === 'extra')!;
      expect(row()).toHaveAttribute('aria-label', 'Pindahkan kelebihan dana darurat: lihat pilihan — Rp 72 jt ke dana pendidikan → Rp 1,9 jt jadi Rp 1,3 jt / bulan');
      expect(screen.getByText('Rp 72 jt ke dana pendidikan → Rp 1,9 jt jadi Rp 1,3 jt / bulan')).toBeInTheDocument();

      await userEvent.click(row());
      const sheet = await screen.findByRole('dialog', { name: 'Pindahkan kelebihan dana darurat' });
      expect(sheet.querySelector('[data-fna-basis]')).toHaveTextContent(/^LebihRp 72 jt.*target Rp 78 jt$/);
      expect(optionNames(sheet)).toEqual(['Ke tujuan pendidikan', 'Ke dana pensiun', 'Sebagian ke premi proteksi tahun pertama']);
      expect(optionValues(sheet)).toEqual(['1,9 jt → 1,3 jt / bln', '12,2 jt → 11,7 jt / bln', '3,9 jt → 0 jt / bln']);
      expect(sheet).toHaveTextContent('Simpan dalam bentuk yang sesuai jangka waktu tujuan (< 3 th deposito / RDPU / SBN; 3–5 th obligasi / RD pendapatan tetap; > 5 th RD saham / campuran).');
      const choices = within(within(sheet).getByRole('radiogroup', { name: 'Pindahkan kelebihan dana darurat' }));
      expect(choices.getByRole('radio', { name: /^Ke tujuan pendidikan/ })).toHaveAttribute('aria-checked', 'true');

      // A choice alone moves nothing.
      await userEvent.click(choices.getByRole('radio', { name: /^Ke dana pensiun/ }));
      await userEvent.click(choices.getByRole('radio', { name: /^Ke tujuan pendidikan/ }));
      await new Promise((r) => setTimeout(r, 400));
      expect(posted(calls).every((b) => b.plan.emergencyMove === null)).toBe(true);

      await userEvent.click(within(sheet).getByRole('button', { name: 'Pakai saran ini' }));
      await waitFor(() => expect(posted(calls).at(-1)!.plan.emergencyMove).toBe('goals'));
      await waitFor(() => expect(row().getAttribute('aria-label')).toMatch(/ · dipakai$/));
      expect(within(sheet).getByRole('button', { name: 'Dipakai' })).toBeDisabled();
      expect(within(sheet).getByRole('button', { name: 'Jangan pakai' })).toBeInTheDocument();
    });

    it('P19.44-T3 AC-4 BUDI, money short: red Fokus sekarang: 0 · Alur uang, Minus Rp 1 jt / bln, Langkah 0 first, Dana darurat awal 1 bulan', async () => {
      show(BUDI_CASE, 'hasil');
      await result();
      const focus = document.querySelector<HTMLElement>('[data-fna-focus="0"]')!;
      expect(focus).toHaveTextContent('Fokus sekarang:0 · Alur uang');
      expect(within(focus).getByText('0 · Alur uang')).toHaveClass('text-alert');
      expect(screen.queryByText('Tangga 1')).toBeNull();
      const strip = document.querySelector('[data-fna-strip]')!;
      expect(strip).toHaveAttribute('data-fna-strip', 'minus');
      expect(strip).toHaveTextContent('Minus Rp 1 jt / bln');
      expect(strip).toHaveClass('bg-pill-red');
      expect(document.body).not.toHaveTextContent('Perlu dicek');
      expect(findingRow('cashflow')).toHaveAttribute('aria-label', 'Alur uang: lihat detail — Kurang Rp 1 jt/bln');

      expect(stepRows().map((r) => r.getAttribute('data-fna-step-row'))).toEqual(['cashflow', 'starter', 'protection', 'goals', 'pension']);
      const [zero, starter] = stepRows();
      expect(zero).toHaveAttribute('aria-label', 'Atur ulang cicilan & pengeluaran: lihat pilihan — Cicilan 42% → maks 30% (Rp 3,6 jt)');
      expect(zero.closest('li')!.querySelector('[aria-hidden="true"]')).toHaveTextContent('1');
      expect(zero.closest('li')!.querySelector('[aria-hidden="true"]')).toHaveClass('bg-pill-red');
      expect(starter).toHaveAttribute('aria-label', 'Dana darurat awal 1 bulan: lihat pilihan — Rp 13 jt · kurang Rp 8 jt');
      expect(document.body).not.toHaveTextContent(/Sisihkan Rp 6,1 jt/);

      await userEvent.click(zero);
      const sheet = await screen.findByRole('dialog', { name: 'Atur ulang cicilan & pengeluaran' });
      expect(sheet.querySelector('[data-fna-basis]')).toHaveTextContent(/^Cicilan42%.*maks 30% · Rp 3,6 jt$/);
      expect(optionNames(sheet)).toEqual(['Lunasi cicilan terkecil dulu · Kendaraan', 'Perpanjang tenor / refinance · KPR', 'Potong 1–2 pengeluaran rutin']);
      expect(optionValues(sheet)).toEqual(['+Rp 1,5 jt / bln sisa', '+Rp 1,4 jt / bln sisa', '+Rp 2,2 jt / bln sisa']);
      expect(within(sheet).getByText('Target: cicilan ≤ 30% dan sisa ≥ 10%.')).toBeInTheDocument();
      await userEvent.keyboard('{Escape}');

      await userEvent.click(starter);
      const fund = await screen.findByRole('dialog', { name: 'Dana darurat awal 1 bulan' });
      expect(fund).toHaveTextContent('Target Rp 13 jt');
      expect(fund).toHaveTextContent('1 × Rp 13 jt (hidup + cicilan), target penuh kembali setelah proteksi');
    });

    it('P19.44-T3 AC-5 BUDI’s Kalkulator below zero: sisa −1 jt in red, Dibagi Rp 0 jt dari −Rp 1 jt, a red Minus 1 jt — never Pas ✓', async () => {
      show(BUDI_CASE, 'hasil');
      await result();
      expect(document.querySelector('[data-fna-calc-line]')).toHaveTextContent('Hidup 8 jt 67% · Cicilan 5 jt 42% · sisa −1 jt');
      expect(document.querySelector('[data-fna-calc-spare]')).toHaveTextContent('−1 jt');
      expect(document.querySelector('[data-fna-calc-spare]')).toHaveClass('text-alert');
      const divided = document.querySelector<HTMLElement>('[data-fna-calc-divided]')!;
      expect(divided).toHaveTextContent('Dibagi Rp 0 jt dari −Rp 1 jt');
      expect(within(divided).getByText('Minus 1 jt')).toHaveClass('bg-pill-red');
      expect(divided).not.toHaveTextContent(/Pas ✓|Sisa /);
      expect(screen.queryByText('Pas ✓')).toBeNull();
    });
  });

  describe('P19.44-T4 questions that capture a real client (P0-10)', () => {
    it('R4 (14 Dec) − Cicilan is one table: KPR · Kendaraan · Kartu kredit & paylater, Per bulan and Sisa utang in jt; the total worked out', async () => {
      show(KARTIKA, 'pertanyaan');
      await questions();
      expect([...document.querySelectorAll('[data-fna-installment]')].map((r) => r.getAttribute('data-fna-installment'))).toEqual(['mortgage', 'vehicle', 'card']);
      const table = document.querySelector('[data-fna-installments]')!;
      expect(table).toHaveTextContent(/^− CicilanPer bulanSisa utang/);
      expect(document.querySelector('[data-fna-installment-total]')).toHaveTextContent('Total cicilan3 jt');
      expect(screen.getByRole('textbox', { name: 'KPR: per bulan' })).toHaveValue('3');
      for (const name of ['Kendaraan', 'Kartu kredit & paylater']) {
        for (const column of ['per bulan', 'sisa utang']) {
          const box = screen.getByRole('textbox', { name: `${name}: ${column}` });
          expect(box).toHaveValue('');
          expect(box).toHaveAttribute('placeholder', '–');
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

    it('P19.44-T4 AC-1, AC-2 Ada asuransi jiwa kredit? stands under the KPR once it has an amount; Properti takes a sisa utang', async () => {
      const { calls } = show(KARTIKA, 'pertanyaan');
      await questions();
      const cover = () => screen.queryByRole('radiogroup', { name: 'Ada asuransi jiwa kredit?' });
      expect(within(cover()!).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Sudah', 'Belum', 'Tidak tahu']);
      expect(within(cover()!).getByRole('radio', { name: 'Sudah' })).toHaveAttribute('aria-checked', 'true');
      expect(document.querySelector('[data-fna-installment="mortgage"]')!.contains(cover())).toBe(true);

      const kpr = screen.getByRole('textbox', { name: 'KPR: per bulan' });
      await userEvent.clear(kpr);
      expect(cover()).toBeNull();
      await waitFor(() => expect(posted(calls).at(-1)!.answers.cashflow.installments.mortgage.amountMinor).toBeNull());
      await userEvent.type(kpr, '2');
      expect(cover()).not.toBeNull();
      await waitFor(() => expect(posted(calls).at(-1)!.answers.cashflow.installments.mortgage.amountMinor).toBe(200_000_000));

      expect(screen.getByRole('textbox', { name: 'Properti' })).toHaveValue('900');
      expect(screen.getByRole('textbox', { name: 'Properti: sisa utang' })).toHaveAttribute('placeholder', 'sisa utang');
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
    it('P19.44-T6 AC-3 STEFAN: Lebih Rp 260 jt moved to the DP goal, c Belum perlu, b ± perkiraan, Semua kebutuhan tertutup ✓ with Sisa 2,4 jt, Tangga 4 Sudah cukup', async () => {
      show(STEFAN, 'hasil');
      await result();
      expect(findingRow('emergency')).toHaveAttribute('aria-label', 'Dana darurat: lihat detail — Rp 260 jt dipindah ke dana DP rumah kedua');
      expect(stepRows().map((r) => r.getAttribute('data-fna-step-row'))).toEqual(['extra', 'protection', 'pension']);
      expect(stepRows()[0]).toHaveAttribute('aria-label', 'Pindahkan kelebihan dana darurat: lihat pilihan — Rp 260 jt ke dana dp rumah kedua → Rp 13,9 jt jadi Rp 6,7 jt / bulan · dipakai');
      expect(within(screen.getByRole('group', { name: 'Mau sampai tangga mana?' })).getByRole('button', { pressed: true })).toHaveTextContent('Tangga 4');
      expect(document.querySelector('[data-fna-strategy-card]')).toHaveAttribute('aria-label', 'Supaya sampai Pensiun, tambah penghasilan Sudah cukup — Lihat rincian');
      const divided = document.querySelector<HTMLElement>('[data-fna-calc-divided]')!;
      expect(divided).toHaveTextContent('Dibagi Rp 57,6 jt dari Rp 60 jt');
      expect(within(divided).getByText('Sisa 2,4 jt')).toHaveClass('bg-pill-green');
      expect(document.querySelector('[data-fna-calculator-footer]')).toHaveAttribute('data-fna-calculator-footer', 'covered');
      expect(document.querySelector('[data-fna-calculator-footer]')).toHaveTextContent('Semua kebutuhan tertutup ✓');

      await userEvent.click(stepRows()[1]);
      const sheet = await screen.findByRole('dialog', { name: 'Proteksi penghasilan' });
      expect(sheet.querySelector('[data-fna-protection-row="life"]')).toBeNull();
      const income = sheet.querySelector('[data-fna-protection-row="income"]')!;
      expect(income).toHaveTextContent('±Rp 10,5 jt');
      expect(income.querySelector('[data-fna-above-table]')).toHaveTextContent('± perkiraan · di atas tabel, perlu cek underwriting');
    });
  });

  describe('axe on P0’s new states', () => {
    const clean = async () => expect((await axe(document.body, { rules: { 'color-contrast': { enabled: false } } })).violations).toEqual([]);

    it('BUDI’s ③ — the red header, the minus strip, Langkah 0 — and its options sheet', async () => {
      show(BUDI_CASE, 'hasil', {}, true);
      await result();
      await clean();
      await userEvent.click(stepRows()[0]);
      await screen.findByRole('dialog', { name: 'Atur ulang cicilan & pengeluaran' });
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
