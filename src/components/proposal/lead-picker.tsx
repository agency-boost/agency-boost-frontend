'use client';

import { useEffect, useId, useState } from 'react';
import { LeadNextAction, LeadPills } from '@/components/lead-card';
import { Avatar } from '@/components/ui/avatar';
import { Button, ErrorBanner, Field, TextInput } from '@/components/ui/field';
import { LineIcon } from '@/components/ui/line-icon';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useMessages } from '@/i18n/language-provider';
import { proposalFlowMessages } from '@/i18n/messages/proposal-flow';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dayInZone, OFFICE_TIME_ZONE } from '@/lib/format';
import { createLead, LEAD_NAME_MIN, listLeads, readLead, setLeadStatus, type Lead } from '@/lib/leads';
import { normalisedPhone } from '@/lib/phone-number';
import { useSession } from '@/lib/session';
import { useTenantConfig } from '@/lib/tenant-config-cache';
import { useDebounced } from '@/lib/use-debounced';
import { LeadContactButtons } from '@/components/contact-buttons';

/**
 * **The shared lead picker** (P19.38-T2 AC-1; ADR-0297 §3; UI-249 (26 Nov), R2 ①): ***Cari lead***, ***Leads saya ·
 * Sales*** — **the reader's own Sales leads, in the /leads card's own design** (initials, NAME, the *Sales* pill and the
 * stage pill, the next action line red when late, the round WhatsApp button) — and ***Tambah lead baru*** last: a name
 * and a phone, saved to Leads at the office's first Sales stage and chosen in one go. **A tap selects**; the chosen card
 * has a navy border and ***Ganti*** in place of WhatsApp. Recruit-only leads are never listed (`type: 'sales'`).
 *
 * **One component for every place a lead is picked**: Proposal's step ①, Simulasi premi's *Jadikan proposal* sheet
 * (*Untuk siapa?*), and the Financial Needs Analysis' step ① (P19.39). Nothing is written but the new lead.
 */
export interface LeadPickerProps {
  /** The lead chosen, or `null`. */
  selectedId: string | null;
  /** A card tapped, or a new lead saved: the lead as the server has it. */
  onSelect: (lead: Lead) => void;
  /** *Ganti* on the chosen card: the caller lets the reader pick again. Absent, *Ganti* clears the choice here. */
  onChange?: () => void;
  /** A view-only session, or a reader who may not write: *Tambah lead baru* is not offered. */
  readOnly?: boolean;
  /** Show only the chosen card, with *Ganti* (② and ③ show the chosen lead this way). */
  collapsed?: boolean;
  /** The heading's id, for a sheet that names itself by it. */
  headingId?: string;
  /**
   * **The chosen card bare**: initials, NAME and *Ganti* only — no Sales or stage pill, no next action (P19.39; R8: *"The
   * selected lead card on Pertanyaan shows only initials + NAME + 'Ganti'"*). Absent, the card is drawn as before.
   */
  bare?: boolean;
}

