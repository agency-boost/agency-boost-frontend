import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atWidth, makeMe, renderInIndonesian, renderWithSession, stubFetch } from '@test/harness';
import type { BillingKpmList, BillingKpmRow, BillingPrices } from '@/lib/billing';
import BillingPage from './page';

const query = { current: new URLSearchParams() };
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/admin/billing',
  useSearchParams: () => query.current,
}));

const rp = (major: number) => major * 100;
const PRICES: BillingPrices = {
  currency: 'IDR',
  pricePerLeaderMinor: rp(350_000),
  recommendation: { fromLeaders: 10, floorMinor: rp(150_000), floorAtLeaders: 400, roundingMinor: rp(100) },
  annualDiscountPct: 5, trialDays: 30, graceDays: 7, endingSoonDays: 30, daysPerMonth: 30, perDayRoundingMinor: rp(100),
  discountPercentMax: 100, noteMax: 500, kpmNameMax: 120, countMax: 10_000,
  breakEven: { policyApeMinor: rp(20_000_000), commissionPct: 20, overridingPct: 10, bonusPct: 10, incomePerPolicyMinor: rp(8_000_000) },
};

const row = (over: Partial<BillingKpmRow>): BillingKpmRow => ({
  kpmId: 'kpm-1', code: '0417', branch: 'BSD City Branch', company: { id: 'co-1', name: 'Prudential' }, kpmStatus: 'active',
  owner: { fullName: 'Wilson Tanoto', phone: '+6281234567890' }, leadersUsed: 9, maxLeaders: 10,
  rateMinor: rp(350_000), plan: 'six_months', trial: false, startDate: '2026-07-29', endDate: '2027-01-28',
  perMonthMinor: rp(3_500_000), periodTotalMinor: rp(21_000_000), graceEndsOn: null, attention: null, needsAction: false,
  discountTenths: null, agents: null, discount: null, note: null, ...over,
});
const BSD = row({});
const TANGERANG = row({
  kpmId: 'kpm-2', code: '0603', branch: 'Tangerang Branch', leadersUsed: 11, plan: 'annual', startDate: '2026-03-16',
  endDate: '2027-03-15', perMonthMinor: rp(3_325_000), periodTotalMinor: rp(39_900_000), attention: 'over', needsAction: true,
  owner: { fullName: 'Hendra Gunawan', phone: '+6281111111111' },
});
const MAGNI = row({
  kpmId: 'kpm-3', code: '1234', branch: 'Magni', leadersUsed: 1, maxLeaders: null, rateMinor: null, plan: null, trial: true,
  startDate: null, endDate: '2026-11-30', perMonthMinor: null, periodTotalMinor: null, attention: 'trial', needsAction: true, owner: null,
});
const LIST: BillingKpmList = {
  summary: { monthlyRevenueMinor: rp(6_825_000), payingKpms: 2, leadersBilled: 20, endingSoon: 1, needsAction: 2, kpms: 3 },
  rows: [TANGERANG, MAGNI, BSD],
};

const ME = makeMe({
  user: {
    id: 'u-root', email: 'superadmin@agencyboost.id', fullName: 'PLATFORM OPERATOR', preferredName: null,
    pronoun: 'they', initials: 'PO', platformRole: 'super_admin',
  },
  membership: null,
  permissions: ['kpm:list_all', 'billing:read_prices', 'billing:send_quote', 'kpm:update_subscription'],
});

const stubBilling = (over: Record<string, unknown> = {}) => stubFetch({
  '/admin/billing/prices': { body: PRICES },
  '/admin/billing/kpms': { body: LIST },
  ...over,
} as never);

/** The result card, by its name. */
const result = () => screen.getByRole('region', { name: 'Harga' });
const calculator = () => screen.findByRole('region', { name: 'Harga' });

