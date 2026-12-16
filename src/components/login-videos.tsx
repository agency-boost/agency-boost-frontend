'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Boost } from '@/components/boost';
import { useMessages } from '@/i18n/language-provider';
import { authMessages } from '@/i18n/messages/auth';
import { cn } from '@/lib/cn';
import { useMediaQuery } from '@/lib/use-media-query';
import { useScrollLock } from '@/lib/use-scroll-lock';

/**
 * **The two introduction videos on `/login`** (feat-login-video; the prototype the owner approved on 15 Dec 2026).
 * One file per video, H.264 720p with sound (~3.5 MB), and its poster, in `public/videos/`. The same file plays muted
 * in the desktop panel and with sound in the phone's player.
 */
export const LOGIN_VIDEOS = [
  { name: 'team', src: '/videos/login-1.mp4', poster: '/videos/login-1.jpg' },
  { name: 'data', src: '/videos/login-2.mp4', poster: '/videos/login-2.jpg' },
] as const;

type LoginVideo = (typeof LOGIN_VIDEOS)[number];

const PLAY_ICON = <path d="M7 4v16l13-8z" />;
const PAUSE_ICON = <path d="M6 5h4v14H6zm8 0h4v14h-4z" />;
const SOUND_OFF_ICON = (
  <path d="M4 9v6h4l5 4V5L8 9H4zm12.6 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4 2.7 2.7-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4z" />
);
const SOUND_ON_ICON = (
  <path d="M4 9v6h4l5 4V5L8 9H4zm11.5 3A4.5 4.5 0 0 0 13 8v8a4.5 4.5 0 0 0 2.5-4zM13 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z" />
);

function Icon({ children, className }: { children: React.ReactNode; className?: string }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" className={cn('h-4 w-4', className)}>{children}</svg>;
}

/** Whether `query` holds, kept current; false where the browser cannot say (jsdom without a stub). */
function useQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);
  return matches;
}

/** Less motion asked for: no autoplay, no moving decoration. */
function useReducedMotion(): boolean {
  return useQuery('(prefers-reduced-motion: reduce)');
}

/** The browser's *Save-Data*: the panel does not start a video by itself. */
function saveData(): boolean {
  return Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
}

/**
 * **The desktop panel, from 1024px** (the left column of `/login`): a navy panel with the portrait video at
 * `min(78vh, 720px)`, playing muted and looping once the page has loaded, *Turn sound on* and *Pause* over it, and the
 * two videos to choose between under it. With less motion asked for, or *Save-Data*, it shows the poster and a
 * *Play video* button instead. Below 1024px it is not drawn and loads nothing. The video is decorative (its words are
 * burnt in); its buttons are not.
 */
