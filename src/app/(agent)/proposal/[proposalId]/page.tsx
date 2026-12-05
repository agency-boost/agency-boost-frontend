'use client';

import { Suspense, use } from 'react';
import { Page } from '@/components/page';
import { ProposalFlowScreen } from '@/components/proposal/flow-screens';
import { useMessages } from '@/i18n/language-provider';
import { proposalMessages } from '@/i18n/messages/proposal';
import { FLOW_EXIT } from '@/lib/flow-shell';
import { stepOf } from '@/lib/proposals';
import { useQuery } from '@/lib/use-query';

/**
 * **`/proposal/[proposalId]` — a stored proposal** (P19.38-T2; ADR-0297 §3): `?step=klien`, `data`, `produk` (the
 * default) or `pdf`; P19.14's `1`, `2` and `3` still open. Another member's, another office's or a deleted proposal is the
 * API's `404 PROPOSAL_NOT_FOUND`, for every role, shown as the step's error.
 */
export default function ProposalStepsPage({ params }: { params: Promise<{ proposalId: string }> }) {
  const { proposalId } = use(params);
  return (
    <Suspense fallback={null}>
      <ProposalAt id={decodeURIComponent(proposalId)} />
    </Suspense>
  );
}

function ProposalAt({ id }: { id: string }) {
  const t = useMessages(proposalMessages);
  const query = useQuery();
  const step = stepOf(typeof query.step === 'string' ? query.step : null);
  return (
    <Page title={t.title} permission="proposal:read" flow={{ exitHref: FLOW_EXIT.proposal }}>
      <ProposalFlowScreen key={id} id={id} step={step} />
    </Page>
  );
}
