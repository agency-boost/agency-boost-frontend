import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { atWidth, renderInIndonesian, routeParams, stubFetch } from '@test/harness';
import { englishOnly, englishShown } from '@test/english-left';
import { adminCompaniesConsoleMessages } from '@/i18n/messages/admin-companies-console';
import { adminTemplateProductsMessages } from '@/i18n/messages/admin-template-products';
import { companyProductsMessages } from '@/i18n/messages/company-products';
import type { ProductDataOverview, ProductDataRow } from '@/lib/product-data';
import { PRUDENTIAL, SUPER_ADMIN } from '@test/kpm-template-fixtures';
import CompanyProductsPage from './page';
import ProductDetailsPage from './details/page';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  usePathname: () => '/admin/companies/c1/products',
}));

const row = (productId: string, code: string, name: string, over: Partial<ProductDataRow> = {}): ProductDataRow => ({
  productId, code, name, category: 'life', isSyariah: false, calcType: 'manual', lifecycle: 'active', status: 'manual',
  checkReasons: [],
  table: { state: 'none', id: null, version: null, effectiveFrom: null, effectiveTo: null, gapCount: 0, scheduledFrom: null, format: null },
  illustration: { state: 'none', blocks: 0 },
  offered: true, catalogue: 'filled', materials: { illustration: false, benefits: 0 }, ...over,
});
const OVERVIEW: ProductDataOverview = {
  company: { id: 'c1', name: 'Prudential' }, canManage: true, counters: { check: 0, manual: 3, ready: 0, withdrawn: 1 },
  lastUpdated: null, openReports: 2,
  products: [
    row('p1', 'PRUCINTA', 'PRUCinta', {
      table: { state: 'active', id: 't1', version: 3, effectiveFrom: '2026-11-26', effectiveTo: null, gapCount: 0, scheduledFrom: null, format: 'package' },
      materials: { illustration: false, benefits: 3 },
    }),
    row('p2', 'PRUTECT_CARE', 'PRUTect Care', { catalogue: 'empty' }),
    row('p3', 'PRULINK_GENERASI_BARU_PGB', 'PRULink Generasi Baru', { offered: false }),
    row('p4', 'OLD', 'Old product', { lifecycle: 'withdrawn' }),
  ],
};
const ADMIN = { ...SUPER_ADMIN, permissions: [...SUPER_ADMIN.permissions, 'product_catalog:crud', 'product_data:read', 'product_data:manage', 'product_data_grant:read', 'product_data_grant:manage'] };

function render(extra: Record<string, unknown> = {}) {
  stubFetch({
    '/admin/companies': { body: [PRUDENTIAL] },
    'GET /product-data/companies/c1/products': { body: OVERVIEW },
    ...extra,
  } as never);
  renderInIndonesian(<CompanyProductsPage params={routeParams({ companyId: 'c1' })} />, { me: ADMIN });
}

/**
 * **P19.37-T1 AC-1, AC-2, AC-4 — *Produk*, one page** (ADR-0296 §1, §2; R7; UI-257, UI-252; the stop motion's C frame 1):
 * tabs *Produk · Laporan agen · Akses*; *Aktif · Produk · Katalog & attack plan · Tabel premi · Ilustrasi & manfaat · ›*;
 * a product off greyed; *Produk baru* and *Detail lengkap* kept.
 */
