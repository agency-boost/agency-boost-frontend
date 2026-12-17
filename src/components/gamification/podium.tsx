'use client';

import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { gamificationMessages } from '@/i18n/messages/gamification';
import { LineIcon } from '@/components/ui/line-icon';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import { podiumOrder, type LeaderboardRow } from '@/lib/gamification';
import { GameAvatar, GameName } from './game-person';

/** Each place's ring, number and card tint (R7: #1 gold, #2 silver, #3 bronze). Whole class names. */
const PLACE = {
  1: { ring: 'ring-podium-1', badge: 'bg-podium-1', card: 'bg-gradient-to-b from-podium-1-tint to-card' },
  2: { ring: 'ring-podium-2', badge: 'bg-podium-2', card: 'bg-gradient-to-b from-podium-2-tint to-card' },
  3: { ring: 'ring-podium-3', badge: 'bg-podium-3', card: 'bg-gradient-to-b from-podium-3-tint to-card' },
} as const;

/** A card's surface on the Overview's navy card. */
const ON_NAVY = { 1: 'bg-gradient-to-b from-white/30 to-white/10', 2: 'bg-white/10', 3: 'bg-white/10' } as const;

/** Whose row opens their points, and how (UI-302). Absent — Home, the Overview — nothing is tappable. */
interface Opens {
  canOpen?: (row: LeaderboardRow) => boolean;
  onOpen?: (row: LeaderboardRow) => void;
}

/** The avatar's size by the podium's size and the place (the stop motion's `.pda`, `.pmini`, `.wide`). */
const AVATAR = { mini: { 1: 52, other: 42 }, page: { 1: 64, other: 52 }, wide: { 1: 80, other: 64 } } as const;

/**
 * **The podium** (P19.35-T3 AC-1; R7; UI-242 (24 Nov), Home's teaser in UI-240; stop motion P, Q, R): **three soft
 * cards** — #2 left, **#1 in the middle, raised, with a crown and a gold ring**, #3 right — each with the photo, the place
 * on the ring, the NAME and the points. `mini` on Home, `page` on the Leaderboard, `wide` at a laptop's 720px column.
 */
export function Podium({ rows, size = 'page', onNavy = false, canOpen, onOpen, className }: {
  rows: readonly LeaderboardRow[]; size?: 'mini' | 'page' | 'wide'; onNavy?: boolean; className?: string;
} & Opens) {
  const t = useMessages(gamificationMessages);
  const figures = useFigureLanguage();
  const order = podiumOrder(rows.slice(0, 3));
  if (order.length === 0) return null;
  return (
    <ol data-podium={size} className={cn('grid grid-cols-[1fr_1.12fr_1fr] items-end gap-2', className)}>
      {order.map(({ row, place }) => (
        <li
          key={row.membershipId}
          data-place={place}
          aria-label={`${t.place({ n: row.rank })}: ${row.name}, ${t.pointsShort({ n: formatNumber(row.points, {}, figures) })}`}
          className={cn(
            'relative flex min-w-0 flex-col items-center rounded-[18px] px-1.5 text-center',
            onNavy ? ON_NAVY[place] : PLACE[place].card,
            place === 1 ? 'pb-[22px] pt-1.5' : 'pb-3.5 pt-3',
            row.me && 'ring-2 ring-primary',
          )}
        >
          <span aria-hidden="true" className="flex h-6 items-end">
            {place === 1 && (
              <svg viewBox="0 0 24 24" width={22} height={22} className="fill-podium-1"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z" /></svg>
            )}
          </span>
          <span aria-hidden="true" className="relative mt-1">
            <GameAvatar person={row} size={AVATAR[size][place === 1 ? 1 : 'other']} onNavy={onNavy} className={cn('ring-[3px]', PLACE[place].ring)} />
            <span className={cn(
              'absolute -bottom-1.5 left-1/2 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full border-2 border-card text-2xs font-extrabold text-card',
              PLACE[place].badge,
            )}
            >
              {row.rank}
            </span>
          </span>
          <span aria-hidden="true" className={cn('mt-2.5 min-h-[29px] w-full leading-tight', size === 'wide' ? 'text-md' : 'text-2xs')}>
            <GameName person={row} clamp onNavy={onNavy} />
          </span>
          <b aria-hidden="true" className={cn('mt-0.5 font-extrabold', onNavy ? 'text-secondary-contrast' : 'text-secondary-ink', place === 1 ? 'text-xl' : 'text-[1.0625rem]')}>
            {formatNumber(row.points, {}, figures)}
            {onOpen && <small className="ml-0.5 text-2xs font-semibold text-muted">{t.points}</small>}
          </b>
          {onOpen && row.me && <span aria-hidden="true" className="mt-0.5 rounded-lg bg-primary px-1.5 text-2xs font-extrabold text-primary-contrast">{t.you}</span>}
          {onOpen && canOpen?.(row) && (
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={t.history.openPoints({ name: row.name })}
              onClick={() => onOpen(row)}
              className="absolute inset-0 rounded-[18px]"
            />
          )}
        </li>
      ))}
    </ol>
  );
}

