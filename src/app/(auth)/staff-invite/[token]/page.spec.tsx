import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { englishOnly, englishShown } from '@test/english-left';
import { staffInviteMessages } from '@/i18n/messages/staff-invite';
import { makeMe, renderInIndonesian, renderWithSession, routeParams, stubFetch } from '@test/harness';
import StaffInvitePage from './page';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  usePathname: () => '/staff-invite/kpm-1.secret',
  useSearchParams: () => new URLSearchParams(),
}));

/**
 * ***Buat akun admin*** (`/staff-invite/[token]`; P19.32-T3 AC-2; ADR-0291 §4; UI-221 (24 Nov), the stop motion's section
 * C, frame 6): four fields — the name, the email locked, the password twice — and no insurer, agent code, join date or
 * status; made, signed in and on to KPM Overview; a dead link in plain words.
 */
const BANNER = {
  kpmName: 'KaiZen Family', kpmCode: '00001', fullName: 'Rina Kartika', email: 'rina.admin@gmail.com',
  expiresAt: '2026-12-12T03:00:00.000Z',
};
const STAFF = makeMe({
  membership: {
    membershipId: 'mem-rina', kpmId: 'kpm-1', orgLevelCode: 'AGENT', hierarchyRole: 'agent', status: 'active',
    isKpmOwner: false, isKpmAdmin: true, directCount: 0, isStaff: true,
  },
});
const page = () => <StaffInvitePage params={routeParams({ token: 'kpm-1.secret' })} />;

afterEach(() => {
  vi.unstubAllGlobals();
  push.mockReset();
});

describe('P19.32-T3 AC-2 a staff admin’s link', () => {
  it('opens on the KPM and four fields: the name filled in, the email locked — and nothing an agent is asked', async () => {
    const { calls } = stubFetch({ '/staff-invites/kpm-1.secret': { body: BANNER } });
    const { container } = renderWithSession(page(), { me: null });
    expect(await screen.findByRole('heading', { name: 'Create your admin account' })).toBeInTheDocument();
    expect(screen.getByText('KaiZen Family')).toBeInTheDocument();
    expect(calls.some((c) => c.url.endsWith(`/staff-invites/${encodeURIComponent('kpm-1.secret')}`))).toBe(true);
    expect(screen.getByLabelText('Full name')).toHaveValue('Rina Kartika');
    expect(screen.getByLabelText('Email')).toHaveValue('rina.admin@gmail.com');
    expect(screen.getByLabelText('Email')).toHaveAttribute('readonly');
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByLabelText('Confirm password')).toBeInTheDocument();
    for (const absent of [/insurer/i, /agent code/i, /join/i, /status/i]) expect(screen.queryByLabelText(absent)).toBeNull();
    expect(screen.getByRole('button', { name: 'Create account' })).toBeDisabled();
    // Contrast is measured in a browser, not in jsdom, which cannot draw a canvas (as every axe spec here).
    const results = await axe(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(results.violations ?? []).toEqual([]);
  });

  it('makes the account, signs it in and lands where an Admin lands — KPM Overview', async () => {
    const { calls } = stubFetch({
      '/staff-invites/kpm-1.secret': { body: BANNER },
      'POST /auth/staff-invite': { status: 201, body: { status: 'signed_in', accessToken: 'tok-staff', expiresIn: 900 } },
    });
    const adopt = vi.fn(async () => STAFF);
    renderWithSession(page(), { me: null, adopt });
    await screen.findByLabelText('Full name');
    await userEvent.type(screen.getByLabelText('Password'), 'a long enough password');
    await userEvent.type(screen.getByLabelText('Confirm password'), 'a long enough password');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    const post = calls.find((c) => c.url.endsWith('/auth/staff-invite'))!;
    // The email is the invitation's: never sent.
    expect(JSON.parse(post.init.body as string)).toEqual({ token: 'kpm-1.secret', fullName: 'Rina Kartika', password: 'a long enough password' });
    expect(adopt).toHaveBeenCalledWith('tok-staff');
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/kpm/overview'));
  });

  it('holds Create account while the two passwords differ, and says so under the second', async () => {
    stubFetch({ '/staff-invites/kpm-1.secret': { body: BANNER } });
    renderWithSession(page(), { me: null });
    await screen.findByLabelText('Full name');
    await userEvent.type(screen.getByLabelText('Password'), 'a long enough password');
    await userEvent.type(screen.getByLabelText('Confirm password'), 'something else');
    expect(screen.getByText('The two passwords do not match.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create account' })).toBeDisabled();
  });

  it('a link that opens nothing reads Tautan tidak berlaku — ask the owner — never a code', async () => {
    stubFetch({
      '/staff-invites/kpm-1.secret': { status: 404, body: { error: { code: 'NOT_FOUND', message: 'This link no longer works.', requestId: 'r-1' } } },
    });
    renderWithSession(page(), { me: null });
    expect(await screen.findByText('This link is no longer valid')).toBeInTheDocument();
    expect(screen.getByText("Ask your KPM's owner for a new link.")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('NOT_FOUND');
    expect(screen.queryByLabelText('Password')).toBeNull();
  });

  it('in Indonesian, the stop motion’s words', async () => {
    stubFetch({ '/staff-invites/kpm-1.secret': { body: BANNER } });
    renderInIndonesian(page(), { me: null });
    expect(await screen.findByRole('heading', { name: 'Buat akun admin' })).toBeInTheDocument();
    expect(screen.getByLabelText('Nama lengkap')).toHaveValue('Rina Kartika');
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Kata sandi')).toBeInTheDocument();
    expect(screen.getByLabelText('Konfirmasi kata sandi')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buat akun' })).toBeDisabled();
    // Nothing of the page's own English left.
    expect(englishShown(document.body, englishOnly(staffInviteMessages))).toEqual([]);
  });
});