export function LoginVideoPanel() {
  const t = useMessages(authMessages).videos;
  const desktop = useMediaQuery('desktop');
  const reduced = useReducedMotion();
  const [chosen, setChosen] = useState(0);
  const [started, setStarted] = useState(false);
  const [muted, setMuted] = useState(true);
  const mutedNow = useRef(true);
  const [paused, setPaused] = useState(false);
  const [autoplay, setAutoplay] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const current = LOGIN_VIDEOS[chosen];

  // After the page has loaded, so the video never competes with the form's own script.
  useEffect(() => {
    const decide = () => setAutoplay(!saveData());
    if (document.readyState === 'complete') decide();
    else window.addEventListener('load', decide, { once: true });
    return () => window.removeEventListener('load', decide);
  }, []);

  const playing = desktop && (started || (autoplay && !reduced));

  useEffect(() => {
    const el = video.current;
    if (!playing || !el) return;
    el.muted = mutedNow.current;
    el.play()?.catch(() => setPaused(true));
  }, [playing, chosen]);

  const toggleSound = () => {
    const next = !muted;
    if (video.current) video.current.muted = next;
    mutedNow.current = next;
    setMuted(next);
  };
  const togglePause = () => {
    const el = video.current;
    if (!el) return;
    if (el.paused) void el.play()?.catch(() => undefined);
    else el.pause();
  };

  // Below 1024px nothing at all: not even the poster is fetched behind `display: none` (false on the server too).
  if (!desktop) return null;

  return (
    <section
      aria-label={t.panel}
      data-login-video-panel=""
      className="relative hidden flex-col items-center justify-center gap-5 overflow-hidden bg-secondary px-8 py-8 text-secondary-contrast lg:col-start-1 lg:row-start-1 lg:flex"
    >
      <span aria-hidden="true" className="pointer-events-none absolute -left-40 -top-52 h-[32.5rem] w-[32.5rem] rounded-full bg-secondary-hover/55" />
      <div className="relative text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.08em] text-primary-on-secondary">{t.heading}</p>
        <p className="mt-1 text-xl font-bold">{current.name === 'team' ? t.team : t.data}</p>
      </div>
      <div className="relative aspect-[9/16] h-[min(calc(100dvh-13rem),34rem)] max-w-full overflow-hidden rounded-[20px] bg-ink shadow-modal">
        {playing ? (
          <video
            key={current.src}
            ref={video}
            src={current.src}
            poster={current.poster}
            muted
            loop
            playsInline
            preload="metadata"
            aria-hidden="true"
            data-login-video={current.name}
            onPlay={() => setPaused(false)}
            onPause={() => setPaused(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current.poster} alt="" className="absolute inset-0 h-full w-full object-cover" />
        )}
        {playing ? (
          <div className="absolute inset-x-3 bottom-3 flex justify-between gap-2">
            <button
              type="button"
              onClick={toggleSound}
              aria-pressed={!muted}
              className="inline-flex h-9 items-center gap-1.5 rounded-pill bg-ink/70 px-3.5 text-base font-semibold text-white backdrop-blur"
            >
              <Icon>{muted ? SOUND_OFF_ICON : SOUND_ON_ICON}</Icon>
              {muted ? t.soundOn : t.soundOff}
            </button>
            <button
              type="button"
              onClick={togglePause}
              className="inline-flex h-9 items-center gap-1.5 rounded-pill bg-ink/70 px-3.5 text-base font-semibold text-white backdrop-blur"
            >
              <Icon>{paused ? PLAY_ICON : PAUSE_ICON}</Icon>
              {paused ? t.resume : t.pause}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setStarted(true)}
            className="absolute left-1/2 top-1/2 inline-flex h-[3.25rem] -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-pill bg-primary px-5 text-md font-bold text-primary-contrast shadow-bar"
          >
            <Icon>{PLAY_ICON}</Icon>
            {t.start}
          </button>
        )}
      </div>
      <div role="group" aria-label={t.choose} className="relative flex gap-2">
        {LOGIN_VIDEOS.map((v, i) => (
          <button
            key={v.name}
            type="button"
            aria-pressed={i === chosen}
            onClick={() => setChosen(i)}
            className={cn(
              'h-9 rounded-pill border px-4 text-base font-semibold',
              i === chosen
                ? 'border-secondary-contrast bg-secondary-contrast text-secondary'
                : 'border-secondary-contrast/30 text-secondary-contrast/85',
            )}
          >
            {v.name === 'team' ? t.team : t.data}
          </button>
        ))}
      </div>
    </section>
  );
}

/**
 * **The cards under the form, below 1024px**: *New to AgencyBoost?* with Boost holding his phone, gently waving, and
 * the two posters, slowly zooming, each with a pulsing play button. A tap opens the player with sound. **Nothing of a
 * video loads before the tap.** All the motion stops when less motion is asked for.
 */
