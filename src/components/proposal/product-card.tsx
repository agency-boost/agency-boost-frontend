'use client';

import { useEffect, useId, useState, type ReactNode } from 'react';
import { LineIcon, type LineIconName } from '@/components/ui/line-icon';
import { PickerMenu } from '@/components/ui/picker-menu';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { proposalFlowMessages } from '@/i18n/messages/proposal-flow';
import { cn } from '@/lib/cn';
import type { PremiumFrequency, PremiumQuote } from '@/lib/company-products';
import { formatCalendarDay, formatRupiah, formatRupiahCompact, toMajor, toMinor } from '@/lib/format';
import type { CatalogPlan, CatalogProduct, ItemQuote, ProposalItem, QuoteChoices, QuoteSelection } from '@/lib/proposals';

/**
 * **One product card, for Proposal and for Simulasi premi** (P19.38-T2 AC-3; ADR-0297 §6; UI-247 (26 Nov), R2 *"inputs
 * must be the same"*, R3). Same fields, same order, same controls for every product:
 *
 * 1. the header — the product's name and three round icons: ⓘ ***Rincian*** (orange) · ⇄ ***Ganti*** · ✕ ***Hapus*** (red;
 *    Proposal only — Simulasi switches product above the card);
 * 2. ***Cara bayar*** — always four buttons, *Bulanan · 3 bulan · 6 bulan · Tahunan*, a frequency the table does not
 *    price greyed (never estimated);
 * 3. ***Masa bayar*** — the four buttons *5 · 10 · 15 · 20 th*, a dropdown (D-38) where the table has more than four;
 * 4. ***Jenis · Plan · Ownrisk*** — only where the table has them; four or fewer buttons, more a dropdown; a plan's
 *    benefits and ***Bandingkan plan*** under it;
 * 5. ***Uang pertanggungan*** — the table's columns as buttons (dropdown above four); *tetap* where it has one; an
 *    inverted table's UP in a box, prefilled with the one its premium buys;
 * 6. ***Premi*** — the result, big and read-only: a line in Proposal, a navy block with the table's date in Simulasi (R5).
 *
 * **The UP is always the input, the premium always the result** (R3). The card never works a figure out: every choice is
 * the server's to price (`POST /premiums/calculate`, or the item's write), and it greys what `choices` says is not
 * available. A value the table does not have says so in one line — an inverted table's other UP *"UP disesuaikan ke …"*.
 *
 * **Exported for reuse** (P19.39's premium per layer reads the same answer).
 */

/** **What the card draws of a calculation** — the item's kept one or `POST /premiums/calculate`'s answer, alike. */
export interface CardQuote {
  state: PremiumQuote['state'];
  missing: PremiumQuote['missing'] | null;
  kind: 'up_options' | 'plans' | 'fixed_premium' | null;
  table: { id: string; version: number; effectiveFrom: string } | null;
  premiumMinor: number | null;
  upMinor: number | null;
  variant: string | null;
  plan: string | null;
  option: string | null;
  payTerm: string | null;
  frequency: PremiumFrequency | null;
  ages: { min: number; max: number } | null;
  choices: QuoteChoices | null;
}

/** `POST /premiums/calculate`'s answer, as the card draws it. */
export function cardQuoteOf(answer: PremiumQuote): CardQuote {
  return {
    state: answer.state, missing: answer.missing ?? null, kind: answer.kind ?? null, table: answer.table,
    premiumMinor: answer.premiumMinor ?? null, upMinor: answer.upMinor ?? null, variant: answer.variant ?? null,
    plan: answer.plan ?? null, option: answer.option ?? null, payTerm: answer.payTerm ?? null,
    frequency: answer.frequency ?? null, ages: answer.ages ?? null, choices: (answer.choices as QuoteChoices | undefined) ?? null,
  };
}

/** A proposal item's kept calculation, as the card draws it. */
export function cardQuoteOfItem(item: Pick<ProposalItem, 'premium' | 'up'> & { quote?: ItemQuote | null }): CardQuote | null {
  const q = item.quote;
  if (!q) return null;
  return {
    state: q.state, missing: q.missing, kind: q.kind, table: q.table, premiumMinor: item.premium?.amountMinor ?? null,
    upMinor: item.up?.amountMinor ?? null, variant: q.variant, plan: q.plan, option: q.option, payTerm: q.payTerm,
    frequency: q.frequency, ages: q.ages, choices: q.choices,
  };
}

const FREQUENCIES: readonly PremiumFrequency[] = ['monthly', 'quarterly', 'semiannual', 'annual'];
/** **Buttons for four choices or fewer, a dropdown for more** (R3, the owner's 26 Nov rule). */
export const BUTTONS_MAX = 4;