describe('Langganan & akses (Pricing Simple)', () => {
  beforeEach(() => {
    query.current = new URLSearchParams();
    // 10:00 on 20 November 2026 in Jakarta.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-20T03:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('opens on the Kalkulator: two tabs, and the one price on one line', async () => {
    stubBilling();
    renderInIndonesian(<BillingPage />, { me: ME });
    await calculator();
    const tabs = within(screen.getByRole('navigation', { name: 'Bagian Langganan & akses' })).getAllByRole('link');
    expect(tabs.map((t) => t.textContent)).toEqual(['Kalkulator', 'Langganan per KPM']);
    expect(tabs[0]).toHaveAttribute('aria-current', 'page');
    expect(tabs.map((t) => t.getAttribute('href'))).toEqual(['/admin/billing', '/admin/billing?tab=kpm']);
    expect(screen.getByText(/agent gratis/)).toHaveTextContent('Rp 350.000 / leader / bulan · agent gratis · Tahunan hemat 5% · trial 30 hari');
  });

  it('an old link to Paket & harga opens the Kalkulator', async () => {
    query.current = new URLSearchParams('tab=harga');
    stubBilling();
    renderInIndonesian(<BillingPage />, { me: ME });
    await calculator();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('15 leaders, Tahunan, no Diskon: Harga, Hemat tahunan, the total, the tiles and Balik modal', async () => {
    stubBilling();
    renderInIndonesian(<BillingPage />, { me: ME });
    const card = await calculator();
    expect(card).toHaveTextContent('Rp 350.000/ leader / bulan');
    expect(card).toHaveTextContent('Harga (15 × Rp 350.000 × 12 bln)Rp 63.000.000');
    expect(card).toHaveTextContent('Hemat tahunan 5%− Rp 3.150.000');
    expect(card).not.toHaveTextContent('Diskon');
    expect(card).toHaveTextContent('Total 1 tahunRp 59.850.000');
    expect(card).toHaveTextContent('Rp 4.987.500per bulan');
    expect(card).toHaveTextContent('Rp 332.500per leader / bulan');
    expect(card).toHaveTextContent('Rp 11.100per leader / hari');
    const breakEven = screen.getByRole('region', { name: 'Balik modal jika 1 KPM jual tambahan' });
    expect(breakEven).toHaveTextContent('7,5 polis / tahun');
    expect(breakEven).toHaveTextContent('0,6 polis / bulan');
    expect(breakEven).toHaveTextContent('1 polis APE Rp 20 jt = Rp 8 jt untuk KPM (komisi 20% + overriding 10% + bonus 10%)');
    expect(screen.getByText('20 Nov 2026 → 19 Nov 2027')).toBeInTheDocument();
  });

  it('the spec’s example: 22 leaders, 60 agents, Diskon 12,2% — Rp 77.070.840, and agents are never billed', async () => {
    stubBilling();
    renderInIndonesian(<BillingPage />, { me: ME });
    await calculator();
    const leaders = screen.getByLabelText('Jumlah leader');
    await userEvent.clear(leaders);
    await userEvent.type(leaders, '22');
    await userEvent.click(screen.getByRole('button', { name: '+ Tambah jumlah agent' }));
    await userEvent.type(screen.getByRole('textbox', { name: /Jumlah agent/ }), '60');
    const discount = screen.getByLabelText('Diskon');
    await userEvent.clear(discount);
    await userEvent.type(discount, '12,2');
    const card = result();
    expect(card).toHaveTextContent('Diskon 12,2%');
    expect(card).toHaveTextContent('Harga (22 × Rp 350.000 × 12 bln)Rp 92.400.000');
    expect(card).toHaveTextContent('Diskon dari AgencyBoost 12,2%− Rp 11.272.800');
    expect(card).toHaveTextContent('Hemat tahunan 5%− Rp 4.056.360');
    expect(card).toHaveTextContent('Rp 77.070.840');
    expect(card).toHaveTextContent('Rp 3.600per agent / hari');
  });

  it('a Diskon in rupiah, for the whole period, reads as its percent too', async () => {
    stubBilling();
    renderInIndonesian(<BillingPage />, { me: ME });
    await calculator();
    await userEvent.click(screen.getByRole('button', { name: 'Diskon dalam rupiah, untuk satu periode' }));
    const discount = screen.getByLabelText('Diskon');
    await userEvent.clear(discount);
    await userEvent.type(discount, '3000000');
    expect(result()).toHaveTextContent('Diskon dari AgencyBoost 4,8%− Rp 3.000.000');
    expect(result()).toHaveTextContent('Rp 57.000.000');
    expect(screen.getByText('Alasan diskon')).toBeInTheDocument();
  });

  it('a Diskon past 100% or with two decimals is said under the field, and the total waits', async () => {
    stubBilling();
    renderInIndonesian(<BillingPage />, { me: ME });
    await calculator();
    const discount = screen.getByLabelText('Diskon');
    await userEvent.clear(discount);
    await userEvent.type(discount, '12,25');
    expect(await screen.findByText('Isi diskon dari 0 sampai 100%, paling banyak satu angka di belakang koma.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buat PDF' })).toBeDisabled();
  });

  it('6 bulan: no annual discount, and the end six months on', async () => {
    stubBilling();
    renderInIndonesian(<BillingPage />, { me: ME });
    await calculator();
    await userEvent.clear(screen.getByLabelText('Jumlah leader'));
    await userEvent.type(screen.getByLabelText('Jumlah leader'), '11');
    await userEvent.click(screen.getByRole('button', { name: '6 bulan' }));
    expect(screen.getByText('20 Nov 2026 → 19 Mei 2027')).toBeInTheDocument();
    expect(result()).toHaveTextContent('Total 6 bulanRp 23.100.000');
    expect(result()).not.toHaveTextContent('Hemat tahunan');
  });

  it('the bulb shows the Super Admin the recommended Diskon; Pakai fills it; WhatsApp never says it', async () => {
    stubBilling();
    renderInIndonesian(<BillingPage />, { me: ME });
    await calculator();
    expect(screen.queryByText(/Rekomendasi/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Tampilkan rekomendasi diskon' }));
    expect(screen.getByText(/Rekomendasi/)).toHaveTextContent('Rekomendasi 15 leader: 6,3%');
    const send = () => decodeURIComponent(screen.getByRole('link', { name: 'Kirim penawaran' }).getAttribute('href')!);
    expect(send()).not.toMatch(/Rekomendasi|6,3/);
    await userEvent.click(screen.getByRole('button', { name: 'Pakai' }));
    expect(screen.getByLabelText('Diskon')).toHaveValue('6,3');
    expect(screen.queryByText(/Rekomendasi/)).toBeNull();
    expect(result()).toHaveTextContent('Rp 56.079.450');
    expect(send()).toContain('Diskon dari AgencyBoost 6,3%: − Rp 3.969.000');
    expect(send()).not.toMatch(/Rekomendasi/);
  });

  it('the dates change behind Ubah; an end before the start is said, and nothing can be made', async () => {
    stubBilling();
    renderInIndonesian(<BillingPage />, { me: ME });
    await calculator();
    await userEvent.click(screen.getByRole('button', { name: 'Ubah tanggal mulai dan berakhir' }));
    expect(screen.getByLabelText('Mulai')).toHaveValue('2026-11-20');
    const end = screen.getByLabelText('Berakhir');
    expect(end).toHaveValue('2027-11-19');
    await userEvent.clear(end);
    await userEvent.type(end, '2026-11-01');
    expect(await screen.findByText('Isi tanggal berakhir yang sama dengan atau setelah tanggal mulai.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buat PDF' })).toBeDisabled();
  });

  it('Simpan ke KPM needs an existing KPM, then writes the package the server prices', async () => {
    const stub = stubBilling({ 'PUT /admin/billing/kpms/kpm-2/subscription': { body: { ...TANGERANG, maxLeaders: 11, attention: null } } });
    renderInIndonesian(<BillingPage />, { me: ME });
    await calculator();
    await userEvent.click(screen.getByRole('button', { name: 'Simpan ke KPM' }));
    expect(await screen.findByText('Pilih KPM yang sudah ada untuk menyimpannya.')).toBeInTheDocument();

    await userEvent.type(screen.getByRole('combobox', { name: 'KPM' }), 'Tange');
    await userEvent.click(screen.getByRole('option', { name: /Tangerang Branch/ }));
    // Its leaders fill in: 11.
    expect(screen.getByLabelText('Jumlah leader')).toHaveValue('11');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan ke KPM' }));
    const put = stub.calls.find((c) => c.init.method === 'PUT')!;
    expect(JSON.parse(String(put.init.body))).toEqual({
      leaders: 11, agents: null, plan: 'annual', discount: null, startDate: '2026-11-20', endDate: '2027-11-19', note: null,
    });
    expect(await screen.findByText('Tersimpan ke Tangerang Branch')).toBeInTheDocument();
  });

  it('Kirim penawaran opens WhatsApp to the Owner of the KPM picked, with the offer', async () => {
    stubBilling();
    renderInIndonesian(<BillingPage />, { me: ME });
    await calculator();
    await userEvent.type(screen.getByRole('combobox', { name: 'KPM' }), 'BSD');
    await userEvent.click(screen.getByRole('option', { name: /BSD City Branch/ }));
    const link = screen.getByRole('link', { name: 'Kirim penawaran' });
    const href = link.getAttribute('href')!;
    expect(href.startsWith('https://wa.me/6281234567890?text=')).toBe(true);
    const text = decodeURIComponent(href.split('?text=')[1]);
    expect(text).toContain('Halo Wilson Tanoto,');
    expect(text).toContain('Harga: Rp 350.000 / leader / bulan');
    // The 10 leaders paid for, Tahunan: 10 × Rp 350.000 × 12, less 5%.
    expect(text).toContain('Total 1 tahun: Rp 39.900.000');
    expect(text).toContain('Agent di bawah leader tidak ditagih.');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('Buat PDF sends the inputs and the new KPM’s name, and saves the file', async () => {
    const created = vi.fn(() => 'blob:offer');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: created, revokeObjectURL: vi.fn() }));
    const stub = stubBilling({ 'POST /admin/billing/offer': { body: new Blob(['%PDF-'], { type: 'application/pdf' }) } });
    renderInIndonesian(<BillingPage />, { me: ME });
    await calculator();
    await userEvent.click(screen.getByRole('button', { name: 'Buat PDF' }));
    expect(await screen.findByText('Pilih KPM atau tulis nama KPM baru.')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('combobox', { name: 'KPM' }), 'Serpong Branch');
    await userEvent.click(screen.getByRole('button', { name: 'Buat PDF' }));
    const post = stub.calls.find((c) => c.init.method === 'POST')!;
    expect(JSON.parse(String(post.init.body))).toMatchObject({ kpmName: 'Serpong Branch', leaders: 15, plan: 'annual', discount: null });
    await vi.waitFor(() => expect(created).toHaveBeenCalled());
  });

  it('Langganan per KPM: the summary, then a row per KPM with its pill, its bill and its button', async () => {
    query.current = new URLSearchParams('tab=kpm');
    stubBilling();
    renderInIndonesian(<BillingPage />, { me: ME });
    const list = await screen.findByRole('list', { name: 'Langganan per KPM' });
    const summary = screen.getByRole('region', { name: 'Ringkasan' });
    expect(summary).toHaveTextContent('Pendapatan per bulanRp 6.825.000setelah semua diskon');
    expect(summary).toHaveTextContent('Perlu tindakan2lewat batas · berakhir');
    const [tangerang, magni, bsd] = within(list).getAllByRole('listitem');
    expect(tangerang).toHaveTextContent('Tangerang Branch Prudential');
    expect(tangerang).toHaveTextContent('Melewati batas');
    expect(within(tangerang).getByRole('img', { name: '11 dari 10 leader dibayar terpakai' })).toBeInTheDocument();
    expect(tangerang).toHaveTextContent('Rp 39.900.000 / tahun');
    expect(within(tangerang).getByRole('button', { name: 'Tambah leader: Tangerang Branch' })).toBeInTheDocument();
    expect(magni).toHaveTextContent('Trial gratis s/d 30 Nov 2026');
    expect(within(magni).getByRole('button', { name: 'Aktifkan: Magni' })).toBeInTheDocument();
    expect(bsd).toHaveTextContent('Rp 21.000.000 / 6 bln');
    expect(within(bsd).getByRole('button', { name: 'Atur: BSD City Branch' })).toBeInTheDocument();
    expect(screen.getByText('Tidak diperpanjang 7 hari setelah berakhir = KPM otomatis ditangguhkan')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Semua 3' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('Perlu tindakan asks the server for those rows', async () => {
    query.current = new URLSearchParams('tab=kpm');
    const stub = stubBilling({ '/admin/billing/kpms?filter=needs_action': { body: { ...LIST, rows: [TANGERANG, MAGNI] } } });
    renderInIndonesian(<BillingPage />, { me: ME });
    await screen.findByRole('list', { name: 'Langganan per KPM' });
    await userEvent.click(screen.getByRole('button', { name: 'Perlu tindakan 2' }));
    await vi.waitFor(() => expect(stub.calls.some((c) => c.url.includes('filter=needs_action'))).toBe(true));
    expect(await screen.findByText('Magni')).toBeInTheDocument();
  });

  it('Tambah leader opens the calculator for that KPM, its dates kept: Simpan ke KPM writes it and the list reloads', async () => {
    query.current = new URLSearchParams('tab=kpm');
    const stub = stubBilling({ 'PUT /admin/billing/kpms/kpm-2/subscription': { body: { ...TANGERANG, attention: null } } });
    renderInIndonesian(<BillingPage />, { me: ME });
    await screen.findByRole('list', { name: 'Langganan per KPM' });
    await userEvent.click(screen.getByRole('button', { name: 'Tambah leader: Tangerang Branch' }));
    const dialog = await screen.findByRole('dialog', { name: 'Langganan Tangerang Branch' });
    expect(dialog).toHaveTextContent('Prudential · 11 leader aktif, 10 dibayar');
    expect(within(dialog).queryByRole('combobox')).toBeNull();
    expect(within(dialog).getByLabelText('Jumlah leader')).toHaveValue('11');
    expect(dialog).toHaveTextContent('16 Mar 2026 → 15 Mar 2027');
    const before = stub.calls.filter((c) => c.url.includes('/admin/billing/kpms') && (c.init.method ?? 'GET') === 'GET').length;
    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan ke KPM' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const put = stub.calls.find((c) => c.init.method === 'PUT')!;
    expect(JSON.parse(String(put.init.body))).toMatchObject({
      leaders: 11, discount: null, startDate: '2026-03-16', endDate: '2027-03-15',
    });
    await vi.waitFor(() => expect(
      stub.calls.filter((c) => c.url.includes('/admin/billing/kpms') && (c.init.method ?? 'GET') === 'GET').length,
    ).toBeGreaterThan(before));
  });

  it('Perpanjang starts the next period the day after the end; an older, lower price comes back as the gap in rupiah', async () => {
    query.current = new URLSearchParams('tab=kpm');
    const soon = row({
      kpmId: 'kpm-4', branch: 'Kelapa Gading Branch', attention: 'ending_soon', needsAction: true, plan: 'annual',
      startDate: '2025-12-01', endDate: '2026-11-30', rateMinor: rp(300_000), discountTenths: 143,
    });
    stubBilling({ '/admin/billing/kpms': { body: { ...LIST, rows: [soon] } } });
    renderInIndonesian(<BillingPage />, { me: ME });
    await screen.findByRole('list', { name: 'Langganan per KPM' });
    expect(screen.getByRole('listitem')).toHaveTextContent('Diskon 14,3%');
    await userEvent.click(screen.getByRole('button', { name: 'Perpanjang: Kelapa Gading Branch' }));
    const dialog = await screen.findByRole('dialog', { name: 'Langganan Kelapa Gading Branch' });
    expect(dialog).toHaveTextContent('1 Des 2026 → 30 Nov 2027');
    // (350.000 − 300.000) × 10 leaders × 12 months: the price it paid, to the rupiah, less the annual 5%.
    expect(within(dialog).getByLabelText('Diskon')).toHaveValue('6.000.000');
    const price = within(dialog).getByRole('region', { name: 'Harga' });
    expect(price).toHaveTextContent('Diskon 14,3%');
    expect(price).toHaveTextContent('Rp 34.200.000');
  });

  it('a Diskon too small for a percent is named without 0%: on the card, in the row', async () => {
    query.current = new URLSearchParams('tab=kpm');
    const tiny = row({ rateMinor: rp(349_900), discountTenths: 0 });
    stubBilling({ '/admin/billing/kpms': { body: { ...LIST, rows: [tiny] } } });
    renderInIndonesian(<BillingPage />, { me: ME });
    await screen.findByRole('list', { name: 'Langganan per KPM' });
    expect(screen.getByRole('listitem')).toHaveTextContent('Diskon · s/d');
    await userEvent.click(screen.getByRole('button', { name: 'Atur: BSD City Branch' }));
    const price = within(await screen.findByRole('dialog')).getByRole('region', { name: 'Harga' });
    expect(price).toHaveTextContent('Diskon dari AgencyBoost');
    expect(price).not.toHaveTextContent('0%');
  });

  it('Tambah leader takes an amount Diskon as its percent, so each leader keeps the same share', async () => {
    query.current = new URLSearchParams('tab=kpm');
    const over = row({
      branch: 'Tangerang Branch', leadersUsed: 13, attention: 'over', needsAction: true, plan: 'annual',
      discount: { type: 'amount', amountMinor: rp(1_000_000) }, discountTenths: 24,
    });
    stubBilling({ '/admin/billing/kpms': { body: { ...LIST, rows: [over] } } });
    renderInIndonesian(<BillingPage />, { me: ME });
    await screen.findByRole('list', { name: 'Langganan per KPM' });
    await userEvent.click(screen.getByRole('button', { name: 'Tambah leader: Tangerang Branch' }));
    expect(within(await screen.findByRole('dialog')).getByLabelText('Diskon')).toHaveValue('2,4');
  });

  it('a refused save is said in the dialog, and nothing closes', async () => {
    query.current = new URLSearchParams('tab=kpm');
    stubBilling({
      'PUT /admin/billing/kpms/kpm-2/subscription': {
        status: 400, body: { error: { code: 'VALIDATION_FAILED', message: 'Isi diskon.', requestId: 'r-1', details: { field: 'discount.percent' } } },
      },
    });
    renderInIndonesian(<BillingPage />, { me: ME });
    await screen.findByRole('list', { name: 'Langganan per KPM' });
    await userEvent.click(screen.getByRole('button', { name: 'Tambah leader: Tangerang Branch' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan ke KPM' }));
    expect(await within(dialog).findByText('Langganan tidak dapat disimpan.')).toBeInTheDocument();
  });

  it('every state: the prices failing says so and retries', async () => {
    stubFetch({
      '/admin/billing/prices': [
        { status: 500, body: { error: { code: 'INTERNAL_ERROR', message: 'x', requestId: 'r-2' } } },
        { body: PRICES },
      ],
      '/admin/billing/kpms': { body: LIST },
    });
    renderInIndonesian(<BillingPage />, { me: ME });
    expect(await screen.findByText('Data ini tidak dapat dimuat.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(await calculator()).toBeInTheDocument();
  });

  it('every state: no KPM yet', async () => {
    query.current = new URLSearchParams('tab=kpm');
    stubBilling({ '/admin/billing/kpms': { body: { ...LIST, rows: [], summary: { ...LIST.summary, kpms: 0 } } } });
    renderInIndonesian(<BillingPage />, { me: ME });
    expect(await screen.findByText('Belum ada KPM.')).toBeInTheDocument();
  });

  it('on a phone: the result first, then the form; the tabs still two', async () => {
    atWidth(375);
    stubBilling();
    renderInIndonesian(<BillingPage />, { me: ME });
    const card = await calculator();
    const tabs = within(screen.getByRole('navigation', { name: 'Bagian Langganan & akses' })).getAllByRole('link');
    expect(tabs).toHaveLength(2);
    const leaders = screen.getByLabelText('Jumlah leader');
    expect(card.compareDocumentPosition(leaders) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('reads in English for a reader who chose it', async () => {
    stubBilling();
    renderWithSession(<BillingPage />, { me: ME });
    expect(await screen.findByRole('button', { name: 'Create PDF' })).toBeInTheDocument();
  });
});