export function LoginVideoCards() {
  const t = useMessages(authMessages).videos;
  const reduced = useReducedMotion();
  const [open, setOpen] = useState<LoginVideo | null>(null);

  return (
    <section aria-labelledby="login-videos-title" data-login-video-cards="" className="relative mt-10 border-t border-hairline pt-6 lg:hidden">
      <div className="mb-4 flex items-center gap-3">
        <Boost pose="phone" size={56} className={cn('h-14 w-14 object-contain', !reduced && 'ab-boost-wave')} />
        <div>
          <h2 id="login-videos-title" className="text-lg font-bold text-navy">{t.heading}</h2>
          <p className="text-base text-muted">{t.line}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {LOGIN_VIDEOS.map((v, i) => {
          const title = v.name === 'team' ? t.team : t.data;
          return (
            <button
              key={v.name}
              type="button"
              aria-label={t.play({ title })}
              onClick={() => setOpen(v)}
              className="group flex flex-col gap-2 text-left text-navy"
            >
              <span className="relative block aspect-[9/16] w-full overflow-hidden rounded-row bg-ink shadow-bar group-focus-visible:outline group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-focus-ring">
                <Poster src={v.poster} still={reduced} delay={i * 4500} />
                <span aria-hidden="true" className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center md:h-[3.25rem] md:w-[3.25rem]">
                  {!reduced && (
                    <span
                      data-play-pulse=""
                      className="absolute inset-0 rounded-full bg-primary/50 motion-safe:animate-ping"
                      style={{ animationDuration: '2.4s', animationDelay: `${i * 1.2}s` }}
                    />
                  )}
                  <span className="relative flex h-full w-full items-center justify-center rounded-full bg-card/90 text-navy shadow-bar">
                    <Icon className="ml-0.5 h-5 w-5">{PLAY_ICON}</Icon>
                  </span>
                </span>
              </span>
              <span className="text-base font-semibold leading-snug">{title}</span>
            </button>
          );
        })}
      </div>
      {open && <VideoPlayer video={open} title={open.name === 'team' ? t.team : t.data} onClose={() => setOpen(null)} />}
    </section>
  );
}

/** A poster that zooms slowly in and out (9s each way), or stands still when less motion is asked for. */
function Poster({ src, still, delay }: { src: string; still: boolean; delay: number }) {
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = img.current;
    if (still || !el || typeof el.animate !== 'function') return;
    const zoom = el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }], {
      duration: 9000, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out', delay: -delay,
    });
    return () => zoom.cancel();
  }, [still, delay]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={img} src={src} alt="" loading="lazy" className="h-full w-full object-cover" />;
}

/**
 * **The player: the whole screen, with sound** — the video's title, *Close* (which takes focus), the browser's own
 * controls, which Tab reaches as the browser offers them. Escape and the backdrop close it, focus wraps at the edges and
 * returns to the card on close, and the page behind holds still. Closing
 * stops the download.
 */
function VideoPlayer({ video, title, onClose }: { video: LoginVideo; title: string; onClose: () => void }) {
  const t = useMessages(authMessages).videos;
  const titleId = useId();
  const close = useRef<HTMLButtonElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  useScrollLock(true);

  useEffect(() => {
    const returnTo = document.activeElement as HTMLElement | null;
    close.current?.focus();
    void player.current?.play()?.catch(() => undefined);
    const el = player.current;
    return () => {
      if (el) {
        el.pause();
        // Only once the player has really gone: React's development double run keeps the same element on screen.
        if (!el.isConnected) {
          el.removeAttribute('src');
          el.load?.();
        }
      }
      returnTo?.focus?.();
    };
  }, []);

  return createPortal(
    <div
      data-modal-root=""
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col gap-3 bg-navy/95 px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-[calc(env(safe-area-inset-top)+0.75rem)] text-white"
    >
      {/*
       * Focus stays inside without stealing Tab: it moves through Close and every control the browser draws on the video,
       * and these two edges send it round to the other end.
       */}
      <span tabIndex={0} className="sr-only" data-focus-edge="start" onFocus={() => player.current?.focus()} />
      <div className="flex items-center justify-between gap-3" onClick={(e) => e.stopPropagation()}>
        <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
        <button ref={close} type="button" onClick={onClose} className="h-10 rounded-pill bg-white/15 px-4 text-md font-semibold text-white">
          {t.close}
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <video
          ref={player}
          src={video.src}
          poster={video.poster}
          controls
          playsInline
          tabIndex={0}
          preload="auto"
          aria-label={title}
          data-login-player={video.name}
          onClick={(e) => e.stopPropagation()}
          className="aspect-[9/16] max-h-full max-w-full rounded-row bg-ink"
        />
      </div>
      <span tabIndex={0} className="sr-only" data-focus-edge="end" onFocus={() => close.current?.focus()} />
    </div>,
    document.body,
  );
}
