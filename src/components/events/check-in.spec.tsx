import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithSession, stubFetch } from '@test/harness';
import { guestEvent, OWNER_ME, RINA_ME, rollCall, rollRow } from '@test/events-fixtures';
import type { CheckInCode } from '@/lib/event-check-in';
import { AttendanceList } from './attendance-list';
import { CheckInQr, QR_SIDE } from './check-in-qr';
import { cameraFailure, checkInToast, ScanCheckIn } from './check-in-scan';
import { EventCheckInBlock } from './event-check-in-block';

vi.mock('qrcode', () => ({ toDataURL: vi.fn(async (text: string) => `data:image/png;qr,${encodeURIComponent(text)}`) }));

const CODE = 'c1.64b7f0c2a1b2c3d4e5f60718.1q2w3e.AbCdEfGhIjKlMnOpQrStUv';
const SHOW = 'GET /kpm/settings/events/ev-kickoff/check-in';
const ROLL = 'GET /kpm/settings/events/ev-kickoff/attendance';

function codeView(over: Partial<CheckInCode> = {}): CheckInCode {
  return {
    eventId: 'ev-kickoff', title: 'Kickoff 2026', startsAt: '2026-11-26T02:00:00Z', endsAt: '2026-11-26T06:00:00Z',
    opensAt: '2026-11-26T01:45:00Z', open: true, code: CODE, expiresAt: new Date(Date.now() + 30_000).toISOString(),
    rotateSeconds: 30, counts: { going: 12, checkedIn: 2 },
    checkIns: [
      { membershipId: 'm-bill', name: 'Bill Santoso', checkedInAt: '2026-11-26T02:12:00Z', method: 'qr' },
      { membershipId: 'm-fe', name: 'Felicia Elvina', checkedInAt: '2026-11-26T02:05:00Z', method: 'qr' },
    ],
    ...over,
  };
}

