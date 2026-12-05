'use client';

import { useCallback, useEffect, useState } from 'react';
import { DecimalInput } from '@/components/ui/decimal-input';
import { Button, ErrorBanner, Field } from '@/components/ui/field';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { Toast, useToast } from '@/components/ui/toast';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { formatNumber } from '@/lib/format';
import { PATOKAN_KEYS, readFnaPatokan, saveFnaPatokan, type FnaPatokan, type FnaPatokanView, type PatokanKey } from '@/lib/fna';

/** Each patokan's unit, as the form writes it beside the box. */
const UNIT: Record<PatokanKey, 'pct' | 'months' | 'years' | 'times'> = {
  livingMaxPct: 'pct', installmentMaxPct: 'pct', savingMinPct: 'pct', savingMaxPct: 'pct', emergencyFillMonths: 'months',
  emergencyMonthsSingle: 'times', emergencyMonthsFamily: 'times', emergencyMonthsSelfEmployed: 'times', emergencyMonthsRetired: 'times',
  emergencyStarterMonths: 'months', ciCoverYears: 'times', ciCoverYearsMax: 'times', lifeCoverYears: 'times',
  pensionIncomePct: 'pct', pensionYears: 'years', investReturnPct: 'pct', inflationPct: 'pct', mortgageRatePct: 'pct',
};

/**
 * ***Pengaturan platform › Patokan Financial Needs Analysis*** (P19.39-T2 AC-2; ADR-0298 §4; R8: *"50%, 30%, 10%, 12
 * months = Super Admin settings"*, *"Inflation and return rates should be editable in Super Admin"*): every patokan the
 * analysis reads, each with its unit and R8's default beside it, in two columns from 768px. *Simpan* sends what changed;
 * the server keeps each inside its range and says which field when it refuses. The next calculation uses them.
 */
export function FnaPatokanSection() {
  const t = useMessages(fnaMessages).patokan;
  const language = useFigureLanguage();
  const [view, setView] = useState<FnaPatokanView | null>(null);
  const [values, setValues] = useState<Partial<Record<PatokanKey, number | null>>>({});
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const { toast, show } = useToast();

  const load = useCallback(() => {
    setLoadError(null);
    readFnaPatokan().then((read) => { setView(read); setValues(read.values); }).catch((err) => setLoadError(toDisplayError(err)));
  }, []);
  useEffect(load, [load]);

  if (loadError) {
    return (
      <section className="mt-6">
        <ErrorBanner code={loadError.code} message={t.failed} requestId={loadError.requestId} />
        <Button variant="secondary" className="mt-3" onClick={load}>{t.retry}</Button>
      </section>
    );
  }
  if (!view) {
    return <Skeleton label={t.loading}><div className="mt-6 grid gap-4 rounded-lg bg-card p-4 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <SkeletonBar key={i} className="h-11 w-full" />)}</div></Skeleton>;
  }

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const changed = Object.fromEntries(PATOKAN_KEYS.filter((k) => values[k] !== null && values[k] !== undefined && values[k] !== view.values[k]).map((k) => [k, values[k]])) as Partial<FnaPatokan>;
      const saved = await saveFnaPatokan(changed);
      setView(saved);
      setValues(saved.values);
      show(t.saved);
    } catch (err) {
      setError(toDisplayError(err));
    } finally {
      setBusy(false);
    }
  };
  const wrong = (error?.details as { field?: string } | undefined)?.field;

  return (
    <section aria-labelledby="fna-patokan" className="mt-6">
      <h2 id="fna-patokan" className="mb-3 text-lg font-bold text-navy">{t.title}</h2>
      <form className="rounded-lg bg-card p-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        {error && <div className="mb-3"><ErrorBanner {...error} /></div>}
        <div className="grid gap-4 md:grid-cols-2">
          {PATOKAN_KEYS.map((key) => (
            <Field key={key} label={t.keys[key]} htmlFor={`patokan-${key}`} error={wrong === key ? error?.message : undefined}>
              <div className="flex items-center gap-2">
                <DecimalInput id={`patokan-${key}`} value={values[key] ?? null} invalid={wrong === key} className="min-h-11 w-28"
                  onValueChange={(v) => setValues({ ...values, [key]: v })} />
                <span className="text-md text-muted">{t.units[UNIT[key]]}</span>
                <span className="ml-auto text-sm text-muted">{t.defaultIs({ value: formatNumber(view.defaults[key], { maxDecimals: 1 }, language) })}</span>
              </div>
            </Field>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="submit" className="min-h-11 max-md:w-full" disabled={busy}>{t.save}</Button>
          <Button variant="secondary" className="min-h-11 max-md:w-full" disabled={busy} onClick={() => setValues(view.defaults)}>{t.reset}</Button>
        </div>
      </form>
      <Toast toast={toast} />
    </section>
  );
}
