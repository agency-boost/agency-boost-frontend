'use client';

import { Suspense } from 'react';
import { Page } from '@/components/page';
import { NewProposalFlow } from '@/components/proposal/flow-screens';
import { useMessages } from '@/i18n/language-provider';
import { proposalMessages } from '@/i18n/messages/proposal';
import { useQuery } from '@/lib/use-query';

/**
 * **`/proposal/new` — ① *Klien*, with nothing stored** (P19.38-T2 AC-1; ADR-0297 §3; R2 ①). The shared lead picker;
 * `?leadId=` chooses that lead (*Buat proposal* on a Sales lead's card and sheet, and on Home). *Lanjut* makes the draft
 * with the lead alone and goes on to its ② *Data*.
 */
export default function NewProposalPage() {
  return (
    // `useSearchParams` needs a boundary (`lib/use-query.ts`).
    <Suspense fallback={null}>
      <NewProposalAt />
    </Suspense>
  );
}

function NewProposalAt() {
  const t = useMessages(proposalMessages);
  const query = useQuery();
  const leadId = typeof query.leadId === 'string' && query.leadId !== '' ? query.leadId : null;
  return (
    <Page title={t.title} permission="proposal:read">
      <NewProposalFlow leadId={leadId} />
    </Page>
  );
}
