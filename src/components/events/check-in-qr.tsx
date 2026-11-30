'use client';

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { ErrorBanner, Button } from '@/components/ui/field';
import { LineIcon } from '@/components/ui/line-icon';
import { TAP_AREA } from '@/components/ui/phone';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { checkInMessages } from '@/i18n/messages/check-in';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { initialsOf } from '@/lib/calendar';
import { cn } from '@/lib/cn';
import { checkInUrl, readCheckInCode, type CheckInCode } from '@/lib/event-check-in';
import { formatOfficeTime, OFFICE_TIME_ZONE } from '@/lib/format';
import { useScrollLock } from '@/lib/use-scroll-lock';

/** How often the live list under the QR is read again, besides each new window (R9: *"appear live"*). */
export const CHECK_IN_POLL_MS = 5_000;

/**
 * **The QR's side: 260px on a phone, the screen's from 768px** (stop motion L, `qrShow`: *"QR besar di HP atau
 * proyektor"*; the walk of Phases 19.32–19.41, finding 6 — it stayed 260px on a 1280 × 800 laptop). From 768px it is 62%
 * of the screen's height, never wider than the screen less its margins, at most 720px — a projector's — so the title and
 * *Scan untuk check-in* stay above it and the list starts below it. The column it stands in grows with it.
 */
export const QR_SIDE = 'h-[260px] w-[260px] md:h-[min(62vh,calc(100vw_-_6rem),720px)] md:w-[min(62vh,calc(100vw_-_6rem),720px)]';
const QR_COLUMN = 'max-w-[420px] md:max-w-[max(420px,calc(min(62vh,calc(100vw_-_6rem),720px)_+_2rem))]';

/**
 * ***Tampilkan QR check-in*** (P19.34-T2 AC-1, AC-2; ADR-0293 §2; the 24 Nov brief R9; stop motion L, `qrShow`): the whole
 * screen navy — the event's title and ✕, *Scan untuk check-in*, **the QR on white**, *Kode berganti setiap 30 detik*,
 * and ***Sudah check-in*** — the names, newest first, each with its time, the newest lighter.
 *
 * - **The code is the server's** (`GET /kpm/settings/events/:id/check-in`, the KPM Owner and the KPM Admins only): signed
 *   for its 30-second window and read again when the window ends, and every `CHECK_IN_POLL_MS` for the list. The QR
 *   carries `{origin}/events/check-in?c={code}`, so a phone camera opens the app on the check-in.
 * - **Drawn here, from the code alone**: `qrcode`, loaded when the screen opens (as `InviteQr`).
 * - Closed by ✕ and by Escape; the page behind does not scroll. Its states are ours (L-01): drawing, closed (before the
 *   opening, after the end), a failed read with *Coba lagi*.
 */
export function CheckInQr({ eventId, title, onClose }: { eventId: string; title: string; onClose: () => void }) {
  const t = useMessages(checkInMessages);
  const figures = useFigureLanguage();
  const [view, setView] = useState<CheckInCode | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useScrollLock(true);

  const read = useCallback(async () => {
    try {
      setView(await readCheckInCode(eventId));
      setError(null);
    } catch (err) {
      setError(toDisplayError(err));
    }
  }, [eventId]);

  // The list every few seconds; the code again the moment its window ends.
  useEffect(() => {
    void read();
    const timer = setInterval(() => void read(), CHECK_IN_POLL_MS);
    return () => clearInterval(timer);
  }, [read, attempt]);
  useEffect(() => {
    if (!view?.expiresAt) return undefined;
    const wait = Math.max(0, new Date(view.expiresAt).getTime() - Date.now()) + 50;
    const timer = setTimeout(() => void read(), wait);
    return () => clearTimeout(timer);
  }, [view?.expiresAt, read]);

  const code = view?.code ?? null;
  useEffect(() => {
    let live = true;
    if (!code) {
      setSrc(null);
      return undefined;
    }
    void (async () => {
      try {
        const { toDataURL } = await import('qrcode');
        // Drawn at the largest side it is shown (720px), so a projector's is not an enlarged picture.
        const url = await toDataURL(checkInUrl(code, window.location.origin), { width: 720, margin: 1, errorCorrectionLevel: 'M' });
        if (live) setSrc(url);
      } catch {
        if (live) setSrc(null);
      }
    })();
    return () => { live = false; };
  }, [code]);

  useEffect(() => { box.current?.focus(); }, []);
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    }
  };

  const shownTitle = view?.title ?? title;
  return (
    <div
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={keys}
      data-check-in-qr=""
      className="fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-secondary px-6 pb-8 pt-[max(1.5rem,env(safe-area-inset-top))] text-secondary-contrast outline-none"
    >
      <div className={cn('mx-auto flex w-full items-center justify-between gap-3', QR_COLUMN)}>
        <h2 id={titleId} className="m-0 truncate text-lg font-bold">{shownTitle}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close}
          className={cn('relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-secondary-contrast hover:bg-secondary-contrast/10', TAP_AREA)}
        >
          <LineIcon name="close" className="h-5 w-5" />
        </button>
      </div>

      <div className={cn('mx-auto flex w-full flex-col items-center', QR_COLUMN)}>
        {error && !view && (
          <div className="mt-6 w-full text-navy">
            <ErrorBanner {...error} />
            <Button variant="secondary" className="mt-3" onClick={() => setAttempt((n) => n + 1)}>{t.tryAgain}</Button>
          </div>
        )}
        {view && !view.open && (
          <p role="status" className="mt-10 text-center text-base text-secondary-contrast/85">
            {new Date(view.opensAt).getTime() > Date.now()
              ? t.closedNotYet({ time: formatOfficeTime(view.opensAt, OFFICE_TIME_ZONE, figures) })
              : t.closedEnded}
          </p>
        )}
        {(!view || view.open) && !(error && !view) && (
          <>
            <p className="mt-2 text-center text-base text-secondary-contrast/85">{t.scanToCheckIn}</p>
            <div className="mt-5 rounded-[20px] bg-white p-4" data-qr-code={code ?? ''}>
              {src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={src} alt={t.qrAlt({ title: shownTitle })} width={260} height={260} className={cn('block', QR_SIDE)} />
              ) : (
                <div role="status" className={cn('flex items-center justify-center text-sm text-muted', QR_SIDE)}>{t.drawing}</div>
              )}
            </div>
            <p className="mt-3 text-center text-sm text-secondary-contrast/70">{t.rotates({ seconds: view?.rotateSeconds ?? 30 })}</p>
          </>
        )}

        {view && (
          <section className="mt-6 w-full" aria-labelledby={`${titleId}-list`}>
            <h3 id={`${titleId}-list`} className="m-0 text-xs font-bold uppercase tracking-wide text-secondary-contrast/70">{t.checkedInHeading}</h3>
            {view.checkIns.length === 0 ? (
              <p className="mt-2 text-sm text-secondary-contrast/70">{t.nobodyYet}</p>
            ) : (
              <ul className="m-0 mt-2 flex list-none flex-col gap-1.5 p-0" aria-live="polite">
                {view.checkIns.map((person, i) => (
                  <li
                    key={person.membershipId}
                    className={cn('flex items-center gap-2.5 rounded-md px-2.5 py-2 text-md', i === 0 ? 'bg-secondary-contrast/15' : 'bg-secondary-contrast/[0.07]')}
                  >
                    <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary-contrast/15 text-2xs font-bold">
                      {initialsOf(person.name)}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{person.name}</span>
                    <span className="text-sm text-secondary-contrast/70">{formatOfficeTime(person.checkedInAt, OFFICE_TIME_ZONE, figures)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
