'use client';

import { Page } from '@/components/page';
import { SimulasiScreen } from '@/components/proposal/simulasi-screen';
import { useMessages } from '@/i18n/language-provider';
import { proposalFlowMessages } from '@/i18n/messages/proposal-flow';

/**
 * **`/simulasi` — Simulasi premi** (P19.38-T3 AC-3; ADR-0297 §9; UI-256 (26 Nov), R5): a premium without a lead, from
 * *Lainnya › Aktivitas* and the sidebar. Gated by `premium:calculate` — every member who sells (the Owner and an Admin
 * through their rung); the API prices it (`POST /premiums/calculate`).
 */
export default function SimulasiPage() {
  const t = useMessages(proposalFlowMessages).simulasi;
  return (
    <Page title={t.title} permission="premium:calculate">
      <SimulasiScreen />
    </Page>
  );
}
