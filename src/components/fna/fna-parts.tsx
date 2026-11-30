'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { LineIcon, type LineIconName } from '@/components/ui/line-icon';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { cn } from '@/lib/cn';
import { jtNumber, jtOrM, readJt, TANGGA, type Tone } from '@/lib/fna';

/**
 * **The Financial Needs Analysis' shared parts** (P19.39; ADR-0298; R8 *Update 27 Nov (4)*: *"every question card uses
 * one pattern"*): the card, its row, the jt box, *Belum / Sudah*, the age stepper, a finding's badge, the staircase and
 * the figure writers. Readable for 50+: every control 44px, main buttons 52px, one type scale (12 labels · 14 body · 15
 * titles · 16 fields · 18–24 numbers), Tabler line icons, no emoji, tokens only.
 */

/** **The figures, in the reader's figure language** — every amount a message carries is written here. */
export function useFnaFigures() {
  const language = useFigureLanguage();
  const jt = (x: number) => `${jtNumber(x, language)} jt`;
  const rp = (x: number) => `Rp ${jt(x)}`;
  const rpM = (x: number) => { const v = jtOrM(x, language); return `Rp ${v.value} ${v.unit}`; };
  const num = (x: number) => jtNumber(x, language);
  return { language, jt, rp, rpM, num };
}

/** A card of ② (R8 *Update 27 Nov (4)*): the badge (0, 1, 2, 3a, 3b, 4, 5), the title, one grey line, an optional +. */
export function QuestionCard({
  badge, title, sub, onAdd, addLabel, children, id,
}: { badge: string; title: string; sub: string; onAdd?: () => void; addLabel?: string; children: ReactNode; id?: string }) {
  const heading = useId();
  return (
    <section id={id} aria-labelledby={heading} data-fna-card={badge} className="rounded-lg bg-card px-3.5 py-3">
      <div className="mb-1.5 flex items-center gap-2.5">
        <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-secondary text-base font-extrabold text-secondary-contrast">{badge}</span>
        <div className="min-w-0 flex-1">
          <h2 id={heading} className="truncate text-row font-extrabold text-navy">
            <span className="sr-only">{badge} </span>{title}
          </h2>
          <p className="truncate text-sm text-muted">{sub}</p>
        </div>
        {onAdd && (
          <button
            type="button"
            onClick={onAdd}
            aria-label={addLabel}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-contrast shadow-modal"
          >
            <LineIcon name="plus" className="h-5 w-5" />
          </button>
        )}
      </div>
      <div className="flex flex-col">{children}</div>
    </section>
  );
}

/** A row: the 36px icon, the label with its grey line, the control on the right. */
export function QuestionRow({
  icon, label, sub, control, first = false, labelFor,
}: { icon?: LineIconName; label: ReactNode; sub?: ReactNode; control: ReactNode; first?: boolean; labelFor?: string }) {
  const Label = labelFor ? 'label' : 'span';
  return (
    <div className={cn('flex min-h-[60px] items-center gap-2.5 py-2', !first && 'border-t border-divider')}>
      {icon && (
        <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-row bg-primary-50 text-primary-ink">
          <LineIcon name={icon} className="h-[18px] w-[18px]" />
        </span>
      )}
      <Label {...(labelFor ? { htmlFor: labelFor } : {})} className="min-w-0 flex-1">
        <span className="block text-row font-bold text-ink">{label}</span>
        {sub ? <span className="block text-sm text-muted">{sub}</span> : null}
      </Label>
      {control}
    </div>
  );
}

/**
 * **A jt box** (R8 *Update 27 Nov (inputs)*, *(fields + entry)*): typed, the decimal keypad, the number centred and its
 * unit at the right end; the thousands dot ignored when reading; **the cursor at the end** when tapped; the whole number
 * can be deleted — an empty amount reads 0, or `null` where it is *opsional*.
 */
