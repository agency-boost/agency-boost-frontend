import { useId } from 'react';
import { cn } from '@/lib/cn';
import {
  PLAN_CHIP_OFF_PHONE, PLAN_CHIP_PHONE, PLAN_CHIPS_PHONE, PLAN_QUESTION_PHONE, type ChoiceOption,
} from '../brief-card';

/**
 * **One question, any number of answers** (D-components; `.chips[data-multi="true"]`,
 * the Recruitment prototype at `:315`, `:325`, logic `:519-526`). Its user is the Recruitment Attack Plan
 * (**P17-T3**): *What's driving them* and *Their biggest hesitation*.
 *
 * Beside Phase 14's `ChoiceGroup`, which answers one, and drawn the same: a labelled group of toggle
 * buttons. The prototype marks a choice with a class alone (contradiction 10), so here the group is named
 * by its question and each chip says whether it is chosen (`aria-pressed`). A chip toggles itself and
 * leaves the others as they are.
 *
 * **The answer is in the chips' order, not the order clicked** (`:521`): `onChange` is handed the chosen
 * values as `options` lists them. Props only — every word comes in.
 *
 * **Below 768px the chips are two to a row**, as `ChoiceGroup`'s are (P18.7-T6 AC-1; UI-015); at 768px and
 * wider they wrap as drawn.
 */
export function MultiChoiceGroup<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly ChoiceOption<T>[];
  /** What is chosen. A value no option has is ignored. */
  value: readonly T[];
  onChange: (value: T[]) => void;
}) {
  const labelId = useId();
  const chosen = new Set(value);
  const toggle = (picked: T) => {
    const next = new Set(chosen);
    if (next.has(picked)) next.delete(picked);
    else next.add(picked);
    onChange(options.filter((o) => next.has(o.value)).map((o) => o.value));
  };
  return (
    <div role="group" aria-labelledby={labelId} tabIndex={-1} data-question="" data-answered={value.length > 0}>
      <p id={labelId} className={cn('m-0 mb-2.5 text-xs font-bold uppercase tracking-wide text-muted', PLAN_QUESTION_PHONE)}>{label}</p>
      <div className={cn('flex flex-wrap gap-2', PLAN_CHIPS_PHONE)}>
        {options.map((option) => {
          const on = chosen.has(option.value);
          return (
            <button
              key={String(option.value)}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(option.value)}
              className={cn(
                'rounded-md border px-[15px] py-[9px] text-base font-semibold transition-colors',
                PLAN_CHIP_PHONE,
                on ? 'border-secondary bg-secondary text-secondary-contrast' : cn('border-hairline bg-base text-navy hover:border-secondary', PLAN_CHIP_OFF_PHONE),
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
