'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { MouseEvent } from 'react';
import { LineIcon } from '@/components/ui/line-icon';
import { useMessages } from '@/i18n/language-provider';
import { flowMessages } from '@/i18n/messages/flow';

/** What a flow page hands its title: where ‹ leaves to when there is no page to go back to. */
export interface FlowTitleBack {
  /** A flow's own list or menu page (`FLOW_EXIT`): `/proposal`, `/fna`. */
  exitHref: string;
}

/** Whether this tab has a page before this one to return to (a link opened fresh has none). */
function hasPageBefore(): boolean {
  return typeof window !== 'undefined' && window.history.length > 1;
}

/**
 * **‹ by the title** (P19.42-T3 AC-2; ADR-0302 §5; §1.2 (2 Dec); P0-0 (2 Dec), second bullet; input D7): a 32px round
 * white button before the title, **returning to the page the agent came from** — Home, *Lainnya*, *Proposal saya*, Leads,
 * the lead's sheet — and, on a flow's first step, leaving the flow; where the tab has no page before (a link opened
 * fresh), it goes to the flow's own page (`exitHref`). A link, so it is one even without the history: the 32px circle is
 * drawn inside a 44px target. Drawn at every width — the flow's own way back.
 */
export function FlowBack({ exitHref }: FlowTitleBack) {
  const t = useMessages(flowMessages);
  const router = useRouter();
  const back = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0 || !hasPageBefore()) return;
    event.preventDefault();
    router.back();
  };
  return (
    <Link
      href={exitHref}
      aria-label={t.back}
      data-flow-back=""
      onClick={back}
      className="-m-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full p-1.5"
    >
      <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-card text-navy shadow-bar">
        <LineIcon name="chevronLeft" className="h-5 w-5" />
      </span>
    </Link>
  );
}
