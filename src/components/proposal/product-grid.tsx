'use client';

import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { useMessages } from '@/i18n/language-provider';
import { proposalFlowMessages } from '@/i18n/messages/proposal-flow';
import { proposalMessages } from '@/i18n/messages/proposal';
import { cn } from '@/lib/cn';
import { PROPOSAL_ITEMS_MAX, type CatalogProduct } from '@/lib/proposals';

/**
 * **③'s product cards, no dropdown** (P19.38-T2 AC-3; R2 ③): the company's offered products (*Aktif*), two a row —
 * category, name, one short benefit line (*Ilustrasi & manfaat*'s first bullet). A product with no premium table says
 * *Belum ada tabel premi* and is still chosen: its premium is typed (R3; Case 6). The product being swapped (⇄ *Ganti*) is
 * outlined; one already in the proposal, or out of the insured's entry ages, is greyed.
 */
export function ProductGrid({ products, current, taken, full, readOnly, onPick, age }: {
  /** `null` while the catalogue is on its way. */
  products: CatalogProduct[] | null;
  /** The product ⇄ *Ganti* is swapping, outlined. */
  current: string | null;
  /** Products already in the proposal. */
  taken: readonly string[];
  /** Five products in: no sixth. */
  full: boolean;
  readOnly: boolean;
  onPick: (product: CatalogProduct) => void;
  /** The insured's age, for a product out of its entry ages. */
  age: number | null;
}) {
  const t = useMessages(proposalFlowMessages).product;
  const old = useMessages(proposalMessages).products;
  if (products === null) {
    return (
      <Skeleton label={t.loading}>
        <div className="grid grid-cols-2 gap-2.5">{[0, 1, 2, 3].map((i) => <div key={i} className="h-24 rounded-lg bg-card p-3"><SkeletonBar className="w-2/3" /></div>)}</div>
      </Skeleton>
    );
  }
  return (
    <section data-product-grid="" aria-labelledby="proposal-choose" className="flex flex-col gap-2">
      <h2 id="proposal-choose" className="text-xs font-bold uppercase tracking-wide text-muted">{t.choose}</h2>
      {full && <p role="status" className="text-md text-muted">{t.max({ n: PROPOSAL_ITEMS_MAX })}</p>}
      {products.length === 0 ? (
        <p className="rounded-lg bg-card p-4 text-md text-muted">{t.none}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2.5">
          {products.map((product) => {
            const isCurrent = product.productId === current;
            const blocked = readOnly || product.outOfAge || (!isCurrent && taken.includes(product.productId)) || (full && !isCurrent);
            return (
              <li key={product.productId}>
                <button
                  type="button"
                  data-pick-product={product.productId}
                  disabled={blocked}
                  aria-current={isCurrent || undefined}
                  onClick={() => onPick(product)}
                  className={cn(
                    'flex h-full min-h-24 w-full flex-col items-start gap-0.5 rounded-lg border-[1.5px] bg-card p-3 text-left',
                    isCurrent ? 'border-secondary' : 'border-transparent hover:border-hairline',
                    blocked && 'cursor-not-allowed opacity-45',
                  )}
                >
                  <span className="text-2xs font-bold uppercase tracking-wide text-muted">{product.typeLabel}</span>
                  <span className="text-md font-extrabold text-navy">{product.name}</span>
                  {product.keyBenefits[0] && <span className="line-clamp-2 text-sm text-ink">{product.keyBenefits[0]}</span>}
                  {!product.table && <span className="mt-auto pt-1 text-xs font-semibold text-pill-amber-ink">{t.noTable}</span>}
                  {product.outOfAge && product.entryAge && age !== null && (
                    <span className="text-xs text-muted">{old.outOfAge({ age, min: product.entryAge.min, max: product.entryAge.max })}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
