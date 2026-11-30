import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeMe, renderWithSession, stubFetch } from '@test/harness';
import JoinPage from './page';

const replace = vi.fn();
let query = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => '/join',
  useSearchParams: () => query,
}));

/** `GET /join/invite`'s card (ADR-0291 §1): read signed out. */
const PREVIEW = {
  code: 'JOR417',
  kpmLabel: 'Prudential — KPM 00001 · KaiZen Family',
  leaderName: 'Stefan Kurniawan',
  leaderRole: 'ab',
  leaderLevelCode: 'AB',
  leaderPhotoUrl: null,
  kpmCode: '00001',
  kpmName: 'KaiZen Family',
  companyId: 'co-pru',
  companyName: 'Prudential',
};

const NEWCOMER = makeMe({ membership: null, permissions: ['join_via_code_link_qr'] });
const DEAD = { status: 410, body: { error: { code: 'ORG_INVITE_EXPIRED', message: 'That code is not valid.', requestId: 'r-1' } } };

/**
 * **A leader's link, link-only** (P19.32-T1; ADR-0291 §1, §2; UI-219, UI-220 (24 Nov); the stop motion's section A).
 */
describe('P19.32-T1 a leader’s link (UI-219, UI-220)', () => {
  afterEach(() => {
    query = new URLSearchParams();
    replace.mockClear();
    vi.unstubAllGlobals();
  });

  it('AC-1 signed out: who invites — NAME with the AB label, KPM · insurer — and the two doors; no code field anywhere', async () => {
    query = new URLSearchParams('code=JOR417');
    const { calls } = stubFetch({ '/join/invite': { body: PREVIEW } });
    renderWithSession(<JoinPage />, { me: null });

    expect(await screen.findByText('You are invited by')).toBeInTheDocument();
    const card = document.querySelector('[data-inviter-card]')!;
    expect(card).toHaveTextContent('ABStefan Kurniawan');
    expect(card).toHaveTextContent('KaiZen Family · Prudential');
    expect(screen.getByRole('link', { name: 'Create an account & join' })).toHaveAttribute('href', '/register?code=JOR417');
    expect(screen.getByRole('link', { name: 'Already have an account? Sign in' }))
      .toHaveAttribute('href', `/login?next=${encodeURIComponent('/join?code=JOR417')}`);
    expect(calls.find((c) => c.url.includes('/join/invite'))!.url).toContain('code=JOR417');
    // Link-only: nothing to type a code into, and no word of one.
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/code/i);
  });

  it('AC-1 signed in with no KPM: one tap joins, then hands off to the landing', async () => {
    query = new URLSearchParams('code=JOR417');
    const { calls } = stubFetch({
      '/join/invite': { body: PREVIEW },
      '/join/redeem': { body: { kpmId: 'kpm-1', leaderName: 'Stefan Kurniawan' } },
    });
    const { session } = renderWithSession(<JoinPage />, { me: NEWCOMER });

    await userEvent.click(await screen.findByRole('button', { name: 'Accept and join' }));
    const post = calls.find((c) => c.init.method === 'POST')!;
    expect(JSON.parse(post.init.body as string)).toEqual({ code: 'JOR417' });
    // Reload first, then hand off: the landing decides from the session, and would decide from the stale one otherwise.
    await vi.waitFor(() => expect(session.reload).toHaveBeenCalled());
    expect(replace).toHaveBeenCalledWith('/');
  });

  it('P19.10-T2 AC-3 somebody still waiting for approval joins with it too', async () => {
    query = new URLSearchParams('code=JOR417');
    stubFetch({
      '/join/invite': { body: PREVIEW },
      '/join/redeem': { body: { kpmId: 'kpm-1', leaderName: 'Stefan Kurniawan' } },
    });
    const waiting = makeMe({
      membership: {
        membershipId: 'mem-1', kpmId: 'kpm-1', orgLevelCode: 'AGENT', hierarchyRole: 'agent', status: 'pending',
        isKpmOwner: false, isKpmAdmin: false, directCount: 0,
      },
      permissions: ['join_via_code_link_qr'],
    });
    renderWithSession(<JoinPage />, { me: waiting });
    expect(await screen.findByRole('button', { name: 'Accept and join' })).toBeEnabled();
    expect(screen.queryByText(/this invite is not for you/)).not.toBeInTheDocument();
  });

  it('UI-086 refuses somebody already in an office: the message and the way back only', async () => {
    query = new URLSearchParams('code=JOR417');
    stubFetch({ '/join/invite': { body: PREVIEW } });
    renderWithSession(<JoinPage />, {
      me: makeMe({
        membership: {
          membershipId: 'mem-1', kpmId: 'kpm-1', orgLevelCode: 'AGENT', hierarchyRole: 'agent', status: 'active',
          isKpmOwner: false, isKpmAdmin: false, directCount: 0,
        },
        permissions: ['join_via_code_link_qr'],
      }),
    });
    expect(await screen.findByText(/this invite is not for you/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to your work' })).toHaveAttribute('href', '/home');
    expect(screen.queryByRole('button', { name: 'Accept and join' })).not.toBeInTheDocument();
  });

  it('AC-3 a link that opens nothing: Tautan tidak berlaku in plain words — never the code, never the server’s id', async () => {
    query = new URLSearchParams('code=TYPO99');
    stubFetch({ '/join/invite': DEAD });
    renderWithSession(<JoinPage />, { me: null });
    expect(await screen.findByText('This link is no longer valid')).toBeInTheDocument();
    expect(screen.getByText('Ask your leader for a new link.')).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('ORG_INVITE_EXPIRED');
    expect(document.body).not.toHaveTextContent('r-1');
    expect(screen.queryByRole('link', { name: 'Create an account & join' })).not.toBeInTheDocument();
  });

  it('AC-3 a link with no code at all reads as one that opens nothing, and asks the API nothing', async () => {
    const { calls } = stubFetch({});
    renderWithSession(<JoinPage />, { me: null });
    expect(await screen.findByText('This link is no longer valid')).toBeInTheDocument();
    expect(calls.some((c) => c.url.includes('/join/invite'))).toBe(false);
  });

  it('AC-3 a refusal that is not the link’s — too many openings — is said in its sentence, never its code', async () => {
    query = new URLSearchParams('code=JOR417');
    stubFetch({
      '/join/invite': { status: 429, body: { error: { code: 'AUTH_RATE_LIMITED', message: 'Too many tries. Wait 5 minutes.', requestId: 'r-9' } } },
    });
    renderWithSession(<JoinPage />, { me: null });
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/^Too many tries\. Wait 5 minutes\.$/);
    expect(alert).toHaveAttribute('data-error-code', 'AUTH_RATE_LIMITED');
  });

  it('gives a stranger no chrome, because there is no role to pick one from', () => {
    renderWithSession(<JoinPage />, { me: null });
    expect(screen.queryByRole('navigation')).toBeNull();
  });
});

