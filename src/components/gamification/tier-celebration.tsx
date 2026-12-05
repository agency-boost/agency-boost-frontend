'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Boost } from '@/components/boost';
import { Avatar } from '@/components/ui/avatar';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { gamificationMessages } from '@/i18n/messages/gamification';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import { isStaffAdmin } from '@/lib/landing';
import { acknowledgeTier, readMyPoints, type Celebration } from '@/lib/gamification';
import { useSession } from '@/lib/session';
import { ACHIEVEMENTS_HREF } from './poin-card';
import { TierMedal } from './tier-medal';
import { TIER_GROUND } from './tier-style';

/** The confetti's pieces: where, how turned, and which token fills each (the stop motion's `.conf`). */
const CONFETTI = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 53) % 96,
  top: (i * 19) % 43,
  turn: (i * 47) % 180,
  fill: ['bg-primary', 'bg-card', 'bg-podium-1', 'bg-secondary'][i % 4],
}));

/**
 * **The full-screen tier celebration** (P19.35-T3 AC-3; R6; Case 10; stop motion P, `pTierUp`): **shown once per tier
 * reached** — the tier-coloured ground with light rays and confetti, the person's photo with the big medal pinned on it,
 * the mascot *Boost* celebrating on the right, *TIER BARU*, *Selamat! Anda naik ke {tier}*, *{points} poin tahun ini ·
 * {n} lagi ke {next}*, and **Lihat Pencapaian** (navy) and **Lanjut**. Either button records it seen
 * (`POST /gamification/me/celebration`), so it never shows again for that tier.
 */
export function TierCelebration({ celebration, onDone }: { celebration: Celebration; onDone: (to?: string) => void }) {
  const t = useMessages(gamificationMessages);
  const figures = useFigureLanguage();
  const { me } = useSession();
  const first = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const tier = celebration.tier.code;
  const n = (v: number) => formatNumber(v, {}, figures);
  const name = me?.user?.fullName ?? '';

  useEffect(() => { first.current?.focus(); }, []);

  const finish = (to?: string) => {
    if (busy) return;
    setBusy(true);
    // Seen, whatever the answer: a failure shows it once more on the next open, never blocks the reader now.
    acknowledgeTier(tier).catch(() => undefined).finally(() => onDone(to));
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tier-celebration-title"
      data-tier-celebration={tier}
      onKeyDown={(e) => { if (e.key === 'Escape') finish(); }}
      className={cn('fixed inset-0 z-[70] flex flex-col items-center overflow-hidden text-center', TIER_GROUND[tier])}
    >
      {/* The light rays and the confetti: drawn, never read. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[38%] h-[900px] w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-60 motion-safe:animate-[spin_40s_linear_infinite]"
        style={{
          background: 'repeating-conic-gradient(color-mix(in srgb, var(--color-card) 22%, transparent) 0 8deg, transparent 8deg 22deg)',
          maskImage: 'radial-gradient(circle, black 0, transparent 60%)',
          WebkitMaskImage: 'radial-gradient(circle, black 0, transparent 60%)',
        }}
      />
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[60%]">
        {CONFETTI.map((c, i) => (
          <span
            key={i}
            className={cn('absolute h-3.5 w-2 rounded-sm opacity-90', c.fill)}
            style={{ left: `${c.left}%`, top: `${c.top}%`, transform: `rotate(${c.turn}deg)` }}
          />
        ))}
      </span>

      <div className="relative z-[1] flex w-full max-w-[420px] flex-1 flex-col items-center justify-center px-6 pb-10">
        <span className="rounded-xl bg-card/50 px-3 py-1 text-sm font-extrabold tracking-[2px]">{t.newTier}</span>
        <span className="relative mt-6">
          <Avatar
            name={name}
            photoUrl={me?.user?.avatarUrl ?? null}
            seed={me?.membership?.membershipId ?? name}
            size={112}
            className="bg-card text-secondary-ink shadow-lg ring-[6px] ring-card/60"
          />
          <span className="absolute -bottom-5 -left-7"><TierMedal tier={tier} size={72} label={celebration.tier.name} /></span>
          <Boost pose="celebrating" size={100} alt={t.mascot} className="absolute -bottom-4 -right-[108px]" />
        </span>
        <h2 id="tier-celebration-title" className="mt-8 text-[1.625rem] font-extrabold leading-tight">
          {t.congrats({ tier: celebration.tier.name })}
        </h2>
        <p className="mt-2 text-md opacity-90">
          {celebration.next && celebration.toNext !== null
            ? t.celebrationLine({ points: n(celebration.points), n: n(celebration.toNext), next: celebration.next.name })
            : t.celebrationTop({ points: n(celebration.points) })}
        </p>
        <button
          ref={first}
          type="button"
          onClick={() => finish(ACHIEVEMENTS_HREF)}
          className="mt-7 flex min-h-12 w-[86%] items-center justify-center rounded-pill bg-secondary text-md font-bold text-secondary-contrast"
        >
          {t.seeAchievements}
        </button>
        <button
          type="button"
          onClick={() => finish()}
          className="mt-2 flex min-h-12 w-[86%] items-center justify-center rounded-pill bg-card/40 text-md font-bold"
        >
          {t.continue}
        </button>
      </div>
    </div>,
    document.body,
  );
}

/**
 * **The celebration on the next app open** (R6, Case 10: *"Agent passes 500 points → next app open → full-screen once"*):
 * the field shell reads the reader's points once per page load and draws `TierCelebration` when the server says one is
 * owed. Nothing for somebody without a membership, nor while somebody else is being viewed — nor for a KPM's staff admin,
 * who earns no points (OD-600; ADR-0291 §4), so their points are never read.
 */
export function TierCelebrationGate() {
  const { me } = useSession();
  const router = useRouter();
  const [owed, setOwed] = useState<Celebration | null>(null);
  const member = me?.membership?.status === 'active' && !me.isImpersonating && !isStaffAdmin(me);

  useEffect(() => {
    if (!member) return undefined;
    let live = true;
    readMyPoints()
      .then((view) => { if (live) setOwed(view.celebration); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [member]);

  if (!owed) return null;
  return (
    <TierCelebration
      celebration={owed}
      onDone={(to) => {
        setOwed(null);
        if (to) router.push(to);
      }}
    />
  );
}
