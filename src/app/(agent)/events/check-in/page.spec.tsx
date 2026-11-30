import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InLanguage, renderWithSession, stubFetch } from '@test/harness';
import { englishOnly, englishShown } from '@test/english-left';
import { checkInMessages } from '@/i18n/messages/check-in';
import { RINA_ME } from '@test/events-fixtures';
import CheckInPage from './page';

const CODE = 'c1.64b7f0c2a1b2c3d4e5f60718.1q2w3e.AbCdEfGhIjKlMnOpQrStUv';
const query = { current: new URLSearchParams() };
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useSearchParams: () => query.current,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

describe('/events/check-in — where a phone camera opens the app (P19.34-T2 AC-2)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('checks the reader in with the code from the address, once, and says what it added', async () => {
    query.current = new URLSearchParams({ c: CODE });
    const stub = stubFetch({
      'POST /events/check-in': {
        status: 201,
        body: {
          eventId: 'ev', title: 'Kickoff 2026', checkedInAt: '2026-11-26T02:05:00Z', method: 'qr', already: false,
          activity: 'Menghadiri meeting atau training dari KPM atau perusahaan', points: null,
        },
      },
    });
    renderWithSession(<CheckInPage />, { me: RINA_ME });
    expect(await screen.findByText('Checked in · 09:05')).toBeInTheDocument();
    expect(screen.getByText('+1 Menghadiri meeting atau training dari KPM atau perusahaan in Activity')).toBeInTheDocument();
    expect(stub.calls.filter((c) => c.url.includes('/events/check-in'))).toHaveLength(1);
    expect(JSON.parse(String(stub.calls[0].init.body))).toEqual({ code: CODE });
  });

  it('says the server’s refusal — a code from a screenshot two minutes old', async () => {
    query.current = new URLSearchParams({ c: CODE });
    stubFetch({
      'POST /events/check-in': {
        status: 409,
        body: { error: { code: 'EVENT_CHECK_IN_CODE_EXPIRED', message: 'This code has expired. Scan the QR on the organiser’s screen again.' } },
      },
    });
    renderWithSession(<CheckInPage />, { me: RINA_ME });
    expect(await screen.findByText(/This code has expired/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Scan check-in QR' })).toBeInTheDocument();
  });

  it('sends nothing for an address with no code, or a code that is not ours', async () => {
    query.current = new URLSearchParams({ c: 'not-a-code' });
    const stub = stubFetch({});
    renderWithSession(<CheckInPage />, { me: RINA_ME });
    expect(await screen.findByText('This is not an AgencyBoost check-in QR.')).toBeInTheDocument();
    expect(stub.calls).toHaveLength(0);
  });

  it('P19.34-T2 in Indonesian: the brief’s words, nothing English left', async () => {
    query.current = new URLSearchParams({ c: CODE });
    stubFetch({
      'POST /events/check-in': {
        status: 201,
        body: {
          eventId: 'ev', title: 'Kickoff 2026', checkedInAt: '2026-11-26T02:05:00Z', method: 'qr', already: false,
          activity: 'Menghadiri meeting atau training dari KPM atau perusahaan', points: 5,
        },
      },
    });
    renderWithSession(<InLanguage language="id"><CheckInPage /></InLanguage>, { me: RINA_ME });
    expect(await screen.findByText('Check-in berhasil · 09.05 · +5 poin')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kembali ke daftar event' })).toBeInTheDocument();
    expect(englishShown(document.body, englishOnly(checkInMessages))).toEqual([]);
  });
});
