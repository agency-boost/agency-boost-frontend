'use client';

import { createContext, useContext } from 'react';
import type { ApiError } from '@/lib/api-client';
import type { TourAction, TourView } from '@/lib/home';

/**
 * **The welcome tour's context, in a module that loads nothing** (the bundle, 2026-11-30): `Page` asks it on every page
 * whether a tour is running before it fetches the guide bar, and every page counts what `Page` imports. The provider,
 * which reads the server, is `tour-context.tsx`'s, and that module re-exports these, so either import reads the same.
 */

/** What the welcome tour's pieces share: the server's state, and the one way to change it. */
export interface TourValue {
  view: TourView | null;
  /** *Mulai*, *Nanti*, *Lanjut ›*, *Lewati*: the server's answer, or the refusal to show. */
  act: (action: TourAction) => Promise<TourView | null>;
  busy: boolean;
  error: ApiError | null;
  /**
   * The read has answered — or there is none to make. Home holds back what would open over the welcome popup (19.41's
   * *Nyalakan notifikasi?* sheet) until it is `true`.
   */
  settled: boolean;
}

export const TourContext = createContext<TourValue | null>(null);

/** The tour where a field page is drawn under `TourProvider`; `null` anywhere else — nothing is drawn then. */
export function useTour(): TourValue | null {
  return useContext(TourContext);
}
