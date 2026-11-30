import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TenantLayout from '@/app/(tenant)/layout';
import { atWidth, makeMe, renderInIndonesian, renderInLayout, stubFetch } from '@test/harness';
import AdminsPage from './page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/people/admins',
}));

const me = (owner: boolean) => makeMe({
  membership: {
    membershipId: owner ? 'mem-wilson' : 'mem-maya', kpmId: 'kpm-1', orgLevelCode: 'AB', hierarchyRole: 'ab',
    isKpmOwner: owner, isKpmAdmin: !owner, status: 'active', directCount: 0,
  },
  permissions: owner ? ['member:read_profile', 'kpm_admin:list', 'kpm_admin:grant', 'kpm_admin:revoke'] : ['member:read_profile', 'kpm_admin:list'],
});

const maya = {
  membershipId: 'mem-maya', fullName: 'Maya Halim', initials: 'MH', agentCode: '80004', role: 'ab',
  grantedAt: '2026-03-02T02:00:00.000Z', grantedByName: 'Wilson Tanoto', canRevoke: true, photoUrl: null,
};
/** *KPM Owner · n* (P19.27-T4; ADR-0285): Wilson — the reader as Owner, `u-1` — and Sinta, invited. */
const wilsonOwner = {
  userId: 'u-1', membershipId: 'mem-wilson', fullName: 'Wilson Tanoto', agentCode: '80003', role: 'ab', photoUrl: null,
  since: '2026-08-04T03:00:00.000Z', state: 'active',
};
const sintaOwner = {
  userId: 'u-sinta', membershipId: 'mem-sari', fullName: 'Sari Puspita', agentCode: '80006', role: 'aab', photoUrl: null,
  since: '2026-11-22T03:00:00.000Z', state: 'invited',
};
const stewards = {
  owner: { membershipId: 'mem-wilson', fullName: 'Wilson Tanoto', agentCode: '80003', role: 'ab', photoUrl: null },
  owners: [wilsonOwner],
  canManageOwners: true,
  admins: 1,
  coreLeaders: 4,
};
const tree = {
  nodes: [
    { membershipId: 'mem-wilson', fullName: 'Wilson Tanoto', preferredName: null, initials: 'WT', agentCode: '80003', role: 'ab', depth: 0, layer: 1, leaderId: null, directCount: 3, directCounts: { ab: 3, aab: 0, agent: 0, total: 3 }, subtreeCount: 3, isLeader: true, isSelf: true },
    { membershipId: 'mem-maya', fullName: 'Maya Halim', preferredName: null, initials: 'MH', agentCode: '80004', role: 'ab', depth: 1, layer: 2, leaderId: 'mem-wilson', directCount: 0, directCounts: { ab: 0, aab: 0, agent: 0, total: 0 }, subtreeCount: 0, isLeader: false, isSelf: false },
    { membershipId: 'mem-agus', fullName: 'Agus Prasetyo', preferredName: null, initials: 'AP', agentCode: '80005', role: 'ab', depth: 1, layer: 2, leaderId: 'mem-wilson', directCount: 0, directCounts: { ab: 0, aab: 0, agent: 0, total: 0 }, subtreeCount: 0, isLeader: false, isSelf: false },
    { membershipId: 'mem-sari', fullName: 'Sari Puspita', preferredName: null, initials: 'SP', agentCode: '80006', role: 'aab', depth: 1, layer: 2, leaderId: 'mem-wilson', directCount: 0, directCounts: { ab: 0, aab: 0, agent: 0, total: 0 }, subtreeCount: 0, isLeader: false, isSelf: false },
  ],
  leader: null, rootIds: ['mem-wilson'], selfId: 'mem-wilson', counts: { ab: 2, aab: 1, agent: 0, total: 3 },
};

