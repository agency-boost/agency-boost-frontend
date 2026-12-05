'use client';

import { useEffect } from 'react';

/**
 * **A failure's code, said to the console instead of the page** (P18.9-T4 AC-10, ADR-0176 §10; UI-032; since P19.32-T1
 * AC-3 every failure's — ADR-0291 §2, UI-220 (24 Nov)): what `ErrorBanner` draws beside the sentence it shows. Once per
 * failure shown, after it is drawn — never on a re-render — so whoever is debugging has it and the reader is given the
 * sentence alone. A server's failure is said with what support quotes (`reference`: *PERM_DENIED · r-1*), one the browser
 * detected with its code. Draws nothing.
 *
 * Its own client module, so `field.tsx` stays free of hooks: it is reached from the server's graph too.
 */
export function ConsoleCode({ code, message, reference }: { code: string; message: string; reference?: string | null }) {
  useEffect(() => {
    // eslint-disable-next-line no-console
    console.warn(`[${reference ?? code}] ${message}`);
  }, [code, message, reference]);
  return null;
}
