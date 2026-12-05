'use client';

import { useId } from 'react';
import { PickerMenu } from '@/components/ui/picker-menu';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { proposalFlowMessages } from '@/i18n/messages/proposal-flow';
import { formatCalendarDay, formatMoneyInFull } from '@/lib/format';
import { patchProposalItem, type PayFrequency, type Proposal, type ProposalItem, type ProposalItemPatch } from '@/lib/proposals';
import { MoneyInput } from './money-input';
import { BUTTONS_MAX, Buttons, RoundIcon } from './product-card';
import type { useProposal } from './use-proposal';

const FREQUENCIES = ['monthly', 'quarterly', 'semiannual', 'annual'] as const;

/**
 * **The product card of a product with no package premium table** (P19.38-T2 AC-4; ADR-0297 §6; R3 *"Product without a
 * table: premium typed by the agent, card shows 'Belum ada tabel premi' (no UP calculation). Never guess."*; Case 6). The
 * same header, order and controls as `ProductCard` — *Cara bayar*, *Masa bayar*, the UP where the product has one — and
 * the premium **typed** from the official illustration. A product whose table in force is in the template format (P19.15)
 * keeps that table's calculation: the UP typed, the premium worked out by the server (ADR-0296, OD-558).
 */
export function TypedProductCard({
  proposal, item, editor, readOnly, noTable, onDetails, onSwap, onRemove,
}: {
  proposal: Proposal;
  item: ProposalItem;
  editor: ReturnType<typeof useProposal>;
  readOnly: boolean;
  /** No premium table at all: *Belum ada tabel premi*. */
  noTable: boolean;
  onDetails: () => void;
  onSwap: () => void;
  /** Absent on a proposal's only product (P19.43-T3 AC-2): ⇄ swaps it, ✕ is not drawn. */
  onRemove?: () => void;
}) {
  const t = useMessages(proposalFlowMessages);
  const language = useFigureLanguage();
  const id = useId();
  const calculated = item.calc?.mode === 'table';
  const offered: readonly PayFrequency[] = calculated && item.calc ? item.calc.frequencies : item.snapshot.frequencies;
  const terms = item.snapshot.payTerms;
  const write = (patch: ProposalItemPatch) => {
    void editor.write((version) => patchProposalItem(proposal.id, item.itemId, version, patch));
  };
  const per = item.payFrequency === 'single' ? t.card.premium.none : t.card.premium[item.payFrequency as (typeof FREQUENCIES)[number]];

  return (
    <article data-product-card={item.productId} data-typed="" aria-labelledby={`${id}-name`} className="flex flex-col gap-4 rounded-lg bg-card p-4">
      <header className="flex items-center gap-1.5">
        <h2 id={`${id}-name`} className="min-w-0 flex-1 font-display text-xl font-extrabold text-navy">{item.name}</h2>
        <RoundIcon icon="info" tone="primary" label={t.card.details({ product: item.name })} onClick={onDetails} />
        <RoundIcon icon="arrowsRight" tone="navy" label={t.card.swap({ product: item.name })} onClick={onSwap} disabled={readOnly} />
        {onRemove && <RoundIcon icon="close" tone="alert" label={t.card.remove({ product: item.name })} onClick={onRemove} disabled={readOnly} />}
      </header>
      {noTable && (
        <p data-no-table="" className="w-fit rounded-pill bg-pill-amber px-3 py-1 text-sm font-semibold text-pill-amber-ink">{t.product.noTable}</p>
      )}

      <div className="flex flex-col gap-2">
        <span id={`${id}-frequency`} className="text-sm font-semibold text-muted">{t.card.frequency}</span>
        <Buttons
          labelledBy={`${id}-frequency`}
          options={FREQUENCIES.map((f) => ({ value: f, label: t.card.frequencies[f], available: offered.includes(f) }))}
          value={item.payFrequency}
          disabled={readOnly}
          onPick={(value) => write({ payFrequency: value as PayFrequency })}
        />
      </div>

      {terms.length > 0 && (
        <div className="flex flex-col gap-2">
          <span id={`${id}-term`} className="text-sm font-semibold text-muted">{t.card.term}</span>
          {terms.length > BUTTONS_MAX ? (
            <PickerMenu label={t.card.term} value={item.payTerm ?? ''} buttonLabel={item.payTerm ? undefined : t.card.term}
              options={terms.map((term) => ({ value: term.key, label: term.label }))}
              onChange={(payTerm) => write({ payTerm })} disabled={readOnly} className="min-h-12 w-full" />
          ) : (
            <Buttons labelledBy={`${id}-term`} options={terms.map((term) => ({ value: term.key, label: term.label, available: true }))}
              value={item.payTerm} disabled={readOnly} onPick={(payTerm) => write({ payTerm })} />
          )}
        </div>
      )}

      {item.snapshot.calcType === 'up_premium' && (
        <div className="flex flex-col gap-2">
          <span id={`${id}-up`} className="text-sm font-semibold text-muted">{t.card.up}</span>
          <MoneyInput id={`${id}-up-box`} labelledBy={`${id}-up`} currency={item.currency} valueMinor={item.up?.amountMinor ?? null}
            disabled={readOnly} onCommit={(amountMinor) => write({ up: { amountMinor } })} />
        </div>
      )}

      <div className="flex flex-col gap-2 border-t border-hairline pt-3">
        <span id={`${id}-premium`} className="text-md text-muted">{calculated ? per : t.card.premiumTyped}</span>
        {calculated ? (
          <p className="font-display text-[26px] font-extrabold leading-tight text-navy" aria-live="polite">
            {item.premium ? formatMoneyInFull(item.premium.amountMinor, item.premium.currency, language) : '—'}
          </p>
        ) : (
          <MoneyInput id={`${id}-premium-box`} labelledBy={`${id}-premium`} currency={item.currency} valueMinor={item.premium?.amountMinor ?? null}
            disabled={readOnly} onCommit={(amountMinor) => write({ premium: { amountMinor } })} />
        )}
        {calculated && item.rateTableEffectiveFrom && (
          <p className="text-sm text-muted">{t.card.tableDate({ date: formatCalendarDay(item.rateTableEffectiveFrom.slice(0, 10), language) })}</p>
        )}
      </div>
    </article>
  );
}
