'use client';

import { useId } from 'react';
import { DateField } from '@/components/ui/date-field';
import { Field } from '@/components/ui/field';
import { useMessages } from '@/i18n/language-provider';
import { codeIssuedMessages } from '@/i18n/messages/code-issued';
import { cn } from '@/lib/cn';
import { codeIssuedLate, daysSinceIssued, joinedAsFor } from '@/lib/joining';

/**
 * **The fields a person's own details are typed in** — *Profil saya*'s (UI V1, UI-111), and since P19.12-T5 the member
 * page's *Lengkapi data* (ADR-0248 §3), so the office fills a blank in the same control the person changes it in.
 * Moved here from `app/profile/page.tsx`, unchanged; `touch` (the member page's sheet) makes each a 44px target below
 * 1024px (UI-142), which the profile does not ask of them.
 */

/** `1995-03-18` as *18 / 03 / 1995*; `2020-09` as *09 / 2020* (UI-111: the dates as sign-up shows them). */
export const dayShape = (day: string) => {
  const [y, m, d] = day.split('-');
  return `${d} / ${m} / ${y}`;
};
/** Two or three choices as one segmented control, a radio group (*Laki-laki | Perempuan*). */
export function ChoiceSegments<T extends string>({
  label, options, value, onChange, disabled = false, error, touch = false,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T | '';
  onChange: (value: T) => void;
  disabled?: boolean;
  error?: string;
  /** Each choice 44px tall below 1024px (UI-142). */
  touch?: boolean;
}) {
  const labelId = useId();
  const move = (from: number, by: number) => onChange(options[(from + by + options.length) % options.length].value);
  return (
    <div>
      <p id={labelId} className="mb-1 text-sm font-semibold text-muted">{label}</p>
      <div role="radiogroup" aria-labelledby={labelId} className="flex min-h-11 rounded-pill bg-hover-row p-[3px]">
        {options.map((option, i) => {
          const on = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={disabled}
              tabIndex={on || (value === '' && i === 0) ? 0 : -1}
              onClick={() => onChange(option.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight' || e.key === 'ArrowDown') move(i, 1);
                else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') move(i, -1);
                else return;
                e.preventDefault();
              }}
              className={cn(
                'flex flex-1 items-center justify-center rounded-pill px-2 text-base font-semibold disabled:cursor-not-allowed',
                touch && 'max-lg:min-h-11',
                on ? 'bg-secondary text-secondary-contrast' : 'text-muted hover:text-navy',
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      {error && <p role="alert" className="mt-1 text-sm text-alert">{error}</p>}
    </div>
  );
}

/**
 * ***Tanggal kode agen terbit*** (owner, 24 Dec 2026): a whole day, never later than today, and under it **what the
 * system will decide** — *Rekrutan baru* (amber, with the day of Activation 3M) or *Agen lama* (blue) — or the hint
 * while it is empty. The same field on every add path (`code-issued.ts`); the server's answer is the one kept.
 */
export function CodeIssuedField({
  id, value, onChange, today, optional = false, verdict = true, error, disabled, touch = false,
}: {
  id: string; value: string; onChange: (value: string) => void;
  /** The office's today: the latest day the field takes. */
  today: string;
  /** *(opsional)* where an empty field is allowed: they are then saved as an existing agent. */
  optional?: boolean;
  /**
   * Say what the system will decide. Off on *Profil saya*: the kind was decided on the day they joined, which the
   * profile does not know, so a verdict against today could contradict it.
   */
  verdict?: boolean;
  error?: string; disabled?: boolean; touch?: boolean;
}) {
  const t = useMessages(codeIssuedMessages);
  const late = codeIssuedLate(value, today);
  // They join today on every add form.
  const kind = late || !verdict ? null : joinedAsFor(today, value);
  const day = kind === 'new_hire' ? daysSinceIssued(value, today) : 0;
  return (
    <div className="flex flex-col gap-2">
      <Field label={optional ? t.optional : t.label} htmlFor={id} error={error ?? (late ? t.future : undefined)}>
        <DateField
          id={id}
          value={value}
          max={today}
          disabled={disabled}
          invalid={Boolean(error) || late}
          onChange={onChange}
          className={cn('w-full', touch && 'max-lg:min-h-12')}
        />
      </Field>
      <p className={cn(
        'text-sm',
        kind === 'new_hire' && 'rounded-md bg-pill-amber px-3 py-2 text-pill-amber-ink',
        kind === 'existing_agent' && 'rounded-md bg-pill-blue px-3 py-2 text-pill-blue-ink',
        !kind && '-mt-1 text-muted',
      )} aria-live="polite">
        {kind === 'new_hire' ? (
          <><b className="font-bold">{t.newHire}</b> {day <= 90 ? t.newHireWhy({ day }) : t.newHireWhyLate}</>
        ) : kind === 'existing_agent' ? (
          <><b className="font-bold">{t.existing}</b> {t.existingWhy}</>
        ) : optional ? t.hintOptional : t.hint}
      </p>
    </div>
  );
}
