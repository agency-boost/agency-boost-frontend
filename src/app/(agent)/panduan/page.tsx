'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { Page } from '@/components/page';
import { useTutorialLinks, useTutorials } from '@/components/tutorials/use-tutorials';
import { NavIcon } from '@/components/ui/nav-icon';
import { useMessages } from '@/i18n/language-provider';
import { tutorialMessages } from '@/i18n/messages/tutorials';
import { cn } from '@/lib/cn';
import type { Tutorial, TutorialCode } from '@/lib/tutorials';

const TutorialPlayer = dynamic(
  () => import('@/components/tutorials/tutorial-player').then((m) => m.TutorialPlayer), { ssr: false },
);

/**
 * **Panduan** (the prototype's flow D; *Lainnya › Saya › Panduan*): every video the reader is offered, what they have
 * watched on this device, and the next one. A leader reads two groups, *Untuk leader* and *Untuk semua*; anyone else
 * one. Kept apart from *Training*, which each office fills with its own material: these are the app's, the same everywhere.
 */
export default function GuidesPage() {
  const words = useMessages(tutorialMessages);
  const t = words.page;
  const { list, leader, progress, next, watchedCount } = useTutorials();
  const [playing, setPlaying] = useState<TutorialCode | null>(null);
  const { links } = useTutorialLinks();
  const watched = progress?.watched ?? [];
  const groups: [string, Tutorial[]][] = leader
    ? [[t.forLeader, list.filter((x) => x.audience === 'leader')], [t.forAll, list.filter((x) => x.audience === 'all')]]
    : [[t.forYou, list]];

  return (
    <Page title={t.title} subtitle={t.subtitle}>
      <div className="mx-auto max-w-[640px] lg:mx-0">
        <section className="rounded-lg border border-card-edge bg-card px-4 py-3">
          <p className="text-md font-bold text-navy">{t.progress({ d: watchedCount, n: list.length })}</p>
          <p className="text-sm text-muted">{next ? t.next({ title: words.titles[next.code] }) : t.allDone}</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-hairline">
            <div className="h-full rounded-full bg-primary" style={{ width: `${list.length ? (watchedCount / list.length) * 100 : 0}%` }} />
          </div>
        </section>
        {groups.filter(([, items]) => items.length > 0).map(([heading, items]) => (
          <section key={heading} className="mt-5">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{heading}</h2>
            <ul className="flex flex-col gap-2">
              {items.map((x) => {
                const seen = watched.includes(x.code);
                return (
                  <li key={x.code}>
                    <button
                      type="button"
                      data-guide={x.code}
                      onClick={() => setPlaying(x.code)}
                      className="flex w-full items-center gap-3 rounded-lg border border-card-edge bg-card p-3 text-left hover:bg-hairline/30"
                    >
                      <span aria-hidden="true" className="relative h-[72px] w-[44px] shrink-0 overflow-hidden rounded-md bg-navy">
                        {/* eslint-disable-next-line @next/next/no-img-element -- a signed GCS link the image optimiser cannot fetch */}
                        {links?.[x.code] && <img src={links[x.code].posterUrl} alt="" className="h-full w-full object-cover" />}
                        <span className="absolute inset-0 m-auto flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[10px] text-primary-contrast">▶</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-md font-bold text-navy">{words.titles[x.code]}</span>
                        <span className="block text-sm text-muted">{words.lines[x.code]}</span>
                        <span
                          className={cn('mt-1 inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-xs font-semibold',
                            seen ? 'bg-success/15 text-success' : 'bg-primary/15 text-primary-ink')}
                        >
                          {seen && <NavIcon name="ti-check" className="h-3 w-3" />}
                          {seen ? t.watched : t.notWatched}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {playing && <TutorialPlayer code={playing} onClose={() => setPlaying(null)} />}
    </Page>
  );
}
