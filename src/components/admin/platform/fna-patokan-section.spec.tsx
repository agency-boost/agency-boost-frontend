import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { makeMe, renderWithSession, stubFetch } from '@test/harness';
import { PATOKAN } from '@test/fna-fixtures';
import { FnaPatokanSection } from './fna-patokan-section';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/admin/platform/settings',
  useSearchParams: () => new URLSearchParams(),
}));

const ME = makeMe({
  user: { id: 'u-root', email: 'superadmin@agencyboost.id', fullName: 'PLATFORM OPERATOR', preferredName: null, pronoun: 'they', initials: 'PO', platformRole: 'super_admin' },
  membership: null,
  permissions: ['platform_settings:read', 'platform_settings:update'],
});
const BOUNDS = Object.fromEntries(Object.keys(PATOKAN).map((k) => [k, { min: 0, max: 100, step: 1 }]));
const VIEW = { values: PATOKAN, defaults: PATOKAN, bounds: BOUNDS, updatedAt: null };

/**
 * **Pengaturan platform › Patokan Financial Needs Analysis** (P19.39-T2 AC-2; ADR-0298 §4; R8; *since P19.44*, T0 AC-3 and
 * T2 AC-7, ADR-0304): every patokan with its unit and default — eighteen, the *proteksi 10%* budget and the self-employed
 * maximum gone, *Sudah pensiun*'s months, *Dana darurat awal* and the new KPR's rate added; *Simpan* sends only what
 * changed; a refusal is shown under the field the server names.
 */
describe('Patokan Financial Needs Analysis (P19.39-T2 AC-2)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists the eighteen patokan with their values and sends only the one changed', async () => {
    const { calls } = stubFetch({
      'GET /admin/platform/fna-patokan': { body: VIEW },
      'PUT /admin/platform/fna-patokan': { body: { ...VIEW, values: { ...PATOKAN, livingMaxPct: 55 }, updatedAt: '2026-11-30T03:00:00.000Z' } },
    });
    renderWithSession(<FnaPatokanSection />, { me: ME });
    const living = await screen.findByLabelText('Living costs, at most');
    expect(living).toHaveValue('50');
    expect(screen.getAllByRole('textbox')).toHaveLength(18);
    expect(screen.getByLabelText('Investment return')).toHaveValue('7');
    // P19.44 (ADR-0304): the months by *Pekerjaan*, the starter fund and the new KPR's rate, each the server's value.
    expect(screen.getByLabelText('Emergency fund · own business')).toHaveValue('9');
    expect(screen.getByLabelText('Emergency fund · retired')).toHaveValue('6');
    expect(screen.getByLabelText('Starter emergency fund (money short)')).toHaveValue('1');
    expect(screen.getByLabelText('New mortgage interest')).toHaveValue('8');
    // T2 AC-7: no premium budget, and no self-employed maximum, anywhere in the form.
    expect(screen.queryByText(/premium budget/i)).toBeNull();
    expect(screen.queryByText(/own business, (from|to)/)).toBeNull();
    await userEvent.clear(living);
    await userEvent.type(living, '55');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init.method === 'PUT')).toBe(true));
    expect(JSON.parse(String(calls.find((c) => c.init.method === 'PUT')!.init.body))).toEqual({ values: { livingMaxPct: 55 } });
    expect(await screen.findByText('Rules of thumb saved')).toBeInTheDocument();
    expect((await axe(document.body, { rules: { 'color-contrast': { enabled: false } } })).violations).toHaveLength(0);
  });

  it('a refusal is written under the field the server names', async () => {
    stubFetch({
      'GET /admin/platform/fna-patokan': { body: VIEW },
      'PUT /admin/platform/fna-patokan': { status: 400, body: { error: { code: 'VALIDATION_FAILED', message: 'One of the rules of thumb is outside what it can be.', details: { field: 'livingMaxPct' } } } },
    });
    renderWithSession(<FnaPatokanSection />, { me: ME });
    const living = await screen.findByLabelText('Living costs, at most');
    await userEvent.clear(living);
    await userEvent.type(living, '95');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findAllByText('One of the rules of thumb is outside what it can be.')).not.toHaveLength(0);
    expect(living).toHaveAttribute('aria-invalid', 'true');
  });
});
