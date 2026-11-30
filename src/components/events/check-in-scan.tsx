'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { ErrorBanner } from '@/components/ui/field';
import { LineIcon } from '@/components/ui/line-icon';
import { TAP_AREA } from '@/components/ui/phone';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { checkInMessages } from '@/i18n/messages/check-in';
import type { Language } from '@/i18n/language';
import { messagesIn } from '@/i18n/catalogue';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { checkIn, codeFromScan, type CheckInResult } from '@/lib/event-check-in';
import { formatOfficeTime, OFFICE_TIME_ZONE } from '@/lib/format';
import { useScrollLock } from '@/lib/use-scroll-lock';

/** The browser's own barcode reader, where it has one (Chrome on Android): no library, no new dependency (ADR-0293 §2). */
interface DetectedBarcode { rawValue: string }
interface BarcodeReader { detect(source: CanvasImageSource): Promise<DetectedBarcode[]> }
type BarcodeReaderClass = new (options: { formats: string[] }) => BarcodeReader;

/** How often a frame is read for a code. */
const SCAN_EVERY_MS = 300;

/**
 * **Why the camera did not open, from what `getUserMedia` threw** (the walk of Phases 19.32–19.41, finding 8): *denied* —
 * the reader or the browser said no (`NotAllowedError`, `SecurityError`, Chrome's old `PermissionDeniedError`), so the
 * line asks them to allow it; *missing* — allowed, but there is no camera to open (`NotFoundError`, `OverconstrainedError`,
 * their old names), so it says so; anything else — the camera busy, the request aborted — *unavailable*, the browser's line.
 * Every one ends with the phone's own camera, which opens the app on the check-in.
 */
export function cameraFailure(error: unknown): 'denied' | 'missing' | 'unavailable' {
  const name = error && typeof error === 'object' && 'name' in error ? String((error as { name: unknown }).name) : '';
  if (['NotAllowedError', 'SecurityError', 'PermissionDeniedError'].includes(name)) return 'denied';
  if (['NotFoundError', 'DevicesNotFoundError', 'OverconstrainedError', 'ConstraintNotSatisfiedError'].includes(name)) return 'missing';
  return 'unavailable';
}

/**
 * **The toast a check-in ends with** (R9 §1: *"Check-in berhasil · 09.05 · +5 poin"*): the time in the office's zone,
 * and the points **only as the server gives them** — the ledger's `points` (+5), or `null` when nothing was earned, so
 * nothing says a number nobody has earned (OD-526).
 */
export function checkInToast(result: Pick<CheckInResult, 'checkedInAt' | 'points' | 'already'>, figures: Language): string {
  const t = messagesIn(checkInMessages, figures);
  const time = formatOfficeTime(result.checkedInAt, OFFICE_TIME_ZONE, figures);
  if (result.already) return t.already({ time });
  return result.points ? `${t.success({ time })} · ${t.points({ n: result.points })}` : t.success({ time });
}

/**
 * ***Scan QR check-in*** (P19.34-T2 AC-1, AC-2; stop motion L, `qrScan`): the whole screen dark, *Scan QR check-in* and ✕,
 * the camera with an orange frame, *Arahkan kamera ke QR di layar* — and the check-in the moment a code is read.
 *
 * - **The camera is read by the browser's own `BarcodeDetector`** where it has one; nothing is added to the app. Where
 *   it has none, the camera is refused, or there is no camera at all, it says which in one line (`cameraFailure`) and
 *   how the phone's own camera does the same: the QR is the app's check-in address, which opens the app on the
 *   check-in (`/events/check-in`).
 * - **A QR that is not ours is never sent** (`codeFromScan`): *Ini bukan QR check-in AgencyBoost*, and it keeps looking.
 * - **What the server answers is said here**: a stale code (*Kode ini sudah kedaluwarsa…*), an event not for the reader
 *   (*Event ini khusus leader*), check-in not open — and on success the overlay closes with the result.
 */
export function ScanCheckIn({ onDone, onClose }: { onDone: (result: CheckInResult) => void; onClose: () => void }) {
  const t = useMessages(checkInMessages);
  const video = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  useScrollLock(true);

  useEffect(() => { box.current?.focus(); }, []);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let live = true;
    const Reader = (globalThis as unknown as { BarcodeDetector?: BarcodeReaderClass }).BarcodeDetector;
    if (!Reader || !navigator.mediaDevices?.getUserMedia) {
      setNote(t.noCamera);
      return undefined;
    }
    const reader = new Reader({ formats: ['qr_code'] });
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (!live || !video.current) return;
        video.current.srcObject = stream;
        await video.current.play().catch(() => undefined);
        timer = setInterval(() => {
          if (!video.current || busyRef.current) return;
          void reader.detect(video.current).then(async (found) => {
            const text = found[0]?.rawValue;
            if (!text || busyRef.current) return;
            const code = codeFromScan(text);
            if (!code) {
              setNote(t.notOurCode);
              return;
            }
            busyRef.current = true;
            setBusy(true);
            setError(null);
            try {
              onDone(await checkIn(code));
            } catch (err) {
              setError(toDisplayError(err));
              // A refused code is not read again at once: the next frame would send it once more.
              setTimeout(() => { busyRef.current = false; setBusy(false); }, 2_000);
            }
          }).catch(() => undefined);
        }, SCAN_EVERY_MS);
      } catch (err) {
        if (!live) return;
        const why = cameraFailure(err);
        setNote(why === 'denied' ? t.cameraDenied : why === 'missing' ? t.cameraMissing : t.noCamera);
      }
    })();
    return () => {
      live = false;
      if (timer) clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
    // The words are read once, as the camera opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    }
  };

  return (
    <div
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={keys}
      data-check-in-scan=""
      className="fixed inset-0 z-[70] flex flex-col bg-ink text-white outline-none"
    >
      <div className="flex items-center justify-between px-4 pt-[max(1.5rem,env(safe-area-inset-top))]">
        <h2 id={titleId} className="m-0 text-md font-bold">{t.scannerTitle}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close}
          className={cn('relative flex h-11 w-11 items-center justify-center rounded-full text-white hover:bg-white/10', TAP_AREA)}
        >
          <LineIcon name="close" className="h-5 w-5" />
        </button>
      </div>
      <div className="relative mx-auto mt-10 h-[248px] w-[248px] overflow-hidden rounded-[20px] border-4 border-primary">
        {/* The camera's own picture; no words in it. */}
        <video ref={video} muted playsInline className="h-full w-full object-cover" aria-hidden="true" />
      </div>
      <p className="mx-6 mt-6 text-center text-md">{busy ? t.checking : t.aimCamera}</p>
      {note && <p role="status" className="mx-6 mt-3 text-center text-sm text-white/80">{note}</p>}
      {error && <div className="mx-4 mt-4 text-navy"><ErrorBanner {...error} /></div>}
    </div>
  );
}

/** The figures' language for a caller outside a component that has it. */
export function useCheckInToast(): (result: CheckInResult) => string {
  const figures = useFigureLanguage();
  return (result) => checkInToast(result, figures);
}
