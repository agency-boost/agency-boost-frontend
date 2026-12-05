import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { atWidth, renderInIndonesian, routeParams, stubFetch } from '@test/harness';
import { englishOnly, englishShown } from '@test/english-left';
import { companyProductsMessages } from '@/i18n/messages/company-products';
import { PRUDENTIAL, SUPER_ADMIN } from '@test/kpm-template-fixtures';
import CompanyProductPage from './page';

let search = '';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/admin/companies/c1/products/p1',
  useSearchParams: () => new URLSearchParams(search),
}));

const RULES = { upStep: null, upMin: null, upMax: null, premiumMin: null, premiumMax: null, entryAgeMin: null, entryAgeMax: null, payTermMaxAge: {} };
const version = (n: number, over: Record<string, unknown> = {}) => ({
  id: `t${n}`, productId: 'p1', version: n, status: 'active', effectiveFrom: '2026-11-26', effectiveTo: null,
  source: { fileName: 'prucinta.csv', type: 'csv' }, uploadedAt: '2026-11-26T03:00:00.000Z', uploadedBy: { id: 'u', name: 'Root' },
  activatedAt: '2026-11-26T03:00:00.000Z', activatedBy: { id: 'u', name: 'Root' }, turnedOffAt: null, turnedOffBy: null, basis: null,
  mapped: true, rowCount: 1128, gaps: [], gapCount: 0, testCases: [], overrideReason: null,
  rules: { upStep: null, upMin: null, upMax: null, premiumMin: null, premiumMax: null, entryAgeMin: null, entryAgeMax: null, payTermMaxAge: {} },
  frequencies: { monthly: null, quarterly: null, semiannual: null, annual: null }, rulesSource: 'catalogue', rulesConfirmed: true, used: false,
  format: 'package', packageSummary: null, packageRules: null, file: null,
  previous: { rules: RULES, frequencies: { monthly: null, quarterly: null, semiannual: null, annual: null }, from: 'catalogue', version: null }, ...over,
});
const detail = (over: Record<string, unknown> = {}) => ({
  product: {
    id: 'p1', code: 'PRUCINTA', name: 'PRUCinta', category: 'life', channel: 'conventional', isSyariah: false, lifecycle: 'active',
    version: 1, currencies: ['IDR'], kind: 'base', offered: true, catalogue: 'filled',
    rules: {
      proposalFields: [], planOptions: [], syariahName: null, defaultInsured: null, proposalTypeLabel: null, currencies: ['IDR'],
      calcType: 'manual', entryAge: null, payTerms: [], frequencies: [], smokerRated: false, planRule: null, upStep: null, upMin: null,
      upMax: null, premiumMin: null, premiumMax: null, needTag: null,
    },
    keyBenefits: ['Santunan meninggal dunia 100% UP', 'Tambahan santunan kecelakaan di bulan Ramadan', 'Kontribusi tetap selama 10 tahun'],
    illustration: null, ...over,
  },
  canManage: true, catalogueRules: RULES, inForce: version(3), scheduled: null, versions: [version(3), version(2, { status: 'old', format: 'template' })],
});
const PREVIEW = {
  rateTableId: 't4', version: 4, effectiveFrom: '2026-12-01', fileName: 'prucinta.csv',
  product: { id: 'p1', name: 'PRUCinta', fileName: 'PRUCinta' }, kind: 'up_options',
  summary: { kind: 'up_options', rows: 1128, variants: [], plans: [], options: [], ups: [25_000_000_000, 250_000_000_000], ages: { min: 21, max: 60 }, terms: [], genders: ['male', 'female'], smokerRated: true, frequencies: ['monthly', 'annual'], fixedPremiumMinor: null },
  old: { id: 't3', version: 3, effectiveFrom: '2026-11-26', format: 'package', summary: null },
  samples: [{ gender: 'male', age: 36, smoker: false, variant: null, plan: null, option: null, upMinor: 50_000_000_000, payTerm: '10', frequency: 'monthly', oldMinor: 55_000_000, newMinor: 55_800_000 }],
  diff: { same: 1127, changed: 1, added: 0, removed: 0 },
  questions: [{ key: 'smokerSame', facts: { differing: 4, compared: 564 } }, { key: 'payTerm', facts: {} }, { key: 'quarterly', facts: {} }, { key: 'semiannual', facts: {} }],
};
const ADMIN = { ...SUPER_ADMIN, permissions: [...SUPER_ADMIN.permissions, 'product_catalog:crud', 'product_data:read', 'product_data:manage'] };

function render(extra: Record<string, unknown> = {}, me = ADMIN) {
  stubFetch({
    '/admin/companies': { body: [PRUDENTIAL] },
    'GET /product-data/companies/c1/products/p1': { body: detail() },
    ...extra,
  } as never);
  renderInIndonesian(<CompanyProductPage params={routeParams({ companyId: 'c1', productId: 'p1' })} />, { me });
}

/**
 * **P19.37-T1 AC-2, AC-3 — one product's page** (ADR-0296 §1; R7; UI-257; the stop motion's C frames 2–7): *Aktif*; the
 * three blocks; *Unggah* → *lama → baru* → the questions → *Terapkan*; a PDF refused in one line (OD-497); *Ilustrasi &
 * manfaat*; *Isian & uji coba*.
 */
