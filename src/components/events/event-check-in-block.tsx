'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/field';
import { LineIcon } from '@/components/ui/line-icon';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { checkInMessages } from '@/i18n/messages/check-in';
import { readCheckInCode, type CheckInCounts, type CheckInResult } from '@/lib/event-check-in';
import type { GuestEvent, GuestEventCan } from '@/lib/events';
import { formatOfficeTime, OFFICE_TIME_ZONE } from '@/lib/format';

/** The three whole-screen views, loaded when one is opened: most visits open none. */
const CheckInQr = dynamic(() => import('./check-in-qr').then((m) => m.CheckInQr), { ssr: false });
const ScanCheckIn = dynamic(() => import('./check-in-scan').then((m) => m.ScanCheckIn), { ssr: false });
const AttendanceList = dynamic(() => import('./attendance-list').then((m) => m.AttendanceList), { ssr: false });

/**
 * **The check-in, where an event is read** (P19.34-T2 AC-3; stop motion L, `evDetail`; the Calendar's event and
 * Lainnya › Event › detail both open the event's modal, so this is both entry points): what the server says the reader
 * may do, and nothing else.
 *
 * - **The KPM Owner and an Admin** (`can.showCheckIn`): *Akan hadir n · Sudah check-in n*, ***Tampilkan QR check-in***
 *   while check-in is open, and *Daftar hadir* (`can.attendanceList`) at any time.
 * - **Everybody the event is for** (`can.checkIn`): ***Scan QR check-in*** while it is open — whatever they answered (R9)
 *   — and, once checked in, *Check-in berhasil · 09.05* in green.
 * - Nothing at all for a reader with none of these, or an event whose check-in neither opened nor holds theirs.
 */
export function EventCheckInBlock({ event, can, onCheckedIn }: {
  event: GuestEvent;
  can: GuestEventCan;
  onCheckedIn: (result: CheckInResult) => void;
}) {
  const t = useMessages(checkInMessages);
  const figures = useFigureLanguage();
  const [open, setOpen] = useState<'qr' | 'scan' | 'list' | null>(null);
  const [counts, setCounts] = useState<CheckInCounts | null>(null);
  const shows = Boolean(can.showCheckIn);
  const isOpen = Boolean(event.checkIn?.open);
  const checkedInAt = event.me.checkedInAt ?? null;

  useEffect(() => {
    if (!shows) return undefined;
    let live = true;
    readCheckInCode(event.id).then((view) => { if (live) setCounts(view.counts); }).catch(() => undefined);
    return () => { live = false; };
  }, [shows, event.id, open]);

  const scans = Boolean(can.checkIn) && !shows && isOpen && !checkedInAt;
  if (!shows && !scans && !checkedInAt) return null;

  return (
    <div className="mb-5 rounded-lg border border-hairline bg-base p-4" data-block="check-in">
      {shows && counts && (
        <dl className="m-0 mb-3 grid grid-cols-2 gap-2 text-md">
          <div><dt className="text-sm text-muted">{t.going}</dt><dd className="m-0 font-bold text-navy">{counts.going}</dd></div>
          <div><dt className="text-sm text-muted">{t.checkedInCount}</dt><dd className="m-0 font-bold text-navy">{counts.checkedIn}</dd></div>
        </dl>
      )}
      {checkedInAt && !shows && (
        <p role="status" className="m-0 rounded-md bg-pill-green px-3 py-2 text-md font-bold text-pill-green-ink">
          {t.yourCheckIn({ time: formatOfficeTime(checkedInAt, OFFICE_TIME_ZONE, figures) })}
        </p>
      )}
      {shows && isOpen && (
        <Button className="h-12 w-full gap-1.5" onClick={() => setOpen('qr')}>
          <LineIcon name="qr" className="h-[18px] w-[18px]" />
          {t.showQrCheckIn}
        </Button>
      )}
      {scans && (
        <Button className="h-12 w-full gap-1.5" onClick={() => setOpen('scan')}>
          <LineIcon name="qr" className="h-[18px] w-[18px]" />
          {t.scanQrCheckIn}
        </Button>
      )}
      {shows && can.attendanceList && (
        <Button variant="secondary" className="mt-2 h-12 w-full" onClick={() => setOpen('list')}>{t.attendanceList}</Button>
      )}

      {open === 'qr' && <CheckInQr eventId={event.id} title={event.title} onClose={() => setOpen(null)} />}
      {open === 'list' && <AttendanceList eventId={event.id} title={event.title} onClose={() => setOpen(null)} />}
      {open === 'scan' && (
        <ScanCheckIn
          onClose={() => setOpen(null)}
          onDone={(result) => { setOpen(null); onCheckedIn(result); }}
        />
      )}
    </div>
  );
}
