'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, ErrorBanner } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { useMessages } from '@/i18n/language-provider';
import { tourMessages } from '@/i18n/messages/tour';
import { TOUR_HREF } from '@/lib/home';
import { useSession } from '@/lib/session';
import { useTour } from './tour-context';
import { leaderOf } from './tour-parts';

/*
 * In a module of its own, apart from the guide bar every page's frame draws (`tour-parts.tsx`), so the dialog it opens
 * is in Home's load alone and never in every page's first load (`app/first-load.spec.ts`).
 */

/**
 * **The welcome popup on Home** (P19.36-T2 AC-1; R10: *"After email verification: popup 'Selamat datang di tim {leader}'
 * · 'Siapkan 5 hal, ±5 menit.' · Mulai / Nanti"*; stop motion A, *welcome*): the check, the leader's team, the count —
 * the member's own (OD-543) — ***Mulai*** (orange) and ***Nanti*** (white) one under the other.
 *
 * **Only once their email is verified** (`me.user.emailVerified`), and so **after** the first sign-in's own steps — a
 * temporary password is changed on `/choose-a-password` before any page is drawn. *Mulai* opens Goal Setting on step 1;
 * *Nanti* keeps it for Home's strip. Escape or the backdrop only closes it for this visit: nothing is written, and it is
 * asked again on the next.
 */
export function TourWelcome() {
  const tour = useTour();
  const { me } = useSession();
  const router = useRouter();
  const t = useMessages(tourMessages);
  const [closed, setClosed] = useState(false);
  const view = tour?.view ?? null;
  const open = !!tour && view?.state === 'offered' && me?.user.emailVerified !== false && !closed;
  if (!tour || !view || !open) return null;

  const start = async () => {
    const answer = await tour.act('start');
    if (answer?.state === 'running' && answer.step !== null) router.push(TOUR_HREF[answer.steps[answer.step - 1]]);
  };

  return (
    <Modal
      open
      placement="popup"
      title={t.welcome({ leader: leaderOf(view) })}
      description={t.prepare({ n: view.steps.length })}
      eyebrow={(
        <span aria-hidden="true" className="mb-2 flex justify-center text-navy">
          <svg viewBox="0 0 24 24" width={44} height={44} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M8 12.5l2.5 2.5L16 9.5" />
          </svg>
        </span>
      )}
      onClose={() => setClosed(true)}
      className="text-center"
      footer={(
        <div data-tour-welcome="" className="flex w-full flex-col gap-2">
          <Button disabled={tour.busy} onClick={() => void start()} className="w-full">{t.start}</Button>
          <Button variant="secondary" disabled={tour.busy} onClick={() => void tour.act('later')} className="w-full">{t.later}</Button>
          {tour.error && <ErrorBanner {...tour.error} />}
        </div>
      )}
    >
      {null}
    </Modal>
  );
}
