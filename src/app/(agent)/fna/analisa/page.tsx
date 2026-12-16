'use client';

import { Suspense } from 'react';
import { FnaClientStep } from '@/components/fna/fna-screens';
import { Page } from '@/components/page';
import { FNA_NAME } from '@/i18n/messages/proposal-flow';
import { FLOW_EXIT } from '@/lib/flow-shell';
import { useQuery } from '@/lib/use-query';

/**
 * **`/fna/analisa` — ① *Klien*** (P19.39-T1 AC-1; ADR-0298 §1; R8 *"Lead first"*): the shared lead picker; `?leadId=`
 * chooses that lead (*Ganti* from ② comes back here with it). *Since P19.44 (P0-0):* tapping a lead opens ② for it — no bar on ①.
 */
export default function FnaClientPage() {
  return (
    // `useSearchParams` needs a boundary (`lib/use-query.ts`).
    <Suspense fallback={null}>
      <FnaClientAt />
    </Suspense>
  );
}

function FnaClientAt() {
  const query = useQuery();
  const leadId = typeof query.leadId === 'string' && query.leadId !== '' ? query.leadId : null;
  return (
    // The same 720px column as ② and ③, so the title and the steps keep their place.
    <div className="mx-auto w-full max-w-[720px]">
      <Page title={FNA_NAME} permission="fna:read" flow={{ exitHref: FLOW_EXIT.fna }}>
        <FnaClientStep leadId={leadId} />
      </Page>
    </div>
  );
}
