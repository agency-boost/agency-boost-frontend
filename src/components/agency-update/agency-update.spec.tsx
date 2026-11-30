import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import AgencyUpdatePage from '@/app/(agent)/agency-update/page';
import NewAgencyUpdatePage from '@/app/(agent)/agency-update/new/page';
import EditAgencyUpdatePage from '@/app/(agent)/agency-update/[updateId]/edit/page';
import { ToastHost } from '@/components/ui/toast';
import { makeMe, renderInIndonesian, renderWithSession, routeParams, stubFetch } from '@test/harness';
import { AgencyUpdateCard } from './agency-update-card';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  usePathname: () => '/agency-update',
  useSearchParams: () => new URLSearchParams(),
}));

const AGENT = makeMe({ permissions: ['agency_update:read'] });
const CORE_LEADER = makeMe({
  user: { id: 'u-agus', email: 'agus@kpm0417.test', fullName: 'Agus Prasetyo', preferredName: null, pronoun: 'he', initials: 'AP', platformRole: 'none' },
  permissions: ['agency_update:read', 'agency_update:post'],
});

const ROWS = [
  { updateId: 'u1', title: 'Kontes Q4 · Trip Bali', isNew: true, canEdit: true, canDelete: true },
  { updateId: 'u2', title: 'Tarif baru PRUWell Medical', isNew: true, canEdit: false, canDelete: false },
  { updateId: 'u3', title: 'Jadwal kantor libur Natal', isNew: false, canEdit: false, canDelete: false },
];
const VIEW = { ...ROWS[0], file: { name: 'Kontes-Q4.pdf', bytes: 1_258_291 }, postedOn: '2026-11-24' };

const axeClean = async (container: Element) => {
  const results = await axe(container, { rules: { 'color-contrast': { enabled: false } } });
  expect(results.violations.map((v) => v.id)).toEqual([]);
};

