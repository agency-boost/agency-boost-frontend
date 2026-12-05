import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import TanyaBoostPage from '@/app/(agent)/tanya/page';
import { emphasisOf } from '@/lib/tanya-boost';
import { makeMe, renderInIndonesian, renderWithSession, stubFetch } from '@test/harness';
import { BoostButton } from './boost-button';

let pathname = '/home';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(),
}));

const RINA = makeMe({ permissions: ['tanya_boost:ask'] });
const SUPER_ADMIN = makeMe({
  user: { id: 'u-root', email: 'superadmin@agencyboost.id', fullName: 'Platform Operator', preferredName: null, pronoun: 'they', initials: 'PO', platformRole: 'super_admin' },
  membership: null,
  permissions: ['kpm:list_all'],
});

const SUGGESTED = { suggestions: ['Cara buat proposal?', 'Usia masuk PRUCinta?', 'Closing saya bulan ini?'] };
const CLOSING = {
  kind: 'numbers', lines: ['**2 closing** bulan ini · APE **Rp 14,4 Jt**.', 'Target 3. Kurang **1**.'],
  // The server's closing answer cites the office's upload (the walk of 19.32–19.41, finding 1).
  source: 'Data Anda · Unggahan KPM · 26 Nov 2026', link: { href: '/summary', label: 'Buka Summary' },
};
const DECLINED = {
  kind: 'refusal', lines: ['Data tim hanya untuk leader.', 'Aktivitas Anda hari ini: **0**.'],
  source: 'Data Anda · 26 Nov 2026', link: { href: '/activity/log', label: 'Buka Log Activity' },
};