describe('P19.20-T4 KPM admins', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('P19.20-T4 AC-1 three tiles say who can do what: n Admins, n core leaders · set in All members — the owners in KPM Owner · n', async () => {
    stubFetch({ '/staff-invitations': { body: [] }, '/members/admins': { body: [maya] }, '/people/stewards': { body: stewards } });
    renderInLayout(TenantLayout, <AdminsPage />, { me: me(true) });

    expect((await screen.findAllByText('Wilson Tanoto')).length).toBeGreaterThan(0);
    expect(screen.getByText('Everything in this KPM, adding and revoking admins included', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText('1 person')).toBeInTheDocument();
    expect(screen.getByText('4 people · set in All members')).toBeInTheDocument();
  });

  it('P19.20-T4 AC-2 an admin row: the label, the NAME, “code · admin since … · granted by …”, and Cabut', async () => {
    stubFetch({ '/staff-invitations': { body: [] }, '/members/admins': { body: [maya] }, '/people/stewards': { body: stewards } });
    renderInLayout(TenantLayout, <AdminsPage />, { me: me(true) });

    const list = await screen.findByRole('list', { name: 'The KPM’s admins' });
    const row = within(list).getByRole('listitem');
    expect(row).toHaveTextContent('ABMaya Halim');
    expect(row).toHaveTextContent('80004 · admin since Mar 2026 · granted by WILSON TANOTO');
    expect(within(row).getByRole('button', { name: 'Revoke Maya Halim’s admin access' })).toBeInTheDocument();
  });

  it('P19.20-T4 AC-2 Cabut asks once, says they stay a member, and revokes', async () => {
    const { calls } = stubFetch({
      '/staff-invitations': { body: [] },
      'DELETE /members/mem-maya/admin': { body: [] },
      '/members/admins': { body: [maya] },
      '/people/stewards': { body: stewards },
    });
    renderInLayout(TenantLayout, <AdminsPage />, { me: me(true) });

    await userEvent.click(await screen.findByRole('button', { name: 'Revoke Maya Halim’s admin access' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Revoke MAYA HALIM’s admin access?');
    expect(dialog).toHaveTextContent('Maya stays a member of the KPM as AB; only the admin access is revoked.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Revoke' }));

    await vi.waitFor(() => expect(calls.some((c) => c.init.method === 'DELETE')).toBe(true));
  });

  it('P19.20-T4 AC-2 Tambah admin: the people picker — search, labels, never the reader or an admin — then Jadikan admin', async () => {
    const { calls } = stubFetch({ '/staff-invitations': { body: [] },
      'POST /members/mem-agus/admin': { body: [maya] },
      '/members/admins': { body: [maya] },
      '/people/stewards': { body: stewards },
      '/members/tree': { body: tree },
    });
    renderInLayout(TenantLayout, <AdminsPage />, { me: me(true) });

    await userEvent.click(await screen.findByRole('button', { name: 'Add admin' }));
    const picker = await screen.findByRole('dialog', { name: 'Add admin' });
    expect(await within(picker).findByText('Agus Prasetyo')).toBeInTheDocument();
    expect(within(picker).queryByText('Maya Halim')).not.toBeInTheDocument();
    expect(within(picker).queryByText('Wilson Tanoto')).not.toBeInTheDocument();
    expect(picker).toHaveTextContent('Test accounts are not shown.');
    await userEvent.type(within(picker).getByRole('searchbox'), 'sari');
    expect(within(picker).queryByText('Agus Prasetyo')).not.toBeInTheDocument();
    await userEvent.clear(within(picker).getByRole('searchbox'));
    await userEvent.click(within(picker).getAllByRole('radio')[0]);
    await userEvent.click(within(picker).getByRole('button', { name: 'Make admin' }));

    await vi.waitFor(() => expect(calls.some((c) => c.url.includes('/members/mem-agus/admin'))).toBe(true));
  });

  it('P19.20-T4 AC-3 an Admin reads it: no Tambah admin, no Cabut', async () => {
    stubFetch({ '/staff-invitations': { body: [] }, '/members/admins': { body: [{ ...maya, canRevoke: false }] }, '/people/stewards': { body: stewards } });
    renderInLayout(TenantLayout, <AdminsPage />, { me: me(false) });

    await screen.findByRole('list', { name: 'The KPM’s admins' });
    expect(screen.queryByRole('button', { name: 'Add admin' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Revoke/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Admins can see this page; only the KPM Owner can add or revoke admins/)).toBeInTheDocument();
  });

  it('P19.20-T4 AC-2 nobody but the Owner yet', async () => {
    stubFetch({ '/staff-invitations': { body: [] }, '/members/admins': { body: [] }, '/people/stewards': { body: { ...stewards, admins: 0 } } });
    renderInLayout(TenantLayout, <AdminsPage />, { me: me(true) });

    expect(await screen.findByText('No admin yet: only the KPM Owner looks after this KPM.')).toBeInTheDocument();
  });

  it('on a phone, nobody but the Owner yet reads No admin yet alone (mockup screen 6)', async () => {
    atWidth(375);
    stubFetch({ '/staff-invitations': { body: [] }, '/members/admins': { body: [] }, '/people/stewards': { body: { ...stewards, admins: 0 } } });
    renderInLayout(TenantLayout, <AdminsPage />, { me: me(true) });

    expect(await screen.findByText('No admin yet')).toBeInTheDocument();
    expect(screen.queryByText(/only the KPM Owner looks after/)).toBeNull();
  });

  it('names each owner once: in KPM Owner · n, never again at the KPM Owner tile’s foot (the walk of 2026-11-22)', async () => {
    stubFetch({ '/staff-invitations': { body: [] }, '/members/admins': { body: [maya] }, '/people/stewards': { body: { ...stewards, owners: [wilsonOwner, sintaOwner] } } });
    renderInLayout(TenantLayout, <AdminsPage />, { me: me(true) });
    const owners = await screen.findByRole('region', { name: 'KPM Owner · 2' });
    expect(within(owners).getByText('Wilson Tanoto')).toBeInTheDocument();
    // The tile keeps its title and what an owner may do, and names nobody.
    const tile = screen.getByText('Everything in this KPM, adding and revoking admins included', { selector: 'p' }).parentElement!;
    expect(tile.textContent).not.toMatch(/wilson|sari|\+1/i);
  });

  it('P19.27-T4 AC-1 KPM Owner · n: every owner, and the Owner removes another after one question — never themselves', async () => {
    const { calls } = stubFetch({ '/staff-invitations': { body: [] },
      '/members/admins': { body: [maya] },
      '/people/stewards': { body: { ...stewards, owners: [wilsonOwner, sintaOwner] } },
      'DELETE /members/mem-sari/owner': { body: { owners: [wilsonOwner], canManage: true } },
    });
    renderInLayout(TenantLayout, <AdminsPage />, { me: me(true) });

    const card = await screen.findByRole('region', { name: 'KPM Owner · 2' });
    expect(within(card).getByRole('button', { name: /Add owner/ })).toBeInTheDocument();
    const sinta = card.querySelector('[data-owner-row="u-sinta"]') as HTMLElement;
    expect(sinta).toHaveTextContent('AABSari Puspita');
    expect(sinta).toHaveTextContent('Owner since Nov 2026 · Invited');
    // The reader's own row offers no removal (OD-452): only the profile.
    await userEvent.click(within(card.querySelector('[data-owner-row="u-1"]') as HTMLElement).getByRole('button', { name: 'Actions for Wilson Tanoto' }));
    expect(screen.queryByRole('menuitem', { name: /Remove as owner/ })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');

    await userEvent.click(within(sinta).getByRole('button', { name: 'Actions for Sari Puspita' }));
    await userEvent.click(screen.getByRole('menuitem', { name: /Remove as owner/ }));
    const ask = screen.getByRole('dialog', { name: 'Remove Sari as owner?' });
    expect(ask).toHaveTextContent('Sari stays a member (AAB).');
    await userEvent.click(within(ask).getByRole('button', { name: 'Remove' }));
    await vi.waitFor(() => expect(calls.some((c) => c.url.includes('/members/mem-sari/owner') && c.init.method === 'DELETE')).toBe(true));
  });

  it('P19.27-T4 AC-1 the last owner cannot be removed: the item is there, greyed, saying to add another first', async () => {
    stubFetch({ '/staff-invitations': { body: [] }, '/members/admins': { body: [maya] }, '/people/stewards': { body: { ...stewards, owners: [{ ...wilsonOwner, userId: 'u-other' }] } } });
    renderInLayout(TenantLayout, <AdminsPage />, { me: me(true) });

    const card = await screen.findByRole('region', { name: 'KPM Owner · 1' });
    await userEvent.click(within(card).getByRole('button', { name: 'Actions for Wilson Tanoto' }));
    const item = screen.getByRole('menuitem', { name: /Remove as owner/ });
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(item).toHaveTextContent('Add another owner first');
  });

  it('P19.27-T4 AC-1 an Admin reads the owners without the controls', async () => {
    stubFetch({ '/staff-invitations': { body: [] }, '/members/admins': { body: [{ ...maya, canRevoke: false }] }, '/people/stewards': { body: { ...stewards, owners: [wilsonOwner, sintaOwner], canManageOwners: false } } });
    renderInLayout(TenantLayout, <AdminsPage />, { me: me(false) });

    const card = await screen.findByRole('region', { name: 'KPM Owner · 2' });
    expect(within(card).queryByRole('button', { name: /Add owner/ })).not.toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: 'Actions for Sari Puspita' }));
    expect(screen.queryByRole('menuitem', { name: /Remove as owner/ })).not.toBeInTheDocument();
  });

  it('P19.27-T4 AC-1 Add owner: the KPM’s members, the owners left out; Make owner, then the toast', async () => {
    const { calls } = stubFetch({ '/staff-invitations': { body: [] },
      '/members/admins': { body: [maya] },
      '/people/stewards': { body: stewards },
      '/members/tree': { body: tree },
      'POST /members/mem-agus/owner': { body: { owners: [wilsonOwner], canManage: true } },
    });
    renderInLayout(TenantLayout, <AdminsPage />, { me: me(true) });

    const card = await screen.findByRole('region', { name: 'KPM Owner · 1' });
    await userEvent.click(within(card).getByRole('button', { name: /Add owner/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Add owner' });
    await within(sheet).findByText('Agus Prasetyo');
    // Wilson, an owner already, is not offered.
    expect(within(sheet).queryByText('Wilson Tanoto')).not.toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Make owner' })).toBeDisabled();
    await userEvent.type(within(sheet).getByRole('searchbox'), 'agus');
    expect(within(sheet).queryByText('Maya Halim')).not.toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('radio'));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Make owner' }));
    await vi.waitFor(() => expect(calls.some((c) => c.url.includes('/members/mem-agus/owner') && c.init.method === 'POST')).toBe(true));
    expect(await screen.findByText('Agus Prasetyo is now an owner')).toBeInTheDocument();
  });

  it('P19.27-T4 AC-2 on a phone the three descriptions are behind ⓘ, and the core-leader note is not drawn', async () => {
    stubFetch({ '/staff-invitations': { body: [] }, '/members/admins': { body: [maya] }, '/people/stewards': { body: stewards } });
    renderInLayout(TenantLayout, <AdminsPage />, { me: me(true) });

    await screen.findByRole('region', { name: 'KPM Owner · 1' });
    // Each description: off the phone (`max-md:hidden`), and an ⓘ beside its title on it (`md:hidden`).
    expect(screen.getByText('Everything in this KPM, adding and revoking admins included', { selector: 'p' })).toHaveClass('max-md:hidden');
    expect(screen.getByRole('button', { name: 'What each role can do: KPM Owner' })).toBeInTheDocument();
    expect(screen.getByText('Core leaders are set in All members (⋯)')).toHaveClass('max-md:hidden');
  });

  it('P19.20-T4 AC-1 in Indonesian, word for word', async () => {
    stubFetch({ '/staff-invitations': { body: [] }, '/members/admins': { body: [maya] }, '/people/stewards': { body: stewards } });
    renderInIndonesian(<AdminsPage />, { me: me(true) });

    expect(await screen.findByText('Semua di KPM ini, termasuk tambah / cabut admin', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText('Sama seperti owner: lihat dan ubah semua, buka semua anggota. Hanya tidak bisa tambah / cabut admin', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText('KPM + Pengaturan seperti owner; People hanya bisa membuka timnya', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText('4 orang · atur di All members')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tambah admin' })).toBeInTheDocument();
    expect(screen.getByText(/admin sejak Mar 2026 · diberikan oleh WILSON TANOTO/)).toBeInTheDocument();
  });
});

/**
 * **Admins who are not agents** (P19.32-T3; ADR-0291 §4; UI-221 (24 Nov); the stop motion's section C): *Tambah admin*'s
 * two tabs, *Undang via email*, the *Menunggu* row with *Kirim ulang* / *Batalkan*, and the *Staf* row.
 */
describe('P19.32-T3 KPM admins who are not agents (UI-221)', () => {
  afterEach(() => vi.unstubAllGlobals());

  const rina = {
    membershipId: 'mem-rina', fullName: 'Rina Kartika', initials: 'RK', agentCode: '', role: 'agent',
    grantedAt: '2026-11-22T02:00:00.000Z', grantedByName: 'Wilson Tanoto', canRevoke: true, photoUrl: null,
    staff: true, email: 'rina.admin@gmail.com',
  };
  const waiting = {
    invitationId: 'inv-dewi', fullName: 'Dewi Lestari', email: 'dewi.admin@gmail.com', status: 'pending',
    invitedAt: '2026-11-28T03:00:00.000Z', expiresAt: '2026-12-12T03:00:00.000Z',
  };

  it('AC-1 Tambah admin opens on Pilih anggota beside Undang via email; Nama + Email → Kirim undangan, then the toast and the Menunggu row', async () => {
    const { calls } = stubFetch({
      'POST /staff-invitations': { body: [{ ...waiting, invitationId: 'inv-rina', fullName: 'Rina Kartika', email: 'rina.admin@gmail.com' }] },
      '/staff-invitations': { body: [] },
      '/members/admins': { body: [maya] },
      '/people/stewards': { body: stewards },
      '/members/tree': { body: tree },
    });
    renderInLayout(TenantLayout, <AdminsPage />, { me: me(true) });

    await userEvent.click(await screen.findByRole('button', { name: 'Add admin' }));
    const picker = await screen.findByRole('dialog', { name: 'Add admin' });
    expect(within(picker).getByRole('button', { name: 'Choose a member' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(within(picker).getByRole('button', { name: 'Invite by email' }));

    const form = await screen.findByRole('dialog', { name: 'Add admin' });
    expect(within(form).getByRole('button', { name: 'Invite by email' })).toHaveAttribute('aria-pressed', 'true');
    // Two fields — no agent code, no insurer.
    expect(within(form).getAllByRole('textbox')).toHaveLength(2);
    const send = within(form).getByRole('button', { name: 'Send invitation' });
    expect(send).toBeDisabled();
    await userEvent.type(within(form).getByLabelText('Name'), 'Rina Kartika');
    await userEvent.type(within(form).getByLabelText('Email'), 'Rina.Admin@gmail.com');
    await userEvent.click(send);

    const post = calls.find((c) => c.url.endsWith('/staff-invitations') && c.init.method === 'POST')!;
    expect(JSON.parse(post.init.body as string)).toEqual({ fullName: 'Rina Kartika', email: 'Rina.Admin@gmail.com' });
    expect(await screen.findByText('Admin invitation sent to rina.admin@gmail.com')).toBeInTheDocument();
    const row = document.querySelector('[data-invitation="inv-rina"]') as HTMLElement;
    expect(row).toHaveTextContent('Rina Kartika');
    expect(row).toHaveTextContent('rina.admin@gmail.com');
    expect(row).toHaveTextContent('Waiting');
  });

  it('AC-3 a staff admin’s row: the Staf pill, no AB / AAB label, the email for a line', async () => {
    stubFetch({ '/staff-invitations': { body: [] }, '/members/admins': { body: [maya, rina] }, '/people/stewards': { body: { ...stewards, admins: 2 } } });
    renderInLayout(TenantLayout, <AdminsPage />, { me: me(true) });

    const row = (await screen.findByText('Rina Kartika')).closest('li')!;
    expect(row).toHaveAttribute('data-staff');
    expect(within(row).getByText('Staff')).toBeInTheDocument();
    expect(row).toHaveTextContent('rina.admin@gmail.com · admin since Nov 2026');
    expect(row).not.toHaveTextContent(/^AB/);
  });

  it('AC-3 Menunggu: ⋯ holds Kirim ulang and Batalkan; Batalkan asks once, then the invitation goes', async () => {
    const { calls } = stubFetch({
      'POST /staff-invitations/inv-dewi/resend': { body: [waiting] },
      'DELETE /staff-invitations/inv-dewi': { body: [] },
      '/staff-invitations': { body: [waiting] },
      '/members/admins': { body: [maya] },
      '/people/stewards': { body: stewards },
    });
    renderInLayout(TenantLayout, <AdminsPage />, { me: me(true) });

    await userEvent.click(await screen.findByRole('button', { name: 'Invitation for Dewi Lestari' }));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Send again', 'Cancel invitation']);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Send again' }));
    await vi.waitFor(() => expect(calls.some((c) => c.url.endsWith('/staff-invitations/inv-dewi/resend'))).toBe(true));
    expect(await screen.findByText('Admin invitation sent to dewi.admin@gmail.com')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Invitation for Dewi Lestari' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Cancel invitation' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Cancel the admin invitation for DEWI LESTARI?');
    expect(dialog).toHaveTextContent('Its link stops working.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel invitation' }));
    await vi.waitFor(() => expect(calls.some((c) => c.url.endsWith('/staff-invitations/inv-dewi') && c.init.method === 'DELETE')).toBe(true));
  });

  it('AC-3 an Admin reads Menunggu without its actions', async () => {
    stubFetch({ '/staff-invitations': { body: [waiting] }, '/members/admins': { body: [{ ...maya, canRevoke: false }] }, '/people/stewards': { body: stewards } });
    renderInLayout(TenantLayout, <AdminsPage />, { me: me(false) });
    expect(await screen.findByText('Dewi Lestari')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Invitation for Dewi Lestari' })).not.toBeInTheDocument();
  });

  it('AC-1, AC-3 in Indonesian: Undang via email, Pilih anggota, Kirim undangan, Staf, Menunggu', async () => {
    stubFetch({ '/staff-invitations': { body: [waiting] }, '/members/admins': { body: [rina] }, '/people/stewards': { body: stewards }, '/members/tree': { body: tree } });
    renderInIndonesian(<TenantLayout><AdminsPage /></TenantLayout>, { me: me(true) });
    expect(await screen.findByText('Staf')).toBeInTheDocument();
    expect(screen.getByText('Menunggu')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tambah admin' }));
    const picker = await screen.findByRole('dialog', { name: 'Tambah admin' });
    await userEvent.click(within(picker).getByRole('button', { name: 'Undang via email' }));
    const form = await screen.findByRole('dialog', { name: 'Tambah admin' });
    expect(within(form).getByLabelText('Nama')).toBeInTheDocument();
    expect(within(form).getByLabelText('Email')).toHaveAttribute('placeholder', 'nama@email.com');
    expect(within(form).getByRole('button', { name: 'Kirim undangan' })).toBeDisabled();
    expect(within(form).getByRole('button', { name: 'Pilih anggota' })).toBeInTheDocument();
  });
});