describe('QR check-in (P19.34-T2)', () => {
  afterEach(() => vi.unstubAllGlobals());

  describe('AC-1, AC-2 Tampilkan QR check-in', () => {
    it('draws the code as the app’s check-in address, says it rotates, and lists the check-ins newest first', async () => {
      stubFetch({ [SHOW]: { body: codeView() } });
      renderWithSession(<CheckInQr eventId="ev-kickoff" title="Kickoff 2026" onClose={vi.fn()} />, { me: OWNER_ME });
      const box = await screen.findByRole('dialog', { name: 'Kickoff 2026' });
      const img = await within(box).findByRole('img', { name: 'Check-in QR code for Kickoff 2026' });
      expect(decodeURIComponent(img.getAttribute('src')!)).toContain(`/events/check-in?c=${CODE}`);
      expect(within(box).getByText('Scan to check in')).toBeInTheDocument();
      expect(within(box).getByText('The code changes every 30 seconds')).toBeInTheDocument();
      expect(within(box).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['BSBill Santoso09:12', 'FEFelicia Elvina09:05']);
    });

    it('says when check-in opens instead of a code, and closes on Escape', async () => {
      stubFetch({ [SHOW]: { body: codeView({ open: false, code: null, expiresAt: null, opensAt: '2999-01-01T01:45:00Z', checkIns: [] }) } });
      const onClose = vi.fn();
      renderWithSession(<CheckInQr eventId="ev-kickoff" title="Kickoff 2026" onClose={onClose} />, { me: OWNER_ME });
      expect(await screen.findByText(/^Check-in opens at /)).toBeInTheDocument();
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
      await userEvent.keyboard('{Escape}');
      expect(onClose).toHaveBeenCalled();
    });
  });

  describe('AC-2 Scan QR check-in', () => {
    it('without the browser’s barcode reader, says how the phone camera does it', async () => {
      stubFetch({});
      renderWithSession(<ScanCheckIn onDone={vi.fn()} onClose={vi.fn()} />, { me: RINA_ME });
      expect(await screen.findByText(/Open your phone’s camera and point it at the QR/)).toBeInTheDocument();
      expect(screen.getByText('Point the camera at the QR on the screen')).toBeInTheDocument();
    });

    /*
     * The walk of Phases 19.32–19.41, finding 8: with permission given and no camera at all, it said *Kamera belum
     * diizinkan* — asking the reader to allow what they had allowed. What `getUserMedia` threw decides the line now.
     */
    describe('the camera that does not open: refused, or not there (the walk of 19.32–19.41, finding 8)', () => {
      const devices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
      afterEach(() => {
        if (devices) Object.defineProperty(navigator, 'mediaDevices', devices);
        else delete (navigator as unknown as { mediaDevices?: unknown }).mediaDevices;
      });
      function cameraThrows(name: string) {
        vi.stubGlobal('BarcodeDetector', class { detect() { return Promise.resolve([]); } });
        Object.defineProperty(navigator, 'mediaDevices', {
          configurable: true, value: { getUserMedia: vi.fn().mockRejectedValue(new DOMException('camera', name)) },
        });
      }

      it('reads the browser’s refusal from its name', () => {
        expect(['NotAllowedError', 'SecurityError', 'PermissionDeniedError'].map((n) => cameraFailure(new DOMException('x', n))))
          .toEqual(['denied', 'denied', 'denied']);
        expect(['NotFoundError', 'DevicesNotFoundError', 'OverconstrainedError', 'ConstraintNotSatisfiedError']
          .map((n) => cameraFailure({ name: n }))).toEqual(['missing', 'missing', 'missing', 'missing']);
        expect([cameraFailure(new DOMException('busy', 'NotReadableError')), cameraFailure(new TypeError('x')), cameraFailure(null)])
          .toEqual(['unavailable', 'unavailable', 'unavailable']);
      });

      it('refused: asks for it, or the phone’s own camera', async () => {
        stubFetch({});
        cameraThrows('NotAllowedError');
        renderWithSession(<ScanCheckIn onDone={vi.fn()} onClose={vi.fn()} />, { me: RINA_ME });
        expect(await screen.findByRole('status')).toHaveTextContent(/^The camera is not allowed\. Allow it in your browser, or open your phone’s camera/);
      });

      it('allowed but there is none: says so, and how the phone’s own camera does it — never “not allowed”', async () => {
        stubFetch({});
        cameraThrows('NotFoundError');
        renderWithSession(<ScanCheckIn onDone={vi.fn()} onClose={vi.fn()} />, { me: RINA_ME });
        const note = await screen.findByRole('status');
        expect(note).toHaveTextContent(/^This device has no camera to open\. Open your phone’s camera and point it at the QR/);
        expect(note).not.toHaveTextContent(/not allowed/i);
      });
    });

    it('the toast: the time, and the points only once the server gives them (OD-526)', () => {
      expect(checkInToast({ checkedInAt: '2026-11-26T02:05:00Z', points: null, already: false }, 'id')).toBe('Check-in berhasil · 09.05');
      expect(checkInToast({ checkedInAt: '2026-11-26T02:05:00Z', points: 5, already: false }, 'id')).toBe('Check-in berhasil · 09.05 · +5 poin');
      expect(checkInToast({ checkedInAt: '2026-11-26T02:05:00Z', points: null, already: true }, 'id')).toBe('Sudah check-in · 09.05');
    });
  });

  /*
   * The walk of Phases 19.32–19.41, finding 1: each overlay's ✕ wore `TAP_AREA` unpositioned, so its 44px square hung from
   * the overlay — `fixed inset-0` — and covered the screen; on a phone every tap closed it. jsdom lays nothing out, so the
   * ✕ is its classes here (`ui/tap-area.spec.ts` reads every use): the square is the ✕'s own.
   */
  describe('the ✕ takes its own 44px, not the screen (the walk of 19.32–19.41, finding 1)', () => {
    const squareOnItself = (button: HTMLElement) => {
      expect(button.className).toContain('max-md:after:absolute');
      expect(button).toHaveClass('relative');
    };

    it('on Tampilkan QR check-in, the scanner and Daftar hadir', async () => {
      stubFetch({ [SHOW]: { body: codeView() }, [ROLL]: { body: rollCall({ eventId: 'ev-kickoff', title: 'Kickoff 2026', people: [] }) } });
      const qr = renderWithSession(<CheckInQr eventId="ev-kickoff" title="Kickoff 2026" onClose={vi.fn()} />, { me: OWNER_ME });
      squareOnItself(within(await screen.findByRole('dialog', { name: 'Kickoff 2026' })).getByRole('button', { name: 'Close' }));
      qr.unmount();
      const scan = renderWithSession(<ScanCheckIn onDone={vi.fn()} onClose={vi.fn()} />, { me: RINA_ME });
      squareOnItself(within(screen.getByRole('dialog', { name: 'Scan check-in QR' })).getByRole('button', { name: 'Close' }));
      scan.unmount();
      const onClose = vi.fn();
      renderWithSession(<AttendanceList eventId="ev-kickoff" title="Kickoff 2026" onClose={onClose} />, { me: OWNER_ME });
      squareOnItself(within(screen.getByRole('dialog', { name: 'Attendance list' })).getByRole('button', { name: 'Close' }));
      // A tab is a tab: choosing one keeps the list open.
      await userEvent.click(await screen.findByRole('tab', { name: /^Did not come/ }));
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  /*
   * The walk of Phases 19.32–19.41, finding 6 (stop motion L: *"QR besar di HP atau proyektor"*): 260px on a phone, the
   * screen's from 768px — it stayed about 290px on a 1280 × 800 laptop.
   */
  it('the QR is 260px on a phone and sized to the screen from 768px, the column growing with it', async () => {
    stubFetch({ [SHOW]: { body: codeView() } });
    renderWithSession(<CheckInQr eventId="ev-kickoff" title="Kickoff 2026" onClose={vi.fn()} />, { me: OWNER_ME });
    const img = await screen.findByRole('img', { name: 'Check-in QR code for Kickoff 2026' });
    expect(img).toHaveClass(...QR_SIDE.split(' '));
    expect(QR_SIDE.split(' ')).toEqual(expect.arrayContaining(['h-[260px]', 'w-[260px]', 'md:w-[min(62vh,calc(100vw_-_6rem),720px)]']));
    expect(img.closest('[data-check-in-qr] > div:last-child')!.className).toMatch(/md:max-w-\[max\(420px,/);
  });

  describe('AC-3 the event’s own place', () => {
    const can = { rsvp: true, cancelRsvp: true, claim: true, feedback: true };
    const open = guestEvent({ id: 'ev-kickoff', title: 'Kickoff 2026', checkIn: { opensAt: '2026-11-26T01:45:00Z', open: true } });

    it('the Owner gets the counts, Tampilkan QR check-in and Daftar hadir', async () => {
      stubFetch({ [SHOW]: { body: codeView() } });
      renderWithSession(
        <EventCheckInBlock event={open} can={{ ...can, checkIn: true, showCheckIn: true, attendanceList: true }} onCheckedIn={vi.fn()} />,
        { me: OWNER_ME },
      );
      expect(await screen.findByText('12')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Show check-in QR' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Attendance list' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Scan check-in QR' })).not.toBeInTheDocument();
    });

    it('an invitee scans while it is open, whatever they answered; once checked in, says so', () => {
      stubFetch({});
      const { rerender } = renderWithSession(
        <EventCheckInBlock event={{ ...open, me: { ...open.me, rsvp: 'cancelled' } }} can={{ ...can, checkIn: true }} onCheckedIn={vi.fn()} />,
        { me: RINA_ME },
      );
      expect(screen.getByRole('button', { name: 'Scan check-in QR' })).toBeInTheDocument();
      rerender(<EventCheckInBlock event={{ ...open, me: { ...open.me, checkedInAt: '2026-11-26T02:05:00Z' } }} can={{ ...can, checkIn: true }} onCheckedIn={vi.fn()} />);
      expect(screen.getByRole('status')).toHaveTextContent('Checked in · 09:05');
      expect(screen.queryByRole('button', { name: 'Scan check-in QR' })).not.toBeInTheDocument();
    });

    it('draws nothing before check-in opens for a member, nor for a reader who may do none of it', () => {
      stubFetch({});
      const { container } = renderWithSession(
        <EventCheckInBlock event={{ ...open, checkIn: { opensAt: open.checkIn!.opensAt, open: false } }} can={{ ...can, checkIn: true }} onCheckedIn={vi.fn()} />,
        { me: RINA_ME },
      );
      expect(container.querySelector('[data-block="check-in"]')).toBeNull();
    });
  });

  describe('AC-4 Daftar hadir and Check-in manual', () => {
    const call = rollCall({
      eventId: 'ev-kickoff', title: 'Kickoff 2026', phase: 'running', ended: false, startsOn: '2026-11-26',
      people: [
        rollRow({ membershipId: 'm-fe', name: 'Felicia Elvina', rsvp: null, checkedInAt: '2026-11-26T02:05:00Z', checkInMethod: 'qr' }),
        rollRow({ membershipId: 'm-js', name: 'Jasper Sugiharto', rsvp: 'going', checkedInAt: '2026-11-26T02:20:00Z', checkInMethod: 'manual', checkedInBy: 'Maya Halim' }),
        rollRow({ membershipId: 'm-st', name: 'Stefen', rsvp: 'going' }),
        rollRow({ membershipId: 'm-bs', name: 'Bill Santoso', rsvp: 'cancelled' }),
        rollRow({ membershipId: 'm-an', name: 'Ani', rsvp: null }),
      ],
      can: { confirm: false, checkIn: true },
    });

    it('three tabs with their counts; the Check-in tab newest first, by hand marked oleh admin', async () => {
      stubFetch({ [ROLL]: { body: call } });
      renderWithSession(<AttendanceList eventId="ev-kickoff" title="Kickoff 2026" onClose={vi.fn()} />, { me: OWNER_ME });
      const tabs = await screen.findByRole('tablist', { name: 'Attendance list' });
      expect(within(tabs).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Checked in 2', 'Did not come 1', 'Not coming 2']);
      const panel = screen.getByRole('tabpanel');
      expect(within(panel).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['JSJasper Sugiharto09:20 · by admin', 'FEFelicia Elvina09:05']);
      await userEvent.click(within(tabs).getByRole('tab', { name: 'Not coming 2' }));
      expect(within(screen.getByRole('tabpanel')).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['AAniNo answer yet', 'BSBill SantosoDeclined']);
    });

    it('Check-in manual checks somebody in and shows the list as the server answers it', async () => {
      const after = { ...call, people: call.people.map((p) => (p.membershipId === 'm-st' ? { ...p, checkedInAt: '2026-11-26T02:30:00Z', checkInMethod: 'manual' as const } : p)) };
      const stub = stubFetch({ [ROLL]: { body: call }, 'POST /kpm/settings/events/ev-kickoff/check-ins': { status: 201, body: after } });
      renderWithSession(<AttendanceList eventId="ev-kickoff" title="Kickoff 2026" onClose={vi.fn()} />, { me: OWNER_ME });
      await userEvent.click(await screen.findByRole('button', { name: 'Check in by hand' }));
      const picker = await screen.findByRole('dialog', { name: 'Check in by hand' });
      expect(within(picker).getAllByRole('listitem').map((li) => li.textContent?.replace('Check in', ''))).toEqual(['Stefen', 'Bill Santoso', 'Ani']);
      await userEvent.click(within(picker).getByRole('button', { name: 'Check in Stefen' }));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Check in by hand' })).not.toBeInTheDocument());
      expect(JSON.parse(String(stub.calls.find((c) => c.url.includes('/check-ins'))!.init.body))).toEqual({ membershipId: 'm-st' });
      expect(within(screen.getByRole('tablist', { name: 'Attendance list' })).getAllByRole('tab')[0]).toHaveTextContent('Checked in 3');
    });
  });
});
