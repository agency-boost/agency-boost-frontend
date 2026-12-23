'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { leadsByRole } from '@/lib/nav-rules';
import { useSession } from '@/lib/session';
import {
  offersTutorials, readProgress, readTutorialLinks, TUTORIAL_PROGRESS_EVENT, tutorialsFor,
  type Tutorial, type TutorialCode, type TutorialLink, type TutorialProgress,
} from '@/lib/tutorials';

export interface TutorialsView {
  /** The reader's videos, in the card's order; empty for a staff admin, a support session, or no office. */
  list: Tutorial[];
  leader: boolean;
  membershipId: string | null;
  /** `null` until this device's storage has been read (the first paint draws no card). */
  progress: TutorialProgress | null;
  /** The first video not watched yet, or `null`. */
  next: Tutorial | null;
  watchedCount: number;
  /** The first video not watched yet other than `code`: the player's *Berikutnya*. */
  nextAfter: (code: TutorialCode) => Tutorial | null;
}

/** The reader's tutorial videos and what they did with them on this device; re-read whenever any screen changes it. */
export function useTutorials(): TutorialsView {
  const { me } = useSession();
  const membership = me?.membership;
  const offered = offersTutorials(me);
  const leader = leadsByRole(membership);
  const membershipId = membership?.membershipId ?? null;
  const list = useMemo(() => (offered ? tutorialsFor(leader) : []), [offered, leader]);
  const [progress, setProgress] = useState<TutorialProgress | null>(null);

  useEffect(() => {
    if (!membershipId) return;
    const read = () => setProgress(readProgress(membershipId));
    read();
    window.addEventListener(TUTORIAL_PROGRESS_EVENT, read);
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener(TUTORIAL_PROGRESS_EVENT, read);
      window.removeEventListener('storage', read);
    };
  }, [membershipId]);

  const watched = useMemo(() => progress?.watched ?? [], [progress]);
  const nextAfter = useCallback(
    (code: TutorialCode | null) => list.find((t) => t.code !== code && !watched.includes(t.code)) ?? null,
    [list, watched],
  );
  const watchedCount = list.filter((t) => watched.includes(t.code)).length;
  return { list, leader, membershipId, progress, next: nextAfter(null), watchedCount, nextAfter };
}

/** The signed links to the videos and posters (`readTutorialLinks`, one read shared for most of an hour). */
export function useTutorialLinks(enabled = true): { links: Record<string, TutorialLink> | null; failed: boolean } {
  const [links, setLinks] = useState<Record<string, TutorialLink> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    readTutorialLinks()
      .then((next) => { if (live) setLinks(next); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [enabled]);
  return { links, failed };
}
