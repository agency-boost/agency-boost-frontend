'use client';

import { useId, type ReactNode } from 'react';
import { DateField } from '@/components/ui/date-field';
import { LineIcon } from '@/components/ui/line-icon';
import { useMessages } from '@/i18n/language-provider';
import { flowMessages } from '@/i18n/messages/flow';
import { cn } from '@/lib/cn';
import { LEAD_AGE_MAX, LEAD_AGE_MIN, type LeadGender } from '@/lib/leads';

/**
 * **The client rows both flows share** (P19.42-T4 AC-1, AC-2; ADR-0302 §6; §2.3 and §3 (2 Dec); P0-1 (2 Dec); input D3):
 * ***Umur*** (with *Ulang tahun berikutnya* under it), ***Kelamin*** and ***Merokok***, **one component each** for
 * Proposal ② and the Financial Needs Analysis' *Tentang klien* sheet — the owner's *"The same Umur / Kelamin / Merokok
 * controls"*. Label left, control right, the rows of the analysis' *Tentang klien*; small segmented controls.
 *
 * **Answering in one fills in the other** (OD-618): the answers are kept on the lead (`setLeadClientAnswers`; Proposal ②
 * writes them itself) — these rows only draw and edit them.
 */

/** **One row**: the label (and its small grey line) on the left, the control on the right; a hairline above but the first. */
export function ClientRow({ label, sub, labelId, first = false, children }: {
  label: ReactNode; sub?: ReactNode; labelId: string; first?: boolean; children: ReactNode;
}) {
  return (
    <div className={cn('flex min-h-[60px] items-center gap-2.5 py-2', !first && 'border-t border-divider')} data-client-row="">
      <span className="min-w-0 flex-1">
        <span id={labelId} className="block text-row font-bold text-ink">{label}</span>
        {sub ? <span className="block text-sm text-muted">{sub}</span> : null}
      </span>
      {children}
    </div>
  );
}

/**
 * **The age at the next birthday on `today`** for a date of birth — what the row shows at once; the server works it out
 * again on the office's day (Asia/Jakarta) and keeps its own. Born 14 May 1991, on 26 November 2026: 36.
 */
export function ageNextBirthday(birthDate: string, today: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || birthDate > today) return null;
  return Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4)) - (today.slice(5) < birthDate.slice(5) ? 1 : 0) + 1;
}

/**
 * ***Umur*** (P19.42-T4 AC-1; §2.3 (2 Dec): *"one row: [calendar button] [−] 36 [+] … Remove the separate 'Isi tanggal
 * lahir' row"*): *Umur* with ***Ulang tahun berikutnya*** under it, then **the calendar button** — the app's own outline
 * calendar, an orange line on the orange tint, today's *Isi tanggal lahir* — which opens the date-of-birth picker and
 * fills in the age at the next birthday on the office's day; then **− n +**. **Never a typed box.**
 *
 * - `onChange({ age, birthDate })`: − and + give an age and clear the date (`birthDate: null`); the calendar gives both.
 * - The bounds are the caller's (`min`, `max`; the lead's 1–100 by default, the analysis' 17–80); − and + stop at them.
 *   From no age, either gives `start`.
 * - The calendar is the app's date field (`DateField`), `max` today, its device picker opened by a tap, named *Isi
 *   tanggal lahir*; the age it gives fills the row, the date kept with it.
 */