/** A UP as a button says it: *250 jt*, *2,5 M* — the compact figure without its currency mark. */
export function upLabel(minor: number, language: 'id' | 'en'): string {
  return formatRupiahCompact(minor, { lossless: true }, language).replace(/^(Rp|IDR)\s/, '');
}

export interface ProductCardProps {
  product: Pick<CatalogProduct, 'productId' | 'name' | 'plans'>;
  /** The calculation; `null` while the first one is on its way. */
  quote: CardQuote | null;
  /** What the card chose so far. */
  asked: QuoteSelection;
  /** A choice made: the caller prices it (and sends `null` to clear one). */
  onAsk: (patch: Partial<QuoteSelection>) => void;
  mode: 'proposal' | 'simulasi';
  /** A price on its way: the result line says so. */
  busy?: boolean;
  readOnly?: boolean;
  onDetails: () => void;
  /** Proposal only: ⇄ *Ganti* and ✕ *Hapus*. */
  onSwap?: () => void;
  onRemove?: () => void;
  /** *Bandingkan plan*, under a plan product's plan. */
  onCompare?: () => void;
}

export function ProductCard({
  product, quote, asked, onAsk, mode, busy = false, readOnly = false, onDetails, onSwap, onRemove, onCompare,
}: ProductCardProps) {
  const t = useMessages(proposalFlowMessages).card;
  const language = useFigureLanguage();
  const id = useId();
  const choices = quote?.choices ?? null;
  const frequency = quote?.frequency ?? asked.frequency;

  const terms = choices?.payTerms ?? [];
  const termWords = (key: string) => {
    const to = /^to(\d+)$/.exec(key);
    return to ? t.termToAge({ n: Number(to[1]) }) : t.termYears({ n: Number(key) });
  };
  const plan = quote?.plan ?? asked.plan;
  const planCard: CatalogPlan | undefined = plan ? product.plans.find((p) => p.name === plan) : undefined;
  const ups = choices?.ups ?? [];
  const inverted = quote?.kind === 'fixed_premium';
  const wanted = asked.upMinor;
  const rounded = inverted && quote?.state === 'up_not_in_table' && quote.upMinor !== null && wanted !== null && wanted !== quote.upMinor;
  const result = quote?.state === 'ok' && quote.premiumMinor !== null ? formatRupiah(quote.premiumMinor, language) : null;
  const per = inverted && quote?.frequency === null ? t.premium.none : t.premium[(frequency ?? 'monthly') as PremiumFrequency];

  const message = (() => {
    if (!quote || busy) return null;
    switch (quote.state) {
      case 'needs_choice': {
        const names: Record<string, string> = { variant: t.variant, plan: t.plan, option: t.option, up: t.up, payTerm: t.term, frequency: t.frequency };
        return quote.missing ? t.choose({ what: names[quote.missing] ?? t.up }) : null;
      }
      case 'age_outside': return quote.ages ? t.ageOutside({ min: quote.ages.min, max: quote.ages.max }) : null;
      case 'combination_missing': return t.combination;
      case 'term_unavailable': return t.termOff;
      case 'frequency_unavailable': return t.frequencyOff;
      case 'up_not_in_table': return rounded ? t.upRounded({ up: formatRupiahCompact(quote.upMinor!, { lossless: true }, language) }) : t.combination;
      default: return null;
    }
  })();

  // An inverted table answers the UP its premium buys: the box takes it back, and the line above says so (R2).
  useEffect(() => {
    if (rounded && !readOnly) onAsk({ upMinor: null });
  }, [rounded]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <article data-product-card={product.productId} aria-labelledby={`${id}-name`} className="flex flex-col gap-4 rounded-lg bg-card p-4">
      <header className="flex items-center gap-1.5">
        <h2 id={`${id}-name`} className="min-w-0 flex-1 font-display text-xl font-extrabold text-navy">{product.name}</h2>
        <RoundIcon icon="info" tone="primary" label={t.details({ product: product.name })} onClick={onDetails} />
        {mode === 'proposal' && onSwap && <RoundIcon icon="arrowsRight" tone="navy" label={t.swap({ product: product.name })} onClick={onSwap} disabled={readOnly} />}
        {mode === 'proposal' && onRemove && <RoundIcon icon="close" tone="alert" label={t.remove({ product: product.name })} onClick={onRemove} disabled={readOnly} />}
      </header>

      <Choice label={t.frequency} id={`${id}-frequency`}>
        <Buttons
          labelledBy={`${id}-frequency`}
          options={FREQUENCIES.map((f) => ({
            value: f, label: t.frequencies[f], available: choices ? choices.frequencies.find((c) => c.value === f)?.available === true : false,
          }))}
          value={frequency}
          disabled={readOnly || inverted}
          onPick={(value) => onAsk({ frequency: value as PremiumFrequency })}
        />
      </Choice>

      <Choice label={t.term} id={`${id}-term`}>
        {terms.length > BUTTONS_MAX ? (
          <PickerMenu
            id={`${id}-term-menu`}
            label={t.term}
            value={quote?.payTerm ?? asked.payTerm ?? ''}
            buttonLabel={quote?.payTerm ?? asked.payTerm ? undefined : t.term}
            options={terms.filter((term) => term.available).map((term) => ({ value: term.key, label: termWords(term.key) }))}
            onChange={(payTerm) => onAsk({ payTerm })}
            disabled={readOnly || terms.every((term) => !term.available)}
            className="min-h-12 w-full"
          />
        ) : (
          <Buttons
            labelledBy={`${id}-term`}
            options={(terms.length ? terms : ['5', '10', '15', '20'].map((key) => ({ key, available: false }))).map((term) => ({
              value: term.key, label: termWords(term.key), available: term.available,
            }))}
            value={quote?.payTerm ?? asked.payTerm}
            disabled={readOnly}
            onPick={(payTerm) => onAsk({ payTerm })}
          />
        )}
      </Choice>

      {choices && choices.variants.length > 1 && (
        <Choice label={t.variant} id={`${id}-variant`}>
          <Pick labelledBy={`${id}-variant`} label={t.variant} disabled={readOnly}
            options={choices.variants.map((v) => ({ value: v.value, label: v.value, available: v.available }))}
            value={quote?.variant ?? asked.variant} onPick={(variant) => onAsk({ variant })} />
        </Choice>
      )}

      {choices && choices.plans.length > 0 && (
        <Choice label={t.plan} id={`${id}-plan`}>
          <Pick labelledBy={`${id}-plan`} label={t.plan} disabled={readOnly}
            options={choices.plans.map((p) => ({ value: p.value, label: p.value, available: p.available }))}
            value={plan} onPick={(value) => onAsk({ plan: value })} />
          {planCard && (
            <div data-plan-benefits="" className="mt-3 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-muted">{t.benefitsOf({ plan: planCard.name })}</span>
                {onCompare && (
                  <button type="button" onClick={onCompare} className="min-h-11 rounded-pill px-2 text-md font-semibold text-primary-ink">{t.compare}</button>
                )}
              </div>
              {planCard.highlights.map((h) => (
                <p key={h.label} className="flex justify-between gap-3 text-md"><span className="text-muted">{h.label}</span><strong className="text-ink">{h.value}</strong></p>
              ))}
            </div>
          )}
        </Choice>
      )}

      {choices && choices.options.length > 1 && (
        <Choice label={t.option} id={`${id}-option`}>
          <Pick labelledBy={`${id}-option`} label={t.option} disabled={readOnly}
            options={choices.options.map((o) => ({ value: o.value, label: o.value, available: o.available }))}
            value={quote?.option ?? asked.option} onPick={(option) => onAsk({ option })} />
        </Choice>
      )}

      {inverted ? (
        <Choice label={t.up} id={`${id}-up`}>
          <UpBox
            id={`${id}-up-box`}
            labelledBy={`${id}-up`}
            valueMinor={quote?.upMinor ?? null}
            disabled={readOnly}
            onCommit={(upMinor) => onAsk({ upMinor })}
          />
        </Choice>
      ) : ups.length === 1 && quote?.kind === 'plans' ? (
        <p className="flex items-baseline justify-between gap-3 text-md">
          <span className="text-sm font-semibold text-muted">{t.up} · {t.upFixed}</span>
          <strong className="text-lg text-navy">{formatRupiahCompact(ups[0].value, { lossless: true }, language)}</strong>
        </p>
      ) : ups.length > 0 ? (
        <Choice label={t.up} id={`${id}-up`}>
          <Pick labelledBy={`${id}-up`} label={t.up} disabled={readOnly}
            options={ups.map((u) => ({ value: String(u.value), label: upLabel(u.value, language), available: u.available }))}
            value={quote?.upMinor != null ? String(quote.upMinor) : asked.upMinor != null ? String(asked.upMinor) : null}
            onPick={(value) => onAsk({ upMinor: Number(value) })} />
        </Choice>
      ) : null}

      {message && <p role="status" data-card-message="" className="text-md font-semibold text-pill-amber-ink">{message}</p>}
      {inverted && <p data-fixed-note="" className="rounded-lg bg-pill-amber px-3 py-2.5 text-md text-pill-amber-ink">{t.fixedNote}</p>}

      {mode === 'simulasi' ? (
        <div data-card-result="navy" aria-live="polite" className="rounded-lg bg-secondary p-4 text-secondary-contrast">
          <p className="text-md">{per}</p>
          <p className="font-display text-[28px] font-extrabold leading-tight">{busy ? t.saving : result ?? '—'}</p>
          {quote?.table && <p className="mt-1 text-sm opacity-90">{t.tableDate({ date: formatCalendarDay(quote.table.effectiveFrom, language) })}</p>}
        </div>
      ) : (
        <div data-card-result="" aria-live="polite" className="border-t border-hairline pt-3">
          <p className="text-md text-muted">{per}</p>
          <p className="font-display text-[26px] font-extrabold leading-tight text-navy">{busy ? t.saving : result ?? '—'}</p>
          {quote?.table && <p className="text-sm text-muted">{t.tableDate({ date: formatCalendarDay(quote.table.effectiveFrom, language) })}</p>}
        </div>
      )}
    </article>
  );
}