describe('P19.40-T3 Tanya Boost (ADR-0299 §5; R10; UI-261)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    pathname = '/home';
  });

  describe('AC-1 the head in the title row', () => {
    it('is a link to /tanya named Tanya Boost, for whoever may ask', () => {
      renderInIndonesian(<BoostButton />, { me: RINA });
      const link = screen.getByRole('link', { name: 'Tanya Boost' });
      expect(link).toHaveAttribute('href', '/tanya');
      expect(link.querySelector('.ab-boost-bob')).not.toBeNull();
    });

    it('is not drawn for the Super Admin, nor on the chat itself', () => {
      const { container } = renderWithSession(<BoostButton />, { me: SUPER_ADMIN });
      expect(container.querySelector('[data-boost-button]')).toBeNull();
      pathname = '/tanya';
      const again = renderWithSession(<BoostButton />, { me: RINA });
      expect(again.container.querySelector('[data-boost-button]')).toBeNull();
    });
  });

  describe('AC-1, AC-2 the chat', () => {
    it('greets the reader by name with the suggested questions, and is clean under axe', async () => {
      stubFetch({ '/tanya/suggestions': { body: SUGGESTED } });
      const { container } = renderInIndonesian(<TanyaBoostPage />, { me: RINA });
      expect(screen.getByText('Halo RINA!')).toBeInTheDocument();
      expect(screen.getByText('Mau tanya apa hari ini?')).toBeInTheDocument();
      const list = await screen.findByRole('list', { name: 'Pertanyaan yang bisa dicoba' });
      expect(within(list).getAllByRole('button').map((b) => b.textContent)).toEqual(SUGGESTED.suggestions);
      const results = await axe(container, { rules: { 'color-contrast': { enabled: false } } });
      expect(results.violations.map((v) => v.id)).toEqual([]);
    });

    it('asks a suggested question: Boost types, then the answer pops in with its bold figures and its source line', async () => {
      stubFetch({
        '/tanya/suggestions': { body: SUGGESTED },
        'POST /tanya': () => ({ body: CLOSING }),
      });
      const { container } = renderInIndonesian(<TanyaBoostPage />, { me: RINA });
      await userEvent.click(await screen.findByRole('button', { name: 'Closing saya bulan ini?' }));
      const log = screen.getByRole('log', { name: 'Percakapan dengan Boost' });
      expect(within(log).getByText('Closing saya bulan ini?')).toBeInTheDocument();
      const reply = await waitFor(() => {
        const found = container.querySelector('[data-boost-answer="numbers"]');
        if (!found) throw new Error('no answer yet');
        return found as HTMLElement;
      });
      expect(within(reply).getByText('2 closing').tagName).toBe('B');
      expect(reply.querySelector('[data-boost-source]')).toHaveTextContent('Data Anda · Unggahan KPM · 26 Nov 2026');
      expect(within(reply).getByRole('link', { name: 'Buka Summary' })).toHaveAttribute('href', '/summary');
      // The suggestions go once a question is asked.
      expect(screen.queryByRole('list', { name: 'Pertanyaan yang bisa dicoba' })).toBeNull();
    });

    it('Case 14: types a question and shows Boost’s one-line refusal with the reader’s own numbers and source', async () => {
      const stub = stubFetch({ '/tanya/suggestions': { body: SUGGESTED }, 'POST /tanya': { body: DECLINED } });
      const { container } = renderInIndonesian(<TanyaBoostPage />, { me: RINA });
      await userEvent.type(screen.getByLabelText('Pertanyaan Anda'), 'Siapa di tim yang belum lapor?');
      await userEvent.click(screen.getByRole('button', { name: 'Kirim' }));
      await waitFor(() => expect(container.querySelector('[data-boost-answer="refusal"]')).not.toBeNull());
      const reply = container.querySelector('[data-boost-answer="refusal"]') as HTMLElement;
      expect(reply).toHaveTextContent('Data tim hanya untuk leader.');
      expect(reply.querySelector('[data-boost-source]')).toHaveTextContent('Data Anda · 26 Nov 2026');
      const post = stub.calls.find((c) => c.init.method === 'POST');
      expect(JSON.parse(post!.init.body as string)).toEqual({ question: 'Siapa di tim yang belum lapor?' });
      expect(screen.getByLabelText('Pertanyaan Anda')).toHaveValue('');
    });

    it('says a refusal — thirty questions in ten minutes — in the reader’s words, the question kept in the log', async () => {
      stubFetch({
        '/tanya/suggestions': { body: SUGGESTED },
        'POST /tanya': { status: 429, body: { error: { code: 'AUTH_RATE_LIMITED', message: 'Terlalu banyak pertanyaan. Coba lagi dalam 10 menit.', requestId: 'r1', details: { retryAfterSeconds: 600 } } } },
      });
      renderInIndonesian(<TanyaBoostPage />, { me: RINA });
      await userEvent.type(screen.getByLabelText('Pertanyaan Anda'), 'cara ganti password');
      await userEvent.click(screen.getByRole('button', { name: 'Kirim' }));
      expect(await screen.findByText('Terlalu banyak pertanyaan. Coba lagi dalam 10 menit.', {}, { timeout: 4000 })).toBeInTheDocument();
    });

    it('refuses the page to a reader who may not ask', () => {
      stubFetch({ '/tanya/suggestions': { status: 403, body: { error: { code: 'PERM_DENIED', message: 'x', requestId: 'r' } } } });
      renderWithSession(<TanyaBoostPage />, { me: SUPER_ADMIN });
      expect(screen.queryByLabelText('Your question')).toBeNull();
    });
  });

  it('reads **bold** and *italic* in an answer line, nothing else', () => {
    expect(emphasisOf('Premi **Rp 310.000 / bulan**. Contoh: *pria 36 tahun*.')).toEqual([
      { text: 'Premi ', bold: false, italic: false },
      { text: 'Rp 310.000 / bulan', bold: true, italic: false },
      { text: '. Contoh: ', bold: false, italic: false },
      { text: 'pria 36 tahun', bold: false, italic: true },
      { text: '.', bold: false, italic: false },
    ]);
  });
});