describe('P19.37-T1 the company’s product page', () => {
  afterEach(() => { vi.unstubAllGlobals(); push.mockReset(); });

  it('AC-1 draws one row per product with the five columns, withdrawn left off', async () => {
    atWidth(1280);
    render();
    const table = await screen.findByRole('table', { name: 'Produk Prudential' });
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(
      ['Aktif', 'Produk', 'Katalog & attack plan', 'Tabel premi', 'Ilustrasi & manfaat', 'Produk'],
    );
    const cinta = table.querySelector('[data-row="PRUCINTA"]') as HTMLElement;
    expect(within(cinta).getByText('26 Nov 2026')).toBeInTheDocument();
    expect(within(cinta).getByText('Terisi')).toBeInTheDocument();
    expect(within(cinta).getByText('Ada')).toBeInTheDocument();
    const care = table.querySelector('[data-row="PRUTECT_CARE"]') as HTMLElement;
    expect(within(care).getAllByText('Belum ada')).toHaveLength(2);
    expect(within(care).getByText('Belum')).toBeInTheDocument();
    expect(screen.queryByText('Old product')).toBeNull();
    expect(screen.getByRole('link', { name: 'Buka PRUCinta' })).toHaveAttribute('href', '/admin/companies/c1/products/p1');
    expect(screen.getByRole('tab', { name: 'Laporan agen 2' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Akses' })).toBeInTheDocument();
  });

  it.each([1280, 375])('at %ipx draws each Aktif switch alone, as the mockup does: its name for a screen reader only (walk 19.41, finding 2)', async (width) => {
    atWidth(width);
    render();
    const cinta = await screen.findByRole('switch', { name: 'Aktif · PRUCinta' });
    const label = document.querySelector(`label[for="${cinta.id}"]`) as HTMLElement;
    expect(label).toHaveTextContent('Aktif · PRUCinta');
    expect(label).toHaveClass('sr-only');
  });

  it('AC-2 switches Aktif at once, and a product off is greyed', async () => {
    atWidth(1280);
    const sent: unknown[] = [];
    render({ 'PUT /product-data/companies/c1/products/p3/offered': ({ body }: { body: unknown }) => { sent.push(body); return { body: { productId: 'p3', offered: true } }; } });
    const pgb = await screen.findByRole('switch', { name: 'Aktif · PRULink Generasi Baru' });
    expect(pgb).not.toBeChecked();
    expect(screen.getByText('PRULink Generasi Baru')).toHaveClass('text-muted');
    await userEvent.click(pgb);
    await vi.waitFor(() => expect(sent).toEqual([{ offered: true }]));
    expect(screen.getByRole('switch', { name: 'Aktif · PRULink Generasi Baru' })).toBeChecked();
  });

  it('AC-2 puts the switch back and says why when the server refuses', async () => {
    atWidth(1280);
    render({ 'PUT /product-data/companies/c1/products/p1/offered': { status: 403, body: { error: { code: 'PERM_DENIED', message: 'Tidak boleh.' } } } });
    await userEvent.click(await screen.findByRole('switch', { name: 'Aktif · PRUCinta' }));
    expect(await screen.findByText('Tidak boleh.')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Aktif · PRUCinta' })).toBeChecked();
  });

  it('on a phone: one row per product, the states under the name, nothing sideways', async () => {
    atWidth(375);
    render();
    const list = await screen.findByRole('list', { name: 'Produk Prudential' });
    expect(within(list).getAllByRole('switch')).toHaveLength(3);
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('a reader who may only read sees the switches off-limits and no Laporan agen or Akses', async () => {
    atWidth(1280);
    stubFetch({ '/admin/companies': { body: [PRUDENTIAL] }, 'GET /product-data/companies/c1/products': { body: { ...OVERVIEW, canManage: false, openReports: null } } } as never);
    renderInIndonesian(<CompanyProductsPage params={routeParams({ companyId: 'c1' })} />, {
      me: { ...SUPER_ADMIN, permissions: [...SUPER_ADMIN.permissions, 'product_catalog:crud', 'product_data:read'] },
    });
    expect(await screen.findByRole('switch', { name: 'Aktif · PRUCinta' })).toBeDisabled();
    expect(screen.queryByRole('tab', { name: /Laporan agen/ })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Akses' })).toBeNull();
  });

  it('keeps + Produk baru, which makes a product no KPM has yet and opens its page', async () => {
    atWidth(390);
    const sent: unknown[] = [];
    render({
      'POST /admin/companies/c1/products/drafts': ({ body }: { body: unknown }) => { sent.push(body); return { status: 201, body: { id: 'p9' } }; },
    });
    await userEvent.click(await screen.findByRole('button', { name: /Produk baru/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Produk baru' });
    await userEvent.type(within(dialog).getByLabelText(/Kode produk/), 'pruwell_medical');
    await userEvent.type(within(dialog).getByLabelText('Nama produk'), 'PRUWell Medical');
    await userEvent.selectOptions(within(dialog).getByLabelText('Kategori'), 'health');
    await userEvent.click(screen.getByRole('button', { name: 'Buat produk' }));
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/admin/companies/c1/products/p9'));
    expect(sent).toEqual([{ code: 'PRUWELL_MEDICAL', name: 'PRUWell Medical', category: 'health', channel: 'conventional' }]);
  });

  it('keeps Detail lengkap, the full editor', async () => {
    atWidth(1280);
    render();
    expect(await screen.findByRole('link', { name: /Detail lengkap/ })).toHaveAttribute('href', '/admin/companies/c1/products/details');
  });

  it('passes axe in its populated state', async () => {
    atWidth(1280);
    render();
    await screen.findByText('PRUCinta');
    const rules = { 'color-contrast': { enabled: false }, region: { enabled: false } };
    expect((await axe(document.body, { rules })).violations ?? []).toHaveLength(0);
  });

  it('P18.10-T7 AC-1 in Indonesian, no English of ours is left', async () => {
    atWidth(1280);
    render();
    await screen.findByText('PRUCinta');
    expect(englishShown(document.body, englishOnly(adminCompaniesConsoleMessages, companyProductsMessages))).toEqual([]);
  });

  it('P18.10-T7 AC-1 Detail lengkap, the full editor, in Indonesian: no English left', async () => {
    atWidth(1280);
    const product = {
      id: 'p1', companyId: 'c1', code: 'PRUMAPAN', name: 'PRUMapan', tagline: 'x', channel: 'conventional', category: 'life', kind: 'base',
      attachesTo: [], currencies: ['IDR'], primaryNeeds: [], eligibleAgeBands: [], eligibleBudgetBands: [], benefits: [], differentiator: '',
      bestFor: '', defaultAttackPlan: { goodFit: '', opening: '', benefits: [], fullScript: '', objections: [], nextAction: '' }, lifecycle: 'active',
      replacedByProductId: null, activeByDefault: true, sortOrder: 1, version: 1,
    };
    stubFetch({ '/admin/companies': { body: [PRUDENTIAL] }, '/admin/companies/c1/products': { body: [product] } } as never);
    renderInIndonesian(<ProductDetailsPage params={routeParams({ companyId: 'c1' })} />, { me: ADMIN });
    await screen.findByRole('button', { name: 'PRUMapan' });
    const english = englishOnly(adminCompaniesConsoleMessages, adminTemplateProductsMessages).filter((w) => w !== 'Code');
    expect(englishShown(document.body, english)).toEqual([]);
  });
});

/** **P19.37-T3 AC-1, T1 AC-4 — *Laporan agen* and *Akses*** (R6, R7; the stop motion's C frames 8–9). */
describe('P19.37 Laporan agen and Akses', () => {
  afterEach(() => { vi.unstubAllGlobals(); push.mockReset(); });

  const REPORT = (id: string, over: Record<string, unknown> = {}) => ({
    id, product: { id: 'p1', name: 'PRUCinta' }, rateTable: { id: 't1', version: 3 }, agent: { membershipId: 'm1', name: 'Rina Wulandari' },
    kpm: { id: 'k1', code: '0417', name: 'Bandung' },
    inputs: { variant: null, plan: null, option: null, age: 36, gender: 'male', smoker: false, upMinor: 50_000_000_000, payTerm: '10', frequency: 'monthly' },
    appPremiumMinor: 55_800_000, officialPremiumMinor: 56_000_000, currency: 'IDR', hasPhoto: true, status: 'open',
    createdAt: '2026-11-28T03:00:00.000Z', resolvedAt: null, resolvedBy: null, ...over,
  });

  it('T3 AC-1 lists the reports — agent, inputs, in the app, the illustration in red where it differs — and answers Sudah benar', async () => {
    atWidth(1280);
    const resolved: unknown[] = [];
    render({
      'GET /product-data/companies/c1/premium-reports': { body: { openCount: 1, reports: [REPORT('r1'), REPORT('r2', { status: 'correct' })] } },
      'POST /product-data/companies/c1/premium-reports/r1/resolve': ({ body }: { body: unknown }) => { resolved.push(body); return { body: REPORT('r1', { status: 'correct' }) }; },
    });
    await userEvent.click(await screen.findByRole('tab', { name: 'Laporan agen 2' }));
    const table = await screen.findByRole('table', { name: 'Laporan agen' });
    const first = table.querySelector('[data-row="r1"]') as HTMLElement;
    expect(within(first).getByText('Rina Wulandari')).toBeInTheDocument();
    expect(within(first).getByText('PRUCinta · 36 th · L · Rp 500 Jt')).toBeInTheDocument();
    expect(within(first).getByText('Rp 560.000')).toHaveClass('text-alert');
    await userEvent.click(within(first).getByRole('button', { name: 'Sudah benar' }));
    await vi.waitFor(() => expect(resolved).toEqual([{ resolution: 'correct' }]));
  });

  it('T3 AC-1 Perbaiki tabel marks the report and opens that product’s Unggah', async () => {
    atWidth(1280);
    render({
      'GET /product-data/companies/c1/premium-reports': { body: { openCount: 1, reports: [REPORT('r1')] } },
      'POST /product-data/companies/c1/premium-reports/r1/resolve': { body: REPORT('r1', { status: 'fix' }) },
    });
    await userEvent.click(await screen.findByRole('tab', { name: 'Laporan agen 2' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Perbaiki tabel' }));
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/admin/companies/c1/products/p1?upload=1'));
  });

  it('T1 AC-4 Akses lists who holds Kelola data produk here, removes one, and gives access to another', async () => {
    atWidth(1280);
    const writes: string[] = [];
    render({
      'GET /admin/product-data-grants': { body: [
        { userId: 'u-maya', fullName: 'Maya Sari', email: 'm@x', kpmId: 'k1', kpmLabel: 'KPM 0417 — Bandung', role: 'admin', holds: true, companies: [{ companyId: 'c1', name: 'Prudential' }, { companyId: 'c2', name: 'AIA' }], grantedAt: '', grantedByName: null, updatedAt: '' },
        { userId: 'u-x', fullName: 'Elsewhere', email: 'x@x', kpmId: 'k2', kpmLabel: 'KPM 0900', role: 'owner', holds: true, companies: [{ companyId: 'c2', name: 'AIA' }], grantedAt: '', grantedByName: null, updatedAt: '' },
      ] },
      'PUT /admin/product-data-grants/u-maya': ({ body }: { body: unknown }) => { writes.push(`maya ${JSON.stringify(body)}`); return { body: {} }; },
      '/admin/tenant-admins': { body: [{ membershipId: 'm9', userId: 'u-hendra', fullName: 'Hendra Wijaya', email: 'h@x', initials: 'HW', kpmId: 'k3', kpmLabel: 'KPM 0555', isOwner: true, isAdmin: false, grantedAt: null }] },
      'PUT /admin/product-data-grants/u-hendra': ({ body }: { body: unknown }) => { writes.push(`hendra ${JSON.stringify(body)}`); return { body: {} }; },
    });
    await userEvent.click(await screen.findByRole('tab', { name: 'Akses' }));
    expect(await screen.findByText('Maya Sari')).toBeInTheDocument();
    expect(screen.getByText('Admin · KPM 0417 — Bandung')).toBeInTheDocument();
    expect(screen.queryByText('Elsewhere')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Cabut akses Maya Sari' }));
    await vi.waitFor(() => expect(writes).toEqual(['maya {"companyIds":["c2"]}']));
    await userEvent.click(screen.getByRole('button', { name: /Beri akses/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Beri akses ke Hendra Wijaya' }));
    await vi.waitFor(() => expect(writes).toContain('hendra {"companyIds":["c1"]}'));
  });
});
