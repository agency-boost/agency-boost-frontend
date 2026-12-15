'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { checkInToast } from '@/components/events/check-in-toast';
import { LineIcon } from '@/components/ui/line-icon';
import { TAP_AREA } from '@/components/ui/phone';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { checkInMessages } from '@/i18n/messages/check-in';
import { cn } from '@/lib/cn';
import { dismissedKey, readOpenCheckIn, type CheckInResult, type OpenCheckInEvent } from '@/lib/event-check-in';
import { formatClock, formatShortDay } from '@/lib/format';

const CheckInQr = dynamic(() => import('@/components/events/check-in-qr').then((m) => m.CheckInQr), { ssr: false });
const ScanCheckIn = dynamic(() => import('@/components/events/check-in-scan').then((m) => m.ScanCheckIn), { ssr: false });

/** Whether the reader closed this event's card on this device. A storage that refuses forgets it: the card shows. */
function dismissed(eventId: string): boolean {
  try {
    return window.localStorage.getItem(dismissedKey(eventId)) === '1';
  } catch {
    return false;
  }
}

/**
 * **The event-now card** (P19.34-T2 AC-3; ADR-0293 §2; the 24 Nov brief R9 §1; stop motion P, `evHome`): **from 15
 * minutes before an event's start to its end**, a navy card — the date box (*26 · NOV*), *Check-in dibuka · mulai 09.00*,
 * the title, the place, ✕ — and the one action: ***Tampilkan QR*** for the KPM Owner and an Admin, ***Scan QR*** for
 * everybody the event is for, whatever they answered. **Gone after the check-in**, with the toast *Check-in berhasil ·
 * 09.05 · +5 poin* (the server's `points`; the part is left out when it is `null` — OD-526).
 *
 * - **The server decides** whether there is one and which action (`GET /events/check-in/open`); the window is in the
 *   office's zone there, never the browser's clock. Home places it below the streak strip, above the buttons.
 * - **✕ closes it on this device** (`localStorage`, a per-device convenience: a storage that refuses shows it again).
 * - Nothing at all while it loads, when nothing is open, or when the read fails: it is an addition to Home, never a
 *   reason Home shows an error.
 */
export function EventNowCard({ onToast, className }: { onToast: (message: string) => void; className?: string }) {
  const t = useMessages(checkInMessages);
  const figures = useFigureLanguage();
  const [event, setEvent] = useState<OpenCheckInEvent | null>(null);
  const [open, setOpen] = useState<'qr' | 'scan' | null>(null);

  useEffect(() => {
    let live = true;
    readOpenCheckIn()
      .then((answer) => { if (live) setEvent(answer.event && !dismissed(answer.event.eventId) ? answer.event : null); })
      .catch(() => undefined);
    return () => { live = false; };
  }, []);

  if (!event) return null;

  const close = () => {
    try {
      window.localStorage.setItem(dismissedKey(event.eventId), '1');
    } catch {
      // A storage that refuses: the card goes for this visit only.
    }
    setEvent(null);
  };
  const done = (result: CheckInResult) => {
    setOpen(null);
    setEvent(null);
    onToast(checkInToast(result, figures));
  };
  const [day, month] = formatShortDay(event.startsOn, {}, figures).split(' ');
  const show = event.role === 'show';

  return (
    <section
      aria-label={event.title}
      data-event-now=""
      className={cn('relative flex flex-col gap-3 rounded-[18px] bg-secondary p-3 text-secondary-contrast', className)}
    >
      <div className="flex items-center gap-3 pr-9">
        <div aria-hidden="true" className="flex h-14 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-secondary-contrast/[0.12]">
          <span className="text-xl font-extrabold leading-none">{day}</span>
          <span className="mt-0.5 text-2xs font-bold uppercase opacity-80">{month}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="m-0 flex items-center gap-1.5 text-xs font-bold text-on-secondary-accent">
            <span aria-hidden="true" className="h-[7px] w-[7px] rounded-full bg-on-secondary-accent" />
            {t.opens({ time: formatClock(event.startTime, figures) })}
          </p>
          <h2 className="m-0 mt-0.5 truncate text-lg font-extrabold">{event.title}</h2>
          {event.location && <p className="m-0 truncate text-sm opacity-80">{event.location}</p>}
        </div>
      </div>
      <button
        type="button"
        onClick={close}
        aria-label={t.closeCard({ title: event.title })}
        className={cn('absolute right-2 top-1.5 flex h-8 w-8 items-center justify-center rounded-full text-secondary-contrast/70 hover:bg-secondary-contrast/10', TAP_AREA)}
      >
        <LineIcon name="close" className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => setOpen(show ? 'qr' : 'scan')}
        className="flex h-11 items-center justify-center gap-1.5 rounded-pill bg-action-on-secondary text-md font-bold text-action-on-secondary-contrast hover:bg-action-on-secondary-hover"
      >
        <LineIcon name="qr" className="h-[18px] w-[18px]" />
        {show ? t.showQr : t.scanQr}
      </button>

      {open === 'qr' && <CheckInQr eventId={event.eventId} title={event.title} onClose={() => setOpen(null)} />}
      {open === 'scan' && <ScanCheckIn onClose={() => setOpen(null)} onDone={done} />}
    </section>
  );
}
