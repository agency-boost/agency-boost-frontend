'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useState } from 'react';
import { useTour } from '@/components/tour/tour-state';
import { NavIcon } from '@/components/ui/nav-icon';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { Button } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { tutorialMessages } from '@/i18n/messages/tutorials';
import { cn } from '@/lib/cn';
import { formatWeekdayName } from '@/lib/format';
import { snoozeUntil, writeProgress, type TutorialCode } from '@/lib/tutorials';
import { useTutorialLinks, useTutorials } from './use-tutorials';

/** The player is loaded when *Tonton* is tapped: most visits to Home never open it. */
const TutorialPlayer = dynamic(() => import('./tutorial-player').then((m) => m.TutorialPlayer), { ssr: false });

export const GUIDES_HREF = '/panduan';

/**
 * **Home's guide card** (the prototype *kartu Home*, flow A–C): one video at a time — the first not watched — with its
 * dots and *n dari N*; *Tonton*, *Nanti saja* (*Besok* or *3 hari lagi*), × to hide it for good, and *Lihat semua
 * panduan*. Nothing while the welcome tour is offered or running: one guide at a time on Home.
 */
export function TutorialCard({ className }: { className?: string }) {
  const t = useMessages(tutorialMessages);
  const figures = useFigureLanguage();
  const { list, membershipId, progress, next, watchedCount, nextAfter } = useTutorials();
  const tour = useTour();
  const { show } = useToast();
  const [playing, setPlaying] = useState<TutorialCode | null>(null);
  const [sheet, setSheet] = useState<'snooze' | 'hide' | null>(null);
  const [now] = useState(() => Date.now());
  const tourBusy = tour?.view?.state === 'offered' || tour?.view?.state === 'running';
  const snoozed = !!progress?.snoozedUntil && Date.parse(progress.snoozedUntil) > now;
  const visible = !!progress && !!membershipId && !!next && !progress.hidden && !snoozed && !tourBusy;

  const { links } = useTutorialLinks(visible);

  if (!visible && !playing) return null;
  const poster = next ? links?.[next.code]?.posterUrl : undefined;
  const threeDays = formatWeekdayName(new Date(snoozeUntil(3)), figures);

  return (
    <>
      {visible && next && (
        <section
          data-tutorial-card={next.code}
          aria-label={t.card.eyebrow}
          className={cn('rounded-lg border border-card-edge bg-card px-3.5 pb-2 pt-3', className)}
        >
          <div className="flex items-center gap-2">
            <span className="rounded-pill bg-primary/15 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-primary-ink">
              {t.card.eyebrow}
            </span>
            <span aria-hidden="true" className="flex gap-1">
              {list.map((x) => (
                <i
                  key={x.code}
                  className={cn('block h-1.5 w-1.5 rounded-full',
                    progress?.watched.includes(x.code) ? 'bg-primary' : x.code === next.code ? 'bg-secondary' : 'bg-hairline')}
                />
              ))}
            </span>
            <span className="text-xs text-muted">{t.card.count({ n: watchedCount + 1, total: list.length })}</span>
            <button
              type="button"
              aria-label={t.card.hide}
              onClick={() => setSheet('hide')}
              className="-mr-1 ml-auto flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-hairline/60"
            >
              <NavIcon name="ti-x" className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-2 flex gap-3">
            <button
              type="button"
              onClick={() => setPlaying(next.code)}
              aria-label={`${t.card.watch}: ${t.titles[next.code]}`}
              className="relative h-[86px] w-[54px] shrink-0 overflow-hidden rounded-md bg-hairline"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- a signed GCS link the image optimiser cannot fetch */}
              {poster && <img src={poster} alt="" className="h-full w-full object-cover" />}
              <span aria-hidden="true" className="absolute inset-0 m-auto flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs text-primary-contrast">▶</span>
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-md font-bold text-navy">{t.titles[next.code]}</p>
              <p className="mt-0.5 text-sm text-muted">{t.lines[next.code]}</p>
              <div className="mt-2 flex items-center gap-1">
                <Button onClick={() => setPlaying(next.code)} className="min-h-9 px-3.5">▶ {t.card.watch}</Button>
                <Button variant="inline" onClick={() => setSheet('snooze')} className="min-h-9 px-3">{t.card.later}</Button>
              </div>
            </div>
          </div>
          <Link href={GUIDES_HREF} className="mt-2 flex min-h-10 items-center justify-between border-t border-hairline pt-1 text-sm font-semibold text-primary-ink">
            {t.card.seeAll}
            <span aria-hidden="true">›</span>
          </Link>
        </section>
      )}

      <ResponsiveSheet open={sheet === 'snooze'} title={t.snooze.title} description={t.snooze.description} onClose={() => setSheet(null)}>
        <div className="flex flex-col gap-2">
          {([[1, t.snooze.tomorrow, t.snooze.tomorrowLine], [3, t.snooze.threeDays, t.snooze.threeDaysLine({ day: threeDays })]] as const).map(
            ([days, label, line]) => (
              <button
                key={days}
                type="button"
                onClick={() => {
                  if (membershipId) writeProgress(membershipId, (p) => ({ ...p, snoozedUntil: snoozeUntil(days) }));
                  setSheet(null);
                }}
                className="flex min-h-14 items-center justify-between rounded-lg border border-hairline px-4 text-left hover:bg-hairline/40"
              >
                <span>
                  <span className="block text-md font-semibold text-navy">{label}</span>
                  <span className="block text-sm text-muted">{line}</span>
                </span>
                <span aria-hidden="true" className="text-muted">›</span>
              </button>
            ),
          )}
          <p className="mt-2 text-sm text-muted">{t.snooze.hint}</p>
          <GuidesPath />
          <Button variant="inline" onClick={() => setSheet(null)} className="mt-1">{t.cancel}</Button>
        </div>
      </ResponsiveSheet>

      <ResponsiveSheet open={sheet === 'hide'} title={t.hideSheet.title} onClose={() => setSheet(null)}>
        <div className="flex flex-col gap-2">
          <p className="text-md text-muted">{t.hideSheet.description}</p>
          <GuidesPath />
          <Button
            className="mt-3"
            onClick={() => {
              if (membershipId) writeProgress(membershipId, (p) => ({ ...p, hidden: true }));
              setSheet(null);
              show(t.hideSheet.done, { action: { label: t.hideSheet.where, onAction: () => { window.location.assign(GUIDES_HREF); } } });
            }}
          >
            {t.hideSheet.confirm}
          </Button>
          <Button variant="inline" onClick={() => setSheet(null)}>{t.cancel}</Button>
        </div>
      </ResponsiveSheet>

      {playing && (
        <TutorialPlayer
          code={playing}
          onClose={(finished) => {
            setPlaying(null);
            if (!finished) return;
            const after = nextAfter(playing);
            if (after) show(t.player.nextReady({ title: t.titles[after.code] }));
          }}
        />
      )}
    </>
  );
}

/** *Lainnya › Saya › Panduan* as the prototype draws it: each step a small chip with its menu icon, the page last in orange. */
function GuidesPath() {
  const { where } = useMessages(tutorialMessages);
  const steps = [['ti-layout-grid', where.more], ['ti-user-circle', where.me], ['ti-book', where.guides]] as const;
  return (
    <p data-guides-path="" className="flex flex-wrap items-center gap-1 text-sm font-semibold text-navy">
      {steps.map(([icon, step], i) => (
        <span key={icon} className="contents">
          {i > 0 && <span aria-hidden="true" className="text-muted">›</span>}
          <span
            className={cn('inline-flex items-center gap-1 rounded-pill px-2 py-0.5',
              i === steps.length - 1 ? 'bg-primary/15 text-primary-ink' : 'bg-hairline/60')}
          >
            <NavIcon name={icon} className="h-3.5 w-3.5" />
            {step}
          </span>
        </span>
      ))}
    </p>
  );
}
