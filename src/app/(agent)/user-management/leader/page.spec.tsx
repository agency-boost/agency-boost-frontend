import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AgentLayout from '@/app/(agent)/layout';
import { makeMe, renderInLayout, stubFetch } from '@test/harness';
import FindLeaderPage from './page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/user-management/leader',
}));

const JOINER = makeMe({
  membership: {
    membershipId: 'mem-me', kpmId: 'kpm-1', orgLevelCode: 'AGENT', hierarchyRole: 'agent',
    isKpmOwner: false, isKpmAdmin: false, status: 'active', directCount: 0,
  },
  permissions: ['leader:search_directory', 'leader_request:create', 'leader_request:cancel'],
});

const NO_OFFICE = {
  kpmId: null, kpmLabel: null, registeredAt: null,
  leaderMembershipId: null, leaderName: null, status: 'none', pendingRequestTo: null,
};
const REGISTERED = {
  ...NO_OFFICE,
  kpmId: 'kpm-1', kpmLabel: 'Prudential — KPM 0417 · BSD City Branch', status: 'pending',
};
const LEADERS = [
  { membershipId: 'mem-ab', fullName: 'Wilson Tanoto', role: 'ab', orgLevelCode: 'AB', isCurrentLeader: false, requestSent: false },
  { membershipId: 'mem-aab', fullName: 'Dewi Lestari', role: 'aab', orgLevelCode: 'AAB', isCurrentLeader: false, requestSent: false },
];
/** A letter typed into *Cari leader Anda* — nothing is asked before one (ADR-0291 §3). */
const typeLetter = async (q = 'w') => userEvent.type(await screen.findByLabelText('Search by name'), q);

