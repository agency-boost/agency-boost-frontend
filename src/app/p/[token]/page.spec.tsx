import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderInIndonesian, renderWithSession, routeParams, stubFetch } from '@test/harness';
import { englishOnly, englishShown } from '@test/english-left';
import { proposalFlowMessages } from '@/i18n/messages/proposal-flow';
import ProposalLinkPage from './page';

vi.mock('@/lib/pdf-pages', () => ({
  openPdf: async () => ({
    pages: 1,
    draw: async (_n: number, _c: HTMLCanvasElement, cssWidth: number) => ({ cssWidth, cssHeight: cssWidth * 1.414, text: 'Proposal' }),
    close: () => {},
  }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/p/TOKEN',
  useSearchParams: () => new URLSearchParams(''),
  useParams: () => ({ token: 'TOKEN' }),
}));

/**
 * **The client's short link** (`/p/[token]`; P19.38-T3 AC-2; ADR-0297 §7): opened signed out, the PDF the link names
 * (`GET /proposal-links/:token/pdf`) and *Unduh PDF*; a dead link says the server's one sentence.
 */
describe('/p/[token], the client’s short link (P19.38-T3 AC-2)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('P19.38-T3 AC-2 signed out: reads the PDF the link names, and offers Download PDF', async () => {
    const { calls } = stubFetch({
      '/auth/refresh': { status: 401, body: { error: { code: 'AUTH_REFRESH_INVALID', message: 'No session.', requestId: 'r' } } },
      '/proposal-links/TOKEN/pdf': { body: new Blob(['%PDF-1.3'], { type: 'application/pdf' }) },
    });
    renderWithSession(<ProposalLinkPage params={routeParams({ token: 'TOKEN' })} />, { me: null });
    expect(await screen.findByRole('button', { name: 'Download PDF' })).toBeInTheDocument();
    expect(calls.some((c) => c.url.includes('/proposal-links/TOKEN/pdf'))).toBe(true);
  });

  it('P19.38-T3 AC-2 a dead link: the server’s sentence, nothing else', async () => {
    stubFetch({
      '/auth/refresh': { status: 401, body: { error: { code: 'AUTH_REFRESH_INVALID', message: 'No session.', requestId: 'r' } } },
      '/proposal-links/TOKEN/pdf': { status: 404, body: { error: { code: 'PROPOSAL_NOT_FOUND', message: 'This proposal link is no longer valid. Ask your agent to send it again.', requestId: 'r' } } },
    });
    renderWithSession(<ProposalLinkPage params={routeParams({ token: 'TOKEN' })} />, { me: null });
    expect(await screen.findByText('This proposal link is no longer valid. Ask your agent to send it again.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument();
  });

  it('a link opened too often (429): the server’s sentence, nothing else — the permission review of 19.32–19.41, finding 5', async () => {
    stubFetch({
      '/auth/refresh': { status: 401, body: { error: { code: 'AUTH_REFRESH_INVALID', message: 'No session.', requestId: 'r' } } },
      '/proposal-links/TOKEN/pdf': {
        status: 429,
        body: { error: { code: 'AUTH_RATE_LIMITED', message: 'This proposal link has been opened too often. Try again in 60 minute(s).', details: { retryAfterSeconds: 3600 }, requestId: 'r' } },
      },
    });
    renderWithSession(<ProposalLinkPage params={routeParams({ token: 'TOKEN' })} />, { me: null });
    expect(await screen.findByText('This proposal link has been opened too often. Try again in 60 minute(s).')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument();
  });

  it('P19.38-T3 AC-2 in Indonesian: Unduh PDF, and no English of ours', async () => {
    stubFetch({
      '/auth/refresh': { status: 401, body: { error: { code: 'AUTH_REFRESH_INVALID', message: 'No session.', requestId: 'r' } } },
      '/proposal-links/TOKEN/pdf': { body: new Blob(['%PDF-1.3'], { type: 'application/pdf' }) },
    });
    renderInIndonesian(<ProposalLinkPage params={routeParams({ token: 'TOKEN' })} />, { me: null });
    expect(await screen.findByRole('button', { name: 'Unduh PDF' })).toBeInTheDocument();
    expect(englishShown(document.body, englishOnly(proposalFlowMessages))).toEqual([]);
  });
});