export function JtBox({
  value, onChange, label, unit = 'jt', optional = false, size = 'question', id, readOnly = false, decimals = true,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  label: string;
  unit?: 'jt' | 'th' | '%';
  optional?: boolean;
  size?: 'question' | 'compact';
  id?: string;
  readOnly?: boolean;
  decimals?: boolean;
}) {
  const t = useMessages(fnaMessages);
  const { language } = useFnaFigures();
  const shown = (v: number | null) => (v === null ? '' : jtNumber(v, language));
  const [typed, setTyped] = useState(() => shown(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setTyped(shown(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, language]);
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-end gap-1 rounded-row border border-hairline bg-card px-2.5 focus-within:border-input-focus',
        size === 'question' ? 'h-11 w-24' : 'h-11 w-[88px]',
        readOnly && 'bg-hover-row',
      )}
    >
      <input
        id={id}
        aria-label={label}
        type="text"
        inputMode={decimals ? 'decimal' : 'numeric'}
        autoComplete="off"
        readOnly={readOnly}
        value={typed}
        placeholder={optional ? t.q3b.optional : undefined}
        onFocus={(e) => {
          focused.current = true;
          const el = e.currentTarget;
          // The cursor at the end of the number, never the start (R8 *(fields + entry)*).
          requestAnimationFrame(() => { try { el.setSelectionRange(el.value.length, el.value.length); } catch { /* not a text field */ } });
        }}
        onBlur={() => { focused.current = false; setTyped(shown(value)); }}
        onChange={(e) => {
          const next = e.target.value.replace(/[^\d.,]/g, '');
          setTyped(next);
          const read = readJt(next, language);
          if (next.trim() === '') onChange(optional ? null : 0);
          else if (read !== null) onChange(decimals ? read : Math.round(read));
        }}
        className={cn(
          'w-0 min-w-0 flex-1 bg-transparent text-center font-extrabold text-navy outline-none placeholder:text-sm placeholder:font-normal placeholder:text-muted',
          size === 'question' ? 'text-lg' : 'text-md',
        )}
      />
      {(!optional || typed !== '') && <span aria-hidden="true" className="text-sm font-semibold text-muted">{unit}</span>}
    </span>
  );
}

/** ***Belum / Sudah*** (128 × 44): a choice of two, the chosen navy. */
export function YesNo({ value, onChange, label, readOnly = false }: { value: boolean; onChange: (v: boolean) => void; label: string; readOnly?: boolean }) {
  const t = useMessages(fnaMessages).q2;
  return (
    <span role="group" aria-label={label} className="flex w-32 shrink-0 rounded-row bg-hover-row p-0.5">
      {[false, true].map((v) => (
        <button
          key={String(v)}
          type="button"
          aria-pressed={value === v}
          disabled={readOnly}
          onClick={() => onChange(v)}
          className={cn('min-h-11 flex-1 rounded-md text-base font-semibold', value === v ? 'bg-secondary text-secondary-contrast' : 'text-navy')}
        >
          {v ? t.yes : t.no}
        </button>
      ))}
    </span>
  );
}

/** **− n +** (44px each): *Pensiun di usia*, *Kapan*, the client's age. */
export function NumberStepper({
  value, onChange, min, max, label, fewer, more, unit, readOnly = false,
}: { value: number; onChange: (v: number) => void; min: number; max: number; label: string; fewer: string; more: string; unit?: string; readOnly?: boolean }) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, v)));
  return (
    <span role="group" aria-label={label} className="flex shrink-0 items-center gap-1.5">
      <button type="button" aria-label={fewer} disabled={readOnly || value <= min} onClick={() => set(value - 1)}
        className="flex h-11 w-10 items-center justify-center rounded-row bg-hover-row text-navy disabled:opacity-40">
        <LineIcon name="minus" className="h-5 w-5" />
      </button>
      <output aria-live="polite" className="min-w-[2.5rem] text-center text-lg font-extrabold text-navy">
        {value}{unit ? <span className="sr-only"> {unit}</span> : null}
      </output>
      <button type="button" aria-label={more} disabled={readOnly || value >= max} onClick={() => set(value + 1)}
        className="flex h-11 w-10 items-center justify-center rounded-row bg-hover-row text-navy disabled:opacity-40">
        <LineIcon name="plus" className="h-5 w-5" />
      </button>
    </span>
  );
}

const TONE_BADGE: Record<Tone | 'info', string> = {
  ok: 'bg-success text-card',
  warn: 'bg-pill-amber text-pill-amber-ink',
  bad: 'bg-pill-red text-pill-red-ink',
  none: 'bg-pill-grey text-muted',
  info: 'bg-pill-grey text-navy',
};

/** A finding's badge (R8 *(5)* item 3): ✓ green when ok — no number; the number tinted amber or red; grey not started. */
export function ToneBadge({ n, tone }: { n: string; tone: Tone }) {
  return (
    <span aria-hidden="true" className={cn('flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-md text-sm font-extrabold', TONE_BADGE[tone])}>
      {tone === 'ok' ? <LineIcon name="check" className="h-4 w-4" /> : n}
    </span>
  );
}

