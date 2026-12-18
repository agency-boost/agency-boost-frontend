'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { BillingTabs, billingTabOf } from '@/components/admin/billing/billing-tabs';
import { Calculator } from '@/components/admin/billing/calculator';
import { KpmSubscriptions } from '@/components/admin/billing/kpm-subscriptions';
import { Page } from '@/components/page';
import { Button, ErrorBanner } from '@/components/ui/field';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { billingMessages } from '@/i18n/messages/billing';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { listBillingKpms, readBillingPrices, type BillingKpmRow, type BillingPrices } from '@/lib/billing';
import { formatNumber, formatPercent, formatRupiah } from '@/lib/format';

/**
 * ***Langganan & akses*** (P19.23-T5; ADR-0279; *Pricing Simple*, 17 Dec 2026): two tabs — ***Kalkulator*** (the
 * default), with one line under it on the price, and ***Langganan per KPM*** (`?tab=kpm`).
 *
 * The Super Admin's alone (`billing:read_prices`): the route's own gate, inside the console's; the API refuses every other
 * role as well. The price list is read once for all three tabs; the calculator also reads the KPMs, for its *KPM* field.
 */
export default function BillingPage() {
  const T = useMessages(billingMessages);
  return (
    <Page title={T.title} permission="billing:read_prices">
      {/* `useSearchParams` needs a boundary (`lib/use-query.ts`). */}
      <Suspense fallback={null}>
        <Billing />
      </Suspense>
    </Page>
  );
}

function Billing() {
  const T = useMessages(billingMessages);
  const tab = billingTabOf(useSearchParams()?.get('tab') ?? null);
  const [prices, setPrices] = useState<BillingPrices | null>(null);
  const [kpms, setKpms] = useState<BillingKpmRow[]>([]);
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(() => {
    setError(null);
    readBillingPrices().then(setPrices).catch((err) => setError(toDisplayError(err)));
  }, []);
  useEffect(load, [load]);

  // The calculator's *KPM* field: the list it picks from. A failure leaves the field typing a new name only.
  useEffect(() => {
    if (tab !== 'calculator') return;
    listBillingKpms().then((list) => setKpms(list.rows)).catch(() => setKpms([]));
  }, [tab]);

  return (
    <div className="max-w-[80rem]">
      <BillingTabs current={tab} />
      {error ? (
        <div>
          <ErrorBanner code={error.code} message={T.failed} requestId={error.requestId} />
          <Button variant="secondary" className="mt-3" onClick={load}>{T.retry}</Button>
        </div>
      ) : !prices ? (
        <Skeleton label={T.loading}>
          <div className="grid gap-4 md:grid-cols-2">
            <SkeletonBar className="h-80 w-full" />
            <SkeletonBar className="h-96 w-full" />
          </div>
        </Skeleton>
      ) : tab === 'kpms' ? (
        <KpmSubscriptions prices={prices} />
      ) : (
        <>
          <PriceLine prices={prices} />
          <Calculator prices={prices} kpms={kpms} variant="page" />
        </>
      )}
    </div>
  );
}

/** *Rp 350.000 / leader / bulan · agent gratis · Tahunan hemat 5% · trial 30 hari*: the rule, in one line. */
function PriceLine({ prices }: { prices: BillingPrices }) {
  const T = useMessages(billingMessages);
  const fig = useFigureLanguage();
  return (
    <p className="-mt-1 mb-3 text-sm text-muted">
      {T.intro({
        price: formatRupiah(prices.pricePerLeaderMinor, fig),
        pct: formatPercent(prices.annualDiscountPct, {}, fig),
        days: formatNumber(prices.trialDays, {}, fig),
      })}
    </p>
  );
}
