import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeMe, renderInIndonesian, renderWithSession } from '@test/harness';
import { NO_QUOTE_SELECTION, type QuoteChoices } from '@/lib/proposals';
import { ProductCard, type CardQuote } from './product-card';

const rp = (rupiah: number) => rupiah * 100;
const ME = makeMe({ permissions: ['proposal:read'] });
const FREQ = (offered: ('monthly' | 'quarterly' | 'semiannual' | 'annual')[]) =>
  (['monthly', 'quarterly', 'semiannual', 'annual'] as const).map((value) => ({ value, available: offered.includes(value) }));

function choices(over: Partial<QuoteChoices> = {}): QuoteChoices {
  return { variants: [], plans: [], options: [], ups: [], payTerms: [], frequencies: FREQ(['monthly', 'annual']), ...over } as QuoteChoices;
}

function quote(over: Partial<CardQuote> = {}): CardQuote {
  return {
    state: 'ok', missing: null, kind: 'up_options', table: { id: 't1', version: 1, effectiveFrom: '2026-12-02' },
    premiumMinor: rp(558_000), upMinor: rp(500_000_000), variant: null, plan: null, option: null, payTerm: '10',
    frequency: 'monthly', ages: { min: 21, max: 60 }, choices: choices(), ...over,
  };
}

const card = (q: CardQuote, name = 'PRUWell Medical') => (
  <ProductCard product={{ productId: 'p1', name, plans: [] }} quote={q} asked={NO_QUOTE_SELECTION} onAsk={() => undefined}
    mode="proposal" onDetails={() => undefined} onSwap={() => undefined} onRemove={() => undefined} />
);

/**
 * **P19.42-T2 AC-4, T1 AC-3, AC-4 — the card follows the table** (ADR-0302 §3; the tabel-premi README, `To fix 2`,
 * `To fix 3`, *Notes per file*, *Check after loading* boxes 4 and 5): no *Masa bayar* row where the table has no term;
 * *Pilih masa bayar* in an empty dropdown; a term to an age as an age; 3- and 6-monthly greyed, never Rp 0; outside the
 * table one *not available* line where the premium would be.
 */
describe('P19.42 the product card follows the table', () => {
  it('P19.42-T2 AC-4 a table with no term (PRUWell Medical) has no Masa bayar row — never four greyed buttons', () => {
    renderWithSession(card(quote({ kind: 'plans', payTerm: null, upMinor: null, premiumMinor: rp(1_483_000), choices: choices({ payTerms: [] }) })), { me: ME });
    expect(screen.queryByRole('radiogroup', { name: 'Payment term' })).toBeNull();
    expect(screen.queryByText('Payment term')).toBeNull();
    expect(screen.getByRole('radiogroup', { name: 'Payment frequency' })).toBeInTheDocument();
  });

  it('P19.42-T2 AC-4 an empty Masa bayar dropdown reads Pilih masa bayar, its terms to an age s/d usia 60 and 99 (PRUHeritage Syariah)', async () => {
    const terms: QuoteChoices['payTerms'] = [
      ...['5', '10', '15', '20'].map((key) => ({ key, years: Number(key), toAge: null, available: key !== '20' })),
      ...[60, 99].map((n) => ({ key: `to${n}`, years: null, toAge: n, available: true })),
    ];
    renderInIndonesian(card(quote({
      state: 'needs_choice', missing: 'payTerm', payTerm: null, premiumMinor: null, choices: choices({ payTerms: terms }),
    }), 'PRUHeritage Syariah'), { me: ME });
    const menu = await screen.findByRole('button', { name: /Masa bayar/ });
    expect(menu).toHaveTextContent('Pilih masa bayar');
    expect(menu.textContent).not.toMatch(/^Masa bayar$/);
    menu.click();
    expect(await screen.findByRole('option', { name: 's/d usia 60' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 's/d usia 99' })).toBeInTheDocument();
  });

  it('P19.42-T1 AC-3 3- and 6-monthly are greyed and the card never shows Rp 0', () => {
    renderWithSession(card(quote({ state: 'frequency_unavailable', missing: 'frequency', frequency: 'quarterly', premiumMinor: null })), { me: ME });
    const freq = screen.getByRole('radiogroup', { name: 'Payment frequency' });
    expect(within(freq).getAllByRole('radio').map((r) => [r.textContent, r.getAttribute('aria-disabled')])).toEqual([
      ['Monthly', null], ['3 mo', 'true'], ['6 mo', 'true'], ['Yearly', null],
    ]);
    expect(document.body.textContent).not.toMatch(/Rp\s?0(?!\d|[.,]\d)/);
    expect(document.querySelector('[data-card-unavailable]')).toHaveTextContent('This payment frequency is not in the table.');
  });

  it('P19.42-T1 AC-4 outside the table — PRUCinta, a woman of 25, 250 jt — one clear not-available line where the premium would be', () => {
    renderInIndonesian(card(quote({ state: 'combination_missing', missing: 'up', premiumMinor: null }), 'PRUCinta'), { me: ME });
    const result = document.querySelector('[data-card-result]')!;
    expect(within(result as HTMLElement).getByText('Kombinasi ini tidak ada di tabel premi.')).toHaveAttribute('data-card-unavailable');
    expect(result.textContent).not.toContain('—');
    expect(result.textContent).not.toMatch(/Rp\s?0(?!\d|[.,]\d)/);
    // Said once: not again above the result.
    expect(document.querySelector('[data-card-message]')).toBeNull();
  });

  it('P19.42-T1 AC-4 a choice still to make keeps its line above, and the result waits', () => {
    renderWithSession(card(quote({ state: 'needs_choice', missing: 'up', premiumMinor: null, upMinor: null })), { me: ME });
    expect(document.querySelector('[data-card-message]')).toHaveTextContent('Choose the sum assured.');
    expect(document.querySelector('[data-card-unavailable]')).toBeNull();
  });
});
