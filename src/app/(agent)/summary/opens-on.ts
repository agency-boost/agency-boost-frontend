import type { SummaryView } from '@/components/personal-summary';

/**
 * **The view `/summary` opens on when its address names no period** (P19.33-T2; UI-224 of 24 November, mockup F):
 * ***Tahunan***, *Bulanan* one tap away. A module of its own so the specs about each view's content can open where they
 * are about; `opens-on.spec.tsx` pins the page's own.
 */
export const SUMMARY_OPENS_ON: SummaryView = 'year';
