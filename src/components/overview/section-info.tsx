'use client';

import { InfoTip } from '@/components/ui/rows-and-sheets';
import { useMessages } from '@/i18n/language-provider';
import { kpmOverviewInfoMessages } from '@/i18n/messages/kpm-overview-info';
import { DEFAULT_SYSTEM_NAME, useSystemName } from '@/i18n/system-name';

/** The seven sections whose heading carries an ⓘ (owner, 2026-12-21). */
export type SectionInfoKey = 'usage' | 'people' | 'power' | 'coaching' | 'compliance' | 'performance' | 'production' | 'activation';

/**
 * **A KPM Overview section's ⓘ**: how its figures are counted, from `kpm-overview-info.ts`. Loaded by `SectionHeading`
 * with `next/dynamic`, so the long words are fetched after the page draws and stay out of the route's first load.
 */
export function SectionInfo({ section, about, className }: { section: SectionInfoKey; about: string; className?: string }) {
  const t = useMessages(kpmOverviewInfoMessages);
  const system = useSystemName() ?? DEFAULT_SYSTEM_NAME;
  const tip = {
    usage: t.usageInfo({ system }), people: t.peopleInfo, power: t.powerInfo, coaching: t.coachingInfo,
    compliance: t.complianceInfo, performance: t.performanceInfo, production: t.productionInfo,
    activation: t.activationInfo,
  }[section];
  return <InfoTip about={about} tip={tip} className={className} />;
}
