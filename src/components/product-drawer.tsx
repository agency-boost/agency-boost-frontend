'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ProductTags, useCatalogDrawerHost } from '@/components/product-catalog';
import { ProductScript } from '@/components/product-script';
import { RidersLine } from '@/components/riders-line';
import { useSandboxedDocument } from '@/components/sandboxed-document';
import { Button, ButtonLink, ErrorBanner } from '@/components/ui/field';
import { TAP_AREA, TEXT_TAP } from '@/components/ui/phone';
import { Skeleton, SkeletonBar, SkeletonText } from '@/components/ui/skeleton';
import { TermText } from '@/components/ui/term-tip';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { productCatalogMessages } from '@/i18n/messages/product-catalog';
import { ApiRequestError, toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { isHtmlDocument } from '@/lib/html-document';
import { useScrollLock } from '@/lib/use-scroll-lock';
import { CONTENT_TERM_KEYS, firstMentions, type TermKey } from '@/lib/terms';
import {
  formatRate, openDocumentLink, productPlanHref, readCatalogProduct, type CatalogDocument, type CatalogProduct,
} from '@/lib/product-catalog';

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** ✕, as drawn (the agent-app prototype at `:4739`): a glyph, named for a screen reader by the catalogue's *Close*. */
const CLOSE_GLYPH = '✕';

/** The drawer's three tabs, in order; each named by its §A.3 label (`messages/product-catalog.ts`). */
type DrawerTab = 'details' | 'plan' | 'documents';
const TABS: readonly DrawerTab[] = ['details', 'plan', 'documents'];

/**
 * **The catalog's drawer** (`/product-catalog/[productCode]`; the agent-app prototype at `:4737-4743`, logic
 * `:10192-10394`; P14-T7 AC-4 to AC-7): one product over the grid, with its *Details*, *Attack Plan* and
 * *Documents*.
 *
 * **A dialog, where the prototype's is an `aside`** (contradiction 12, an Improve for accessibility): named
 * by the product, the focus moved into it as it opens and held there, and returned to the product's card
 * when it closes. ✕, the scrim and Escape close it (`:10388-10394`), and so does Back — it has its own
 * address over the grid (D-urls), so a link opens it and a typed address does too. It is the full width
 * of a phone.
 *
 * **Everything it prints is the server's**: the office's display name, its approved words or the
 * company's, the company's commission schedule — not drawn at all for a reader the read leaves it out
 * for, and one line while the company has stated none (OD-135) — and which documents can be opened. A
 * document's link is signed when it is asked for, valid 300 seconds, and opened in a new tab.
 *
 * The drawer's own states are Fills (P14-T7 AC-10): a skeleton while the product loads, an error with a
 * retry, and the not-found state for a product the office does not keep on, or that does not exist.
 *
 * **Its words are the catalogue's** (P18.10-T4; ADR-0179 §4), `messages/product-catalog.ts`, in the reader's language;
 * the tabs and *Commission rate* stay English (§A.3, §A.4). A commission rate is the reader's figures
 * (`useFigureLanguage()`, P18.10-T3). Everything the server answers is shown as served.
 */
export function ProductDrawer({ code }: { code: string }) {
  const t = useMessages(productCatalogMessages);
  const { close } = useCatalogDrawerHost();
  const [product, setProduct] = useState<CatalogProduct | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<DrawerTab>('details');
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();

  // The catalog behind holds still while the drawer is open (P18.8-T1 AC-2); a dialog over it nests the lock.
  useScrollLock(true);

  useEffect(() => {
    let live = true;
    setProduct(null);
    setMissing(false);
    setError(null);
    setTab('details');
    readCatalogProduct(code)
      .then((next) => { if (live) setProduct(next); })
      .catch((err) => {
        if (!live) return;
        if (err instanceof ApiRequestError && err.status === 404) setMissing(true);
        else setError(toDisplayError(err));
      });
    return () => { live = false; };
  }, [code, attempt]);

  // Into the dialog as it opens, and back to the product's card as it closes — or wherever the focus was.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => {
      const card = document.querySelector<HTMLElement>(`[data-product-card="${code.replace(/["\\]/g, '\\$&')}"]`);
      (card ?? before)?.focus?.();
    };
  }, [code]);

  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
      return;
    }
    if (e.key !== 'Tab' || !box.current) return;
    const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (items.length === 0) return;
    const [first, last] = [items[0], items[items.length - 1]];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) {
      last.focus();
      e.preventDefault();
    } else if (!e.shiftKey && document.activeElement === last) {
      first.focus();
      e.preventDefault();
    }
  };

  /*
   * **Which of the company's words first names each term** (P18.7-T9 AC-3; UI-028: *CI premium waiver*, *as-billed*):
   * the tagline, then *Details*' benefits, what stands out and the best fit, in reading order. The card on the
   * catalog is one button, so the ⓘ is here, on the product's own page.
   */
  const terms = product
    ? firstMentions([product.tagline, ...product.benefits, product.differentiator, product.bestFit], CONTENT_TERM_KEYS)
    : [];

  return (
    <>
      <div aria-hidden="true" className="fixed inset-0 z-40 bg-navy/35" onClick={close} data-scrim />
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={product ? titleId : undefined}
        aria-label={product ? undefined : t.title}
        tabIndex={-1}
        onKeyDown={keys}
        className="fixed right-0 top-0 z-50 h-[100dvh] w-full overflow-y-auto overscroll-contain bg-card shadow-modal sm:w-[460px] sm:max-w-[92vw]"
      >
        {/* Its first line below the top inset: ✕ never under a Home Screen app's clock (staging review, 2026-10-31). */}
        <div className="px-5 pb-10 pt-[calc(26px+env(safe-area-inset-top))] sm:px-7">
          <div className="mb-1.5 flex justify-end">
            <button
              type="button"
              aria-label={t.drawer.close}
              onClick={close}
              className={cn('flex h-[30px] w-[30px] items-center justify-center rounded-full border border-hairline bg-base text-md text-navy', 'max-md:relative', TAP_AREA)}
            >
              <span aria-hidden="true">{CLOSE_GLYPH}</span>
            </button>
          </div>

          {!product && !missing && !error && (
            <Skeleton label={t.drawer.loading}>
              <SkeletonBar className="w-24" />
              <SkeletonBar className="mt-3 h-6 w-2/3" />
              <SkeletonText lines={3} className="mt-4" />
            </Skeleton>
          )}
          {error && (
            <div>
              <ErrorBanner {...error} />
              <Button variant="secondary" className="mt-3" onClick={() => setAttempt((n) => n + 1)}>{t.tryAgain}</Button>
            </div>
          )}
          {missing && (
            <div data-state="not-found">
              <p className="m-0 text-md font-semibold text-navy">{t.drawer.notFound}</p>
              <p className="m-0 mt-1 text-base text-muted">{t.drawer.notFoundHint}</p>
              <button type="button" onClick={close} className={cn('mt-3 rounded-sm text-base font-semibold text-primary-ink hover:underline', TEXT_TAP)}>
                {t.drawer.backToCatalog}
              </button>
            </div>
          )}

          {product && (
            <>
              <ProductTags
                channel={product.channel}
                runOff={product.lifecycle === 'closed_to_new_business'}
                currencies={product.currencies}
              />
              <h2 id={titleId} className="mb-1.5 mt-3 break-words text-2xl font-bold text-navy">{product.name}</h2>
              {/* An ⓘ after a term the company's copy uses (*CI premium waiver*, *as-billed*), the first time (AC-3). */}
              <p className="mb-[22px] text-md text-muted"><TermText text={product.tagline} terms={terms[0]} /></p>
              {/* *"Bisa ditambah: …"* under the base, whichever tab is open (P19.4-T4 AC-5; ADR-0209 §3). */}
              <RidersLine riders={product.riders} className="-mt-3 mb-[22px]" />
              <DrawerTabs active={tab} onSelect={setTab}>
                {(active) => (
                  <>
                    {active === 'details' && <DetailsTab product={product} terms={terms.slice(1)} />}
                    {active === 'plan' && <PlanTab product={product} />}
                    {active === 'documents' && <DocumentsTab product={product} />}
                  </>
                )}
              </DrawerTabs>
            </>
          )}
        </div>
      </div>
    </>
  );
}

