import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AgentLayout from '@/app/(agent)/layout';
import { makeMe, renderInLayout, stubFetch } from '@test/harness';
import { FNA_PERMISSIONS, KARTIKA_LEAD } from '@test/fna-fixtures';
import { BUDI, SHELL } from '@test/proposal-fixtures';
import FnaClientPage from './page';

const nav = vi.hoisted(() => ({ push: vi.fn(), search: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/fna/analisa',
  useSearchParams: () => new URLSearchParams(nav.search),
  useParams: () => ({}),
}));

const RINA = makeMe({
  membership: { membershipId: 'mem-rina', kpmId: 'kpm-1', orgLevelCode: 'AGENT', hierarchyRole: 'agent', status: 'active', isKpmOwner: false, isKpmAdmin: false, directCount: 0 },
  permissions: FNA_PERMISSIONS,
});

/** **`/fna/analisa` — ① Klien** (P19.39-T1 AC-1; R8 *"Lead first"*): the shared lead picker, then *Lanjut* to ② for the lead. */
describe('/fna/analisa, ① Klien (P19.39-T1)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('P19.39-T1 AC-1 the step bar Client · Questions · Result; a lead tapped and Continue opens its questions', async () => {
    stubFetch({ ...SHELL, 'GET /leads?': { body: { rows: [KARTIKA_LEAD, BUDI], total: 2, page: 1, pageSize: 50 } } });
    renderInLayout(AgentLayout, <FnaClientPage />, { me: RINA });
    expect(await screen.findByRole('list', { name: 'Financial Needs Analysis steps' })).toBeInTheDocument();
    const next = screen.getByRole('button', { name: 'Continue' });
    expect(next).toBeDisabled();
    await userEvent.click(await screen.findByRole('button', { name: /Ibu Kartika Dewanti/ }));
    await userEvent.click(next);
    expect(nav.push).toHaveBeenCalledWith('/fna/analisa/l-kartika');
  });
});
