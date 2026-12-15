'use client';

import { Avatar } from '@/components/ui/avatar';
import { rungShort, useLadder } from '@/components/ui/role-badge';
import { cn } from '@/lib/cn';
import type { GamePerson } from '@/lib/gamification';

/**
 * **A NAME on gamification's lists** (the brief's rule for every ticket: *"names in CAPITALS with the small orange AB /
 * AAB label before them"*; the design rules): the company's short name for a leader's rung in the accent's ink — none
 * and no gap for an Agent — then the name in capitals. Whether the rung leads is the server's (`leader`).
 */
export function GameName({
  person, className, clamp = false, onNavy = false,
}: { person: Pick<GamePerson, 'name' | 'rungCode' | 'leader'>; className?: string; clamp?: boolean; onNavy?: boolean }) {
  const ladder = useLadder();
  return (
    <span className={cn(clamp ? 'line-clamp-2 break-words' : 'block min-w-0 truncate', 'font-bold uppercase', className)}>
      {person.leader && (
        <span data-rung-label="" className={cn('mr-1 font-extrabold normal-case', onNavy ? 'text-on-secondary-accent' : 'text-primary-ink')}>
          {rungShort(person.rungCode, ladder)}
        </span>
      )}
      {person.name}
    </span>
  );
}

/**
 * The person's photo, or their initials on a soft tint (`Avatar`), seeded by the membership so it never changes — **on
 * navy** (`onNavy`: *Bintang KPM*, *Naik tier*) the stop motion's filled light circle instead, whose initials read.
 */
export function GameAvatar({
  person, size = 36, onNavy = false, className,
}: { person: Pick<GamePerson, 'name' | 'photoUrl' | 'membershipId'>; size?: number; onNavy?: boolean; className?: string }) {
  return <Avatar name={person.name} photoUrl={person.photoUrl} seed={person.membershipId} size={size} onNavy={onNavy} className={className} />;
}
