'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PoinCard } from '@/components/gamification/poin-card';
import { LeaderboardRows, Podium } from '@/components/gamification/podium';
import { BintangKpm, NaikTierCard } from '@/components/gamification/recognitions';
import { StreakStrip } from '@/components/gamification/streak-strip';
import { NavIcon } from '@/components/ui/nav-icon';
import { SectionHead } from '@/components/ui/section-title';
import { useMessages } from '@/i18n/language-provider';
import { homeMessages } from '@/i18n/messages/home';
import { OfficeEntryCard } from '@/components/office-game/office-entry-lazy';
import { cn } from '@/lib/cn';
import {
  readLeaderboard, readMyPoints, readRecognitions, type Leaderboard, type MyPoints, type Recognitions,
} from '@/lib/gamification';
import { useCan } from '@/lib/session';
import { useOpenedOnce } from '@/lib/use-opened-once';

/** The Streak sheet, opened from the strip: fetched on the tap that opens it, mounted from then on (the bundle, 2026-11-30). */
const StreakSheet = dynamic(() => import('@/components/gamification/streak-sheet').then((m) => m.StreakSheet), { ssr: false });

/** *Leaderboard*'s own page, where the teaser's *Semua ›* goes (UI-240). */
export const LEADERBOARD_HREF = '/leaderboard';

/**
 * One read, its answer or nothing: **Home is never held up, nor broken, by a card of its own** — a read that fails draws
 * nothing, as the event-now card does. `key` changes read it again.
 */
function useRead<T>(read: () => Promise<T>, allowed: boolean, key: unknown = null): T | null {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    if (!allowed) return;
    let live = true;
    read().then((next) => { if (live) setValue(next); }).catch(() => { if (live) setValue(null); });
    return () => { live = false; };
    // `read` is a module-level call; `key` is what asks again.
  }, [allowed, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return value;
}

/**
 * **The Poin card and the streak strip on Home** (P19.36-T1 AC-1; UI-240 (24 Nov); stop motion P, R): Phase 19.35's
 * components, placed — the *Poin {year}* card in the tier's colour, the whole card a link to *Pencapaian*; under it the
 * streak strip, whose *Log* opens Log Activity today and whose rest opens the Streak sheet (*Saya · Tim saya · KPM*).
 * One read, `GET /gamification/me`. **8px apart, one under the other**; **side by side on a tablet** (UI-240:
 * *"Poin card + streak side by side"*); one under the other again in a laptop's left column (section R).
 */
export function HomePoints({ className }: { className?: string }) {
  const may = useCan('gamification:read');
  const points = useRead<MyPoints>(readMyPoints, may);
  const [sheet, setSheet] = useState(false);
  const sheetMounted = useOpenedOnce(sheet);
  if (!points) return null;
  return (
    <div data-home-points="" className={cn('grid gap-2 md:max-lg:grid-cols-2 md:max-lg:items-stretch', className)}>
      <PoinCard view={points} variant="home" />
      <StreakStrip streak={points.streak} variant="home" onOpen={() => setSheet(true)} className="md:max-lg:h-full" />
      {/* The office game's card, under the streak strip (owner, 18 Dec 2026). */}
      <OfficeEntryCard points={points} className="md:max-lg:col-span-2" />
      {sheetMounted && <StreakSheet open={sheet} onClose={() => setSheet(false)} />}
    </div>
  );
}

/**
 * ***Leaderboard · Bulan ini*** **on Home** (P19.36-T1 AC-1; UI-240 (24 Nov): *"Leaderboard · Bulan ini (podium + the rows
 * above you, you, below you)"*; stop motion P, R): the small podium and the three rows around the reader's — theirs
 * highlighted — and ***Semua ›*** to the Leaderboard. The KPM's month, `GET /gamification/leaderboard?period=month`.
 * Nothing until somebody has points.
 */
export function HomeLeaderboard({ className }: { className?: string }) {
  const t = useMessages(homeMessages).leaderboard;
  const may = useCan('gamification:read');
  const board = useRead<Leaderboard>(() => readLeaderboard('month'), may);
  if (!board || board.rows.length === 0) return null;
  return (
    <section data-home-leaderboard="" aria-labelledby="home-leaderboard" className={className}>
      <SectionHead id="home-leaderboard" title={t.heading} className="mb-1 min-h-11">
        <Link
          href={LEADERBOARD_HREF}
          aria-label={t.allLabel}
          className="flex min-h-11 items-center gap-0.5 text-md text-muted hover:text-ink"
        >
          {t.all}
          <NavIcon name="ti-chevron-down" className="h-4 w-4 -rotate-90" />
        </Link>
      </SectionHead>
      <Podium rows={board.rows} size="mini" className="mb-2" />
      <LeaderboardRows rows={board.around} from={0} />
    </section>
  );
}

/**
 * ***Bintang KPM*** **and** ***Naik tier*** **on Home** (P19.36-T1 AC-1; UI-243 (24 Nov); stop motion P, R): the running
 * month's six navy tiles — three by two, **six in a row on a tablet** — and everybody who moved up a tier this month,
 * four in the card and *Semua ({n}) ›* to the sheet. Phase 19.35's components, one read, `GET /gamification/recognitions`.
 */
export function HomeRecognitions({ className }: { className?: string }) {
  const may = useCan('gamification:read');
  const data = useRead<Recognitions>(readRecognitions, may);
  if (!data) return null;
  return (
    <div data-home-recognitions="" className={cn('flex flex-col gap-2', className)}>
      <BintangKpm data={data} wide />
      <NaikTierCard data={data} />
    </div>
  );
}
