'use client';

import { useId } from 'react';
import { AgeStepper, GenderButtons } from '@/components/client-age-gender';
import { DateField } from '@/components/ui/date-field';
import { Field, TextInput } from '@/components/ui/field';
import { LineIcon } from '@/components/ui/line-icon';
import { PickerMenu } from '@/components/ui/picker-menu';
import { useMessages } from '@/i18n/language-provider';
import { proposalFlowMessages } from '@/i18n/messages/proposal-flow';
import { cn } from '@/lib/cn';
import { LEAD_AGE_MAX, LEAD_AGE_MIN, type LeadGender } from '@/lib/leads';
import type { InsuredRelation, ProposalInsuredData, ProposalInsuredInput } from '@/lib/proposals';

/**
 * **② *Data*: who is insured, and what prices them** (P19.38-T2 AC-2; ADR-0297 §4; UI-248 (26 Nov), R2 ②). One card:
 * ***Tertanggung*** (a custom menu under the field, D-38: *Diri sendiri · Pasangan · Anak · Lainnya*; anyone but *Diri
 * sendiri* with *Nama pasangan / anak / tertanggung*), ***Umur ulang tahun berikutnya*** (− n +) **or** ***Tanggal
 * lahir*** behind *Isi tanggal lahir* — fill one, the other is worked out on the office's day — ***Jenis kelamin*** and
 * ***Merokok*** (*Tidak · Ya*, always shown). The lead is the policy holder; these belong to the insured, and **are never
 * stored on the lead**. Prefilled from the lead's last proposal (`proposal.prefill`).
 *
 * **Shared with Simulasi premi** (R5), which has no lead and so no *Tertanggung* (`withInsured={false}`).
 */
export interface InsuredDraft {
  relation: InsuredRelation;
  name: string;
  /** The age box's text: digits, or empty. */
  age: string;
  /** `YYYY-MM-DD`, or empty. */
  birthDate: string;
  /** The birth date is the one filled (*Isi tanggal lahir*). */
  byBirthDate: boolean;
  gender: LeadGender | null;
  smoker: boolean;
}

export const EMPTY_INSURED: InsuredDraft = {
  relation: 'client', name: '', age: '', birthDate: '', byBirthDate: false, gender: null, smoker: false,
};

/** A stored insured — or a prefill — as the card edits it. */
export function draftOf(insured: ProposalInsuredData | null | undefined): InsuredDraft {
  if (!insured) return EMPTY_INSURED;
  return {
    relation: insured.relation,
    name: insured.name ?? '',
    age: String(insured.age),
    birthDate: insured.birthDate ?? '',
    byBirthDate: insured.birthDate !== null,
    gender: insured.gender,
    smoker: insured.smoker,
  };
}

/**
 * **The age at the next birthday a birth date gives on `today`** — for the line under the field only; the server works it
 * out again and stores its own (ADR-0297 §4). Born 14 May 1991, on 26 November 2026: 36.
 */
export function ageFromBirthDate(birthDate: string, today: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || birthDate > today) return null;
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4)) - (today.slice(5) < birthDate.slice(5) ? 1 : 0);
  return years + 1;
}

/** **What the draft sends**, or `null` while it is not complete — *Lanjut* waits for it. */
export function inputOf(draft: InsuredDraft, withInsured: boolean): ProposalInsuredInput | null {
  if (draft.gender === null) return null;
  const relation = withInsured ? draft.relation : 'client';
  if (relation !== 'client' && draft.name.trim().length === 0) return null;
  const base = { relation, gender: draft.gender, smoker: draft.smoker, ...(relation !== 'client' ? { name: draft.name.trim() } : {}) };
  if (draft.byBirthDate) return /^\d{4}-\d{2}-\d{2}$/.test(draft.birthDate) ? { ...base, birthDate: draft.birthDate } : null;
  const age = Number(draft.age);
  return draft.age.trim() !== '' && Number.isInteger(age) && age >= LEAD_AGE_MIN && age <= LEAD_AGE_MAX ? { ...base, age } : null;
}

/** The age the draft holds now: typed, or worked out from the birth date. */
export function draftAge(draft: InsuredDraft, today: string): number | null {
  if (draft.byBirthDate) return ageFromBirthDate(draft.birthDate, today);
  const age = Number(draft.age);
  return draft.age.trim() !== '' && Number.isInteger(age) ? age : null;
}

const RELATIONS: readonly InsuredRelation[] = ['client', 'spouse', 'child', 'other'];