describe('a leader’s invite to one person (P18.8-T3 AC-4, ADR-0170 §4), on the same card (P19.32-T1)', () => {
  const BANNER = {
    leaderName: 'Agus Prasetyo', kpm: { code: '0417', branchName: 'BSD City Branch' }, companyId: 'co-1', companyName: 'Prudential',
    agentCode: '20001', joinDate: '2026-10-27', fullName: 'Yoga Pratama', existingAccount: true, expiresAt: '2026-11-10T03:00:00.000Z',
    leaderRole: 'ab', leaderLevelCode: 'AB', leaderPhotoUrl: null,
  };
  afterEach(() => {
    query = new URLSearchParams();
    replace.mockClear();
    vi.unstubAllGlobals();
  });

  it('P18.8-T3 AC-4 shows who invites and accepts with one button, then goes to the landing', async () => {
    query = new URLSearchParams('invite=kpm-1.secret');
    const reload = vi.fn(async () => undefined);
    const { calls } = stubFetch({
      '/invites/kpm-1.secret/accept': { body: { kpmId: 'kpm-1', leaderName: 'Agus Prasetyo' } },
      '/invites/kpm-1.secret': { body: BANNER },
    });
    renderWithSession(<JoinPage />, { me: NEWCOMER, reload });
    expect(await screen.findByText('You are invited by')).toBeInTheDocument();
    expect(document.querySelector('[data-inviter-card]')).toHaveTextContent('BSD City Branch · Prudential');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Accept and join' }));
    expect(calls.some((c) => c.url.endsWith('/invites/kpm-1.secret/accept') && c.init.method === 'POST')).toBe(true);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(reload).toHaveBeenCalled();
  });

  it('P18.8-T3 AC-4 signed out, an account that exists signs in and comes back; a new person gets the two doors', async () => {
    query = new URLSearchParams('invite=kpm-1.secret');
    stubFetch({ '/invites/kpm-1.secret': { body: BANNER } });
    const { unmount } = renderWithSession(<JoinPage />, { me: null });
    expect(await screen.findByRole('link', { name: 'Sign in to accept' }))
      .toHaveAttribute('href', `/login?next=${encodeURIComponent('/join?invite=kpm-1.secret')}`);
    expect(screen.queryByRole('link', { name: 'Create an account & join' })).not.toBeInTheDocument();
    unmount();
    vi.unstubAllGlobals();

    stubFetch({ '/invites/kpm-1.secret': { body: { ...BANNER, existingAccount: false } } });
    renderWithSession(<JoinPage />, { me: null });
    expect(await screen.findByRole('link', { name: 'Create an account & join' })).toHaveAttribute('href', '/register?invite=kpm-1.secret');
    expect(screen.getByRole('link', { name: 'Already have an account? Sign in' })).toBeInTheDocument();
  });

  it('P18.8-T3 AC-4 a refusal — somebody already in an office — is said in the server’s words', async () => {
    query = new URLSearchParams('invite=kpm-1.secret');
    stubFetch({
      '/invites/kpm-1.secret/accept': {
        status: 409,
        body: { error: { code: 'ORG_AGENT_ALREADY_TAGGED', message: 'You already belong to an office, so this invite cannot add you.', requestId: 'r' } },
      },
      '/invites/kpm-1.secret': { body: BANNER },
    });
    renderWithSession(<JoinPage />, { me: NEWCOMER });
    await userEvent.click(await screen.findByRole('button', { name: 'Accept and join' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/^You already belong to an office, so this invite cannot add you\.$/);
    expect(replace).not.toHaveBeenCalled();
  });

  it('P19.32-T1 AC-3 a link that opens nothing reads Tautan tidak berlaku', async () => {
    query = new URLSearchParams('invite=kpm-1.secret');
    stubFetch({
      '/invites/kpm-1.secret': { status: 404, body: { error: { code: 'NOT_FOUND', message: 'This invite was already used.', requestId: 'r' } } },
    });
    renderWithSession(<JoinPage />, { me: NEWCOMER });
    expect(await screen.findByText('This link is no longer valid')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept and join' })).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('NOT_FOUND');
  });
});
