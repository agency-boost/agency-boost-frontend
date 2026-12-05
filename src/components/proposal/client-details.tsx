'use client';

import { useId, useState } from 'react';
import { useMessages } from '@/i18n/language-provider';
import { proposalMessages } from '@/i18n/messages/proposal';
import { cn } from '@/lib/cn';
import { CLIENT_NEEDS, CLIENT_STATUSES, type ClientNeed, type ProposalClientDetails } from '@/lib/proposals';

const CHIP = 'min-h-12 rounded-pill px-4 text-md font-semibold disabled:cursor-not-allowed disabled:opacity-40';
const CHIP_ON = 'bg-secondary text-secondary-contrast';
const CHIP_OFF = 'bg-hover-row text-navy hover:bg-secondary/[0.08]';
const TEXT = 'h-12 w-full rounded-pill border-0 bg-hover-row px-4 text-md text-ink disabled:opacity-40';

/**
 * ***+ Detail klien (opsional)***, collapsed (ADR-0254 §3; the 11 November spec — an earlier request kept by P19.38,
 * ADR-0297 §4 and OD-567): *Status*, *Tanggungan*, *Pekerjaan*, *Kota* and *Yang dibahas*, each printed on the PDF only
 * when filled. Under ② *Data* since P19.38; it was step 1's. The policy holder's, never the lead's.
 */
export function ClientDetails({ value, onChange, readOnly = false }: {
  value: ProposalClientDetails;
  onChange: (next: ProposalClientDetails) => void;
  readOnly?: boolean;
}) {
  const t = useMessages(proposalMessages).client;
  const uid = useId();
  const [open, setOpen] = useState(false);
  const change = (next: Partial<ProposalClientDetails>) => onChange({ ...value, ...next });
  const toggleNeed = (need: ClientNeed) => change({
    needs: value.needs.includes(need) ? value.needs.filter((n) => n !== need) : [...value.needs, need],
  });
  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${uid}-details`}
        onClick={() => setOpen(!open)}
        className="-ml-1 min-h-12 w-fit rounded-pill px-1 text-left text-md font-semibold text-navy hover:text-primary-ink"
      >
        {open ? t.detailsClose : t.detailsOpen}
      </button>
      {open && (
        <div id={`${uid}-details`} data-client-details="" className="flex flex-col gap-4 rounded-lg bg-card p-4">
          <div>
            <p id={`${uid}-status`} className="mb-2 text-sm font-semibold text-navy">{t.status}</p>
            <div role="group" aria-labelledby={`${uid}-status`} className="flex flex-wrap gap-2">
              {CLIENT_STATUSES.map((status) => (
                <button key={status} type="button" aria-pressed={value.status === status} disabled={readOnly}
                  onClick={() => change({ status: value.status === status ? null : status })}
                  className={cn(CHIP, value.status === status ? CHIP_ON : CHIP_OFF)}>
                  {t.statuses[status]}
                </button>
              ))}
            </div>
          </div>
          {([
            ['dependants', t.dependants, t.dependantsHint, 80],
            ['occupation', t.occupation, undefined, 60],
            ['city', t.city, undefined, 60],
          ] as const).map(([key, label, hint, max]) => (
            <div key={key}>
              <label htmlFor={`${uid}-${key}`} className="mb-2 block text-sm font-semibold text-navy">{label}</label>
              <input id={`${uid}-${key}`} type="text" autoComplete="off" maxLength={max} placeholder={hint} disabled={readOnly}
                value={value[key] ?? ''} onChange={(e) => change({ [key]: e.target.value })} className={TEXT} />
            </div>
          ))}
          <div>
            <p id={`${uid}-needs`} className="mb-2 text-sm font-semibold text-navy">{t.needs}</p>
            <div role="group" aria-labelledby={`${uid}-needs`} className="flex flex-wrap gap-2">
              {CLIENT_NEEDS.map((need) => (
                <button key={need} type="button" aria-pressed={value.needs.includes(need)} disabled={readOnly}
                  onClick={() => toggleNeed(need)} className={cn(CHIP, value.needs.includes(need) ? CHIP_ON : CHIP_OFF)}>
                  {t.needOptions[need]}
                </button>
              ))}
            </div>
            {value.needs.includes('OTHER') && (
              <input type="text" aria-label={t.needsOther} placeholder={t.needsOther} autoComplete="off" maxLength={80}
                disabled={readOnly} value={value.needsOther ?? ''} onChange={(e) => change({ needsOther: e.target.value })}
                className={cn(TEXT, 'mt-2')} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** The details as a write sends them: blank text as `null`, *Lainnya*'s words only with *Lainnya*. */
export function cleanDetails(details: ProposalClientDetails): ProposalClientDetails {
  const filled = (text: string | null) => (text && text.trim() !== '' ? text.trim() : null);
  return {
    status: details.status,
    dependants: filled(details.dependants),
    occupation: filled(details.occupation),
    city: filled(details.city),
    needs: details.needs,
    needsOther: details.needs.includes('OTHER') ? filled(details.needsOther) : null,
  };
}