/**
 * **The list from #4, the reader's own row highlighted** (R7: *"list from #4, the user's own row always visible and
 * highlighted"*): `rows` as the server ranked them; the reader's row is drawn after them when it is not among them.
 */
export function LeaderboardRows({ rows, me, from = 3, canOpen, onOpen }: {
  rows: readonly LeaderboardRow[]; me?: LeaderboardRow | null; from?: number;
} & Opens) {
  const t = useMessages(gamificationMessages);
  const figures = useFigureLanguage();
  const shown = rows.slice(from);
  const extra = me && !rows.some((r) => r.me) ? [me] : [];
  if (shown.length + extra.length === 0) return null;
  return (
    <ol data-leaderboard-rows="" className="rounded-2xl bg-card px-3.5 py-0.5">
      {[...shown, ...extra].map((row) => {
        const tappable = onOpen !== undefined && canOpen?.(row) === true;
        // On the Leaderboard's own page, what there is to say about a row is said under the name.
        const notes = onOpen ? [
          row.tier,
          row.me && t.you,
          !row.active && t.history.left,
          row.tie && t.history.tie[row.tie]({ points: formatNumber(row.points, {}, figures) }),
        ].filter(Boolean) : [];
        const grey = onOpen !== undefined && !row.active;
        return (
        <li
          key={row.membershipId}
          data-me={row.me ? '' : undefined}
          aria-current={row.me ? 'true' : undefined}
          className={cn(
            'relative flex min-h-[52px] items-center gap-2.5 border-b border-divider last:border-b-0',
            row.me && '-mx-2 my-1.5 rounded-xl border-b-0 bg-primary-50 px-2',
          )}
        >
          <span className="w-[22px] shrink-0 text-center font-extrabold text-muted">
            <span className="sr-only">{t.rank({ n: row.rank })}</span>
            <span aria-hidden="true">{row.rank}</span>
          </span>
          <GameAvatar person={row} size={36} />
          <span className="min-w-0 flex-1">
            <span className={cn('flex min-w-0 items-baseline gap-1 text-md', grey ? 'text-muted' : 'text-ink')}>
              <GameName person={row} />
              {!onOpen && row.me && <span className="shrink-0 font-bold">· {t.you}</span>}
            </span>
            {notes.length > 0 && <span className="block text-sm text-muted">{notes.join(' · ')}</span>}
          </span>
          <b className={cn('text-row font-bold', grey ? 'text-muted' : 'text-ink')}>{formatNumber(row.points, {}, figures)}</b>
          {tappable && (
            <>
              <LineIcon name="chevronRight" className="-mr-1 h-4 w-4 shrink-0 text-muted" />
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={t.history.openPoints({ name: row.name })}
                onClick={() => onOpen(row)}
                className="absolute inset-0 rounded-xl"
              />
            </>
          )}
        </li>
        );
      })}
    </ol>
  );
}
