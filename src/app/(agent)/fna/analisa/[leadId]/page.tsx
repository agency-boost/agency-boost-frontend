'use client';

import { Suspense, use } from 'react';
import { FnaLeadFlow } from '@/components/fna/fna-screens';
import { Page } from '@/components/page';
import { FNA_NAME } from '@/i18n/messages/proposal-flow';
import { FLOW_EXIT } from '@/lib/flow-shell';
import { useQuery } from '@/lib/use-query';

/**
 * **`/fna/analisa/[leadId]` — ② *Pertanyaan* and ③ *Hasil*** (P19.39-T1 AC-2, T2, T3; ADR-0298): one scrolling screen of
 * questions, then the result with *PDF · Bagikan · Simpan di lead*; `?step=hasil` opens the result — the lead card's
 * *Financial Needs Analysis · <date>* lands here, the saved analysis restored.
 */
export default function FnaLeadPage({ params }: { params: Promise<{ leadId: string }> }) {
  const { leadId } = use(params);
  return (
    <Suspense fallback={null}>
      <FnaLeadAt leadId={leadId} />
    </Suspense>
  );
}

function FnaLeadAt({ leadId }: { leadId: string }) {
  const query = useQuery();
  const step = query.step === 'hasil' ? 'hasil' : 'pertanyaan';
  return (
    // The owner's design rules, 16 December: one column of at most 720px, centred — the title and the steps with it.
    <div className="mx-auto w-full max-w-[720px]">
      <Page title={FNA_NAME} permission="fna:read" flow={{ exitHref: FLOW_EXIT.fna }}>
        <FnaLeadFlow leadId={leadId} step={step} />
      </Page>
    </div>
  );
}
