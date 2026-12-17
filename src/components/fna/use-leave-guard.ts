'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

/**
 * ***Keluar? Jawaban tersimpan sebagai draft.*** (R1, 14 Dec; UI-271): while `active`, a link of the app out of this screen
 * — ‹, the navigation, the menu — waits for the answer. `stays` names the links that do not leave; a link that opens
 * elsewhere (a new tab, another site, a download) is never held. The phone's own back gesture cannot be asked: the draft is
 * saved either way.
 */
export function useLeaveGuard(active: boolean, stays: (url: URL, link: HTMLAnchorElement) => boolean) {
  const router = useRouter();
  const [go, setGo] = useState<(() => void) | null>(null);
  const staying = useRef(stays);
  staying.current = stays;

  useEffect(() => {
    if (!active) return undefined;
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || staying.current(url, link)) return;
      event.preventDefault();
      event.stopPropagation();
      const back = link.hasAttribute('data-flow-back') && window.history.length > 1;
      setGo(() => () => { if (back) router.back(); else router.push(`${url.pathname}${url.search}${url.hash}`); });
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [active, router]);

  return {
    asking: go !== null,
    /** A button of this screen that leaves it: asks first while `active`. */
    leave: (to: () => void) => { if (active) setGo(() => to); else to(); },
    stay: () => setGo(null),
    confirm: () => { const to = go; setGo(null); to?.(); },
  };
}
