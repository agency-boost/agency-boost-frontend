'use client';

import { Suspense } from 'react';
import { FnaCalculatorAlone } from '@/components/fna/fna-screens';
import { Page } from '@/components/page';
import { useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { FLOW_EXIT } from '@/lib/flow-shell';
import { fnaLeadHref } from '@/lib/hrefs';
import { useQuery } from '@/lib/use-query';

/**
 * **`/fna/kalkulator` — *Kalkulator alokasi* alone** (P19.39-T1 AC-1; ADR-0298 §1; R8 *Update 27 Nov (fields + entry)*):
 * a page titled *Kalkulator alokasi* with only the calculator, starting empty; nothing is saved to a lead. `?leadId=`
 * (UI-296, 14 Dec), from a lead's Hasil: that lead's numbers, and ‹ back to its Hasil.
 */
export default function FnaCalculatorPage() {
  return <Suspense fallback={null}><FnaCalculatorAt /></Suspense>;
}

function FnaCalculatorAt() {
  const query = useQuery();
  const leadId = typeof query.leadId === 'string' && query.leadId !== '' ? query.leadId : null;
  const t = useMessages(fnaMessages).calc;
  return (
    <Page title={t.title} permission="fna:read" flow={{ exitHref: leadId ? fnaLeadHref(leadId, 'hasil') : FLOW_EXIT.fna }}>
      <FnaCalculatorAlone leadId={leadId} />
    </Page>
  );
}
