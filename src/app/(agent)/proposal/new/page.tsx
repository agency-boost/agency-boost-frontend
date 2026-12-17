'use client';

import { Suspense, useMemo } from 'react';
import { Page } from '@/components/page';
import { NewProposalFlow, type ProposalStart } from '@/components/proposal/flow-screens';
import { useMessages } from '@/i18n/language-provider';
import { proposalMessages } from '@/i18n/messages/proposal';
import { jtToMinor } from '@/lib/fna';
import { FLOW_EXIT } from '@/lib/flow-shell';
import { useQuery } from '@/lib/use-query';

/**
 * **`/proposal/new` — ① ② ③ with nothing stored** (P19.38-T2 AC-1; ADR-0297 §3; *since P19.43-T1 AC-2, T3 AC-2,
 * ADR-0303 §4*). Without `?leadId=`, ① *Klien*: the shared lead picker, no bar, a tap going straight to ②. With it — the
 * lead's *+ Buat proposal* in its sheets, Home — ② *Data*; `&step=produk`, ③ *Produk*. **Nothing is saved before the
 * first product**, which makes the draft and opens it at `/proposal/:id`.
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
  const step = query.step === 'produk' ? 'produk' : 'data';
  const { productId, plan, term, up } = query;
  const product = useMemo((): ProposalStart | null => {
    if (typeof productId !== 'string' || productId === '') return null;
    const said = Object.entries({ productId, plan, term, up }).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1] !== '');
    const has = Object.fromEntries(said);
    return {
      productId, query: new URLSearchParams(has).toString(),
      // A month's premium, as the analysis reads it.
      quote: { frequency: 'monthly', ...(has.plan ? { plan: has.plan } : {}), ...(has.term ? { payTerm: has.term } : {}), ...(Number(has.up) > 0 ? { upMinor: jtToMinor(Number(has.up)) } : {}) },
    };
  }, [productId, plan, term, up]);
  return (
    <Page title={t.title} permission="proposal:read" flow={{ exitHref: FLOW_EXIT.proposal }}>
      <NewProposalFlow leadId={leadId} step={step} product={product} />
    </Page>
  );
}
