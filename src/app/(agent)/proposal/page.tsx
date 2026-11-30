'use client';

import { Page } from '@/components/page';
import { ProposalHistory } from '@/components/proposal/proposal-history';
import { useMessages } from '@/i18n/language-provider';
import { proposalFlowMessages } from '@/i18n/messages/proposal-flow';

/**
 * **`/proposal` — *Proposal saya*** (P19.38-T3 AC-1; ADR-0297 §8; UI-254 (26 Nov), R4): *Draf n · Terkirim n*, *+ Proposal
 * baru*. Its own item in *Lainnya › Aktivitas* and the sidebar since P19.38 (R1), so no Sales tools strip. Gated by
 * `proposal:read`, every field role's own (the Owner and an Admin through their rung); the API answers the reader's own.
 */
export default function ProposalPage() {
  const t = useMessages(proposalFlowMessages).mine;
  return (
    <Page title={t.title} permission="proposal:read">
      <ProposalHistory />
    </Page>
  );
}
