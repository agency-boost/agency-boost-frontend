'use client';

import { useEffect } from 'react';
import { tellOpened } from '@/lib/push';
import { useSession } from '@/lib/session';

/**
 * **Tells the API the app was opened on this device** (2026-12-17; `tellOpened`), for every signed-in member, on any
 * screen: when it starts and when it comes back into view. Never in a support session: the operator's device is not the
 * member's. Draws nothing.
 */
export function DeviceOpened() {
  const { me } = useSession();
  const membershipId = me?.isImpersonating ? null : me?.membership?.membershipId ?? null;
  useEffect(() => {
    if (membershipId === null) return undefined;
    const tell = () => { if (document.visibilityState === 'visible') void tellOpened(membershipId); };
    tell();
    document.addEventListener('visibilitychange', tell);
    return () => document.removeEventListener('visibilitychange', tell);
  }, [membershipId]);
  return null;
}