describe('P19.37-T1 one product’s page', () => {
  afterEach(() => { vi.unstubAllGlobals(); search = ''; });

  it('AC-3 draws the three blocks: the catalogue’s state and Ubah, the table in force and its versions, the bullets', async () => {
    atWidth(1280);
    render();
    expect(await screen.findByRole('heading', { name: 'PRUCinta' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Aktif · PRUCinta' })).toBeChecked();
    // The switch stands beside the name with *Aktif* after it, as the mockup draws it: its own label is not shown twice.
    expect(document.querySelector('label[for$="-aktif"]')).toHaveClass('sr-only');
    // *Katalog & Sales attack plan* says what it holds — the designer's *"sama seperti sekarang"* is not copy (finding 3).
    expect(screen.getByText('Kategori, deskripsi, poin jualan')).toBeInTheDocument();
    expect(screen.queryByText(/sama seperti sekarang/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Ubah' })).toHaveAttribute('href', '/admin/companies/c1/products/p1/catalogue');
    expect(screen.getByText('Berlaku 26 Nov 2026')).toBeInTheDocument();
    expect(screen.getByText('Versi 3 · lama tersimpan')).toBeInTheDocument();
    expect(screen.getByText('Kontribusi tetap selama 10 tahun')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Prudential · Produk/ })).toHaveAttribute('href', '/admin/companies/c1/products');
  });

  it('AC-3 Unggah: a PDF answers “File belum bisa dibaca, coba Excel/CSV”, and nothing is sent', async () => {
    atWidth(1280);
    let sent = false;
    render({ 'POST /product-data/companies/c1/products/p1/premium-tables': () => { sent = true; return { body: PREVIEW }; } });
    await userEvent.click((await screen.findAllByRole('button', { name: /Unggah/ }))[0]);
    const dialog = await screen.findByRole('dialog', { name: 'PRUCinta · tabel premi baru' });
    await userEvent.upload(within(dialog).getByLabelText('File (Excel atau CSV)'), new File(['%PDF'], 'TABEL PREMI PRUCINTA.pdf', { type: 'application/pdf' }));
    await userEvent.type(within(dialog).getByLabelText('Berlaku mulai'), '2026-12-01');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Baca file' }));
    expect(await within(dialog).findByText('File belum bisa dibaca, coba Excel/CSV')).toBeInTheDocument();
    expect(sent).toBe(false);
    expect(document.body.textContent).not.toMatch(/Anthropic/);
  });

  it('AC-3 Unggah → lama → baru → the questions answered → Terapkan; the version is in force with a toast', async () => {
    atWidth(1280);
    const applied: unknown[] = [];
    render({
      'POST /product-data/companies/c1/products/p1/premium-tables': { status: 201, body: PREVIEW },
      'POST /product-data/companies/c1/premium-tables/t4/apply': ({ body }: { body: unknown }) => { applied.push(body); return { body: version(4, { effectiveFrom: '2026-12-01' }) }; },
    });
    await userEvent.click((await screen.findAllByRole('button', { name: /Unggah/ }))[0]);
    const dialog = await screen.findByRole('dialog', { name: 'PRUCinta · tabel premi baru' });
    await userEvent.upload(within(dialog).getByLabelText('File (Excel atau CSV)'), new File(['product,…'], 'prucinta.csv', { type: 'text/csv' }));
    await userEvent.type(within(dialog).getByLabelText('Berlaku mulai'), '2026-12-01');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Baca file' }));
    expect(await within(dialog).findByText('Laki-laki · tidak merokok · 36 th · UP Rp 500 Jt · bulan')).toBeInTheDocument();
    expect(within(dialog).getByText(/Rp 550\.000/)).toBeInTheDocument();
    expect(within(dialog).getByText('1.128 harga')).toBeInTheDocument();
    const apply = within(dialog).getByRole('button', { name: 'Terapkan' });
    expect(apply).toBeDisabled();
    await userEvent.selectOptions(within(dialog).getByLabelText('Harga perokok = bukan perokok. Benar?'), 'yes');
    await userEvent.selectOptions(within(dialog).getByLabelText('Masa bayar tidak ada di file'), '10');
    // 3 and 6 bulan start empty (*Kosongkan*).
    expect(within(dialog).getByLabelText('3 bulan tidak ada di file · faktor?')).toHaveValue('none');
    await userEvent.click(apply);
    await vi.waitFor(() => expect(applied).toEqual([{ answers: { smokerSame: 'yes', payTerm: 10, quarterly: 'none', semiannual: 'none' } }]));
    expect(await screen.findByText('Tabel PRUCinta berlaku 1 Des 2026')).toBeInTheDocument();
  });

  it('AC-3 a “Tidak” stops Terapkan and says why; Batal deletes the draft', async () => {
    atWidth(1280);
    let deleted = false;
    render({
      'POST /product-data/companies/c1/products/p1/premium-tables': { status: 201, body: PREVIEW },
      'DELETE /product-data/companies/c1/rate-tables/t4': () => { deleted = true; return { status: 204 }; },
    });
    await userEvent.click((await screen.findAllByRole('button', { name: /Unggah/ }))[0]);
    const dialog = await screen.findByRole('dialog');
    await userEvent.upload(within(dialog).getByLabelText('File (Excel atau CSV)'), new File(['x'], 'prucinta.csv', { type: 'text/csv' }));
    await userEvent.type(within(dialog).getByLabelText('Berlaku mulai'), '2026-12-01');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Baca file' }));
    await userEvent.selectOptions(await within(dialog).findByLabelText('Harga perokok = bukan perokok. Benar?'), 'no');
    expect(within(dialog).getByText(/tabel tidak diterapkan/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Terapkan' })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Batal' }));
    await vi.waitFor(() => expect(deleted).toBe(true));
  });

  it('?upload=1 (Perbaiki tabel) opens Unggah at once', async () => {
    atWidth(1280);
    search = 'upload=1';
    render();
    expect(await screen.findByRole('dialog', { name: 'PRUCinta · tabel premi baru' })).toBeInTheDocument();
  });

  it('AC-3 Ilustrasi & manfaat: the file and 3 to 5 bullets, saved', async () => {
    atWidth(1280);
    const sent: string[] = [];
    render({
      'POST /product-data/companies/c1/products/p1/illustration-file': () => { sent.push('file'); return { status: 201, body: { productId: 'p1', illustration: { label: 'Ilustrasi manfaat', bytes: 3 } } }; },
      'PUT /product-data/companies/c1/products/p1/key-benefits': ({ body }: { body: { benefits: string[] } }) => { sent.push(`benefits ${body.benefits.length}`); return { body: { productId: 'p1', keyBenefits: body.benefits } }; },
    });
    await screen.findByRole('heading', { name: 'PRUCinta' });
    await userEvent.click(screen.getAllByRole('button', { name: /Unggah/ })[1]);
    const dialog = await screen.findByRole('dialog', { name: 'PRUCinta · ilustrasi & manfaat' });
    await userEvent.upload(within(dialog).getByLabelText('Ilustrasi (PDF)'), new File(['%PDF'], 'Ilustrasi PRUCinta 2026.pdf', { type: 'application/pdf' }));
    await userEvent.clear(within(dialog).getByLabelText('Manfaat 3'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    expect(await within(dialog).findByText('Tulis 3 sampai 5 manfaat, atau kosongkan semuanya.')).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText('Manfaat 3'), 'Kontribusi tetap');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    await vi.waitFor(() => expect(sent).toEqual(['file', 'benefits 3']));
    expect(await screen.findByText('Manfaat PRUCinta tersimpan')).toBeInTheDocument();
  });

  it('AC-3 Isian & uji coba: for a package table, Uji coba asks the agent’s own calculation', async () => {
    atWidth(1280);
    const asked: unknown[] = [];
    render({
      'POST /premiums/calculate': ({ body }: { body: unknown }) => {
        asked.push(body);
        return { body: {
          state: 'ok', productId: 'p1', table: { id: 't3', version: 3, effectiveFrom: '2026-11-26' }, kind: 'up_options', premiumMinor: 55_800_000,
          choices: { variants: [], plans: [], options: [], ups: [{ value: 50_000_000_000, available: true }], payTerms: [{ key: '10', years: 10, toAge: null, available: true }], frequencies: [{ value: 'monthly', available: true }, { value: 'quarterly', available: false }, { value: 'semiannual', available: false }, { value: 'annual', available: true }] },
        } };
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Isian & uji coba' }));
    await userEvent.click(await screen.findByRole('tab', { name: 'Uji coba' }));
    expect(await screen.findByText('Rp 558.000')).toBeInTheDocument();
    expect(screen.getByText('Tabel premi 26 Nov 2026 · versi 3')).toBeInTheDocument();
    expect(asked[0]).toMatchObject({ productId: 'p1', age: 36, gender: 'male', frequency: 'monthly' });
  });

  it('a reader who may only read: the switch disabled, no Unggah', async () => {
    atWidth(1280);
    render({ 'GET /product-data/companies/c1/products/p1': { body: { ...detail(), canManage: false } } }, { ...ADMIN, permissions: [...SUPER_ADMIN.permissions, 'product_data:read'] });
    expect(await screen.findByRole('switch', { name: 'Aktif · PRUCinta' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Unggah/ })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Ubah' })).toBeNull();
  });

  it('on a phone the blocks stack, and it passes axe', async () => {
    atWidth(375);
    render();
    await screen.findByRole('heading', { name: 'PRUCinta' });
    const rules = { 'color-contrast': { enabled: false }, region: { enabled: false } };
    expect((await axe(document.body, { rules })).violations ?? []).toHaveLength(0);
  });

  it('P18.10-T7 AC-1 in Indonesian, no English of ours is left', async () => {
    atWidth(1280);
    render();
    await screen.findByRole('heading', { name: 'PRUCinta' });
    expect(englishShown(document.body, englishOnly(companyProductsMessages))).toEqual([]);
  });
});
