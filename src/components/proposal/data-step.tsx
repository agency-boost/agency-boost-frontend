'use client';

import { useId } from 'react';
import { ClientRow, KelaminRow, MerokokRow, UmurRow } from '@/components/flow/client-rows';
import { SectionCard } from '@/components/flow/section-card';
import { TextInput } from '@/components/ui/field';
import { PickerMenu } from '@/components/ui/picker-menu';
import { useMessages } from '@/i18n/language-provider';
import { proposalFlowMessages } from '@/i18n/messages/proposal-flow';
import { LEAD_AGE_MAX, LEAD_AGE_MIN, type LeadGender } from '@/lib/leads';
import type { InsuredRelation, ProposalInsuredData, ProposalInsuredInput } from '@/lib/proposals';

/**
 * **② *Data*: who is insured, and what prices them** (P19.38-T2 AC-2; ADR-0297 §4; UI-248 (26 Nov), R2 ②). *Since
 * P19.43-T1 AC-4 (ADR-0303 §1):* one numbered section card, ***1 Tertanggung · Siapa yang diasuransikan***, its rows label
 * left and control right: ***Tertanggung*** (a small custom menu, D-38: *Diri sendiri · Pasangan · Anak · Lainnya*; anyone
 * but *Diri sendiri* adds a ***Nama*** row), then **the rows both flows share** (*since P19.42-T4*): ***Umur***
 * with *Ulang tahun berikutnya* — the calendar fills it from a date of birth on the office's day, − n + steps it, never a
 * typed box — ***Kelamin*** *Laki-laki · Perempuan* and ***Merokok*** *Tidak · Ya*. The lead is the policy holder; these
 * belong to the insured. *Since P19.42-T4 AC-3 (OD-618, superseding ADR-0297 §4's "never stored on the lead"):* when the
 * insured is *Diri sendiri*, the server keeps them on the lead for the Financial Needs Analysis, and ② starts from the
 * lead's latest answers (`proposal.prefill`), else from its last proposal.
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

  /*
   * P19.43-T1 AC-4 (ADR-0303 §1; §2.3 (2 Dec); input D4): label left, control right, the rows of the Financial Needs
   * Analysis' *Tentang klien* — *Tertanggung* a small dropdown, *Nama* under it for anyone but *Diri sendiri*, then the
   * rows both flows share (*Umur*, *Kelamin*, *Merokok*; 19.42). The separate *Isi tanggal lahir* row is gone.
   */
  const rows = (
    <>
      {withInsured && (
        <ClientRow first label={t.insured} labelId={`${id}-relation`}>
          <PickerMenu<InsuredRelation>
            id={`${id}-relation-button`}
            label={t.insured}
            value={value.relation}
            options={RELATIONS.map((relation) => ({ value: relation, label: t.relations[relation] }))}
            onChange={(relation) => set({ relation, name: relation === value.relation ? value.name : '' })}
            disabled={readOnly}
            className="min-h-11 w-[11.5rem]"
          />
        </ClientRow>
      )}
      {withInsured && value.relation !== 'client' && (
        <ClientRow label={t.name} labelId={`${id}-name-label`}>
          <TextInput
            id={`${id}-name`}
            aria-labelledby={`${id}-name-label`}
            placeholder={t.insuredName[value.relation]}
            value={value.name}
            disabled={readOnly}
            autoCapitalize="characters"
            className="min-h-11 w-[11.5rem] text-md uppercase"
            onChange={(e) => set({ name: e.target.value })}
          />
        </ClientRow>
      )}
      <div data-client-rows="">
        <UmurRow
          first={!withInsured}
          age={draftAge(value, today)}
          today={today}
          readOnly={readOnly}
          onChange={({ age, birthDate }) => set({ age: String(age), birthDate: birthDate ?? '', byBirthDate: birthDate !== null })}
        />
        <KelaminRow value={value.gender} onChange={(gender) => set({ gender })} readOnly={readOnly} />
        <MerokokRow value={value.smoker} onChange={(smoker) => set({ smoker })} readOnly={readOnly} />
      </div>
    </>
  );

  // Proposal's ②: one numbered section card, *1 Tertanggung · Siapa yang diasuransikan*. Simulasi premi's: the rows alone.
  return withInsured ? (
    <SectionCard badge={1} title={t.section.title} sub={t.section.sub} data-data-step="">{rows}</SectionCard>
  ) : (
    <div data-data-step="" className="rounded-lg bg-card px-3.5 py-3">{rows}</div>
  );
}
