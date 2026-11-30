import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AgentLayout from '@/app/(agent)/layout';
import AgencyUpdateViewerPage from '@/app/(agent)/agency-update/[updateId]/page';
import { atWidth, makeMe, renderInIndonesian, routeParams, stubFetch } from '@test/harness';
import { SHELL_STUBS } from '@test/events-fixtures';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/agency-update/u1',
  useSearchParams: () => new URLSearchParams(),
}));
// `pdf.js` draws on a canvas jsdom does not have: the viewer's own spec is the browser walk.
vi.mock('./pdf-viewer', () => ({
  PdfViewer: ({ onPages }: { onPages: (n: number) => void }) => {
    onPages(2);
    return <div data-testid="pages" />;
  },
}));
const saved = vi.fn();
vi.mock('@/lib/save-file', () => ({ saveFile: (...args: unknown[]) => saved(...args) }));

const ME = makeMe({ permissions: ['agency_update:read'] });
const VIEW = {
  updateId: 'u1', title: 'Kontes Q4 · Trip Bali', isNew: true, canEdit: false, canDelete: false,
  file: { name: 'Kontes-Q4.pdf', bytes: 1_258_291 }, postedOn: '2026-11-24',
};

describe('P19.40-T1 AC-2 the in-app PDF viewer (R9: Unduh and WhatsApp share)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    saved.mockReset();
  });

  it('titles the page with the post, counts its pages, and Unduh saves the very bytes under the file’s name', async () => {
    const pdf = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    stubFetch({ 'GET /agency-updates/u1/file': { body: pdf }, 'GET /agency-updates/u1': { body: VIEW } });
    renderInIndonesian(<AgencyUpdateViewerPage params={routeParams({ updateId: 'u1' })} />, { me: ME });
    expect(await screen.findByRole('heading', { level: 1, name: 'Kontes Q4 · Trip Bali' })).toBeInTheDocument();
    expect(await screen.findByText('PDF · 2 halaman')).toBeInTheDocument();
    const download = screen.getByRole('button', { name: 'Unduh' });
    await waitFor(() => expect(download).toBeEnabled());
    await userEvent.click(download);
    expect(saved).toHaveBeenCalledWith(expect.any(Blob), 'Kontes-Q4.pdf');
  });

  it('Kirim ke WhatsApp opens WhatsApp with the title and the post’s link where the phone cannot share the file', async () => {
    stubFetch({ 'GET /agency-updates/u1/file': { body: new Blob(['%PDF']) }, 'GET /agency-updates/u1': { body: VIEW } });
    const open = vi.fn();
    vi.stubGlobal('open', open);
    renderInIndonesian(<AgencyUpdateViewerPage params={routeParams({ updateId: 'u1' })} />, { me: ME });
    await userEvent.click(await screen.findByRole('button', { name: 'Kirim ke WhatsApp' }));
    await waitFor(() => expect(open).toHaveBeenCalled());
    expect(open.mock.calls[0][0]).toMatch(/^https:\/\/wa\.me\/\?text=Kontes%20Q4/);
    expect(decodeURIComponent(open.mock.calls[0][0] as string)).toContain('/agency-update/u1');
  });

  /*
   * The walk of Phases 19.32–19.41, finding 11: on a phone the reader had no way back but the tab bar. The stop motion's
   * viewer (`3-agency-update`) draws ‹ before the title. *PDF · n halaman* is the file's own count, read from the PDF as it
   * is drawn — the server keeps no page count, and none is invented: until the pages are drawn it reads *PDF*.
   */
  it('on a phone, ‹ before the title goes back to the list; from 768px it is not drawn', async () => {
    atWidth(375);
    stubFetch({ ...SHELL_STUBS, 'GET /agency-updates/u1/file': { body: new Blob(['%PDF']) }, 'GET /agency-updates/u1': { body: VIEW } });
    renderInIndonesian(<AgentLayout><AgencyUpdateViewerPage params={routeParams({ updateId: 'u1' })} /></AgentLayout>, { me: ME });
    await screen.findByRole('heading', { level: 1, name: 'Kontes Q4 · Trip Bali' });
    const back = screen.getByRole('link', { name: 'Kembali' });
    expect(back).toHaveAttribute('href', '/agency-update');
    expect(back).toHaveClass('md:hidden', 'h-11', 'w-11');
    // Beside the title, in its row.
    expect(back.closest('[data-title-row]')).not.toBeNull();
    expect(await screen.findByText('PDF · 2 halaman')).toBeInTheDocument();
  });

  it('says another KPM’s or a deleted post is not found, in the reader’s words', async () => {
    const notFound = { status: 404, body: { error: { code: 'NOT_FOUND', message: 'Agency Update tidak ditemukan.', requestId: 'r1' } } };
    stubFetch({ 'GET /agency-updates/zz/file': notFound, 'GET /agency-updates/zz': notFound });
    renderInIndonesian(<AgencyUpdateViewerPage params={routeParams({ updateId: 'zz' })} />, { me: ME });
    expect(await screen.findByText('Agency Update tidak ditemukan.')).toBeInTheDocument();
  });
});