describe('find your leader (P3-T3)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('AC-2: refuses to search until an office is registered, and says why', async () => {
    stubFetch({ '/join/me': { body: NO_OFFICE } });
    renderInLayout(AgentLayout, <FindLeaderPage />, { me: makeMe({ membership: null }) });

    expect(await screen.findByText('Register an office first')).toBeInTheDocument();
    expect(screen.queryByLabelText('Search by name')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Register KPM' })).toHaveAttribute(
      'href',
      '/user-management/kpm',
    );
  });

  it('P19.32-T2 AC-1 Cari leader Anda: nothing listed and nothing asked until a letter is typed', async () => {
    const { calls } = stubFetch({ '/join/me': { body: REGISTERED }, '/join/leaders': { body: LEADERS } });
    renderInLayout(AgentLayout, <FindLeaderPage />, { me: JOINER });

    expect(await screen.findByRole('heading', { level: 2, name: 'Search for your leader' })).toBeInTheDocument();
    expect(screen.getByText("They'll need to approve.")).toBeInTheDocument();
    expect(calls.some((c) => c.url.includes('/join/leaders'))).toBe(false);
    expect(screen.queryByText('Wilson Tanoto')).not.toBeInTheDocument();
  });

  it('P19.32-T2 AC-1 a letter: the leaders the server answers, the label and the NAME — never a count of their unit — each with Ask', async () => {
    const { calls } = stubFetch({ '/join/me': { body: REGISTERED }, '/join/leaders': { body: LEADERS } });
    renderInLayout(AgentLayout, <FindLeaderPage />, { me: JOINER });

    await typeLetter('d');
    await vi.waitFor(() => expect(calls[calls.length - 1].url).toContain('q=d'));
    expect(await screen.findByText('Wilson Tanoto')).toBeInTheDocument();
    expect(screen.getByText('Dewi Lestari')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Ask' })).toHaveLength(2);
    expect(screen.queryByText(/in their unit|No unit yet/)).not.toBeInTheDocument();
  });

  it('P19.32-T2 AC-1 Minta: the request goes, Request sent ✓, and the search gives way to Menunggu persetujuan <LEADER> with Cancel', async () => {
    const { calls } = stubFetch({
      '/join/me': { body: REGISTERED },
      '/join/leaders': { body: LEADERS },
      '/join/leader-request': { body: { ...REGISTERED, pendingRequestTo: 'mem-ab', pendingRequestToName: 'Wilson Tanoto' } },
    });
    renderInLayout(AgentLayout, <FindLeaderPage />, { me: JOINER });

    await typeLetter();
    await userEvent.click((await screen.findAllByRole('button', { name: 'Ask' }))[0]);
    const post = calls.find((c) => c.url.includes('/join/leader-request') && c.init.method === 'POST')!;
    expect(JSON.parse(post.init.body as string)).toEqual({ leaderMembershipId: 'mem-ab' });
    expect(await screen.findByText('Request sent ✓')).toBeInTheDocument();
    const waiting = await screen.findByTestId('waiting-for-leader');
    expect(waiting).toHaveTextContent('Waiting for approval from Wilson Tanoto.');
    expect(within(waiting).getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Search by name')).not.toBeInTheDocument();
  });

  it('withdraws an outstanding request: Cancel, and the search is back', async () => {
    const { calls } = stubFetch({
      '/join/me': { body: { ...REGISTERED, pendingRequestTo: 'mem-ab', pendingRequestToName: 'Wilson Tanoto' } },
      '/join/leaders': { body: LEADERS },
      '/join/leader-request': { body: REGISTERED },
    });
    renderInLayout(AgentLayout, <FindLeaderPage />, { me: JOINER });

    await userEvent.click(within(await screen.findByTestId('waiting-for-leader')).getByRole('button', { name: 'Cancel' }));
    expect(calls.some((c) => c.url.includes('/join/leader-request') && c.init.method === 'DELETE')).toBe(true);
    expect(await screen.findByLabelText('Search by name')).toBeInTheDocument();
  });

  it('P18.8-T3 AC-6 a reader with a leader sees who it is and one line in place of the search, which is never asked', async () => {
    const { calls } = stubFetch({
      '/join/me': { body: { ...REGISTERED, status: 'active', leaderMembershipId: 'mem-ab', leaderName: 'Wilson Tanoto' } },
    });
    renderInLayout(AgentLayout, <FindLeaderPage />, { me: JOINER });

    const card = await screen.findByTestId('reporting-to');
    // UI-088: one card — whom they report to as its title, the note as 12px meta inside it, behind ⓘ on a phone.
    expect(within(card).getByText('Currently reporting to').className).not.toContain('uppercase');
    expect(within(card).getByText('Wilson Tanoto')).toBeInTheDocument();
    const note = within(card).getAllByText('Changing leader goes through your office admin.').find((el) => el.tagName === 'P')!;
    expect(note.className).toContain('text-sm');
    expect(note.className).toContain('max-md:hidden');
    expect(within(card).getByRole('button', { name: 'Changing leader goes through your office admin.' })).toBeInTheDocument();
    expect(card.className).not.toMatch(/border-l-/);
    expect(screen.queryByLabelText('Search by name')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ask' })).not.toBeInTheDocument();
    expect(calls.some((c) => c.url.includes('/join/leaders'))).toBe(false);
  });

  it('P19.32-T1 AC-1 offers no code card to anybody — invites are link-only', async () => {
    stubFetch({ '/join/me': { body: NO_OFFICE } });
    renderInLayout(AgentLayout, <FindLeaderPage />, { me: makeMe({ membership: null }) });
    await screen.findByText('Register an office first');
    expect(screen.queryByText(/code, link or QR/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Use an invite instead' })).not.toBeInTheDocument();
  });

  it('P18.8-T3 AC-6 a reader with no leader still searches, and the list is the server’s — never the reader’s own unit', async () => {
    // The exclusion is the server's (`GET /join/leaders`); the screen draws what it is served.
    stubFetch({ '/join/me': { body: REGISTERED }, '/join/leaders': { body: LEADERS } });
    renderInLayout(AgentLayout, <FindLeaderPage />, { me: JOINER });
    expect(await screen.findByLabelText('Search by name')).toBeInTheDocument();
    expect(screen.queryByText('Changing leader goes through your office admin.')).not.toBeInTheDocument();
  });

  it('searches by name, at the server', async () => {
    const { calls } = stubFetch({ '/join/me': { body: REGISTERED }, '/join/leaders': { body: LEADERS } });
    renderInLayout(AgentLayout, <FindLeaderPage />, { me: JOINER });

    await typeLetter('dewi');
    await vi.waitFor(() => expect(calls[calls.length - 1].url).toContain('q=dewi'));
  });

  it('says a search that matched none, and nothing before a letter is typed', async () => {
    stubFetch({ '/join/me': { body: REGISTERED }, '/join/leaders': { body: [] } });
    renderInLayout(AgentLayout, <FindLeaderPage />, { me: JOINER });

    await screen.findByLabelText('Search by name');
    expect(screen.queryByText('No leaders match that search.')).not.toBeInTheDocument();
    await typeLetter('zzz');
    expect(await screen.findByText('No leaders match that search.')).toBeInTheDocument();
  });

  it('surfaces a refused request rather than appearing to send it', async () => {
    stubFetch({
      '/join/me': { body: REGISTERED },
      '/join/leaders': { body: LEADERS },
      '/join/leader-request': {
        status: 422,
        body: { error: { code: 'ORG_LEADER_NOT_IN_KPM', message: 'That leader is not available in this office.', requestId: 'r-2' } },
      },
    });
    renderInLayout(AgentLayout, <FindLeaderPage />, { me: JOINER });

    await typeLetter();
    await userEvent.click((await screen.findAllByRole('button', { name: 'Ask' }))[0]);
    expect(await screen.findByRole('alert')).toHaveTextContent('not available in this office');
    // P18.7-T1 AC-6: a refusal toasts nothing.
    expect(screen.queryByText('Request sent ✓')).not.toBeInTheDocument();
  });
});

describe('P19.20-T6 AC-1 the KPM Owner on Find Your Leader', () => {
  afterEach(() => vi.unstubAllGlobals());

  const OWNER = makeMe({
    membership: {
      membershipId: 'mem-wilson', kpmId: 'kpm-1', orgLevelCode: 'AB', hierarchyRole: 'ab',
      isKpmOwner: true, isKpmAdmin: false, status: 'active', directCount: 4,
    },
    permissions: ['leader:search_directory', 'leader_request:create', 'leader_request:cancel', 'leader_request:read_inbox'],
  });

  it('P19.20-T6 AC-1 reads “You are at the top of the KPM — you have no leader”, with no search and no code to use', async () => {
    stubFetch({ '/join/requests/count': { body: { count: 0 } }, '/join/me': { body: { ...REGISTERED, status: 'active' } }, '/join/leaders': { body: LEADERS } });
    renderInLayout(AgentLayout, <FindLeaderPage />, { me: OWNER });

    expect(await screen.findByText('You are at the top of the KPM — you have no leader')).toBeInTheDocument();
    expect(screen.queryByLabelText('Search by name')).not.toBeInTheDocument();
    expect(screen.queryByText(/This office has no/)).not.toBeInTheDocument();
  });
});
