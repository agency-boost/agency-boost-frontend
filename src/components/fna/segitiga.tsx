import { cn } from '@/lib/cn';
import type { FnaLayer, LayerKey } from '@/lib/fna';

/**
 * **The segitiga asuransi: one triangle** (P19.44-T5 AC-4; P0-9 (2 Dec), owner; `mockups/img/segitiga-asuransi.svg`):
 * viewBox 0 0 320 120, apex (160,4), base y 116, half-width 140 — every edge on half-width = (y − 4) × 1,25 — so the three
 * layers, 36 / 34 / 34px high with 4px gaps, line up as one pyramid. Labels centred at x 160, y 33 / 66 / 104, 11–12px,
 * weight 800. Scaled whole at width 100%, never stretched on one axis; `stroke-linejoin: round`.
 *
 * **Colours by the layer's state, as tokens** (`segitiga-*`): covered (the label ends ✓), missing, not needed (*· belum
 * perlu*, P0-2 — and a retiree's b *· tidak perlu*, c *· opsional*). *Partial* (L8) is P1: no layer has it yet.
 */
const SHAPE: Record<LayerKey, { points: string; y: number; size: number }> = {
  life: { points: '160,4 205,40 115,40', y: 33, size: 11 },
  income: { points: '110,44 210,44 252.5,78 67.5,78', y: 66, size: 12 },
  health: { points: '62.5,82 257.5,82 300,116 20,116', y: 104, size: 12 },
};

const TONE = {
  covered: { fill: 'fill-segitiga-covered', stroke: 'stroke-segitiga-covered-ink', text: 'fill-segitiga-covered-ink' },
  missing: { fill: 'fill-segitiga-missing', stroke: 'stroke-segitiga-missing-ink', text: 'fill-segitiga-missing-ink' },
  none: { fill: 'fill-segitiga-none', stroke: 'stroke-segitiga-none-line', text: 'fill-segitiga-none-ink' },
} as const;

export function Segitiga({ layers, names, suffix, label }: {
  layers: Pick<FnaLayer, 'key' | 'state' | 'reason'>[];
  /** *a Kesehatan* · *b Penghasilan* · *c Jiwa*. */
  names: Record<LayerKey, string>;
  /** *· belum perlu* · *· tidak perlu* · *· opsional*. */
  suffix: { notNeeded: string; noWork: string; optional: string };
  /** What the figure says, for a screen reader: each layer and its state. */
  label: string;
}) {
  const ordered = (['life', 'income', 'health'] as const).map((key) => layers.find((l) => l.key === key)!).filter(Boolean);
  return (
    <svg viewBox="0 0 320 120" role="img" aria-label={label} data-segitiga="" className="block h-auto w-full" strokeLinejoin="round">
      {ordered.map((l) => {
        const tone = l.state === 'covered' ? TONE.covered : l.state === 'missing' ? TONE.missing : TONE.none;
        const shape = SHAPE[l.key];
        const words = l.state === 'covered' ? `${names[l.key]} ✓`
          : l.state === 'missing' ? names[l.key]
            : `${names[l.key]} ${l.state === 'optional' ? suffix.optional : l.reason === 'retired' ? suffix.noWork : suffix.notNeeded}`;
        return (
          <g key={l.key} data-segitiga-layer={l.key} data-state={l.state}>
            <polygon points={shape.points} strokeWidth={2} className={cn(tone.fill, tone.stroke)} />
            <text x={160} y={shape.y} textAnchor="middle" fontSize={shape.size} fontWeight={800} className={tone.text}>{words}</text>
          </g>
        );
      })}
    </svg>
  );
}
