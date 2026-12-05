'use client';

import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * **The numbered section card both flows draw** (P19.43-T1 AC-4, AC-6, AC-10; ADR-0303 §1; input C *Sections* and D4
 * (2 Dec): *"numbered section cards (navy number badge, title and subtitle), as in FNA"*; input A, 1 Dec 11.43: *"The
 * spacing should match Financial Needs Analysis"*). The Financial Needs Analysis' question card's measures — the card's
 * 14px by 12px, the 28px navy badge, the 15px title over its 12px grey line, 6px under the head — so Proposal ② and ③
 * have no spacing of their own. Its rows are `ClientRow`s (`client-rows.tsx`): label left, control right, a hairline
 * above all but the first.
 */
export function SectionCard({
  badge, title, sub, actions, children, className, ...rest
}: {
  badge: string | number;
  title: ReactNode;
  sub?: ReactNode;
  /** Round icons on the right of the head: a product's ⓘ ⇄ ✕. */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLElement>, 'title' | 'children'>) {
  const heading = useId();
  return (
    <section aria-labelledby={heading} data-section-card={badge} className={cn('rounded-lg bg-card px-3.5 py-3', className)} {...rest}>
      <SectionHead badge={badge} title={title} sub={sub} actions={actions} headingId={heading} />
      <div className="flex flex-col">{children}</div>
    </section>
  );
}

/**
 * **A numbered head without its card** — ③'s *2 Pilih produk · Hanya produk yang sudah ada tabel premi* over the
 * product grid (§2.4 (2 Dec)), the card's own head standing on the page.
 */
export function SectionHead({
  badge, title, sub, actions, headingId, className,
}: { badge: string | number; title: ReactNode; sub?: ReactNode; actions?: ReactNode; headingId?: string; className?: string }) {
  return (
    <div data-section-head={badge} className={cn('mb-1.5 flex items-center gap-2.5', className)}>
      <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-secondary text-base font-extrabold text-secondary-contrast">
        {badge}
      </span>
      <div className="min-w-0 flex-1">
        <h2 id={headingId} className="truncate text-row font-extrabold text-navy">
          <span className="sr-only">{badge} </span>{title}
        </h2>
        {sub ? <p className="truncate text-sm text-muted">{sub}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center">{actions}</div> : null}
    </div>
  );
}

/**
 * **The summary card with *Ubah*** (P19.43-T1 AC-5; input D3 (2 Dec): *"FNA's 'Tentang klien' summary card … with Ubah"*):
 * a small grey label, one bold line, one grey line under it, and the action on the right — the Financial Needs Analysis'
 * *Tentang klien* card's measures.
 */
export function SummaryCard({ label, line, sub, action, className, ...rest }: {
  label: ReactNode;
  line: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLElement>, 'children'>) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn('flex items-center gap-2.5 rounded-lg bg-card px-3.5 py-3', className)} {...rest}>
      <div className="min-w-0 flex-1">
        <h2 id={id} className="text-sm font-bold text-muted">{label}</h2>
        <p className="truncate text-row font-bold text-ink">{line}</p>
        {sub ? <p className="truncate text-sm text-muted">{sub}</p> : null}
      </div>
      {action}
    </section>
  );
}
