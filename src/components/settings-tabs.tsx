'use client';

import Link from 'next/link';
import { useId } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';
import { TAB_PHONE, TAB_ROW_PHONE, UNDERLINED_ROW_PHONE } from '@/components/ui/phone';
import { useTabRow } from '@/components/ui/use-tab-row';
import { kept } from '@/i18n/kept';
import { useMessages } from '@/i18n/language-provider';
import { settingsMessages } from '@/i18n/messages/settings';

/**
 * The sub-tabs inside one Settings item.
 *
 * **Activity types and Ratio benchmarks are one sidebar entry, not two.** The Owner
 * prototype's Settings group has seven items and `Ratio benchmarks` is not among them —
 * the benchmarks sit inside the Activity types screen (the KPM Owner prototype at `:894-904`,
 * `:1451-1490`), which is also why the route registry splits them into two routes under
 * one nav item. `shell-nav.spec.tsx` holds that as a parity assertion, and it caught this
 * being added to the sidebar.
 *
 * The same shape is what ADR-0018 says the Super Admin template screen uses: an Owner item
 * that is split across routes becomes subtabs there too.
 */
export function SettingsTabs({
  tabs,
  onSelect,
  activeHref,
  label,
  variant = 'tabs',
  touch = false,
}: {
  /**
   * `hint`, where a tab has one, is its tooltip: shown on hover and given to a screen reader as the
   * link's description — the Super Admin's template screen says that *Campaigns* and *Products* are the
   * company's, shared by every template (ADR-0115 §7).
   */
  tabs: { label: string; href: string; hint?: string }[];
  /**
   * When the tabs switch a panel rather than a route.
   *
   * The Owner's two are separate routes, because they were separate routes before this
   * component existed and a reader can link to either. The Super Admin's seven are one
   * screen with one `companyId`, and seven routes for seven panels of the same document
   * would be seven places to get the id wrong.
   */
  onSelect?: (href: string) => void;
  activeHref?: string;
  /**
   * The row's accessible name — *Activity settings* where a screen gives none.
   *
   * Two rows of tabs on one screen — an item and its halves — are two `<nav>`s, and two
   * landmarks with the same name is a landmark a screen-reader user cannot tell apart.
   */
  label?: string;
  /**
   * Whether this row is the item or the half.
   *
   * Two underlined rows stacked on one screen read as two peers, and on the Super Admin's
   * template screen they also read as a bug: the Owner's nav item is *Activity types* and
   * so is the first of its two halves, so the same word sat twice, both underlined amber,
   * with nothing saying one contained the other. Faithful to the prototype and still
   * wrong on screen.
   *
   * Subtabs are pills instead — subordinate at a glance, and the shape the client asked
   * for when they said the subtab belongs under the tab.
   */
  variant?: 'tabs' | 'subtabs';
  /**
   * **44px tall below 1024px** (P19.2-T3 AC-4; UI-142: *tab rows 38px*, *tabs 44px*): the Owner's settings pages, through
   * `SettingsScreen`. From 1024px the row is as it was; a caller that does not ask is unchanged at every width.
   */
  touch?: boolean;
}) {
  const t = useMessages(settingsMessages);
  const pathname = usePathname();
  const subtabs = variant === 'subtabs';
  const hintId = useId();
  // On a phone, one row that scrolls sideways, as `RouteTabs` is (ADR-0167; UI-013). Below 768px only.
  const row = useTabRow<HTMLElement>(activeHref ?? pathname);

  return (
    <nav
      ref={row.ref}
      data-fade={row.fade}
      className={cn(
        subtabs ? 'mb-4 flex flex-wrap gap-1' : 'mb-4 flex flex-wrap gap-1 border-b border-hairline',
        TAB_ROW_PHONE,
        !subtabs && UNDERLINED_ROW_PHONE,
      )}
      aria-label={label ?? t.activitySettings}
    >
      {tabs.map((tab) => {
        const active = (activeHref ?? pathname) === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            title={tab.hint}
            aria-describedby={tab.hint ? `${hintId}${tab.href}` : undefined}
            onClick={onSelect && ((event) => {
              event.preventDefault();
              onSelect(tab.href);
            })}
            className={[
              subtabs ? 'rounded-full px-3 py-1 text-sm' : 'border-b-2 px-3 py-2 text-md',
              TAB_PHONE,
              touch && 'max-lg:inline-flex max-lg:min-h-11 max-lg:items-center',
              // The chosen subtab is navy, as every selected chip and filter is: orange is for an action
              // (ADR-0137, the client's request of 2026-10-10), and an amber pill read as a button.
              active && subtabs ? 'bg-secondary font-semibold text-secondary-contrast' : '',
              active && !subtabs ? 'border-primary font-semibold text-navy' : '',
              !active && subtabs ? 'text-muted hover:bg-base hover:text-navy' : '',
              !active && !subtabs ? 'border-transparent text-muted hover:text-navy' : '',
            ].filter(Boolean).join(' ')}
          >
            {tab.label}
            {tab.hint && <span id={`${hintId}${tab.href}`} hidden>{tab.hint}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

/** The two halves of the prototype's Activity types screen: §A.3's tabs, the same in both languages. */
export const ACTIVITY_SETTINGS_TABS = [
  { label: kept('Activity types'), href: '/kpm/settings/activity-types' },
  { label: kept('Ratio benchmarks'), href: '/kpm/settings/ratio-benchmarks' },
];
