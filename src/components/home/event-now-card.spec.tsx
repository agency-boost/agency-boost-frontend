import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithSession, stubFetch } from '@test/harness';
import { OWNER_ME, RINA_ME } from '@test/events-fixtures';
import type { OpenCheckInEvent } from '@/lib/event-check-in';
import { EventNowCard } from './event-now-card';

vi.mock('qrcode', () => ({ toDataURL: vi.fn(async () => 'data:image/png;base64,AAAA') }));

const OPEN = 'GET /events/check-in/open';
const kickoff = (role: 'show' | 'scan'): OpenCheckInEvent => ({
  eventId: 'ev-kickoff', title: 'Kickoff 2026', location: 'Kantor KPM, Ruang serbaguna', startsAt: '2026-11-26T02:00:00Z',
  endsAt: '2026-11-26T06:00:00Z', startsOn: '2026-11-26', startTime: '09:00', endTime: '13:00', role,
});

describe('the Home event-now card (P19.34-T2 AC-3)', () => {
  beforeEach(() => { try { window.localStorage.clear(); } catch { /* none */ } });
  afterEach(() => vi.unstubAllGlobals());

  it('the Owner: the date, Check-in open · starts 09:00, the title, the place and Show QR', async () => {
    stubFetch({ [OPEN]: { body: { event: kickoff('show') } } });
    renderWithSession(<EventNowCard onToast={vi.fn()} />, { me: OWNER_ME });
    const card = await screen.findByRole('region', { name: 'Kickoff 2026' });
    expect(card).toHaveTextContent('26Nov');
    expect(card).toHaveTextContent('Check-in open · starts 09:00');
    expect(card).toHaveTextContent('Kantor KPM, Ruang serbaguna');
    await userEvent.click(screen.getByRole('button', { name: 'Show QR' }));
    expect(await screen.findByRole('dialog', { name: 'Kickoff 2026' })).toBeInTheDocument();
  });

  it('an invitee gets Scan QR; ✕ closes the card, and it stays closed on this device', async () => {
    stubFetch({ [OPEN]: { body: { event: kickoff('scan') } } });
    const { unmount } = renderWithSession(<EventNowCard onToast={vi.fn()} />, { me: RINA_ME });
    expect(await screen.findByRole('button', { name: 'Scan the QR' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Close the card for Kickoff 2026' }));
    expect(screen.queryByRole('region', { name: 'Kickoff 2026' })).not.toBeInTheDocument();
    unmount();
    renderWithSession(<EventNowCard onToast={vi.fn()} />, { me: RINA_ME });
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Kickoff 2026' })).not.toBeInTheDocument());
  });

  it('draws nothing when no check-in is open, or when the read fails', async () => {
    stubFetch({ [OPEN]: { body: { event: null } } });
    const { container, unmount } = renderWithSession(<EventNowCard onToast={vi.fn()} />, { me: RINA_ME });
    await waitFor(() => expect(container.querySelector('[data-event-now]')).toBeNull());
    unmount();
    stubFetch({ [OPEN]: { status: 500, body: { error: { code: 'INTERNAL_ERROR', message: 'x' } } } });
    const again = renderWithSession(<EventNowCard onToast={vi.fn()} />, { me: RINA_ME });
    await waitFor(() => expect(again.container.querySelector('[data-event-now]')).toBeNull());
  });
});
