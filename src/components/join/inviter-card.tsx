'use client';

import type { ReactNode } from 'react';
import { PersonName } from '@/components/people/people-parts';
import { Avatar } from '@/components/ui/avatar';
import { LineIcon } from '@/components/ui/line-icon';
import { useMessages } from '@/i18n/language-provider';
import { joinMessages } from '@/i18n/messages/join';

/**
 * **Who invites** (P19.32-T1 AC-1; ADR-0291 §1; UI-219 (24 Nov); the stop motion's section A, frame 3): the card a leader's
 * link opens on, signed out — the inviter's photo (initials without one), *Anda diundang oleh*, the NAME in capitals with
 * the small orange AB / AAB label before it, and the KPM · insurer — over the page's own buttons (`children`). One card
 * for both doors: a leader's link (`/join?code=`) and a leader's invite to one person (`/join?invite=`).
 */
export function InviterCard({
  name, role, levelCode, photoUrl, kpmName, companyName, children,
}: {
  name: string;
  role: 'ab' | 'aab' | 'agent' | null | undefined;
  levelCode?: string | null;
  photoUrl?: string | null;
  kpmName: string;
  companyName: string;
  children?: ReactNode;
}) {
  const t = useMessages(joinMessages).link;
  return (
    <div className="flex flex-col items-center px-2 py-3 text-center" data-inviter-card="">
      <Avatar name={name} photoUrl={photoUrl} seed={name} size={64} />
      <p className="mt-3 text-sm text-muted">{t.invitedBy}</p>
      <p className="mt-1 max-w-full font-display text-lg">
        <PersonName name={name} role={role ?? 'agent'} rungCode={levelCode ?? undefined} className="max-w-full" />
      </p>
      <p className="mt-1 text-sm text-muted">{[kpmName, companyName].filter(Boolean).join(' · ')}</p>
      {children && <div className="mt-4 flex w-full flex-col gap-2">{children}</div>}
    </div>
  );
}

/**
 * **A link that opens nothing** (P19.32-T1 AC-3; UI-220 (24 Nov), Appendix A; the stop motion's section A, last frame):
 * *Tautan tidak berlaku* · *Minta tautan baru ke leader Anda.* — never a code. `line` replaces the second sentence where
 * somebody else sent the link (a KPM's owner, for a staff admin's).
 */
export function DeadLinkCard({ line, children }: { line?: string; children?: ReactNode }) {
  const t = useMessages(joinMessages).link;
  return (
    <div className="flex flex-col items-center px-2 py-4 text-center" data-dead-link="">
      <LineIcon name="link" className="h-11 w-11 text-navy" />
      <h2 className="mt-2 font-display text-lg font-bold text-navy">{t.deadTitle}</h2>
      <p className="mt-2 text-md text-muted">{line ?? t.deadLine}</p>
      {children && <div className="mt-4 flex w-full flex-col gap-2">{children}</div>}
    </div>
  );
}
