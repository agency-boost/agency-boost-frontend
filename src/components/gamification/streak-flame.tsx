import { cn } from '@/lib/cn';
import type { FlameBand } from '@/lib/gamification';

/** The flame's body and core by band (R4). Whole class names, for the compiler. */
const FILL: Record<FlameBand, { body: string; core: string }> = {
  grey: { body: 'fill-flame-grey', core: 'fill-flame-grey-core' },
  yellow: { body: 'fill-flame-yellow', core: 'fill-flame-yellow-core' },
  orange: { body: 'fill-flame-orange', core: 'fill-flame-orange-core' },
  red: { body: 'fill-flame-red', core: 'fill-flame-red-core' },
  purple: { body: 'fill-flame-purple', core: 'fill-flame-purple-core' },
  blue: { body: 'fill-flame-blue', core: 'fill-flame-blue-core' },
};

/**
 * **The streak's flame** (P19.35; R4): grey < 7 · yellow 7+ · orange 14+ · red 30+ · purple 60+ — **a broken streak's a dim
 * blue flame with a sad face**. The band is the server's (`flame`), never worked out here (invariant §7). Line art, no
 * emoji. Decorative unless given a `label`; colour is never the only cue — the strip and the rows write the days.
 */
export function StreakFlame({
  band, size = 34, label, className,
}: { band: FlameBand; size?: number; label?: string; className?: string }) {
  const { body, core } = FILL[band];
  const broken = band === 'blue';
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-flame={band}
      className={cn('shrink-0', className)}
    >
      <path d="M12 2c1.2 3.6 5.5 5.6 5.5 11a5.5 5.5 0 01-11 0c0-2.6 1.2-4 2.5-5.2 0 2.4 1.1 3.6 2.4 3.6C11.4 8 10.8 5 12 2z" className={body} />
      {broken ? (
        <g className="stroke-flame-face" strokeWidth="1.1" strokeLinecap="round" fill="none">
          <path d="M9.6 13.2l1.6.9M14.4 13.2l-1.6.9" />
          <circle cx="10.4" cy="14.6" r=".8" className="fill-flame-face" stroke="none" />
          <circle cx="13.6" cy="14.6" r=".8" className="fill-flame-face" stroke="none" />
          <path d="M10.3 18.2c.9-.9 2.5-.9 3.4 0" />
        </g>
      ) : (
        <path d="M12 12.5c.7 1.6 2.6 2.4 2.6 4.6a2.6 2.6 0 01-5.2 0c0-1.2.6-2 1.3-2.6.1 1 .6 1.5 1.2 1.5-.3-1.2-.3-2.3.1-3.5z" className={core} />
      )}
    </svg>
  );
}
