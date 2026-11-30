import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { agencyUpdateMessages } from '@/i18n/messages/agency-update';
import { tanyaBoostMessages } from '@/i18n/messages/tanya-boost';
import { englishOnly, englishShown } from '@test/english-left';
import { makeMe, renderInIndonesian, routeParams, stubFetch } from '@test/harness';
import EditAgencyUpdatePage from './(agent)/agency-update/[updateId]/edit/page';
import AgencyUpdateViewerPage from './(agent)/agency-update/[updateId]/page';
import NewAgencyUpdatePage from './(agent)/agency-update/new/page';
import AgencyUpdatePage from './(agent)/agency-update/page';
import TanyaBoostPage from './(agent)/tanya/page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/agency-update',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/components/agency-update/pdf-viewer', () => ({ PdfViewer: () => <div /> }));

const AUTHOR = makeMe({ permissions: ['agency_update:read', 'agency_update:post', 'tanya_boost:ask'] });
const ENGLISH = [...englishOnly(agencyUpdateMessages), ...englishOnly(tanyaBoostMessages)];
const VIEW = {
  updateId: 'u1', title: 'Kontes Q4 · Trip Bali', isNew: true, canEdit: true, canDelete: true,
  file: { name: 'Kontes-Q4.pdf', bytes: 1_258_291 }, postedOn: '2026-11-24',
};

/**
 * **Agency Update and Tanya Boost in Indonesian** (P19.40; ADR-0179 §7): the list, *Agency Update baru*, *Ganti judul atau
 * PDF*, the viewer and the chat, read in ID mode — the stop motion's words, and no English message of the two areas left
 * on the screen. English is every other spec's.
 */
describe('P19.40 Agency Update and Tanya Boost in Indonesian', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('/agency-update', async () => {
    stubFetch({ 'GET /agency-updates': { body: [VIEW] } });
    renderInIndonesian(<AgencyUpdatePage />, { me: AUTHOR });
    expect(await screen.findByText('Baru')).toBeInTheDocument();
    expect(englishShown(document.body, ENGLISH)).toEqual([]);
  });

  it('/agency-update/new', async () => {
    stubFetch({ '/agency-updates/audience': { body: { kpmName: 'BSD City', recipients: 29 } } });
    renderInIndonesian(<NewAgencyUpdatePage />, { me: AUTHOR });
    expect(await screen.findByText('Ke seluruh BSD City · 29 orang · tampil di Home 7 hari')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pilih PDF' })).toBeInTheDocument();
    expect(englishShown(document.body, ENGLISH)).toEqual([]);
  });

  it('/agency-update/[updateId]', async () => {
    stubFetch({ 'GET /agency-updates/u1/file': { body: new Blob(['%PDF']) }, 'GET /agency-updates/u1': { body: VIEW } });
    renderInIndonesian(<AgencyUpdateViewerPage params={routeParams({ updateId: 'u1' })} />, { me: AUTHOR });
    expect(await screen.findByRole('button', { name: 'Unduh' })).toBeInTheDocument();
    expect(englishShown(document.body, ENGLISH)).toEqual([]);
  });

  it('/agency-update/[updateId]/edit', async () => {
    stubFetch({ 'GET /agency-updates/u1': { body: VIEW } });
    renderInIndonesian(<EditAgencyUpdatePage params={routeParams({ updateId: 'u1' })} />, { me: AUTHOR });
    expect(await screen.findByText('PDF tetap: Kontes-Q4.pdf')).toBeInTheDocument();
    expect(englishShown(document.body, ENGLISH)).toEqual([]);
  });

  it('/tanya', async () => {
    stubFetch({ '/tanya/suggestions': { body: { suggestions: ['Cara buat proposal?'] } } });
    renderInIndonesian(<TanyaBoostPage />, { me: AUTHOR });
    expect(await screen.findByText('Cara buat proposal?')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Ketik pertanyaan')).toBeInTheDocument();
    expect(englishShown(document.body, ENGLISH)).toEqual([]);
  });
});