/**
 * **The staircase** (R8 *Staircase*, UI-263, UI-268): the three layers as soft caps above — Foundation (navy tint) ·
 * Growth (orange tint) · Freedom (green tint) — five steps rising, done navy with ✓, the focus orange with *di sini*,
 * the rest dashed; under them the base strip *0 · Alur uang* with only its status.
 */
export function Staircase({ done, focus, safe }: { done: boolean[]; focus: number | null; safe: boolean }) {
  const t = useMessages(fnaMessages);
  const heights = ['h-[54px]', 'h-[74px]', 'h-[94px]', 'h-[114px]', 'h-[134px]'];
  return (
    <figure aria-label={t.result.ladderLabel} className="m-0">
      <div aria-hidden="true" className="flex gap-1.5">
        <span className="flex-[2] rounded-pill bg-secondary-50 py-1 text-center text-sm font-extrabold uppercase tracking-wide text-navy">{t.result.layers.foundation}</span>
        <span className="flex-1 rounded-pill bg-primary-100 py-1 text-center text-sm font-extrabold uppercase tracking-wide text-primary-ink">{t.result.layers.growth}</span>
        <span className="flex-[2] rounded-pill bg-pill-green py-1 text-center text-sm font-extrabold uppercase tracking-wide text-pill-green-ink">{t.result.layers.freedom}</span>
      </div>
      <ol className="mt-2 flex h-[150px] items-end gap-1.5">
        {TANGGA.map((key, k) => {
          const isDone = done[k];
          const here = focus === k + 1;
          return (
            <li key={key} className="flex h-full flex-1 flex-col items-center justify-end">
              {here && <span className="mb-1 whitespace-nowrap text-sm font-extrabold text-primary-ink">{t.result.here}</span>}
              <span
                className={cn(
                  'flex w-full flex-col items-center justify-between rounded-t-row rounded-b-sm px-0.5 pb-1.5 pt-2 text-md font-extrabold',
                  heights[k],
                  isDone ? 'bg-secondary text-secondary-contrast' : here ? 'border-2 border-primary bg-primary-50 text-primary-ink' : 'border-2 border-dashed border-line text-muted',
                )}
              >
                {isDone ? <LineIcon name="check" className="h-4 w-4" /> : <span>{k + 1}</span>}
                <span className="max-w-full truncate text-sm font-bold">{t.tangga[key]}</span>
                <span className="sr-only">{isDone ? `, ${t.findings.gap.complete}` : here ? `, ${t.result.here}` : ''}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <div className={cn('mt-2 flex items-center gap-2 rounded-row px-2.5 py-1.5 text-base font-extrabold', safe ? 'bg-pill-green text-pill-green-ink' : 'bg-pill-amber text-pill-amber-ink')}>
        <span aria-hidden="true" className={cn('flex h-[22px] w-[22px] items-center justify-center rounded-md text-sm text-card', safe ? 'bg-success' : 'bg-signal-amber')}>0</span>
        <span className="flex-1">{t.result.base}</span>
        {safe && <LineIcon name="check" className="h-4 w-4" />}
        <span>{safe ? t.result.safe : t.result.check}</span>
      </div>
    </figure>
  );
}

/** A section label on ③ (R8: *"labels 12/800 caps grey"*). */
export function SectionLabel({ id, children }: { id?: string; children: ReactNode }) {
  return <h2 id={id} className="mb-2 mt-5 text-sm font-extrabold uppercase tracking-wide text-muted">{children}</h2>;
}

/** A thin bar with its fill: the emergency fund in ②, a goal's saved share, a finding's progress. */
export function Bar({ pct, tone = 'navy', className }: { pct: number; tone?: 'navy' | 'ok' | 'warn' | 'bad' | 'none'; className?: string }) {
  const fill = { navy: 'bg-secondary', ok: 'bg-success', warn: 'bg-signal-amber', bad: 'bg-alert', none: 'bg-signal-grey' }[tone];
  return (
    <span aria-hidden="true" className={cn('block h-2 flex-1 overflow-hidden rounded-pill bg-hover-row', className)}>
      <span className={cn('block h-full', fill)} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </span>
  );
}

/** Each row's colour in the bars and the Kalkulator (R8: *"The small square before each row = its colour in the bars"*). */
export const ROW_COLOUR: Record<'living' | 'installment' | 'emergency' | 'protection' | 'goals' | 'pension' | 'legacy' | 'rest', string> = {
  living: 'bg-secondary', installment: 'bg-signal-grey', emergency: 'bg-signal-amber', protection: 'bg-primary', goals: 'bg-success',
  pension: 'bg-teal', legacy: 'bg-lavender', rest: 'bg-hover-row',
};
