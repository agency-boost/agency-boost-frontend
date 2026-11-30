'use client';

import { useEffect, useId, useState } from 'react';
import { Button, ErrorBanner } from '@/components/ui/field';
import { LineIcon } from '@/components/ui/line-icon';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { useToast } from '@/components/ui/toast';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { proposalFlowMessages } from '@/i18n/messages/proposal-flow';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { calculatePremium, type PremiumFrequency } from '@/lib/company-products';
import { formatCalendarDay, formatRupiah, formatRupiahCompact, toMinor } from '@/lib/format';
import type { LeadGender } from '@/lib/leads';
import { openDocumentLink } from '@/lib/product-catalog';
import { sendPremiumReport, type CatalogProduct, type QuoteSelection } from '@/lib/proposals';
import type { CardQuote } from './product-card';

/** A tab opened inside the tap — a browser blocks one opened after a wait — that never reaches back into the app. */
function openBlank(): Window | null {
  const tab = typeof window !== 'undefined' && typeof window.open === 'function' ? window.open('about:blank', '_blank') : null;
  if (tab) tab.opener = null;
  return tab;
}

/** Who the premium is for, as the sheets ask about it. */
export interface SheetPerson { age: number; gender: LeadGender; smoker: boolean }

/**
 * **_Rincian_** (P19.38-T2 AC-3; UI-250 (26 Nov), R2, R7): ***Manfaat*** — *Ilustrasi & manfaat*'s 3–5 bullets —
 * ***Ketentuan*** (*Usia masuk*, the UP from–to, *Perokok*, *Tabel premi*'s date), the materials that hold a file
 * (*Ilustrasi manfaat*, *Brosur* …, each opened through the catalogue's link) and, **last**, ***Premi tidak sesuai?***.
 */
