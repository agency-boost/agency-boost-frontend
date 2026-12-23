'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Boost } from '@/components/boost';
import { buttonClass } from '@/components/ui/field';
import { useMessages } from '@/i18n/language-provider';
import { tutorialMessages } from '@/i18n/messages/tutorials';
import { useScrollLock } from '@/lib/use-scroll-lock';
import { markWatched, type TutorialCode } from '@/lib/tutorials';
import { useTutorialLinks, useTutorials } from './use-tutorials';

/**
 * **The tutorial player** (the prototype's *Tonton*): full screen, the video in its 9:16 frame, the browser's own
 * controls. When it ends the video counts as watched and the end screen offers *Buka {fitur}*, the next video and
 * *Tonton lagi* — as the login videos' player (`login-videos.tsx`), whose frame this follows.
 */
export function TutorialPlayer({ code: first, onClose }: { code: TutorialCode; onClose: (finished: boolean) => void }) {
  const t = useMessages(tutorialMessages);
  const { list, membershipId, watchedCount, nextAfter } = useTutorials();
  const [code, setCode] = useState(first);
  const { links, failed: unread } = useTutorialLinks();
  const [broken, setBroken] = useState(false);
  const failed = unread || broken;
  const [ended, setEnded] = useState(false);
  const [finishedAny, setFinishedAny] = useState(false);
  const titleId = useId();
  const close = useRef<HTMLButtonElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  useScrollLock(true);

  useEffect(() => {
    const returnTo = document.activeElement as HTMLElement | null;
    close.current?.focus();
    return () => returnTo?.focus?.();
  }, []);

  useEffect(() => {
    if (links && !ended) void player.current?.play()?.catch(() => undefined);
  }, [links, code, ended]);

  const tutorial = list.find((x) => x.code === code);
  const link = links?.[code];
  const nextUp = nextAfter(code);
  const shut = () => onClose(finishedAny);

  return createPortal(
    <div
      data-modal-root=""
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-tutorial-player={code}
      onKeyDown={(e) => {
        if (e.key === 'Escape') shut();
      }}
      className="fixed inset-0 z-50 flex flex-col gap-3 bg-navy/95 px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-[calc(env(safe-area-inset-top)+0.75rem)] text-white"
    >
      <div className="mx-auto flex w-full max-w-[560px] items-center justify-between gap-3">
        <h2 id={titleId} className="min-w-0 truncate text-lg font-semibold">{t.titles[code]}</h2>
        <button ref={close} type="button" onClick={shut} className="h-10 shrink-0 rounded-pill bg-white/15 px-4 text-md font-semibold text-white">
          {t.player.close}
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center">
        {failed && <p className="max-w-xs text-center text-md text-white/85">{t.player.failed}</p>}
        {!failed && !ended && (
          <video
            key={code}
            ref={player}
            src={link?.videoUrl}
            poster={link?.posterUrl}
            controls
            playsInline
            muted
            preload="auto"
            aria-label={t.titles[code]}
            onError={() => { if (link) setBroken(true); }}
            onEnded={() => {
              if (membershipId) markWatched(membershipId, code);
              setFinishedAny(true);
              setEnded(true);
            }}
            className="aspect-[9/16] max-h-full max-w-full rounded-row bg-ink"
          />
        )}
        {ended && (
          <div data-tutorial-end="" className="flex w-full max-w-[340px] flex-col items-center gap-3 text-center">
            <Boost pose="celebrating" size={112} />
            <p className="text-xl font-bold">{nextUp ? t.player.oneDone : t.player.allDone}</p>
            <p className="text-md text-white/80">{t.player.progress({ d: watchedCount, n: list.length })}</p>
            {tutorial && (
              <Link href={tutorial.href} onClick={() => onClose(false)} className={buttonClass('primary', 'w-full')}>
                {t.player.open({ feature: tutorial.feature })}
              </Link>
            )}
            {nextUp && (
              <button
                type="button"
                onClick={() => { setCode(nextUp.code); setEnded(false); }}
                className="flex w-full items-center gap-3 rounded-lg bg-white/10 p-3 text-left hover:bg-white/15"
              >
                <span aria-hidden="true" className="flex h-12 w-9 shrink-0 items-center justify-center rounded-md bg-white/15">▶</span>
                <span className="min-w-0">
                  <span className="block text-xs text-white/70">{t.player.next}</span>
                  <span className="block text-md font-semibold">{t.titles[nextUp.code]}</span>
                </span>
              </button>
            )}
            <button type="button" onClick={() => setEnded(false)} className="h-11 px-4 text-md font-semibold text-white/85">
              {t.player.again}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
