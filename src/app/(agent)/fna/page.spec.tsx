import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import AgentLayout from '@/app/(agent)/layout';
import { makeMe, renderInIndonesian, renderInLayout, stubFetch } from '@test/harness';
import { FNA_PERMISSIONS } from '@test/fna-fixtures';
import { SHELL } from '@test/proposal-fixtures';
import FnaPage from './page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/fna',
  useSearchParams: () => new URLSearchParams(''),
  useParams: () => ({}),
}));

const RINA = makeMe({
  membership: { membershipId: 'mem-rina', kpmId: 'kpm-1', orgLevelCode: 'AGENT', hierarchyRole: 'agent', status: 'active', isKpmOwner: false, isKpmAdmin: false, directCount: 0 },
  permissions: FNA_PERMISSIONS,
});

/**
 * **`/fna` — *Mau mulai dari mana?*** (P19.39-T1 AC-1; ADR-0298 §1; R8 *Update 27 Nov (fields + entry)*): the title in
 * full, two cards — *Analisa untuk klien* (to ① *Klien*) and *Kalkulator alokasi* (the calculator alone) — and no call of
 * its own. The sign that stood here is gone.
 */
describe('/fna, where to start (P19.39-T1)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('P19.39-T1 AC-1 the title in full and the two cards, each a link; nothing fetched', async () => {
    const { calls } = stubFetch({ ...SHELL });
    renderInLayout(AgentLayout, <FnaPage />, { me: RINA });
    expect(await screen.findByRole('heading', { level: 1, name: 'Financial Needs Analysis' })).toBeInTheDocument();
    expect(screen.getByText('Where do you want to start?')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Analysis for a client/ })).toHaveAttribute('href', '/fna/analisa');
    expect(screen.getByRole('link', { name: /Allocation calculator/ })).toHaveAttribute('href', '/fna/kalkulator');
    expect(document.body.textContent).not.toMatch(/\bFNA\b/);
    expect(calls.filter((c) => c.url.includes('/fna'))).toEqual([]);
    const results = await axe(document.body, { rules: { 'color-contrast': { enabled: false } } });
    expect(results.violations).toHaveLength(0);
  });

  it('P19.39-T1 AC-1 in Indonesian, the stop motion’s words', async () => {
    stubFetch({ ...SHELL });
    renderInIndonesian(<FnaPage />, { me: RINA });
    expect(await screen.findByText('Mau mulai dari mana?')).toBeInTheDocument();
    expect(screen.getByText('Analisa untuk klien')).toBeInTheDocument();
    expect(screen.getByText('3 langkah · hasil disimpan di lead')).toBeInTheDocument();
    expect(screen.getByText('Kalkulator alokasi')).toBeInTheDocument();
    expect(screen.getByText('Langsung hitung · tanpa pilih klien')).toBeInTheDocument();
  });
});
