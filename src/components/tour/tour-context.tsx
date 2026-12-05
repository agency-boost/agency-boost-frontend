'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { readTour, updateTour, type TourAction, type TourView } from '@/lib/home';
import { useCan, useSession } from '@/lib/session';
import { TourContext, type TourValue } from './tour-state';

/** The context, its value and its hook live in `tour-state.ts`, which `Page` reads without loading this provider. */
export { TourContext, useTour, type TourValue } from './tour-state';

/**
 * **The welcome tour's state, read once for the field application** (P19.36-T2 AC-1; ADR-0295 §5; R10, UI-237): Home's
 * popup and its strip, and the guide bar on each real page, read the same answer, **the server's, per membership**
 * (`GET /home/tour`) — never browser storage, so it follows the member to every device.
 *
 * **Read only where it can be offered**: a field member who holds `tour:read` — never a KPM's staff admin (R2), who
 * holds no hierarchy grant — and **never in a support session**, which may not walk it (`tour:update` is blocked
 * while impersonating), so an operator is never stopped by somebody else's welcome.
 */
export function TourProvider({ children }: { children: ReactNode }) {
  const { me } = useSession();
  const mayRead = useCan('tour:read');
  const offered = mayRead && !me?.isImpersonating && me?.membership?.isStaff !== true && !!me?.membership;
  const [view, setView] = useState<TourView | null>(null);
  const [settled, setSettled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const membershipId = me?.membership?.membershipId ?? null;

  useEffect(() => {
    if (!offered) {
      setView(null);
      setSettled(true);
      return;
    }
    let live = true;
    setSettled(false);
    // A failed read draws nothing: the tour is a welcome, never a wall in front of the page.
    readTour()
      .then((next) => { if (live) setView(next); })
      .catch(() => { if (live) setView(null); })
      .finally(() => { if (live) setSettled(true); });
    return () => { live = false; };
  }, [offered, membershipId]);

  const act = useCallback(async (action: TourAction) => {
    setBusy(true);
    setError(null);
    try {
      const next = await updateTour(action);
      setView(next);
      return next;
    } catch (err) {
      setError(toDisplayError(err));
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const value = useMemo<TourValue>(() => ({ view, act, busy, error, settled }), [view, act, busy, error, settled]);
  return <TourContext.Provider value={value}>{children}</TourContext.Provider>;
}