export function DataStep({
  value, onChange, withInsured, readOnly = false, today,
}: {
  value: InsuredDraft;
  onChange: (next: InsuredDraft) => void;
  /** Proposal's ② asks *Tertanggung*; Simulasi premi's does not (no lead). */
  withInsured: boolean;
  readOnly?: boolean;
  /** The office's day (`YYYY-MM-DD`), for the birth date's line. */
  today: string;
}) {
  const t = useMessages(proposalFlowMessages).data;
  const id = useId();
  const set = (patch: Partial<InsuredDraft>) => onChange({ ...value, ...patch });
  const fromBirth = value.byBirthDate ? ageFromBirthDate(value.birthDate, today) : null;
  const seg = (chosen: boolean) => cn(
    'min-h-12 flex-1 rounded-pill px-4 text-md font-semibold disabled:cursor-not-allowed disabled:opacity-40',
    chosen ? 'bg-secondary text-secondary-contrast' : 'bg-hover-row text-muted hover:text-navy',
  );

  return (
    <div data-data-step="" className="flex flex-col gap-5 rounded-lg bg-card p-4">
      {withInsured && (
        <div className="flex flex-col gap-2">
          <span id={`${id}-relation`} className="text-sm font-semibold text-muted">{t.insured}</span>
          <PickerMenu<InsuredRelation>
            id={`${id}-relation-button`}
            label={t.insured}
            value={value.relation}
            options={RELATIONS.map((relation) => ({ value: relation, label: t.relations[relation] }))}
            onChange={(relation) => set({ relation, name: relation === value.relation ? value.name : '' })}
            disabled={readOnly}
            className="min-h-12 w-full"
          />
          {value.relation !== 'client' && (
            <Field label={t.insuredName[value.relation]} htmlFor={`${id}-name`}>
              <TextInput
                id={`${id}-name`}
                value={value.name}
                disabled={readOnly}
                autoCapitalize="characters"
                className="min-h-12 w-full text-md uppercase"
                onChange={(e) => set({ name: e.target.value })}
              />
            </Field>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2">
        {value.byBirthDate ? (
          <>
            <label htmlFor={`${id}-birth`} className="text-sm font-semibold text-muted">{t.birthDate}</label>
            <DateField
              id={`${id}-birth`}
              value={value.birthDate}
              max={today}
              disabled={readOnly}
              onChange={(birthDate) => set({ birthDate })}
              className="min-h-12"
            />
            {fromBirth !== null && <p data-age-from-birth="" className="text-md font-semibold text-navy">{t.ageFromBirth({ n: fromBirth })}</p>}
            <button
              type="button"
              disabled={readOnly}
              onClick={() => set({ byBirthDate: false, age: fromBirth !== null ? String(fromBirth) : value.age })}
              className="min-h-11 self-center rounded-pill px-3 text-md font-semibold text-primary-ink"
            >
              {t.ageOpen}
            </button>
          </>
        ) : (
          <>
            <label id={`${id}-age-label`} htmlFor={`${id}-age`} className="text-sm font-semibold text-muted">{t.age}</label>
            <AgeStepper id={`${id}-age`} value={value.age} onChange={(age) => set({ age })} disabled={readOnly} start={30} />
            <button
              type="button"
              disabled={readOnly}
              onClick={() => set({ byBirthDate: true })}
              className="inline-flex min-h-11 items-center gap-1.5 self-center rounded-pill px-3 text-md font-semibold text-primary-ink"
            >
              <LineIcon name="calendar" className="h-4 w-4" />
              {t.birthDateOpen}
            </button>
          </>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <span id={`${id}-gender`} className="text-sm font-semibold text-muted">{t.gender}</span>
        <GenderButtons value={value.gender} onChange={(gender) => set({ gender })} disabled={readOnly} labelledBy={`${id}-gender`} />
      </div>

      <div className="flex flex-col gap-2">
        <span id={`${id}-smoker`} className="text-sm font-semibold text-muted">{t.smoker}</span>
        <div role="radiogroup" aria-labelledby={`${id}-smoker`} className="flex gap-2">
          {([false, true] as const).map((smoker) => (
            <button
              key={String(smoker)}
              type="button"
              role="radio"
              aria-checked={value.smoker === smoker}
              disabled={readOnly}
              onClick={() => set({ smoker })}
              className={seg(value.smoker === smoker)}
            >
              {smoker ? t.yes : t.no}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