export function UmurRow({
  age, onChange, today, min = LEAD_AGE_MIN, max = LEAD_AGE_MAX, start = 30, readOnly = false, first = false,
}: {
  age: number | null;
  onChange: (next: { age: number; birthDate: string | null }) => void;
  /** The office's day (`YYYY-MM-DD`). */
  today: string;
  min?: number;
  max?: number;
  start?: number;
  readOnly?: boolean;
  first?: boolean;
}) {
  const t = useMessages(flowMessages).umur;
  const id = useId();
  const step = (by: -1 | 1) => {
    const next = age === null ? start : age + by;
    onChange({ age: Math.min(max, Math.max(min, next)), birthDate: null });
  };
  return (
    <ClientRow label={t.label} sub={t.sub} labelId={`${id}-label`} first={first}>
      <span role="group" aria-labelledby={`${id}-label`} className="relative flex shrink-0 items-center gap-1.5" data-umur="">
        {/*
          * The calendar is the date field itself (`DateField`: the app's one date control — a native picker under a face),
          * drawn as the orange calendar: tapped, the device's picker opens (`showPicker`); named *Isi tanggal lahir*.
          */}
        <span data-umur-calendar="" className={cn('relative mr-1 flex h-11 w-9 items-center justify-center rounded-row bg-primary-50 text-primary-ink', readOnly && 'opacity-40')}>
          <LineIcon name="calendar" className="h-5 w-5" />
          <DateField
            value=""
            max={today}
            aria-label={t.pickBirthDate}
            title={t.pickBirthDate}
            disabled={readOnly}
            density="text"
            glyph="none"
            emptyText=""
            className="absolute inset-0"
            faceClassName="h-full rounded-row"
            onChange={(birthDate) => {
              const next = ageNextBirthday(birthDate, today);
              if (next !== null && next >= min && next <= max) onChange({ age: next, birthDate });
            }}
          />
        </span>
        <button type="button" aria-label={t.less} disabled={readOnly || (age !== null && age <= min)} onClick={() => step(-1)}
          className="flex h-11 w-9 items-center justify-center rounded-row bg-hover-row text-navy disabled:opacity-40">
          <LineIcon name="minus" className="h-5 w-5" />
        </button>
        <output aria-live="polite" data-umur-value="" className="min-w-[2rem] text-center text-lg font-extrabold text-navy">{age ?? '–'}</output>
        <button type="button" aria-label={t.more} disabled={readOnly || (age !== null && age >= max)} onClick={() => step(1)}
          className="flex h-11 w-9 items-center justify-center rounded-row bg-hover-row text-navy disabled:opacity-40">
          <LineIcon name="plus" className="h-5 w-5" />
        </button>
      </span>
    </ClientRow>
  );
}

/**
 * **A small segmented control of two** (P0-1: *"2-segment"*): a radio group, the chosen one navy. *Since P19.44:* shared
 * with the analysis' *Status*, *Ada tanggungan?* and *KPR sudah dilindungi asuransi jiwa kredit?* (three, wider by `className`).
 */
export function Segmented<T extends string | boolean>({ labelledBy, value, options, onChange, readOnly, className }: {
  labelledBy: string; value: T | null; options: [T, string][]; onChange: (v: T) => void; readOnly: boolean; className?: string;
}) {
  return (
    <span role="radiogroup" aria-labelledby={labelledBy} className={cn('flex w-[11.5rem] shrink-0 rounded-row bg-hover-row p-0.5', className)} data-segmented="">
      {options.map(([v, words]) => {
        const chosen = value === v;
        return (
          <button key={String(v)} type="button" role="radio" aria-checked={chosen} disabled={readOnly}
            onClick={() => { if (!chosen) onChange(v); }}
            className={cn('min-h-11 flex-1 rounded-md px-1 text-base font-semibold disabled:cursor-not-allowed',
              chosen ? 'bg-secondary text-secondary-contrast' : 'text-navy', readOnly && !chosen && 'opacity-40')}>
            {words}
          </button>
        );
      })}
    </span>
  );
}

/** ***Kelamin*** — ***Laki-laki · Perempuan*** (P19.42-T4 AC-2; as on staging, never *Pria · Wanita*). */
export function KelaminRow({ value, onChange, readOnly = false, first = false }: {
  value: LeadGender | null; onChange: (gender: LeadGender) => void; readOnly?: boolean; first?: boolean;
}) {
  const t = useMessages(flowMessages).kelamin;
  const id = useId();
  return (
    <ClientRow label={t.label} labelId={`${id}-label`} first={first}>
      <Segmented<LeadGender> labelledBy={`${id}-label`} value={value} readOnly={readOnly} onChange={onChange}
        options={[['male', t.male], ['female', t.female]]} />
    </ClientRow>
  );
}

/** ***Merokok*** — ***Tidak · Ya*** (P19.42-T4 AC-2). */
export function MerokokRow({ value, onChange, readOnly = false, first = false }: {
  value: boolean; onChange: (smoker: boolean) => void; readOnly?: boolean; first?: boolean;
}) {
  const t = useMessages(flowMessages).merokok;
  const id = useId();
  return (
    <ClientRow label={t.label} labelId={`${id}-label`} first={first}>
      <Segmented<boolean> labelledBy={`${id}-label`} value={value} readOnly={readOnly} onChange={onChange}
        options={[[false, t.no], [true, t.yes]]} />
    </ClientRow>
  );
}
