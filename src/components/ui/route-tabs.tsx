'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';
import { HEADER_CONTROL } from '@/components/ui/header-control';
import { TAB_PHONE, TAB_ROW_PHONE, UNDERLINED_ROW_PHONE } from '@/components/ui/phone';
import { useTabRow } from '@/components/ui/use-tab-row';

export interface RouteTab {
  readonly href: string;
  readonly label: string;
  /** Shown, greyed and not followable, with `hint` saying why. A chain says why a rung is closed. */
  readonly locked?: boolean;
  readonly hint?: string;
  /** A count beside the label — an inbox with something in it. */
  readonly badge?: ReactNode;
  /**
   * Current on every address beneath its own as well — the catalog's tab over a product's drawer,
   * `/product-catalog/{code}` (P18.5-T12). A prefix is not a parent: `/product-catalogs` is not beneath it.
   */
  readonly nested?: boolean;
}

/**
 * A row of sibling screens, underlined, with an amber rule under the one you are on.
 *
 * The prototype's `.subtabs` (the agent-app prototype at `:81-89`): 24px between tabs, the underline sitting **on**
 * the hairline via `-mb-px`, and inactive tabs at the **same weight** as the active one — they differ
 * by colour and the rule, not by weight. Getting that wrong makes the strip jump as you move along it.
 *
 * **These change the URL, so they are links in a `nav` and the current one carries `aria-current`** —
 * not a `tablist`. A `role="tab"` promises a panel in the same document that `aria-controls` can name,
 * and a route change has none. `Segmented` is the tablist, for switching a panel in place.
 *
 * A locked tab **stays visible and says why**, rather than disappearing: the four User Management
 * screens are one journey, and a rung vanishing from a chain reads as a step you already missed
 * (the agent-app prototype at `:8824`).
 *
 * **Each tab is a header control** (P19.8-T1 AC-1; R6, D-38): 13px, 600, 44px tall, at every size — `HEADER_CONTROL`.
 *
 * **On a phone it is one row that scrolls sideways** (ADR-0167; UI-013: User Management's four rungs on
 * two lines), fading on the side that has more, with the current tab brought into view. Below 768px
 * only; wider, it wraps exactly as it did (`phone.ts`, `use-tab-row.ts`).
 */
export function RouteTabs({
  label,
  tabs,
  className,
  activeHref,
}: {
  /** Names the group for a screen reader — *"User Management"*, *"Activity management"*. */
  label: string;
  tabs: readonly RouteTab[];
  className?: string;
  /**
   * **Tabs in the query, on one page** (`/admin/tenants/[kpmId]?tab=…`, P19.4-T3; the route registry fixes them so): the
   * href of the tab the page is on. Absent, the current tab is the address's path, as every other strip reads it.
   */
  activeHref?: string;
}) {
  const pathname = usePathname();
  const row = useTabRow<HTMLElement>(activeHref ?? pathname);
  /*
   * A header control: 13px, 600, 44px tall at every size, its words at the foot over the rule (P19.8-T1 AC-1; R6, MOB
   * UI-171). It was 14px, and 44px below 1024px alone (UI V1, UI-010: `TAB_TOUCH`'s 12px above), some 32px wider.
   */
  const TAB = cn('-mb-px inline-flex items-end border-b-2 px-0.5 pb-3', HEADER_CONTROL, TAB_PHONE);
  const current = (tab: RouteTab) => (activeHref !== undefined
    ? tab.href === activeHref
    : pathname === tab.href || (tab.nested === true && pathname.startsWith(`${tab.href}/`)));

  return (
    <nav
      ref={row.ref}
      aria-label={label}
      data-fade={row.fade}
      className={cn('mb-6 flex flex-wrap gap-6 border-b border-hairline', TAB_ROW_PHONE, UNDERLINED_ROW_PHONE, className)}
    >
      {tabs.map((tab) =>
        tab.locked ? (
          <span
            key={tab.href}
            aria-disabled
            title={tab.hint}
            className={cn(TAB, 'cursor-default border-transparent text-muted/50')}
          >
            {tab.label}
          </span>
        ) : (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={current(tab) ? 'page' : undefined}
            className={cn(
              TAB,
              current(tab) ? 'border-primary text-navy' : 'border-transparent text-muted',
            )}
          >
            <span className="flex items-center gap-1.5">
              {tab.label}
              {tab.badge}
            </span>
          </Link>
        ),
      )}
    </nav>
  );
}
