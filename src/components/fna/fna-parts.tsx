'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SectionCard } from '@/components/flow/section-card';
import { LineIcon, type LineIconName } from '@/components/ui/line-icon';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { cn } from '@/lib/cn';
import { jtNumber, jtOrM, readJt, TANGGA, type Tangga, type Tone } from '@/lib/fna';

/**
 * **The Financial Needs Analysis' shared parts** (P19.39; ADR-0298; R8 *Update 27 Nov (4)*: *"every question card uses
 * one pattern"*): the card, its row, the jt box, *Belum / Sudah*, the age stepper, a finding's badge, the staircase and
 * the figure writers. Readable for 50+: every control 44px, main buttons 52px, one type scale (12 labels · 14 body · 15
 * titles · 16 fields · 18–24 numbers), Tabler line icons, no emoji, tokens only.
 */

/** **The figures, in the reader's figure language** — every amount a message carries is written here. */
export function useFnaFigures() {
  const language = useFigureLanguage();
  // A true minus (U+2212) before a negative figure, as the server's words write it: *−1 jt*, *−Rp 1 jt*.
  // R7 (14 Dec): from 1.000 jt an amount is written in M with one decimal, on every screen as in the PDF.
  const plain = (x: number) => { const v = jtOrM(x, language); return `${v.value} ${v.unit}`; };
  const minus = (x: number) => Math.round(x * 10) < 0;
  const jt = (x: number) => (minus(x) ? `−${plain(-x)}` : plain(x));
  const rp = (x: number) => (minus(x) ? `−Rp ${plain(-x)}` : `Rp ${plain(x)}`);
  const num = (x: number) => jtNumber(x, language);
  // A share as *20%*, a negative one with the true minus.
  const pct = (x: number) => (x < 0 ? `−${-x}%` : `${x}%`);
  return { language, jt, rp, num, pct };
}

/**
 * A card of ② (R8 *Update 27 Nov (4)*): the badge (0, 1, 2, 3a, 3b, 4, 5), the title, one grey line, an optional +.
 * Drawn by the flows' shared **`SectionCard`**, so Proposal and the analysis have one card (the look staging had,
 * kept on Ko Stefan's request of 17 Dec: the tinted badge and an icon on every row).
 */
export function QuestionCard({
  badge, title, sub, onAdd, addLabel, children, id,
}: { badge: string; title: string; sub: string; onAdd?: () => void; addLabel?: string; children: ReactNode; id?: string }) {
  return (
    <SectionCard id={id} badge={badge} title={title} sub={sub} data-fna-card={badge}
      actions={onAdd ? (
        <button type="button" onClick={onAdd} aria-label={addLabel}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-contrast shadow-modal">
          <LineIcon name="plus" className="h-5 w-5" />
        </button>
      ) : undefined}>
      {children}
    </SectionCard>
  );
}

/** A row's 36px icon in its tinted square, as the questions draw it. */
export function RowIcon({ name }: { name: LineIconName }) {
  return (
    <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-row bg-primary-50 text-primary-ink">
      <LineIcon name={name} className="h-[18px] w-[18px]" />
    </span>
  );
}

/**
 * **A whole row that opens something, with an ⓘ inside it** (P0-8): the row's words are not inside a button — an ⓘ in a
 * button would be a button in a button — so one transparent button covers the row (its name the row's), and the ⓘ stands
 * above it, right after its number.
 */
export function RowButton({ label, onClick, children, className, data }: {
  label: string; onClick: () => void; children: ReactNode; className?: string; data?: Record<string, string>;
}) {
  return (
    <div className={cn('relative', className)}>
      <button type="button" onClick={onClick} aria-label={label} className="absolute inset-0 z-0 w-full rounded-row" {...data} />
      <div className="pointer-events-none relative flex w-full items-center [&_[data-info-tip]]:pointer-events-auto">{children}</div>
    </div>
  );
}