export function LeadPicker({ selectedId, onSelect, onChange, readOnly = false, collapsed = false, headingId, bare = false }: LeadPickerProps) {
  const t = useMessages(proposalFlowMessages).picker;
  const { me } = useSession();
  const { config } = useTenantConfig();
  const { show } = useToast();
  const owner = me?.membership?.membershipId ?? null;
  const ladder = config?.leadPipelines.find((p) => p.pipeline === 'sales')?.statuses ?? [];
  const firstStage = ladder.find((s) => s.status === 'active')?.code ?? null;
  const today = dayInZone(OFFICE_TIME_ZONE, new Date());
  const ids = useId();
  const [term, setTerm] = useState('');
  const search = useDebounced(term.trim());
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [chosen, setChosen] = useState<Lead | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [adding, setAdding] = useState<{ name: string; phone: string } | null>(null);
  const [addFault, setAddFault] = useState<'name' | 'phone' | null>(null);
  const [saving, setSaving] = useState(false);

  // The reader's own Sales leads, most recent first, searched on the server.
  useEffect(() => {
    if (!owner || collapsed) return;
    let live = true;
    listLeads({ owner, type: 'sales', sort: 'dateRegistered', dir: 'desc', search: search || undefined, pageSize: 50 })
      .then((page) => { if (live) setLeads(page.rows); })
      .catch((err) => { if (live) setError(toDisplayError(err)); });
    return () => { live = false; };
  }, [owner, search, collapsed]);

  // The chosen lead, even when the page of leads does not hold it (a stored proposal's, `?leadId=`).
  useEffect(() => {
    if (!selectedId) { setChosen(null); return; }
    const inList = leads?.find((l) => l.id === selectedId);
    if (inList) { setChosen(inList); return; }
    if (chosen?.id === selectedId) return;
    let live = true;
    readLead(selectedId).then((lead) => { if (live) setChosen(lead); }).catch(() => { if (live) setChosen(null); });
    return () => { live = false; };
  }, [selectedId, leads, chosen?.id]);

  const saveNew = async () => {
    if (!adding || saving || readOnly) return;
    const name = adding.name.trim();
    if (name.length < LEAD_NAME_MIN) { setAddFault('name'); return; }
    const phone = adding.phone.trim() === '' ? null : normalisedPhone(adding.phone);
    if (adding.phone.trim() !== '' && phone === null) { setAddFault('phone'); return; }
    setSaving(true);
    setError(null);
    try {
      let lead = await createLead({ name, type: 'sales', contact: { phone, email: null } });
      if (firstStage) lead = await setLeadStatus(lead.id, firstStage, lead.version);
      show(t.addSaved);
      setAdding(null);
      setLeads((rows) => (rows ? [lead, ...rows] : [lead]));
      setChosen(lead);
      onSelect(lead);
    } catch (err) {
      setError(toDisplayError(err));
    } finally {
      setSaving(false);
    }
  };

  const change = () => (onChange ? onChange() : setChosen(null));
  const card = (lead: Lead, selected: boolean) => (
    <li
      key={lead.id}
      data-pick-lead={lead.id}
      className={cn(
        'relative flex min-h-[72px] items-center gap-2.5 rounded-row bg-card px-3 py-2.5',
        selected ? 'shadow-[inset_0_0_0_2px_var(--color-secondary)]' : 'hover:bg-hover-row',
      )}
    >
      <Avatar name={lead.name} seed={lead.id} size={36} />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => { if (!selected) { setChosen(lead); onSelect(lead); } }}
          aria-pressed={selected}
          aria-label={selected ? undefined : t.pick({ who: lead.name })}
          className="block w-full truncate text-left text-md font-bold uppercase text-ink after:absolute after:inset-0 after:rounded-row after:content-['']"
        >
          {lead.name}
        </button>
        {!(bare && selected) && <LeadPills lead={lead} ladder={ladder} className="mt-1" />}
        {!(bare && selected) && <LeadNextAction lead={lead} today={today} />}
      </div>
      {selected ? (
        <button
          type="button"
          onClick={change}
          aria-label={t.changeAria({ who: lead.name })}
          className="relative z-[1] min-h-11 shrink-0 rounded-pill px-3 text-md font-semibold text-primary-ink underline-offset-2 hover:underline"
        >
          {t.change}
        </button>
      ) : (
        <span className="relative z-[1]">
          <LeadContactButtons lead={lead} channels={['whatsapp']} size={36} onSaved={(saved) => setLeads((rows) => rows?.map((r) => (r.id === saved.id ? saved : r)) ?? null)} />
        </span>
      )}
    </li>
  );

  if (collapsed) {
    return chosen ? <ul data-lead-picker="collapsed" className="flex flex-col">{card(chosen, true)}</ul> : null;
  }

  return (
    <section data-lead-picker="" aria-labelledby={`${ids}-heading`} className="flex flex-col gap-3">
      <label className="relative block">
        <span className="sr-only">{t.search}</span>
        <LineIcon name="search" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder={t.search}
          className="min-h-12 w-full rounded-pill border border-hairline bg-card pl-12 pr-4 text-md text-ink placeholder:text-muted"
        />
      </label>
      <h2 id={headingId ?? `${ids}-heading`} className="text-xs font-bold uppercase tracking-wide text-muted">{t.heading}</h2>
      {error && <ErrorBanner {...error} />}
      {leads === null && !error ? (
        <Skeleton label={t.loading}>
          <div className="flex flex-col gap-2">{[0, 1, 2].map((i) => <div key={i} className="h-[72px] rounded-row bg-card p-3"><SkeletonBar className="w-1/2" /></div>)}</div>
        </Skeleton>
      ) : (
        <ul className="flex flex-col gap-2">
          {(leads ?? []).map((lead) => card(lead, lead.id === chosen?.id))}
          {chosen && !(leads ?? []).some((l) => l.id === chosen.id) && card(chosen, true)}
          {leads && leads.length === 0 && (
            <li className="rounded-row bg-card px-3 py-3 text-md text-muted">{search ? t.noMatch({ term: search }) : t.empty}</li>
          )}
          {!readOnly && (
            <li data-add-lead="" className="rounded-row bg-card">
              {adding === null ? (
                <button
                  type="button"
                  onClick={() => { setAdding({ name: term.trim(), phone: '' }); setAddFault(null); }}
                  className="flex min-h-[64px] w-full items-center gap-2.5 px-3 text-left"
                >
                  <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-dashed border-primary text-primary-ink">
                    <LineIcon name="plus" className="h-5 w-5" />
                  </span>
                  <span className="text-md font-bold text-primary-ink">{t.add}</span>
                </button>
              ) : (
                <form
                  className="flex flex-col gap-3 p-3"
                  onSubmit={(e) => { e.preventDefault(); void saveNew(); }}
                  aria-label={t.add}
                >
                  <p className="text-md font-bold text-navy">{t.add}</p>
                  <Field label={t.addName} htmlFor={`${ids}-name`} error={addFault === 'name' ? t.nameShort : undefined}>
                    <TextInput
                      id={`${ids}-name`}
                      value={adding.name}
                      invalid={addFault === 'name'}
                      className="min-h-12 w-full text-md"
                      onChange={(e) => { setAdding({ ...adding, name: e.target.value }); setAddFault(null); }}
                      autoFocus
                    />
                  </Field>
                  <Field label={t.addPhone} htmlFor={`${ids}-phone`} error={addFault === 'phone' ? t.addPhone : undefined}>
                    <TextInput
                      id={`${ids}-phone`}
                      value={adding.phone}
                      invalid={addFault === 'phone'}
                      inputMode="tel"
                      className="min-h-12 w-full text-md"
                      onChange={(e) => { setAdding({ ...adding, phone: e.target.value }); setAddFault(null); }}
                    />
                  </Field>
                  <div className="flex gap-2">
                    <Button variant="secondary" className="min-h-[52px] flex-1 rounded-pill" onClick={() => setAdding(null)}>{t.addCancel}</Button>
                    <Button type="submit" className="min-h-[52px] flex-1 rounded-pill" disabled={saving}>{t.addSave}</Button>
                  </div>
                </form>
              )}
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
