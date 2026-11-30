import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import AgentLayout from '@/app/(agent)/layout';
import { makeMe, renderInIndonesian, routeParams, stubFetch } from '@test/harness';
import { englishOnly, englishShown } from '@test/english-left';
import { ALONE_15, FNA_PERMISSIONS, KARTIKA_ANSWERS, KARTIKA_CALC, KARTIKA_LEAD, PATOKAN } from '@test/fna-fixtures';
import { BUDI, SHELL } from '@test/proposal-fixtures';
import { fnaMessages } from '@/i18n/messages/fna';
import { DEFAULT_PLAN, writeDraft } from '@/lib/fna';
import FnaClientPage from './analisa/page';
import FnaLeadPage from './analisa/[leadId]/page';
import FnaCalculatorPage from './kalkulator/page';

const nav = vi.hoisted(() => ({ search: '', pathname: '/fna' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useParams: () => ({ leadId: 'l-kartika' }),
}));

const RINA = makeMe({
  membership: { membershipId: 'mem-rina', kpmId: 'kpm-1', orgLevelCode: 'AGENT', hierarchyRole: 'agent', status: 'active', isKpmOwner: false, isKpmAdmin: false, directCount: 0 },
  permissions: FNA_PERMISSIONS,
});
const ENGLISH = englishOnly(fnaMessages);
const noEnglishLeft = () => expect(englishShown(document.body, ENGLISH)).toEqual([]);
const clean = async () => expect((await axe(document.body, { rules: { 'color-contrast': { enabled: false } } })).violations).toHaveLength(0);
const stubs = () => stubFetch({
  ...SHELL,
  'GET /leads?': { body: { rows: [KARTIKA_LEAD, BUDI], total: 2, page: 1, pageSize: 50 } },
  'GET /leads/l-kartika': { body: { ...KARTIKA_LEAD, history: [] } },
  'GET /fna/leads/l-kartika': { body: { ...KARTIKA_CALC, leadId: 'l-kartika', version: 1, savedAt: '2026-11-27T03:00:00.000Z', answers: KARTIKA_ANSWERS, plan: DEFAULT_PLAN } },
  'POST /fna/calculate': (call) => ({ body: (call.body as { answers: unknown }).answers ? KARTIKA_CALC : { patokan: PATOKAN, analysis: null, allocation: ALONE_15 } }),
});

/**
 * **The Financial Needs Analysis in Indonesian, under axe** (P19.39; P18.10-T7 AC-1): ① *Klien*, ② *Pertanyaan*, ③ *Hasil*
 * and the *Kalkulator alokasi* alone — no English word the glossary does not keep, every screen clean.
 */
describe('P19.39 the Financial Needs Analysis in Indonesian, under axe', () => {
  afterEach(() => { vi.unstubAllGlobals(); writeDraft('l-kartika', null); });

  it('① Klien (id)', async () => {
    nav.pathname = '/fna/analisa'; nav.search = '';
    stubs();
    renderInIndonesian(<AgentLayout><FnaClientPage /></AgentLayout>, { me: RINA });
    expect(await screen.findByText('Ibu Kartika Dewanti')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lanjut' })).toBeInTheDocument();
    noEnglishLeft();
    await clean();
  });

  it('② Pertanyaan (id): Alur uang per bulan, Bisa disisihkan, Dana darurat saat ini, Belum / Sudah, Tujuan, Aset & investasi, Pensiun di usia, Warisan', async () => {
    nav.pathname = '/fna/analisa/l-kartika'; nav.search = '';
    stubs();
    renderInIndonesian(<AgentLayout><FnaLeadPage params={routeParams({ leadId: 'l-kartika' })} /></AgentLayout>, { me: RINA });
    expect(await screen.findByText('Alur uang per bulan')).toBeInTheDocument();
    await waitFor(() => expect(document.querySelector('[data-fna-spare="ok"]')).toHaveTextContent('2 jt'));
    for (const words of ['= Bisa disisihkan', 'Dana darurat saat ini', 'Tujuan', 'Aset & investasi', 'Pensiun di usia', 'Warisan', 'Tentang klien', '42 th · Perempuan · Tidak merokok']) {
      expect(screen.getAllByText(words).length).toBeGreaterThan(0);
    }
    expect(screen.getByRole('button', { name: 'Lihat hasil' })).toBeInTheDocument();
    noEnglishLeft();
    await clean();
  });

  it('③ Hasil (id)', async () => {
    nav.pathname = '/fna/analisa/l-kartika'; nav.search = 'step=hasil';
    stubs();
    renderInIndonesian(<AgentLayout><FnaLeadPage params={routeParams({ leadId: 'l-kartika' })} /></AgentLayout>, { me: RINA });
    expect(await screen.findByText('Strategi personal finance')).toBeInTheDocument();
    expect(screen.getByText('Langkah berikutnya')).toBeInTheDocument();
    expect(screen.getAllByText('Kalkulator alokasi').length).toBeGreaterThan(0);
    noEnglishLeft();
    await clean();
  });

  it('Kalkulator alokasi alone (id)', async () => {
    nav.pathname = '/fna/kalkulator'; nav.search = '';
    stubs();
    renderInIndonesian(<AgentLayout><FnaCalculatorPage /></AgentLayout>, { me: RINA });
    expect(await screen.findByText('Kalau penghasilan saya…')).toBeInTheDocument();
    expect(screen.getByText('Alokasi yang tepat')).toBeInTheDocument();
    noEnglishLeft();
    await clean();
  });
});
