import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { englishOnly, englishShown } from '@test/english-left';
import { browserChose, makeMe, renderInIndonesian, renderWithLanguage, resetLanguage, stubFetch } from '@test/harness';
import { joinMessages } from '@/i18n/messages/join';
import JoinPage from './page';

/**
 * **`/join` in Indonesian** (P18.10-T4 AC-1 to AC-4, public and account): a leader's link, for somebody signed out, with
 * no office, or already in one, and a leader's invite to one person. The approved glossary's words
 * (`i18n/messages/join.tsx`; the §A.2 titles, *office* is *KPM*, *reports to* *melapor ke*), *KPM* and *leader* kept,
 * the office's label, a leader's name, a branch, a company and an agent code as stored, the join date in the reader's
 * figures, and none of the area's English left. English is the page's own spec's, unchanged.
 */
let query = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/join',
  useSearchParams: () => query,
}));

const ENGLISH = englishOnly(joinMessages);
const noEnglishLeft = () => expect(englishShown(document.body, ENGLISH)).toEqual([]);

const PREVIEW = {
  code: 'JOR417', kpmLabel: 'Prudential — KPM 00001 · KaiZen Family', leaderName: 'Stefan Kurniawan', leaderRole: 'ab',
  leaderLevelCode: 'AB', leaderPhotoUrl: null, kpmCode: '00001', kpmName: 'KaiZen Family', companyId: 'co-pru',
  companyName: 'Prudential',
};
const NEWCOMER = makeMe({ membership: null, permissions: ['join_via_code_link_qr'] });
const MEMBER = makeMe({
  membership: {
    membershipId: 'mem-1', kpmId: 'kpm-1', orgLevelCode: 'AGENT', hierarchyRole: 'agent', status: 'active',
    isKpmOwner: false, isKpmAdmin: false, directCount: 0,
  },
  permissions: ['join_via_code_link_qr'],
});
const BANNER = {
  leaderName: 'Agus Prasetyo', kpm: { code: '0417', branchName: 'BSD City Branch' }, companyId: 'co-1', companyName: 'Prudential',
  agentCode: '20001', joinDate: '2026-10-27', fullName: 'Yoga Pratama', existingAccount: false, expiresAt: '2026-11-10T03:00:00.000Z',
  leaderRole: 'ab', leaderLevelCode: 'AB', leaderPhotoUrl: null,
};
const SHELL = { '/notifications': { body: { items: [], unread: 0 } } };

afterEach(() => {
  query = new URLSearchParams();
  vi.unstubAllGlobals();
  resetLanguage();
});

/**
 * *Changed 2026-11-29 (P19.32-T1; ADR-0291 §1, §2; UI-219, UI-220 (24 Nov)):* link-only — the code field, its hint and
 * its check are gone; the link opens on who invites, in the brief's words: *Anda diundang oleh*, *Buat akun &
 * bergabung*, *Sudah punya akun? Masuk*, and *Tautan tidak berlaku* · *Minta tautan baru ke leader Anda.*
 */
describe('P18.10-T4 /join in Indonesian', () => {
  it('reads the English it is looking for, so a silent zero cannot pass', () => {
    expect(ENGLISH.length).toBeGreaterThan(10);
    expect(ENGLISH).toEqual(expect.arrayContaining(['Join an office', 'Create an account & join']));
  });

  it('P19.32-T1 AC-1 signed out: Anda diundang oleh, the NAME with its label, and the two doors in the brief’s words', async () => {
    query = new URLSearchParams('code=JOR417');
    stubFetch({ '/join/invite': { body: PREVIEW } });
    renderInIndonesian(<JoinPage />, { me: null });
    expect(await screen.findByText('Anda diundang oleh')).toBeInTheDocument();
    expect(screen.getByText('KaiZen Family · Prudential')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Buat akun & bergabung' })).toHaveAttribute('href', '/register?code=JOR417');
    expect(screen.getByRole('link', { name: 'Sudah punya akun? Masuk' })).toBeInTheDocument();
    noEnglishLeft();
  });

  it('P19.32-T1 AC-3 a link that opens nothing: Tautan tidak berlaku · Minta tautan baru ke leader Anda.', async () => {
    query = new URLSearchParams('code=ZZZZZZ');
    stubFetch({ '/join/invite': { status: 410, body: { error: { code: 'ORG_INVITE_EXPIRED', message: 'Kode tidak berlaku.', requestId: 'r' } } } });
    renderInIndonesian(<JoinPage />, { me: null });
    expect(await screen.findByText('Tautan tidak berlaku')).toBeInTheDocument();
    expect(screen.getByText('Minta tautan baru ke leader Anda.')).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('ORG_INVITE_EXPIRED');
    noEnglishLeft();
  });

  it('AC-1 signed in with no KPM: one Indonesian button', async () => {
    query = new URLSearchParams('code=JOR417');
    stubFetch({ ...SHELL, '/join/invite': { body: PREVIEW } });
    renderInIndonesian(<JoinPage />, { me: NEWCOMER });
    expect(await screen.findByRole('button', { name: 'Terima dan bergabung' })).toBeEnabled();
    noEnglishLeft();
  });

  it('AC-1 already in an office: why the invite is not theirs, and the way back to their work', async () => {
    query = new URLSearchParams('code=JOR417');
    stubFetch({ ...SHELL, '/join/invite': { body: PREVIEW } });
    renderInIndonesian(<JoinPage />, { me: MEMBER });
    expect(await screen.findByText('Anda sudah tergabung di KPM, jadi undangan ini bukan untuk Anda.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kembali ke halaman kerja Anda' })).toBeInTheDocument();
    noEnglishLeft();
  });

  it('AC-1 a leader’s invite, signed out: the same card and the two doors', async () => {
    query = new URLSearchParams('invite=kpm-1.secret');
    stubFetch({ '/invites/kpm-1.secret': { body: BANNER } });
    renderInIndonesian(<JoinPage />, { me: null });
    expect(await screen.findByText('Anda diundang oleh')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Buat akun & bergabung' })).toHaveAttribute('href', '/register?invite=kpm-1.secret');
    noEnglishLeft();
  });

  it('AC-1 a leader’s invite, signed in: one Indonesian button, the title as the glossary has it', async () => {
    query = new URLSearchParams('invite=kpm-1.secret');
    stubFetch({ ...SHELL, '/invites/kpm-1.secret': { body: { ...BANNER, existingAccount: true } } });
    renderInIndonesian(<JoinPage />, { me: NEWCOMER });
    expect(await screen.findByRole('button', { name: 'Terima dan bergabung' })).toBeEnabled();
    expect(screen.getByRole('heading', { level: 1, name: 'Bergabung ke tim leader Anda' })).toBeInTheDocument();
    noEnglishLeft();
  });

  it('P18.10-T3 a visitor who chose nothing reads English words while not live', async () => {
    query = new URLSearchParams('invite=kpm-1.secret');
    stubFetch({ '/invites/kpm-1.secret': { body: BANNER } });
    renderWithLanguage(<JoinPage />, { me: null }, { live: false });
    expect(await screen.findByText('You are invited by')).toBeInTheDocument();
  });

  it('a visitor whose browser chose Indonesian reads it before signing in', async () => {
    browserChose('id');
    query = new URLSearchParams('invite=kpm-1.secret');
    stubFetch({ '/invites/kpm-1.secret': { body: BANNER } });
    renderWithLanguage(<JoinPage />, { me: null }, { live: false });
    expect(await screen.findByText('Anda diundang oleh')).toBeInTheDocument();
    noEnglishLeft();
  });
});
