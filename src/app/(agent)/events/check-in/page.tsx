'use client';

import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { checkInToast } from '@/components/events/check-in-toast';
import { Modal } from '@/components/ui/modal';
import { Button, ErrorBanner } from '@/components/ui/field';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { checkInMessages } from '@/i18n/messages/check-in';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { checkIn, codeFromScan, type CheckInResult } from '@/lib/event-check-in';
import { useQuery } from '@/lib/use-query';

const ScanCheckIn = dynamic(() => import('@/components/events/check-in-scan').then((m) => m.ScanCheckIn), { ssr: false });

/**
 * **`/events/check-in?c={code}` — where a phone camera opens the app** (P19.34-T2 AC-2; ADR-0293 §2; R9: *"Phone camera
 * scan opens the app on the check-in"*): the QR the steward shows carries this address, so the phone's own camera opens
 * it, signed in or through sign-in and back. Over the events list (the layout's), it checks the reader in at once and says
 * how it went — *Check-in berhasil · 09.05*, and *+1 Menghadiri meeting atau training… di Activity* — or why not, in the
 * server's words: a stale code, an event not for them (*Event ini khusus leader*), check-in not open.
 *
 * **Sent once**: a reload, or React's second mount in development, sends nothing more; the server answers a second
 * check-in with the first anyway. Without a code it offers *Scan QR check-in*. Its states are ours (L-01).
 */
export default function CheckInPage() {
  return (
    // `useSearchParams` needs a boundary (`lib/use-query.ts`).
    <Suspense fallback={null}>
      <CheckInLanding />
    </Suspense>
  );
}

function CheckInLanding() {
  const t = useMessages(checkInMessages);
  const figures = useFigureLanguage();
  const router = useRouter();
  const query = useQuery();
  const raw = typeof query.c === 'string' ? query.c : '';
  const code = raw ? codeFromScan(raw) : null;
  const [result, setResult] = useState<CheckInResult | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [scanning, setScanning] = useState(false);
  const sent = useRef<string | null>(null);

  useEffect(() => {
    if (!code || sent.current === code) return;
    sent.current = code;
    checkIn(code).then(setResult).catch((err) => setError(toDisplayError(err)));
  }, [code]);

  const back = () => router.push('/events');
  return (
    <>
      <Modal open title={t.pageTitle} onClose={back} className="max-w-[420px]">
        {result && (
          <div role="status">
            <p className="m-0 rounded-md bg-pill-green px-3 py-2 text-md font-bold text-pill-green-ink">{checkInToast(result, figures)}</p>
            <p className="m-0 mt-2 text-md font-semibold text-navy">{result.title}</p>
            {result.activity && <p className="m-0 mt-1 text-sm text-muted">{t.addedToActivity({ activity: result.activity })}</p>}
          </div>
        )}
        {error && <ErrorBanner {...error} />}
        {!code && !result && <p className="m-0 text-md text-muted">{raw ? t.notOurCode : t.noCode}</p>}
        {code && !result && !error && <p role="status" className="m-0 text-md text-muted">{t.checking}</p>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {!result && (error || !code) && <Button variant="secondary" onClick={() => setScanning(true)}>{t.scanQrCheckIn}</Button>}
          <Button onClick={back}>{t.toEvents}</Button>
        </div>
      </Modal>
      {scanning && (
        <ScanCheckIn
          onClose={() => setScanning(false)}
          onDone={(done) => { setScanning(false); setError(null); setResult(done); }}
        />
      )}
    </>
  );
}
