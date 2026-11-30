'use client';

import { Suspense } from 'react';
import { FnaClientStep } from '@/components/fna/fna-screens';
import { Page } from '@/components/page';
import { FNA_NAME } from '@/i18n/messages/proposal-flow';
import { useQuery } from '@/lib/use-query';

/**
 * **`/fna/analisa` — ① *Klien*** (P19.39-T1 AC-1; ADR-0298 §1; R8 *"Lead first"*): the shared lead picker; `?leadId=`
 * chooses that lead (*Ganti* from ② comes back here with it). *Lanjut* opens ② for the lead.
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
    <Page title={FNA_NAME} permission="fna:read">
      <FnaClientStep leadId={leadId} />
    </Page>
  );
}
