import { LineIcon, type LineIconName } from '@/components/ui/line-icon';
import { cn } from '@/lib/cn';
import type { GoalType } from '@/lib/fna';

/**
 * **The Hasil's own glyphs** (Ko Stefan's 14 Dec prototype, Tabler's outlines): the ones no other page draws, kept here and
 * not in the app's `LineIcon`, so the pages outside the analysis do not carry them. Same box, stroke and joins; a name
 * the app's set has is drawn by it.
 */
const PATHS = {
  'ti-cash': <><rect x="7" y="9" width="14" height="10" rx="2" /><circle cx="14" cy="14" r="2" /><path d="M17 9V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" /></>,
  'ti-beach': <><path d="M17.553 16.75a7.5 7.5 0 0 0-10.606 0" /><path d="M18 3.804A6 6 0 0 0 9.804 6l10.392 6A6 6 0 0 0 18 3.804z" /><path d="M16.732 10c1.658-2.87 2.225-5.644 1.268-6.196-.957-.552-3.075 1.326-4.732 4.196M15 9l-3 5.196" /><path d="M3 19.25A2.4 2.4 0 0 1 4 19a2.4 2.4 0 0 1 2 1 2.4 2.4 0 0 0 4 0 2.4 2.4 0 0 1 4 0 2.4 2.4 0 0 0 4 0 2.4 2.4 0 0 1 2-1 2.4 2.4 0 0 1 1 .25" /></>,
  'ti-adjustments': <><circle cx="6" cy="10" r="2" /><circle cx="12" cy="16" r="2" /><circle cx="18" cy="7" r="2" /><path d="M6 4v4M6 12v8M12 4v10M12 18v2M18 4v1M18 9v11" /></>,
  'ti-umbrella': <><path d="M4 12a8 8 0 0 1 16 0z" /><path d="M12 12v6a2 2 0 0 0 4 0" /></>,
  'ti-first-aid-kit': <><path d="M8 8V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><rect x="4" y="8" width="16" height="12" rx="2" /><path d="M10 14h4M12 12v4" /></>,
  'ti-cloud-check': <><path d="M11 18H6.657C4.085 18 2 15.993 2 13.517 2 11.042 4.085 9.035 6.657 9.035c.393-1.762 1.794-3.2 3.675-3.773 1.88-.572 3.956-.193 5.444 1 1.488 1.19 2.162 3.007 1.77 4.769h.99c1.388 0 2.585.82 3.138 2.007" /><path d="m15 19 2 2 4-4" /></>,
} as const;

export type FnaIconName = keyof typeof PATHS | LineIconName;

/** A glyph of the analysis, hidden from assistive technology: the row or control it sits in carries the name. */
export function FnaIcon({ name, className }: { name: FnaIconName; className?: string }) {
  if (!(name in PATHS)) return <LineIcon name={name as LineIconName} className={className} />;
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
      data-fna-icon={name} className={cn('h-5 w-5 shrink-0', className)}>
      {PATHS[name as keyof typeof PATHS]}
    </svg>
  );
}

/** A goal's icon by its kind: the goal grid, *Pertanyaan*'s rows, *Langkah berikutnya* and the Tujuan sheet alike. */
export const GOAL_ICON: Record<GoalType, LineIconName> = {
  education: 'ti-school', house: 'ti-home', vehicle: 'ti-car', wedding: 'ti-heart', worship: 'ti-moon', holiday: 'ti-plane',
  business: 'ti-briefcase', other: 'ti-dots',
};
