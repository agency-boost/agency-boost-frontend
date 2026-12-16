'use client';

import { FnaCalculatorAlone } from '@/components/fna/fna-screens';
import { Page } from '@/components/page';
import { useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { FLOW_EXIT } from '@/lib/flow-shell';

/**
 * **`/fna/kalkulator` — *Kalkulator alokasi* alone** (P19.39-T1 AC-1; ADR-0298 §1; R8 *Update 27 Nov (fields + entry)*):
 * a page titled *Kalkulator alokasi* with only the calculator, starting empty; nothing is saved to a lead.
 */
export default function FnaCalculatorPage() {
  const t = useMessages(fnaMessages).calc;
  return (
    <Page title={t.title} permission="fna:read" flow={{ exitHref: FLOW_EXIT.fna }}>
      <FnaCalculatorAlone />
    </Page>
  );
}