/**
 * *Details*, *Attack Plan* and *Documents* (`:10210-10214`), a tab list: ← and → between them, Home and
 * End to the ends, one tab stop, and one panel named by its tab.
 */
function DrawerTabs({ active, onSelect, children }: {
  active: DrawerTab;
  onSelect: (tab: DrawerTab) => void;
  children: (active: DrawerTab) => ReactNode;
}) {
  const t = useMessages(productCatalogMessages);
  const group = useId();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const go = (to: number) => {
    const next = TABS[(to + TABS.length) % TABS.length];
    onSelect(next);
    refs.current[next]?.focus();
  };
  return (
    <>
      <div role="tablist" aria-label={t.drawer.tabs} className="mb-[18px] flex gap-1.5 border-b border-hairline">
        {TABS.map((tab, i) => {
          const on = tab === active;
          return (
            <button
              key={tab}
              ref={(el) => { refs.current[tab] = el; }}
              type="button"
              role="tab"
              id={`${group}-${tab}`}
              aria-selected={on}
              aria-controls={on ? `${group}-panel` : undefined}
              tabIndex={on ? 0 : -1}
              onClick={() => onSelect(tab)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') go(i + 1);
                else if (e.key === 'ArrowLeft') go(i - 1);
                else if (e.key === 'Home') go(0);
                else if (e.key === 'End') go(TABS.length - 1);
                else return;
                e.preventDefault();
              }}
              className={cn(
                '-mb-px mr-[18px] border-b-2 px-0.5 pb-2.5 text-md font-semibold',
                on ? 'border-primary text-navy' : 'border-transparent text-muted hover:text-navy',
              )}
            >
              {t.drawer[tab]}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${group}-panel`} aria-labelledby={`${group}-${active}`}>{children(active)}</div>
    </>
  );
}

/** A block of the *Details* tab: its label in small caps, and what it says (`.d-block`). */
function DetailBlock({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="border-b border-hairline py-[18px] last-of-type:border-b-0">
      <h3 id={id} className="mb-2.5 text-xs font-bold uppercase tracking-wide text-muted">{label}</h3>
      {children}
    </section>
  );
}

/** *Details* (`:10238-10280`). */
function DetailsTab({ product, terms }: { product: CatalogProduct; terms: TermKey[][] }) {
  const t = useMessages(productCatalogMessages);
  const figures = useFigureLanguage();
  // `terms` in the order `firstMentions` read them: each benefit, then what stands out, then the best fit.
  const benefitTerms = (i: number) => terms[i] ?? [];
  const [standsOut, bestFit] = [terms[product.benefits.length] ?? [], terms[product.benefits.length + 1] ?? []];
  const runOff = product.lifecycle === 'closed_to_new_business';
  return (
    <div>
      {runOff && product.runOffNote && <RunOffNote>{product.runOffNote}</RunOffNote>}
      {product.commissionSchedule !== undefined && (
        <DetailBlock label={t.drawer.commissionRate}>
          {product.commissionSchedule.length === 0 ? (
            <p className="m-0 text-base text-muted">{t.drawer.commissionNotSet}</p>
          ) : (
            <table className="relative w-full max-w-[260px] border-collapse">
              <caption className="sr-only">{t.drawer.commissionRate}</caption>
              <thead>
                <tr>
                  <th scope="col" className="pb-1.5 text-left text-2xs font-bold uppercase tracking-wide text-muted">{t.drawer.year}</th>
                  <th scope="col" className="pb-1.5 text-left text-2xs font-bold uppercase tracking-wide text-muted">{t.drawer.rate}</th>
                </tr>
              </thead>
              <tbody>
                {product.commissionSchedule.map((row) => (
                  <tr key={row.year}>
                    <th scope="row" className="w-[60px] border-t border-hairline py-[7px] text-left text-base font-medium text-muted">{t.drawer.yearRow({ year: row.year })}</th>
                    <td className="border-t border-hairline py-[7px] text-base font-semibold text-navy">{formatRate(row.rate, figures)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </DetailBlock>
      )}
      <DetailBlock label={t.drawer.benefits}>
        <ul className="m-0 flex list-none flex-col gap-[9px] p-0">
          {product.benefits.map((b, i) => (
            <li key={`${i}-${b}`} className="flex items-start gap-[9px] text-base text-navy">
              <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
              <span className="min-w-0"><TermText text={b} terms={benefitTerms(i)} /></span>
            </li>
          ))}
        </ul>
      </DetailBlock>
      <DetailBlock label={t.drawer.standsOut}>
        {/* On as many lines as the company typed it (P19-T6 AC-1). */}
        <p className="m-0 whitespace-pre-line text-base leading-normal text-navy"><TermText text={product.differentiator} terms={standsOut} /></p>
      </DetailBlock>
      <DetailBlock label={t.drawer.bestFit}>
        <p className="m-0 text-base leading-normal text-navy"><TermText text={product.bestFit} terms={bestFit} /></p>
      </DetailBlock>
      <div className="mt-[22px]">
        {runOff ? (
          <Button className="w-full" disabled>{t.drawer.noActiveScript}</Button>
        ) : (
          <ButtonLink href={productPlanHref(product.code)} className="w-full">{t.drawer.openFullPlan}</ButtonLink>
        )}
      </div>
    </div>
  );
}

function RunOffNote({ children }: { children: ReactNode }) {
  return (
    <p className="mb-5 rounded-[10px] border border-alert/25 bg-alert/[0.06] px-3.5 py-3 text-base text-alert">{children}</p>
  );
}

/** *Attack Plan* (`:10282-10357`): the words, or the run-off note; and the plan page's deep link. */
function PlanTab({ product }: { product: CatalogProduct }) {
  const t = useMessages(productCatalogMessages);
  if (product.lifecycle === 'closed_to_new_business') {
    return <p className="text-base italic text-muted">{t.drawer.runOff}</p>;
  }
  return (
    <div>
      <ProductScript script={product.script} place="drawer" />
      <Link
        href={productPlanHref(product.code)}
        className={cn('mt-4 inline-block rounded-sm text-sm font-semibold text-primary-ink hover:underline', TEXT_TAP)}
      >
        {t.drawer.openInPlan}
      </Link>
    </div>
  );
}

/** *Documents* (`:10371-10386`): the three slots, in order — *Open link →*, or not uploaded yet. */
function DocumentsTab({ product }: { product: CatalogProduct }) {
  return (
    <div>
      {product.documents.map((doc) => <DocumentRow key={doc.slot} code={product.code} doc={doc} />)}
    </div>
  );
}

/**
 * One slot. **The link is signed when it is asked for** and opened in a new tab (P14-T7 AC-7): a link
 * held on the page would outlive its 300 seconds. The tab is opened as the click lands, so a browser
 * that blocks windows opened later lets it through, and it is cut from this page before it navigates.
 *
 * **An HTML page opens in the window over the drawer, never a tab** (P19.6-T2, ADR-0217 §4): the same *Open link →*,
 * described as opening here.
 */
function DocumentRow({ code, doc }: { code: string; doc: CatalogDocument }) {
  const t = useMessages(productCatalogMessages);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const labelId = useId();
  const page = useSandboxedDocument();
  const html = isHtmlDocument(doc.mimeType);

  const open = async () => {
    // Ignored while it signs, rather than disabled: a disabled button drops the focus out of the modal.
    if (busy) return;
    setBusy(true);
    setError(null);
    if (html) {
      await page.open(doc.label, async () => (await openDocumentLink(code, doc.slot)).url)
        .catch((err: unknown) => setError(toDisplayError(err)))
        .finally(() => setBusy(false));
      return;
    }
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    try {
      const { url } = await openDocumentLink(code, doc.slot);
      if (tab) tab.location.href = url;
      else window.open(url, '_blank', 'noopener');
    } catch (err) {
      tab?.close();
      setError(toDisplayError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border-b border-hairline py-3.5 last:border-b-0" data-slot={doc.slot}>
      <p className="mb-1.5 text-base font-semibold text-navy">{doc.label}</p>
      {/* The link's description: which document, and that it leaves this page. Its name stays the visible words. */}
      {doc.available && (
        <span id={labelId} className="sr-only">
          {html ? t.drawer.opensHere({ label: doc.label }) : t.drawer.opensInNewTab({ label: doc.label })}
        </span>
      )}
      {doc.available ? (
        <button
          type="button"
          onClick={() => void open()}
          aria-disabled={busy || undefined}
          aria-describedby={labelId}
          className={cn('rounded-sm text-base font-semibold text-primary-ink hover:underline aria-disabled:opacity-60', TEXT_TAP)}
        >
          {busy ? t.drawer.opening : t.drawer.openLink}
        </button>
      ) : (
        <p className="m-0 text-sm italic text-muted">{t.drawer.notUploaded}</p>
      )}
      {error && (
        <div className="mt-2">
          <p className="m-0 mb-1.5 text-base text-alert">{t.drawer.documentFailed}</p>
          <ErrorBanner {...error} />
        </div>
      )}
      {html && page.dialog}
    </div>
  );
}
