'use client';

import { useEffect, useId, useState } from 'react';
import { ErrorBanner, Field, Select, TextInput } from '@/components/ui/field';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { companyProductsMessages } from '@/i18n/messages/company-products';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import {
  calculatePremium, PREMIUM_FREQUENCIES, termLabel, type PremiumFrequency, type PremiumQuote, type PremiumQuoteRequest,
} from '@/lib/company-products';
import { formatCalendarDay, formatRupiah, formatRupiahCompact } from '@/lib/format';

/**
 * ***Uji coba* for a table in the package format** (P19.37-T1 AC-3: *"the existing per-product setup (Isian, Uji coba)
 * stays"*; ADR-0296 §5): the insured — age at the next birthday, gender, smoker — and the card's choices, each offered
 * as the calculation answers it (greyed where the table has nothing), and the premium from `POST /premiums/calculate`,
 * the route the agent's card calls: so what the Super Admin tries here is what the agent gets. Nothing is stored.
 */
export function PackageTry({ productId }: { productId: string }) {
  const t = useMessages(companyProductsMessages).tryIt;
  const figures = useFigureLanguage();
  const id = useId();
  const [req, setReq] = useState<PremiumQuoteRequest>({ productId, age: 36, gender: 'male', smoker: false, frequency: 'monthly' });
  const [answer, setAnswer] = useState<PremiumQuote | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      calculatePremium(req)
        .then((a) => { if (live) { setAnswer(a); setError(null); } })
        .catch((err) => { if (live) setError(toDisplayError(err)); });
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [req]);

  const set = (patch: Partial<PremiumQuoteRequest>) => setReq((was) => ({ ...was, ...patch }));
  const choices = answer?.choices;
  const plain = (label: string, key: 'variant' | 'plan' | 'option', list: { value: string; available: boolean }[] | undefined) =>
    list && list.length > 0 && (
      <Field label={label} htmlFor={`${id}-${key}`}>
        <Select id={`${id}-${key}`} value={req[key] ?? answer?.[key] ?? ''} onChange={(e) => set({ [key]: e.target.value || null })}>
          <option value="">{t.choose}</option>
          {list.map((c) => <option key={c.value} value={c.value} disabled={!c.available}>{c.value}</option>)}
        </Select>
      </Field>
    );
  const terms = choices?.payTerms ?? [];
  const showTerms = terms.some((x) => x.available);

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-4">
      <h4 id={`${id}-title`} className="text-md font-bold text-navy">{t.title}</h4>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label={t.age} htmlFor={`${id}-age`}>
          <TextInput id={`${id}-age`} inputMode="numeric" value={String(req.age)} onChange={(e) => set({ age: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
        </Field>
        <Field label={t.gender} htmlFor={`${id}-gender`}>
          <Select id={`${id}-gender`} value={req.gender} onChange={(e) => set({ gender: e.target.value as 'male' | 'female' })}>
            <option value="male">{t.male}</option>
            <option value="female">{t.female}</option>
          </Select>
        </Field>
        <Field label={t.smoker} htmlFor={`${id}-smoker`}>
          <Select id={`${id}-smoker`} value={req.smoker ? 'yes' : 'no'} onChange={(e) => set({ smoker: e.target.value === 'yes' })}>
            <option value="no">{t.no}</option>
            <option value="yes">{t.yes}</option>
          </Select>
        </Field>
        {plain(t.variant, 'variant', choices?.variants)}
        {plain(t.plan, 'plan', choices?.plans)}
        {plain(t.option, 'option', choices?.options)}
        {choices && choices.ups.length > 0 && (
          <Field label={t.up} htmlFor={`${id}-up`}>
            <Select id={`${id}-up`} value={String(req.upMinor ?? answer?.upMinor ?? '')} onChange={(e) => set({ upMinor: e.target.value ? Number(e.target.value) : null })}>
              <option value="">{t.choose}</option>
              {choices.ups.map((u) => (
                <option key={u.value} value={u.value} disabled={!u.available}>{formatRupiahCompact(u.value, { lossless: true }, figures)}</option>
              ))}
            </Select>
          </Field>
        )}
        {showTerms && (
          <Field label={t.payTerm} htmlFor={`${id}-term`}>
            <Select id={`${id}-term`} value={req.payTerm ?? answer?.payTerm ?? ''} onChange={(e) => set({ payTerm: e.target.value || null })}>
              <option value="">{t.choose}</option>
              {terms.map((x) => (
                <option key={x.key} value={x.key} disabled={!x.available}>{termLabel(x.key, { years: (n) => t.years({ n }), toAge: (n) => t.toAge({ n }) })}</option>
              ))}
            </Select>
          </Field>
        )}
        <Field label={t.frequency} htmlFor={`${id}-frequency`}>
          <Select id={`${id}-frequency`} value={req.frequency ?? ''} onChange={(e) => set({ frequency: (e.target.value || null) as PremiumFrequency | null })}>
            {PREMIUM_FREQUENCIES.map((f) => (
              <option key={f} value={f} disabled={choices ? !choices.frequencies.find((c) => c.value === f)?.available : false}>{t.frequencies[f]}</option>
            ))}
          </Select>
        </Field>
      </div>
      {error && <ErrorBanner {...error} />}
      {answer && (
        <div data-try-result={answer.state} className="rounded-lg bg-secondary p-4 text-secondary-contrast">
          {answer.state === 'ok' ? (
            <>
              <p className="text-sm">{t.premium}</p>
              <p className="text-2xl font-bold">
                {answer.kind === 'fixed_premium' && answer.upMinor
                  ? t.upFor({ up: formatRupiahCompact(answer.upMinor, { lossless: true }, figures), premium: formatRupiah(answer.premiumMinor ?? 0, figures) })
                  : formatRupiah(answer.premiumMinor ?? 0, figures)}
              </p>
            </>
          ) : (
            <p className="text-md font-semibold">{t.states[answer.state]}</p>
          )}
          {answer.table && (
            <p className="mt-1 text-sm">{t.source({ date: formatCalendarDay(answer.table.effectiveFrom, figures), version: answer.table.version })}</p>
          )}
        </div>
      )}
    </section>
  );
}
