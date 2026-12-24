import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { atWidth, makeMe, renderWithSession, stubFetch } from '@test/harness';
import { shared } from '@test/joining-fixtures';
import { AGUS_ME, dashboard, EMPTY } from '@test/unit-dashboard-fixtures';
import { UnitDashboard } from './unit-dashboard';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/unit/dashboard',
}));

const ADDER = { ...AGUS_ME, permissions: [...AGUS_ME.permissions, 'member:invite'] };
const OWNER = makeMe({
  membership: { ...AGUS_ME.membership!, membershipId: 'mem-owner', isKpmOwner: true },
  permissions: ADDER.permissions,
});
const SARIS = dashboard({ head: { membershipId: 'mem-sari', name: 'Sari Puspita', isReader: false } });

const show = (view = dashboard(), me = ADDER, forId?: string) => {
  const stub = stubFetch({ 'GET /unit/dashboard': { body: view }, 'POST /new-hires/agents': { body: { outcome: 'invited', ...shared() } } });
  renderWithSession(<UnitDashboard period="month" forId={forId} />, { me });
  return stub;
};

describe('+ Add agent on the Unit Dashboard (P18.8-T3 AC-1)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('P18.8-T3 AC-1 sits in the roster’s header beside Update production, and adds to the reader’s own unit', async () => {
    const { calls } = show();
    const header = (await screen.findByRole('heading', { name: /^Your team’s roster/ })).closest('div')!.parentElement!;
    expect(within(header).getByRole('button', { name: 'Update production' })).toBeInTheDocument();
    await userEvent.click(within(header).getByRole('button', { name: '+ Add member' }));
    // The form's module is fetched on its first opening (P18.11-T16).
    const dialog = await screen.findByRole('dialog', { name: 'Add member' });
    // The office's today, as the dashboard answered it: the day they join, said, not asked (owner, 24 Dec 2026).
    expect(within(dialog).getByText(/recorded automatically today \(8 Oct 2026\)/)).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText('Agent code'), '80777');
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Yusuf Hidayat');
    await userEvent.type(within(dialog).getByLabelText('WhatsApp number'), '0812-8077-7001');
    fireEvent.change(within(dialog).getByLabelText('Date the agent code was issued'), { target: { value: '2026-10-01' } });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add & send invite' }));
    const post = calls.find((c) => c.url.includes('/new-hires/agents'))!;
    expect(JSON.parse(post.init.body as string)).not.toHaveProperty('leaderMembershipId');
    expect(JSON.parse(post.init.body as string)).toMatchObject({ joinDate: '2026-10-08', codeIssuedOn: '2026-10-01' });
    expect(await screen.findByRole('dialog', { name: 'Invite Yusuf Hidayat' })).toBeInTheDocument();
  });

  it('P18.8-T3 AC-1 the Owner on somebody’s unit adds to that unit, named', async () => {
    const { calls } = show(SARIS, OWNER, 'mem-sari');
    await userEvent.click(await screen.findByRole('button', { name: '+ Add member' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add member to Sari Puspita’s unit' });
    await userEvent.type(within(dialog).getByLabelText('Agent code'), '80777');
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Yusuf Hidayat');
    await userEvent.type(within(dialog).getByLabelText('WhatsApp number'), '0812-8077-7001');
    fireEvent.change(within(dialog).getByLabelText('Date the agent code was issued'), { target: { value: '2026-10-01' } });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add & send invite' }));
    const post = calls.find((c) => c.url.includes('/new-hires/agents'))!;
    expect(JSON.parse(post.init.body as string)).toMatchObject({ leaderMembershipId: 'mem-sari' });
  });

  it('P18.8-T3 AC-7 a leader on a unit below their own is not offered it: their grant is their own unit', async () => {
    show(SARIS, ADDER, 'mem-sari');
    await screen.findByRole('heading', { name: /^Your team’s roster/ });
    expect(screen.queryByRole('button', { name: '+ Add member' })).not.toBeInTheDocument();
  });

  it('P18.8-T3 AC-7 nor a reader who does not hold member:invite', async () => {
    show(dashboard(), AGUS_ME);
    await screen.findByRole('heading', { name: /^Your team’s roster/ });
    expect(screen.queryByRole('button', { name: '+ Add member' })).not.toBeInTheDocument();
  });

  it('P18.8-T3 AC-1 a leader who leads nobody yet adds their first agent from the empty state', async () => {
    show(EMPTY, { ...ADDER, membership: { ...ADDER.membership!, membershipId: 'mem-rina', directCount: 0 } });
    expect(await screen.findByRole('button', { name: '+ Add member' })).toBeInTheDocument();
  });

  it('UI-009, P19.18-T1 AC-8 on a tablet too, on the roster’s title row — no status chips beside it any more', async () => {
    atWidth(800);
    show();
    const header = (await screen.findByRole('heading', { name: /^Your team’s roster/ })).parentElement!;
    expect(within(header).getByRole('button', { name: '+ Add member' })).toBeInTheDocument();
    expect(within(header).queryByRole('group', { name: 'Filter by status' })).not.toBeInTheDocument();
  });

  it('P19.18-T1 AC-8 on a phone the floating + adds an agent; no Update production — nor the + in the empty state there', async () => {
    atWidth(375);
    show();
    await screen.findByRole('heading', { name: /^Your team’s roster/ });
    const fab = screen.getByRole('button', { name: '+ Add member' });
    expect(fab).toHaveAttribute('data-unit-fab', '');
    expect(fab).toHaveClass('fixed', 'rounded-full', 'bg-primary');
    expect(screen.queryByRole('button', { name: 'Update production' })).not.toBeInTheDocument();
    await userEvent.click(fab);
    expect(await screen.findByRole('dialog', { name: 'Add member' })).toBeInTheDocument();
    cleanup();
    vi.unstubAllGlobals();
    atWidth(375);
    show(EMPTY, { ...ADDER, membership: { ...ADDER.membership!, membershipId: 'mem-rina', directCount: 0 } });
    // P19-T4 AC-3: the sample's next step is a link into User Management, never the dialog, on a phone — and, since
    // P19.8-T4 AC-11 (MOB UI-181, OD-280), no *No data yet* line above it.
    expect(await screen.findByText('Example')).toBeInTheDocument();
    expect(screen.queryByText('No data yet')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add your first agent' })).toHaveAttribute('href', '/user-management/add');
    expect(screen.queryByRole('button', { name: '+ Add member' })).not.toBeInTheDocument();
  });
});