/** The two row levels staging drew: the label (bold ink) and its grey line under it. */
export const ROW_LABEL = 'block text-row font-bold text-ink';
export const ROW_SUB = 'block text-sm text-muted';
/** A numbered or iconed mark before a row of ③: the questions' badge, so both screens' rows start on the same edge. */
export const ROW_MARK = 'flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-base font-extrabold';

/**
 * A row: the 36px icon, the label with its grey line, the control on the right, and what belongs to the row under them
 * (`children`), starting under the label.
 */
export function QuestionRow({
  icon, label, sub, control, first = false, labelFor, children,
}: { icon?: LineIconName; label: ReactNode; sub?: ReactNode; control?: ReactNode; first?: boolean; labelFor?: string; children?: ReactNode }) {
  const Label = labelFor ? 'label' : 'span';
  return (
    <div className={cn('py-2', !first && 'border-t border-divider')}>
      <div className="flex min-h-11 items-center gap-2.5">
        {icon && <RowIcon name={icon} />}
        <Label {...(labelFor ? { htmlFor: labelFor } : {})} className="min-w-0 flex-1">
          <span className={ROW_LABEL}>{label}</span>
          {sub ? <span className={ROW_SUB}>{sub}</span> : null}
        </Label>
        {control}
      </div>
      {children && <div className={icon ? 'pl-[46px]' : undefined}>{children}</div>}
    </div>
  );
}

/** A share past its limit: *90% dari penghasilan · batas 50%*, in the warning's amber. */
export function Over({ children }: { children: ReactNode }) {
  return <span data-fna-over-limit="" className="font-semibold text-pill-amber-ink">{children}</span>;
}

