'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Podium } from '@/components/gamification/podium';
import { periodName } from '@/components/gamification/leaderboard-period';
import { LineIcon } from '@/components/ui/line-icon';
import { NavIcon } from '@/components/ui/nav-icon';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { gamificationMessages } from '@/i18n/messages/gamification';
import { formatMonthLong, formatShortDay } from '@/lib/format';
import { dayBefore, readChampions, type Champions } from '@/lib/gamification';
import { useCan } from '@/lib/session';

/**
 * ***Juara bulan lalu*** (UI-303): on top of the Overview for the Owner and the Admins, from the day last month is final to
 * the 10th — its first three, *Lihat* and *Unduh*, both on that month's leaderboard. While the month is *Sementara*, one
 * line that says when it will be final. The server says when there is a card; a read that fails draws none.
 */
export function ChampionsCard() {
  const t = useMessages(gamificationMessages).history;
  const figures = useFigureLanguage();
  const may = useCan('gamification:export');
  const [data, setData] = useState<Champions | null>(null);
  useEffect(() => {
    if (!may) return;
    let live = true;
    readChampions().then((next) => { if (live) setData(next.champions); }).catch(() => undefined);
    return () => { live = false; };
  }, [may]);
  if (!data) return null;

  const href = `/leaderboard?on=${data.from}`;
  const day = (d: string) => formatShortDay(d, {}, figures);
  if (data.status !== 'final') {
    return (
      <section aria-label={t.champions} data-champions="provisional" className="mb-4 flex items-center gap-2.5 rounded-2xl bg-card p-3.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-base text-secondary-ink"><NavIcon name="ti-trophy" className="h-[18px] w-[18px]" /></span>
        <p className="min-w-0 flex-1">
          <b className="block text-md font-bold text-ink">{t.championsOn({ month: formatMonthLong(data.from.slice(0, 7), figures), day: day(data.finalOn) })}</b>
          <span className="block text-sm text-muted">{t.mayChange({ day: day(dayBefore(data.finalOn)) })}</span>
        </p>
        <Link href={href} className="flex min-h-11 shrink-0 items-center gap-0.5 text-md font-semibold text-primary-ink">
          {t.see}<LineIcon name="chevronRight" className="h-4 w-4" />
        </Link>
      </section>
    );
  }
  const button = 'flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-pill px-4 text-row font-bold';
  return (
    <section
      aria-label={t.champions}
      data-champions="final"
      className="mb-4 rounded-[20px] bg-gradient-to-br from-secondary to-secondary-hover p-4 text-secondary-contrast lg:grid lg:grid-cols-[1fr_minmax(0,460px)] lg:items-center lg:gap-x-8 lg:px-6"
    >
      <div>
        <p className="text-sm font-extrabold uppercase tracking-wide text-on-secondary-accent">{t.champions}</p>
        <h2 className="mt-0.5 text-xl font-extrabold">{periodName(data, figures)}</h2>
        <p className="mt-0.5 text-sm text-secondary-muted">{t.ready({ day: day(data.finalOn) })}</p>
      </div>
      <Podium rows={data.rows} size="mini" onNavy className="my-3 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:my-0" />
      <div className="flex gap-2 lg:mt-4 lg:max-w-[320px] lg:self-start">
        <Link href={href} className={`${button} bg-action-on-secondary text-action-on-secondary-contrast hover:bg-action-on-secondary-hover`}>{t.see}</Link>
        <Link href={`${href}&unduh=1`} className={`${button} border border-white/25 bg-white/10 hover:bg-white/20`}>
          <LineIcon name="download" className="h-[18px] w-[18px]" />{t.download}
        </Link>
      </div>
    </section>
  );
}