export function RincianSheet({ open, product, onClose, onWrongPremium }: {
  open: boolean;
  product: CatalogProduct;
  onClose: () => void;
  /** Absent where there is no premium to report (a product without a table). */
  onWrongPremium?: () => void;
}) {
  const t = useMessages(proposalFlowMessages).details;
  const language = useFigureLanguage();
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const table = product.table;
  const ages = table?.ages ?? product.entryAge ?? null;
  const openDocument = async (slot: string) => {
    setOpening(slot);
    setError(null);
    // The tab is opened while the tap is still a tap, so a browser does not block it; it is pointed once the link is in.
    const tab = openBlank();
    try {
      const link = await openDocumentLink(product.code, slot);
      if (tab) tab.location.href = link.url;
      else window.location.assign(link.url);
    } catch (err) {
      tab?.close();
      setError(toDisplayError(err));
    } finally {
      setOpening(null);
    }
  };

  return (
    <ResponsiveSheet open={open} title={product.name} onClose={onClose}>
      <div data-rincian={product.productId} className="flex flex-col gap-4">
        <section>
          <h3 className="text-xs font-bold uppercase tracking-wide text-muted">{t.benefits}</h3>
          {product.keyBenefits.length > 0 ? (
            <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-md text-ink">
              {product.keyBenefits.map((b) => <li key={b}>{b}</li>)}
            </ul>
          ) : <p className="mt-2 text-md text-muted">{t.noBenefits}</p>}
        </section>
        <section>
          <h3 className="text-xs font-bold uppercase tracking-wide text-muted">{t.rules}</h3>
          <dl className="mt-2 flex flex-col divide-y divide-hairline text-md">
            {ages && <Row term={t.entryAge} value={t.ages({ min: ages.min, max: ages.max })} />}
            {table?.ups && (
              <Row term={t.up} value={table.ups.min === table.ups.max
                ? formatRupiahCompact(table.ups.min, { lossless: true }, language)
                : `${formatRupiahCompact(table.ups.min, { lossless: true }, language)} – ${formatRupiahCompact(table.ups.max, { lossless: true }, language)}`} />
            )}
            {table && table.smokerRated !== null && <Row term={t.smoker} value={table.smokerRated ? t.smokerOther : t.smokerSame} />}
            {table && <Row term={t.table} value={formatCalendarDay(table.effectiveFrom, language)} />}
          </dl>
        </section>
        {product.documents.length > 0 && (
          <section>
            <h3 className="text-xs font-bold uppercase tracking-wide text-muted">{t.materials}</h3>
            <ul className="mt-2 flex flex-col gap-2">
              {product.documents.map((doc) => (
                <li key={doc.slot}>
                  <button
                    type="button"
                    onClick={() => { void openDocument(doc.slot); }}
                    className="flex min-h-[52px] w-full items-center gap-3 rounded-lg border border-hairline px-3 text-left text-md font-semibold text-navy"
                  >
                    <span aria-hidden="true" className="rounded-md bg-pill-red px-1.5 py-0.5 text-2xs font-bold text-pill-red-ink">{t.fileBadge}</span>
                    <span className="flex-1">{opening === doc.slot ? t.opening : t.slots[doc.slot] ?? doc.label}</span>
                    <LineIcon name="chevronRight" className="h-5 w-5 text-muted" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {error && <ErrorBanner {...error} />}
        {onWrongPremium && (
          <button type="button" onClick={onWrongPremium}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 self-center rounded-pill px-3 text-md font-semibold text-muted">
            <LineIcon name="alert" className="h-4 w-4" />
            {t.wrongPremium}
          </button>
        )}
      </div>
    </ResponsiveSheet>
  );
}

function Row({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <dt className="text-muted">{term}</dt>
      <dd className="text-right font-semibold text-ink">{value}</dd>
    </div>
  );
}

/**
 * ***Premi tidak sesuai?*** (P19.38-T3 AC-4; UI-255 (26 Nov), R6): *Di app* (read-only), *Di ilustrasi resmi* (the
 * amount), *Foto ilustrasi* (camera or upload), ***Kirim*** → `POST /premium-reports` with the product, the table's
 * version and every input → toast *"Terkirim ke tim produk"*. Read in the Super Admin's *Laporan agen* (ADR-0296 §8).
 */
export function PremiumReportSheet({ open, onClose, product, quote, asked, person }: {
  open: boolean;
  onClose: () => void;
  product: Pick<CatalogProduct, 'productId' | 'name'>;
  quote: CardQuote | null;
  asked: QuoteSelection;
  person: SheetPerson;
}) {
  const t = useMessages(proposalFlowMessages);
  const language = useFigureLanguage();
  const { show } = useToast();
  const ids = useId();
  const [official, setOfficial] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [fault, setFault] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  useEffect(() => { if (open) { setOfficial(''); setPhoto(null); setFault(false); setError(null); } }, [open]);
  const frequency = (quote?.frequency ?? asked.frequency) as PremiumFrequency | null;
  const inApp = quote?.premiumMinor != null
    ? `${formatRupiah(quote.premiumMinor, language)}${frequency ? ` / ${t.product.per[frequency]}` : ''}` : '—';

  const send = async () => {
    const digits = official.replace(/\D/g, '');
    if (digits === '') { setFault(true); return; }
    setSending(true);
    setError(null);
    try {
      await sendPremiumReport({
        productId: product.productId,
        rateTableId: quote?.table?.id ?? null,
        inputs: {
          variant: quote?.variant ?? asked.variant, plan: quote?.plan ?? asked.plan, option: quote?.option ?? asked.option,
          age: person.age, gender: person.gender, smoker: person.smoker, upMinor: quote?.upMinor ?? asked.upMinor,
          payTerm: quote?.payTerm ?? asked.payTerm, frequency,
        },
        appPremiumMinor: quote?.premiumMinor ?? null,
        officialPremiumMinor: toMinor(Number(digits)),
      }, photo);
      show(t.report.sent);
      onClose();
    } catch (err) {
      setError(toDisplayError(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      title={t.report.title}
      description={product.name}
      onClose={onClose}
      footer={<Button className="min-h-[52px] w-full rounded-pill" disabled={sending} onClick={() => { void send(); }}>{t.report.send}</Button>}
    >
      <div data-premium-report="" className="flex flex-col gap-4">
        <p className="flex items-baseline justify-between gap-3 text-md">
          <span className="text-muted">{t.report.inApp}</span>
          <strong className="text-ink">{inApp}</strong>
        </p>
        <div className="flex flex-col gap-2">
          <label htmlFor={`${ids}-official`} className="text-sm font-semibold text-muted">{t.report.official}</label>
          <input
            id={`${ids}-official`}
            inputMode="numeric"
            value={official.replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
            onChange={(e) => { setOfficial(e.target.value.replace(/\D/g, '')); setFault(false); }}
            aria-invalid={fault || undefined}
            aria-describedby={fault ? `${ids}-fault` : undefined}
            className="min-h-12 w-full rounded-pill border border-hairline bg-card px-4 text-lg font-bold text-navy"
          />
          {fault && <p id={`${ids}-fault`} role="alert" className="text-md text-alert">{t.report.needsAmount}</p>}
        </div>
        <div className="flex flex-col gap-2">
          <span id={`${ids}-photo`} className="text-sm font-semibold text-muted">{t.report.photo}</span>
          <label className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-lg border border-dashed border-primary px-3 text-md font-semibold text-primary-ink">
            <LineIcon name="photo" className="h-5 w-5" />
            <span className="flex-1">{photo ? t.report.photoChosen({ name: photo.name }) : t.report.takePhoto}</span>
            <input
              type="file"
              accept="image/*,application/pdf"
              capture="environment"
              aria-labelledby={`${ids}-photo`}
              className="sr-only"
              onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
            />
          </label>
        </div>
        {error && <ErrorBanner {...error} />}
      </div>
    </ResponsiveSheet>
  );
}

/**
 * ***Bandingkan plan*** (R2; stop motion B frame 6): every plan the table prices for this person, its highlights and its
 * premium — each asked of the one calculation, never worked out here.
 */
export function ComparePlansSheet({ open, onClose, product, quote, asked, person }: {
  open: boolean;
  onClose: () => void;
  product: Pick<CatalogProduct, 'productId' | 'name' | 'plans'>;
  quote: CardQuote | null;
  asked: QuoteSelection;
  person: SheetPerson;
}) {
  const t = useMessages(proposalFlowMessages);
  const language = useFigureLanguage();
  const plans = (quote?.choices?.plans ?? []).filter((p) => p.available).map((p) => p.value);
  const [premiums, setPremiums] = useState<Record<string, number | null>>({});
  const frequency = (quote?.frequency ?? asked.frequency ?? 'monthly') as PremiumFrequency;
  const key = plans.join('|');
  useEffect(() => {
    if (!open) return;
    let live = true;
    void Promise.all(plans.map(async (plan) => {
      try {
        const answer = await calculatePremium({
          productId: product.productId, age: person.age, gender: person.gender, smoker: person.smoker,
          variant: quote?.variant ?? asked.variant, option: quote?.option ?? asked.option, plan, frequency,
        });
        return [plan, answer.state === 'ok' ? answer.premiumMinor ?? null : null] as const;
      } catch {
        return [plan, null] as const;
      }
    })).then((rows) => { if (live) setPremiums(Object.fromEntries(rows)); });
    return () => { live = false; };
  }, [open, key, product.productId, person.age, person.gender, person.smoker, frequency]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <ResponsiveSheet open={open} title={t.details.compareTitle} description={product.name} onClose={onClose}>
      <div className="overflow-x-auto">
        <table data-compare-plans="" className="relative w-full text-left text-md">
          <thead>
            <tr className="text-xs uppercase tracking-wide text-muted">
              <th scope="col" className="py-2 pr-2">{t.details.comparePlan}</th>
              <th scope="col" className="py-2 pr-2" />
              <th scope="col" className="py-2 text-right">{t.details.comparePremium} / {t.product.per[frequency]}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {plans.map((plan) => {
              const card = product.plans.find((p) => p.name === plan);
              const chosen = plan === (quote?.plan ?? asked.plan);
              return (
                <tr key={plan} aria-current={chosen || undefined} className={chosen ? 'bg-hover-row' : undefined}>
                  <th scope="row" className="py-2 pr-2 font-bold text-navy">{plan}</th>
                  <td className="py-2 pr-2 text-sm text-muted">{card?.highlights.map((h) => h.value).join(' · ')}</td>
                  <td className="py-2 text-right font-bold text-ink">
                    {premiums[plan] == null ? '—' : formatRupiah(premiums[plan]!, language)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </ResponsiveSheet>
  );
}
