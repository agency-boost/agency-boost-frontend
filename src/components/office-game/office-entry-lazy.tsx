'use client';

import dynamic from 'next/dynamic';

/**
 * **The office game's card, loaded on its own** (bundle budget, 200 kB First Load JS): the drawing (`office-art.ts`)
 * stays out of Home's and *Pencapaian*'s first load. Nothing while it loads, as the card itself draws nothing until
 * its office is read.
 */
export const OfficeEntryCard = dynamic(() => import('./office-entry-card').then((m) => m.OfficeEntryCard), {
  ssr: false, loading: () => null,
});