/** A field's label over its control. */
function Choice({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span id={id} className="text-sm font-semibold text-muted">{label}</span>
      {children}
    </div>
  );
}

interface Option { value: string; label: string; available: boolean }

/** **Up to four choices as buttons** (segmented, 44px), a greyed one not tappable and said so to a screen reader. */
export function Buttons({ labelledBy, options, value, onPick, disabled }: {
  labelledBy: string; options: Option[]; value: string | null; onPick: (value: string) => void; disabled: boolean;
}) {
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(1, options.length)}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const chosen = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={chosen}
            aria-disabled={!o.available || disabled || undefined}
            onClick={() => { if (o.available && !disabled && !chosen) onPick(o.value); }}
            className={cn(
              'min-h-11 rounded-pill px-1 text-[13px] font-semibold',
              chosen && o.available ? 'bg-secondary text-secondary-contrast' : 'bg-hover-row text-navy',
              !o.available && 'cursor-not-allowed text-muted opacity-40',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** **Buttons for four or fewer, the custom dropdown for more** (R3; D-38). */
function Pick({ labelledBy, label, options, value, onPick, disabled }: {
  labelledBy: string; label: string; options: Option[]; value: string | null; onPick: (value: string) => void; disabled: boolean;
}) {
  if (options.length <= BUTTONS_MAX) return <Buttons labelledBy={labelledBy} options={options} value={value} onPick={onPick} disabled={disabled} />;
  const open = options.filter((o) => o.available);
  return (
    <PickerMenu
      label={label}
      value={value ?? ''}
      buttonLabel={value ? undefined : label}
      options={open.map((o) => ({ value: o.value, label: o.label }))}
      onChange={onPick}
      disabled={disabled || open.length === 0}
      className="min-h-12 w-full"
    />
  );
}

/** A round header icon, 40px drawn in a 44px target. */
export function RoundIcon({ icon, tone, label, onClick, disabled = false }: {
  icon: LineIconName; tone: 'primary' | 'navy' | 'alert'; label: string; onClick: () => void; disabled?: boolean;
}) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40">
      <span className={cn(
        'flex h-10 w-10 items-center justify-center rounded-full bg-hover-row',
        tone === 'primary' ? 'text-primary-ink' : tone === 'alert' ? 'text-signal-red' : 'text-navy',
      )}>
        <LineIcon name={icon} className="h-5 w-5" />
      </span>
    </button>
  );
}

/** **An inverted table's UP**, typed: committed on leaving the box or Enter; empty takes the table's own. */
function UpBox({ id, labelledBy, valueMinor, disabled, onCommit }: {
  id: string; labelledBy: string; valueMinor: number | null; disabled: boolean; onCommit: (minor: number | null) => void;
}) {
  const shown = valueMinor === null ? '' : String(toMajor(valueMinor));
  const [text, setText] = useState(shown);
  useEffect(() => { setText(shown); }, [shown]);
  const commit = () => {
    const digits = text.replace(/\D/g, '');
    const minor = digits === '' ? null : toMinor(Number(digits));
    if (minor !== valueMinor) onCommit(minor);
  };
  return (
    <input
      id={id}
      aria-labelledby={labelledBy}
      inputMode="numeric"
      value={text.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
      disabled={disabled}
      onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') commit(); }}
      className="min-h-12 w-full rounded-pill border border-hairline bg-card px-4 text-lg font-bold text-navy"
    />
  );
}
