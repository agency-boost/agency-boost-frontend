'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { NavIcon } from '@/components/ui/nav-icon';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { officeGameMessages } from '@/i18n/messages/office-game';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import type { MyPoints } from '@/lib/gamification';
import { OFFICE_HREF, readOffice, type OfficeGame } from '@/lib/office-game';
import { useCan } from '@/lib/session';
import { OfficeThumb, useOfficeFx } from './office-game-screen';

/** The *GAME* pill: a navy pill with a controller, beside the game's name wherever it is named. */
export function GameTag({ label, className }: { label: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs font-extrabold tracking-wide text-secondary-contrast', className)}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
        <path d="M7 8h10a5 5 0 0 1 4.6 7l-.6 1.4a2.5 2.5 0 0 1-4.2.6L15 15H9l-1.8 2a2.5 2.5 0 0 1-4.2-.6L2.4 15A5 5 0 0 1 7 8z" />
        <path d="M8 11v3M6.5 12.5h3" /><circle cx="16" cy="12" r=".6" fill="currentColor" />
      </svg>
      {label}
    </span>
  );
}

/**
 * ***Kantor Agency Saya*'s entry card** (owner 18 Dec: on Home, under the streak strip, *"di Pencapaian kurang
 * terlihat"*; and on *Pencapaian*): the office small, *GAME · Kantor Agency Saya*, the coins ready or the office's
 * trouble, and *Bangun* when five coins wait. The page passes the points it has read, for the office's tier and streak. The whole card opens `/office`. Nothing while it loads or if it fails:
 * Home is never held up by a card of its own.
 */
export function OfficeEntryCard({ points, className }: { points?: MyPoints | null; className?: string }) {
  const t = useMessages(officeGameMessages);
  const figures = useFigureLanguage();
  const may = useCan('gamification:read');
  const [game, setGame] = useState<OfficeGame | null>(null);
  const { fx } = useOfficeFx(points);
  useEffect(() => {
    if (!may) return;
    let live = true;
    readOffice().then((g) => { if (live) setGame(g); }).catch(() => {});
    return () => { live = false; };
  }, [may]);
  if (!game) return null;
  const trouble = game.condition === 'dirty' || game.condition === 'broken';
  const finished = game.cost === null;
  const line = trouble ? t.dirtyShort
    : finished ? t.finishedShort
      : `${game.stages[game.stage].name} · ${t.coins({ n: formatNumber(game.coins, {}, figures) })}`;
  return (
    <Link
      href={OFFICE_HREF}
      data-office-entry=""
      aria-label={t.open}
      className={cn(
        'flex min-h-[60px] min-w-0 items-center gap-3 rounded-2xl border px-3 py-2',
        trouble ? 'border-pill-red bg-pill-red/50' : 'border-line bg-card',
        className,
      )}
    >
      <span className="h-11 w-14 shrink-0 overflow-hidden rounded-lg border border-line"><OfficeThumb game={game} fx={fx} /></span>
      <span className="min-w-0 flex-1">
        <GameTag label={t.game} />
        <b className="block truncate">{t.title}</b>
        <span className="block truncate text-sm text-muted">{line}</span>
      </span>
      {!trouble && !finished && game.started && game.coins >= game.step && (
        <span className="rounded-full bg-primary px-3 py-1 text-sm font-extrabold text-primary-contrast">{t.buildShort}</span>
      )}
      <NavIcon name="ti-chevron-down" className="h-4 w-4 shrink-0 -rotate-90 text-muted" />
    </Link>
  );
}