/** **What a row is made of** — the instalments by type, a property's debt: a grey panel ending on the card's right edge, with the rows' boxes. */
export function Inset({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mt-1 rounded-row bg-hover-row py-1.5 pl-2.5 pr-2', className)}>{children}</div>;
}

/** **How far a saving is** — the emergency fund and every goal alike: one thin bar, *has / target* at its right. */
export function Progress({ pct, done, has, target }: { pct: number; done: boolean; has: string; target: string }) {
  return (
    <div className="flex items-center gap-3 pb-1 pt-1.5" data-fna-progress="">
      <Bar pct={pct} tone={done ? 'ok' : 'navy'} className="h-1.5" />
      <span className="whitespace-nowrap text-sm text-muted"><b className={cn('font-semibold', done ? 'text-success' : 'text-navy')}>{has}</b>{' '}{target}</span>
    </div>
  );
}

/** A worked-out figure in the boxes' column: as wide as a box, its unit ending where theirs does. */
export function RowFigure({ children }: { children: ReactNode }) {
  return <b aria-live="polite" className="min-w-24 shrink-0 whitespace-nowrap pr-2.5 text-right text-lg font-extrabold text-navy">{children}</b>;
}

/**
 * **A jt box** (R8 *Update 27 Nov (inputs)*, *(fields + entry)*): typed, the decimal keypad, the number centred and its
 * unit at the right end; the thousands dot ignored when reading; **the cursor at the end** when tapped; the whole number
 * can be deleted — an empty amount reads 0, or `null` where it is *opsional*.
 */
export function JtBox({
  value, onChange, label, unit = 'jt', optional = false, size = 'question', id, readOnly = false, decimals = true, confirmAbove = null,
  placeholder, unitAlways = false,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  label: string;
  unit?: 'jt' | 'th' | '%';
  optional?: boolean;
  /** *sub*: a sub-row's box — the main box's width, its number smaller. */
  size?: 'question' | 'sub' | 'compact';
  /** *jt* shown in an empty box too (R4: *"every box shows jt"*). */
  unitAlways?: boolean;
  id?: string;
  readOnly?: boolean;
  decimals?: boolean;
  /**
   * ***"Maksud Anda Rp 1,4 M?"*** (P0-10 point 7; E5's threshold): above this many jt the box asks — nothing is refused
   * or capped. The server's `limits.confirmAboveJt`; `null` asks nothing.
   */
  confirmAbove?: number | null;
  /** The grey word in an empty optional box: *opsional* by default. */
  placeholder?: string;
}) {
  const t = useMessages(fnaMessages);
  const { language, rp } = useFnaFigures();
  const shown = (v: number | null) => (v === null ? '' : jtNumber(v, language));
  const [typed, setTyped] = useState(() => shown(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setTyped(shown(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, language]);
  const ask = confirmAbove !== null && value !== null && unit === 'jt' && value > confirmAbove;
  const box = (
    <span
      className={cn(
        'flex shrink-0 items-center justify-end gap-1 rounded-row border border-hairline bg-card px-2.5 focus-within:border-secondary has-[input:focus-visible]:outline has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-1 has-[input:focus-visible]:outline-secondary',
        size === 'compact' ? 'h-11 w-[88px]' : 'h-11 w-24',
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
        placeholder={optional ? placeholder ?? t.q3b.optional : undefined}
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
          'w-0 min-w-0 flex-1 bg-transparent text-center font-extrabold text-navy outline-none focus-visible:outline-none placeholder:text-sm placeholder:font-normal placeholder:text-muted',
          size === 'question' ? 'text-lg' : 'text-md',
        )}
      />
      {(!optional || unitAlways || typed !== '') && <span aria-hidden="true" className="text-sm font-semibold text-muted">{unit}</span>}
    </span>
  );
  // One wrapper whether or not the guard is on, so the input is never remounted when the first answer brings it (a
  // remount would drop the focus, and close the phone's keyboard, mid-number).
  return (
    <span className="flex shrink-0 flex-col items-end">
      {box}
      {ask && <span role="status" data-jt-guard="" className="mt-0.5 whitespace-nowrap text-sm font-semibold text-pill-amber-ink">{t.guard.confirm({ amount: rp(value) })}</span>}
    </span>
  );
}

/** ***Sudah / Belum*** (128 × 44), always in that order — or *Tidak / Ya* by `words`: a choice of two, the chosen navy. */
export function YesNo({ value, onChange, label, words, readOnly = false }: {
  value: boolean; onChange: (v: boolean) => void; label: string; words?: { no: string; yes: string }; readOnly?: boolean;
}) {
  const own = useMessages(fnaMessages).q2;
  const t = words ?? own;
  return (
    <span role="group" aria-label={label} className="flex w-32 shrink-0 rounded-row bg-hover-row p-0.5">
      {(words ? [false, true] : [true, false]).map((v) => (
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
    <span aria-hidden="true" className={cn(ROW_MARK, TONE_BADGE[tone])}>
      {tone === 'ok' ? <LineIcon name="check" className="h-4 w-4" /> : n}
    </span>
  );
}

/**
 * **The staircase** (R8 *Staircase*, UI-263, UI-268): the three layers as soft caps above — Foundation (navy tint) ·
 * Growth (amber tint) · Freedom (green tint) — five steps rising, done navy with ✓, the focus outlined navy with *di sini*,
 * the rest dashed; under them the base strip *0 · Alur uang* with only its status.
 *
 * *Since 14 Dec (R11, UI-289):* the steps stand in the lead's `order`; the caps follow it — the three by default, *Growth &
 * Freedom* as one when only Tujuan and Pensiun changed places, none when Proteksi is not first.
 */
export function Staircase({ done, focus, strip, order = TANGGA }: {
  done: boolean[]; focus: number | null; order?: readonly Tangga[];
  /**
   * **The base strip** (P0-4): green *✓ Aman*; red *Minus Rp x jt / bln* below zero (or *Sisa Rp 0 / bln* at zero); amber
   * *Cicilan x% — maks 30%* when only the cicilan is too high — never *Perlu dicek*.
   */
  strip: { kind: 'safe' } | { kind: 'minus' | 'zero'; words: string } | { kind: 'installment'; words: string };
}) {
  const t = useMessages(fnaMessages);
  const heights = ['h-[62px]', 'h-[80px]', 'h-[98px]', 'h-[116px]', 'h-[134px]'];
  const merged = order[2] !== 'goals';
  const safe = strip.kind === 'safe';
  const red = strip.kind === 'minus' || strip.kind === 'zero';
  return (
    <figure aria-label={t.result.ladderLabel} className="m-0">
      {order[1] === 'protection' && <div aria-hidden="true" data-fna-bands={merged ? '2' : '3'} className="flex gap-1.5">
        <span className="flex-[2] rounded-pill py-1 text-center text-sm font-extrabold uppercase tracking-wide bg-secondary-50 text-navy">{t.result.layers.foundation}</span>
        {merged ? <span className="flex-[3] rounded-pill py-1 text-center text-sm font-extrabold uppercase tracking-wide bg-pill-green text-pill-green-ink">{t.result.layers.both}</span> : <>
        <span className="flex-1 rounded-pill py-1 text-center text-sm font-extrabold uppercase tracking-wide bg-primary-100 text-primary-ink">{t.result.layers.growth}</span>
        <span className="flex-[2] rounded-pill py-1 text-center text-sm font-extrabold uppercase tracking-wide bg-pill-green text-pill-green-ink">{t.result.layers.freedom}</span></>}
      </div>}
      <ol className="mt-2 flex h-[150px] items-end gap-1">
        {order.map((key, k) => {
          const isDone = done[k];
          const here = focus === k + 1;
          return (
            <li key={key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
              {here && <span className="mb-1 whitespace-nowrap text-sm font-extrabold text-primary-ink">{t.result.here}</span>}
              <span
                className={cn(
                  'flex w-full flex-col items-center justify-between rounded-t-row rounded-b-sm px-0.5 pb-1.5 pt-2 text-md font-extrabold',
                  heights[k],
                  isDone ? 'bg-secondary text-secondary-contrast' : here ? 'border-2 border-primary bg-primary-50 text-primary-ink' : 'border-2 border-dashed border-line text-muted',
                )}
              >
                {isDone ? <LineIcon name="check" className="h-4 w-4" /> : <span>{k + 1}</span>}
                <span className="max-w-full text-center text-sm font-semibold leading-tight">{t.tangga[key]}</span>
                <span className="sr-only">{isDone ? `, ${t.findings.gap.complete}` : here ? `, ${t.result.here}` : ''}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <div data-fna-strip={strip.kind}
        className={cn('mt-2 flex items-center gap-2 rounded-row px-2.5 py-1.5 text-base font-extrabold',
          safe ? 'bg-pill-green text-pill-green-ink' : red ? 'bg-pill-red text-pill-red-ink' : 'bg-pill-amber text-pill-amber-ink')}>
        <span aria-hidden="true" className={cn('flex h-[22px] w-[22px] items-center justify-center rounded-md text-sm text-card', safe ? 'bg-success' : red ? 'bg-alert' : 'bg-signal-amber')}>0</span>
        <span className="flex-1">{t.result.base}</span>
        {safe && <LineIcon name="check" className="h-4 w-4" />}
        <span>{safe ? t.result.safe : strip.words}</span>
      </div>
    </figure>
  );
}

/** A section's title on ③ — *TEMUAN*, *LANGKAH BERIKUTNYA*: small, upper case, spaced and muted, as Ko Stefan's prototype (owner, 16 Dec). */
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

/** A kind inside a sentence: lower case, an abbreviation kept (*SBN / obligasi*; UI-283). */
export const inSentence = (name: string): string =>
  name.split(' ').map((w) => (w.length > 1 && w === w.toUpperCase() ? w : w.toLowerCase())).join(' ');