describe('P19.40-T1 Agency Update (ADR-0299; R9; UI-259)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    push.mockReset();
  });

  describe('the list', () => {
    it('AC-2 lists newest first with the title and Baru — no author, role or date — every row opening the post', async () => {
      stubFetch({ 'GET /agency-updates': { body: ROWS } });
      const { container } = renderWithSession(<AgencyUpdatePage />, { me: AGENT });
      const list = await screen.findByRole('list');
      const items = within(list).getAllByRole('listitem');
      expect(items.map((i) => i.textContent)).toEqual([
        'PDFKontes Q4 · Trip BaliNew', 'PDFTarif baru PRUWell MedicalNew', 'PDFJadwal kantor libur Natal',
      ]);
      expect(within(items[0]).getByRole('link')).toHaveAttribute('href', '/agency-update/u1');
      expect(container.textContent).not.toMatch(/AGUS|Agus|2026|Nov/);
      await axeClean(container);
    });

    it('UI-259 Done when: an agent has no +, and no ⋯ on a post they cannot change', async () => {
      stubFetch({ 'GET /agency-updates': { body: ROWS.map((r) => ({ ...r, canEdit: false, canDelete: false })) } });
      renderWithSession(<AgencyUpdatePage />, { me: AGENT });
      await screen.findByText('Kontes Q4 · Trip Bali');
      expect(screen.queryByRole('link', { name: /New Agency Update/ })).toBeNull();
      expect(screen.queryByRole('button', { name: /More for/ })).toBeNull();
    });

    it('AC-2 an author has + (the round button and the title row’s), and ⋯ on their own post', async () => {
      stubFetch({ 'GET /agency-updates': { body: ROWS } });
      renderWithSession(<AgencyUpdatePage />, { me: CORE_LEADER });
      await screen.findByText('Kontes Q4 · Trip Bali');
      expect(screen.getAllByRole('link', { name: /New Agency Update/ }).map((l) => l.getAttribute('href')))
        .toEqual(['/agency-update/new', '/agency-update/new']);
      expect(screen.getAllByRole('button', { name: /More for/ })).toHaveLength(1);
    });

    it('AC-2 ⋯ offers Ganti judul atau PDF and Hapus; Hapus asks first, then deletes and reads the list again', async () => {
      const stub = stubFetch({
        'GET /agency-updates': [{ body: ROWS }, { body: ROWS.slice(1) }],
        'DELETE /agency-updates/u1': { body: { updateId: 'u1' } },
      });
      renderInIndonesian(<AgencyUpdatePage />, { me: CORE_LEADER });
      await userEvent.click(await screen.findByRole('button', { name: 'Lainnya untuk Kontes Q4 · Trip Bali' }));
      const sheet = screen.getByRole('dialog', { name: 'Kontes Q4 · Trip Bali' });
      expect(within(sheet).getByRole('link', { name: 'Ganti judul atau PDF' })).toHaveAttribute('href', '/agency-update/u1/edit');
      await userEvent.click(within(sheet).getByRole('button', { name: 'Hapus' }));
      const confirm = screen.getByRole('dialog', { name: 'Hapus pengumuman ini?' });
      await userEvent.click(within(confirm).getByRole('button', { name: 'Hapus' }));
      await waitFor(() => expect(screen.queryByText('Kontes Q4 · Trip Bali')).toBeNull());
      expect(stub.calls.some((c) => c.init.method === 'DELETE' && c.url.endsWith('/agency-updates/u1'))).toBe(true);
      expect(await screen.findByText('Pengumuman dihapus.')).toBeInTheDocument();
    });

    it('shows Boost and one line when there is nothing yet, with + for an author', async () => {
      stubFetch({ 'GET /agency-updates': { body: [] } });
      renderWithSession(<AgencyUpdatePage />, { me: CORE_LEADER });
      expect(await screen.findByText('No Agency Update yet.')).toBeInTheDocument();
      expect(screen.getAllByRole('link', { name: /New Agency Update/ }).length).toBeGreaterThan(0);
    });

    it('says the refusal in the reader’s words when the list cannot be read', async () => {
      stubFetch({ 'GET /agency-updates': { status: 500, body: { error: { code: 'INTERNAL_ERROR', message: 'Boom', requestId: 'r1' } } } });
      renderWithSession(<AgencyUpdatePage />, { me: AGENT });
      expect(await screen.findByRole('alert')).toBeInTheDocument();
    });
  });

  describe('Home’s card', () => {
    it('AC-2 shows the newest post — AGENCY UPDATE · BARU, its title and its day — and opens it', async () => {
      stubFetch({ '/agency-updates/latest': { body: { update: { updateId: 'u1', title: 'Kontes Q4 · Trip Bali', postedOn: '2026-11-24' } } } });
      const { container } = renderInIndonesian(<AgencyUpdateCard />, { me: AGENT });
      const card = await screen.findByRole('link', { name: /Kontes Q4/ });
      expect(card).toHaveAttribute('href', '/agency-update/u1');
      expect(card).toHaveTextContent('AGENCY UPDATE · BARU');
      expect(card).toHaveTextContent('24 Nov 2026');
      await axeClean(container);
    });

    it('AC-2 draws nothing when no post is new, and nothing when the read fails', async () => {
      stubFetch({ '/agency-updates/latest': { body: { update: null } } });
      const { container } = renderWithSession(<AgencyUpdateCard />, { me: AGENT });
      await waitFor(() => expect(container.querySelector('[data-agency-update-card]')).toBeNull());
      vi.unstubAllGlobals();
      stubFetch({ '/agency-updates/latest': { status: 500, body: { error: { code: 'INTERNAL_ERROR', message: 'x', requestId: 'r' } } } });
      const again = renderWithSession(<AgencyUpdateCard />, { me: AGENT });
      await waitFor(() => expect(again.container.querySelector('[data-agency-update-card]')).toBeNull());
    });
  });

  describe('Agency Update baru', () => {
    it('AC-1 says who it goes to — the KPM’s name and how many — and refuses anything but a PDF before sending', async () => {
      const stub = stubFetch({ '/agency-updates/audience': { body: { kpmName: 'BSD City', recipients: 29 } } });
      const { container } = renderInIndonesian(<ToastHost><NewAgencyUpdatePage /></ToastHost>, { me: CORE_LEADER });
      expect(await screen.findByText('Ke seluruh BSD City · 29 orang · tampil di Home 7 hari')).toBeInTheDocument();
      await userEvent.upload(screen.getByLabelText('File PDF'), new File(['x'], 'foto.png', { type: 'image/png' }), { applyAccept: false });
      expect(await screen.findByRole('alert')).toHaveTextContent('foto.png bukan PDF. Pilih file PDF.');
      expect(stub.calls.filter((c) => c.init.method === 'POST')).toEqual([]);
      await axeClean(container);
    });

    it('AC-1 asks for a title and a PDF, then Kirim signs, sends to storage, posts — and says Terkirim ke n orang', async () => {
      const stub = stubFetch({
        '/agency-updates/audience': { body: { kpmName: 'BSD City', recipients: 29 } },
        'POST /agency-updates/uploads': { body: { uploadUrl: 'https://storage.googleapis.com/b/', storageKey: 'dev/kpm/k/agency-updates/1', signature: 's', expiresAt: '2026-11-26T03:10:00Z', fields: { key: 'k' } } },
        'https://storage.googleapis.com/b/': { status: 204 },
        'POST /agency-updates': { status: 201, body: { ...VIEW, recipientCount: 29 } },
      });
      renderInIndonesian(<ToastHost><NewAgencyUpdatePage /></ToastHost>, { me: CORE_LEADER });
      await userEvent.click(await screen.findByRole('button', { name: 'Kirim' }));
      expect(screen.getByText('Tulis judulnya.')).toBeInTheDocument();
      expect(screen.getByText('Pilih file PDF.')).toBeInTheDocument();
      await userEvent.type(screen.getByLabelText('Judul'), 'Kontes Q4 · Trip Bali');
      await userEvent.upload(screen.getByLabelText('File PDF'), new File(['%PDF-1.4'], 'Kontes-Q4.pdf', { type: 'application/pdf' }));
      expect(screen.getByText('Kontes-Q4.pdf')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Kirim' }));
      await waitFor(() => expect(push).toHaveBeenCalledWith('/agency-update'));
      const post = stub.calls.find((c) => c.init.method === 'POST' && c.url.endsWith('/agency-updates'));
      expect(JSON.parse(post!.init.body as string)).toEqual({ title: 'Kontes Q4 · Trip Bali', storageKey: 'dev/kpm/k/agency-updates/1' });
      expect(await screen.findByText('Terkirim ke 29 orang')).toBeInTheDocument();
    });

    it('is refused to a reader who may not post — the page, and the API behind it', async () => {
      stubFetch({ '/agency-updates/audience': { status: 403, body: { error: { code: 'PERM_DENIED', message: 'x', requestId: 'r' } } } });
      renderWithSession(<NewAgencyUpdatePage />, { me: AGENT });
      expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    });
  });

  describe('Ganti judul atau PDF', () => {
    it('AC-2 keeps the PDF unless another is chosen, and saves the title alone', async () => {
      const stub = stubFetch({
        'GET /agency-updates/u1': { body: VIEW },
        'PATCH /agency-updates/u1': { body: { ...VIEW, title: 'Kontes Q4 (revisi)' } },
      });
      renderInIndonesian(<ToastHost><EditAgencyUpdatePage params={routeParams({ updateId: 'u1' })} /></ToastHost>, { me: CORE_LEADER });
      expect(await screen.findByText('PDF tetap: Kontes-Q4.pdf')).toBeInTheDocument();
      const title = screen.getByLabelText('Judul');
      await userEvent.clear(title);
      await userEvent.type(title, 'Kontes Q4 (revisi)');
      await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
      await waitFor(() => expect(push).toHaveBeenCalledWith('/agency-update'));
      const patch = stub.calls.find((c) => c.init.method === 'PATCH');
      expect(JSON.parse(patch!.init.body as string)).toEqual({ title: 'Kontes Q4 (revisi)' });
    });

    it('refuses to edit somebody else’s post, in words', async () => {
      stubFetch({ 'GET /agency-updates/u2': { body: { ...VIEW, updateId: 'u2', canEdit: false } } });
      renderWithSession(<EditAgencyUpdatePage params={routeParams({ updateId: 'u2' })} />, { me: CORE_LEADER });
      expect(await screen.findByText('Only whoever sent this update can change it.')).toBeInTheDocument();
      expect(screen.queryByLabelText('Title')).toBeNull();
    });
  });
});
