'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { LeadContactButtons } from '@/components/contact-buttons';
import { PotensiBadge } from '@/components/potensi-switch';
import { LineIcon } from '@/components/ui/line-icon';
import { Avatar } from '@/components/ui/avatar';
import { TonePill, type PillTone } from '@/components/ui/tone-pill';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { leadsMessages } from '@/i18n/messages/leads';
import { cn } from '@/lib/cn';
import { dayInZone, formatShortDay, OFFICE_TIME_ZONE } from '@/lib/format';
import { fnaLeadHref } from '@/lib/fna';
import { nextActionState, type Lead } from '@/lib/leads';
import { newProposalHref } from '@/lib/proposals';
import { useCan, useSession } from '@/lib/session';
import type { LeadStatusRow } from '@/lib/tenant-config';
import { useTenantConfig } from '@/lib/tenant-config-cache';

/**
 * Where a stage sits on its own ladder, as a pill's tone (UI-005's tones; D-27, never a dot): the first stage grey, the
 * ladder's last green, a late stage (`isLateStage`, ADR-0043) amber, any other blue — by the stage's own attributes,
 * never by its code or its name.
 */
export function stageTone(ladder: readonly LeadStatusRow[], code: string | null): PillTone {
  const at = ladder.findIndex((stage) => stage.code === code);
  if (at <= 0) return 'grey';
  const stage = ladder[at];
  if (stage.isTerminal) return 'green';
  return stage.isLateStage ? 'amber' : 'blue';
}

/**
 * One lead, compact (UI-105): the avatar — with the *Potensi* ✓ badge on it since P19.1-T2 (UI-153 item 5) — the NAME in
 * capitals, the type and stage pills, one next-action line, and WhatsApp alone. **The name is the card's button**, stretched over the whole card, so a tap anywhere but WhatsApp opens
 * the sheet and a screen reader meets one control named for the lead; WhatsApp sits above it, its own target.
 *
 * **The same card at every size** (P19.1-T2 AC-1, UI-116): two to a row on a tablet, and the list beside the pane from
 * 1024px, where a tap opens the lead **in the pane** (`inPane`) — no dialog — and the open one wears a 2px outline in the
 * accent (`selected`, `aria-current`). There, on the reader's own lead while the list is in their saved order, the drag
 * handle stands before the avatar (`order`; I-295, the client's request of 2026-10-26, which the table carried).
 *
 * **The lead's proposals** (P19.14-T4 AC-1; ADR-0257 §1, §2, which amends ADR-0241 §2): on the reader's own **Sales**
 * lead, **the pill** — the latest proposal's first product and how many more it holds, *"PRUWell Medical +1"*, a draft
 * included (OD-333, OD-334) — at the end of the type and stage line, and ***Buat proposal***, a round button left of
 * WhatsApp, to `/proposal/new?leadId=`. The pill is a label: the card still opens the sheet, whose *Proposal* section
 * lists each proposal. The server sends `proposals` on the reader's own leads alone, so a downline's card has neither.
 * WhatsApp keeps its place at the right edge.
 */
export function LeadCard({
  lead, ladder: given, today = dayInZone(OFFICE_TIME_ZONE, new Date()), onOpen, onSaved, inPane = false, selected = false, order,
  nameOwner = true,
}: {
  lead: Lead;
  /** The lead's own ladder; the office's, from the published configuration, where none is given. */
  ladder?: readonly LeadStatusRow[];
  /** The office's today (`dayInZone`), for *Hari ini*. */
  today?: string;
  onOpen: () => void;
  /** A number saved through WhatsApp's *Isi nomor WhatsApp* (UI-081): the lead as the server now has it. */
  onSaved: (lead: Lead) => void;
  /** From 1024px: the tap opens the lead in the pane beside the list, not a dialog (UI-116). */
  inPane?: boolean;
  /** The lead open in the pane: the accent's 2px outline (UI-116). */
  selected?: boolean;
  /**
   * *Milik Rina Wijaya* on a lead that is not the reader's (P19.9-T1 AC-4). `false` on a list that is one person's leads,
   * whose page already names them: a coachee's *Leads* tab (P19.16-T4 AC-1), where every card would say it.
   */
  nameOwner?: boolean;
  /** The reader's own order (I-295): the handle, and the card as a place to drop a dragged one. */
  order?: {
    handle: ReactNode;
    /** Another card is being dragged over this one; this one is the one dragged. */
    over: boolean;
    lifted: boolean;
    target: {
      onDragOver: (e: React.DragEvent) => void;
      onDragLeave: () => void;
      onDrop: (e: React.DragEvent) => void;
    };
  };
}) {
  const t = useMessages(leadsMessages);
  const { config } = useTenantConfig();
  const { me } = useSession();
  const canReadProposals = useCan('proposal:read');
  const canCreateProposal = useCan('proposal:create');
  const fnaWords = useMessages(fnaMessages);
  const canReadFna = useCan('fna:read');
  const figures = useFigureLanguage();
  const ladder = given ?? config?.leadPipelines.find((p) => p.pipeline === lead.type)?.statuses ?? [];
  const mine = lead.ownerMembershipId === me?.membership?.membershipId;
  // The pill (ADR-0257 §1): the latest proposal with a product, a draft included; nothing on somebody else's lead.
  const products = canReadProposals && mine ? lead.proposals?.latest.products ?? [] : [];
  const pill = products.length > 0 ? (products.length > 1 ? `${products[0]} +${products.length - 1}` : products[0]) : null;
  // *Buat proposal* (ADR-0257 §2): on every Sales lead of the reader's own, where they may make one.
  const offerProposal = canCreateProposal && mine && lead.type === 'sales';
  const CARD = 'relative flex items-center gap-2.5 rounded-row bg-card px-3 py-2.5 hover:bg-hover-row';

  return (
    <li
      data-lead-card={lead.id}
      // The phone's card as it was: only the laptop's list adds the outline, the drop look and the drop target.
      className={inPane ? cn(
        CARD,
        selected && 'shadow-[inset_0_0_0_2px_var(--color-primary)]',
        order?.over && !order.lifted && 'bg-hover-row',
        order?.lifted && 'opacity-40',
      ) : CARD}
      {...(order ? { 'data-row': lead.id, ...order.target } : {})}
    >
      {order?.handle}
      {/* UI-153 item 5 (P19.1-T2 AC-8): the ✓ badge on the avatar's top-right, the card's size unchanged. */}
      <span className="relative shrink-0">
        <Avatar name={lead.name} seed={lead.id} size={36} />
        <PotensiBadge lead={lead} />
      </span>
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpen}
          aria-haspopup={inPane ? undefined : 'dialog'}
          aria-current={inPane && selected ? 'true' : undefined}
          className="block w-full truncate text-left text-md font-bold uppercase text-ink after:absolute after:inset-0 after:rounded-row after:content-['']"
        >
          {lead.name}
        </button>
        <LeadPills
          lead={lead}
          ladder={ladder}
          // *Milik Rina Wijaya* on a lead that is not the reader's (P19.9-T1 AC-4): a leader's card under *Tim*.
          owner={nameOwner && !mine && lead.owner?.name ? t.list.ownedBy({ name: lead.owner.name }) : null}
          proposal={pill}
          // P19.39 (ADR-0298 §6; R8): *Financial Needs Analysis · <date>* on the owner's own lead; tapping it reopens the result.
          extra={canReadFna && mine && lead.fna ? (
            <Link
              href={fnaLeadHref(lead.id, 'hasil')}
              data-lead-fna=""
              aria-label={fnaWords.pillOpen({ who: lead.name })}
              className="relative z-[1] inline-flex min-h-6 min-w-0 max-w-full items-center gap-1 rounded-pill bg-hover-row px-2 py-px text-xs font-semibold text-navy hover:underline"
            >
              <LineIcon name="ti-compass" className="h-3 w-3 shrink-0" />
              <span className="min-w-0 truncate">{fnaWords.pill({ date: formatShortDay(dayInZone(OFFICE_TIME_ZONE, new Date(lead.fna.savedAt)), {}, figures) })}</span>
            </Link>
          ) : null}
          className="mt-1"
        />
        <LeadNextAction lead={lead} today={today} />
      </div>
      {offerProposal && (
        <Link
          href={newProposalHref(lead.id)}
          aria-label={t.list.makeProposalFor({ who: lead.name })}
          title={t.list.makeProposal}
          data-make-proposal={lead.id}
          className="relative z-[1] flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-hover-row text-navy">
            <LineIcon name="document" className="h-[18px] w-[18px]" />
          </span>
        </Link>
      )}
      <LeadContactButtons lead={lead} channels={['whatsapp']} size={36} onSaved={onSaved} />
    </li>
  );
}

/**
 * **The card's next-action line** (UI-105): the date — *Hari ini*, red when late — and the note, or *Isi tindakan* /
 * *Isi tanggal* in red when there is none. *Since P19.38 (ADR-0297 §3; R2 ①: "lead cards in the same design as /leads")*
 * its own export, so the proposal's lead picker draws the very line this card does.
 */
export function LeadNextAction({ lead, today }: { lead: Pick<Lead, 'flags' | 'nextActionDate' | 'nextActionNote'>; today: string }) {
  const t = useMessages(leadsMessages);
  const figures = useFigureLanguage();
  const state = nextActionState(lead, today);
  const late = state === 'overdue';
  const day = lead.nextActionDate
    ? state === 'today' ? t.list.nextActionToday
      : formatShortDay(lead.nextActionDate, { year: lead.nextActionDate.slice(0, 4) !== today.slice(0, 4) }, figures)
    : null;
  return (
    <p
      data-next-action={state}
      className={cn('mt-1 flex min-w-0 items-center gap-1.5 text-base', late || state === 'missing' ? 'text-signal-red' : 'text-pill-grey-ink')}
    >
      <LineIcon name={day ? 'calendar' : 'calendarPlus'} className="h-4 w-4 shrink-0" />
      {day ? (
        <>
          <strong className={cn('shrink-0 font-semibold', !late && 'text-ink')}>{day}</strong>
          {late && <span className="sr-only">, {t.list.overdue}</span>}
          {lead.nextActionNote && <span className="min-w-0 truncate">{lead.nextActionNote}</span>}
        </>
      ) : (
        <>
          <strong className="shrink-0 font-semibold">{lead.nextActionNote ? t.list.fillDate : t.list.fillAction}</strong>
          {lead.nextActionNote && <span className="min-w-0 truncate text-pill-grey-ink">{lead.nextActionNote}</span>}
        </>
      )}
    </p>
  );
}

/**
 * **A lead's type and stage, as two pills** (UI-105): *Sales* or *Recruit* in the type's tint — *No type yet* in grey —
 * and the stage in its ladder's tone (`stageTone`), a stage the office retired by its code. The card's line, and the
 * pane's head under the NAME (UI-116). **On the card, whose lead it is** when it is not the reader's (P19.9-T1 AC-4;
 * ADR-0232): *Milik Rina Wijaya*, in grey words at the line's end — no pill, so it is never read as a status.
 *
 * **A small muted *›* between the two** (P19.11-T3 AC-3; UX-9: *Sales › Approved, not paid*), hidden from a screen
 * reader, and only where both are drawn. It travels with the stage: the two are one unit of the line, so a stage that
 * wraps takes its *›* to the next line rather than leaving it at the end of this one.
 */
export function LeadPills({ lead, ladder, owner = null, proposal = null, extra = null, className }: {
  lead: Pick<Lead, 'type' | 'statusCode'>;
  ladder: readonly LeadStatusRow[];
  /** *Milik {nama}* (P19.9-T1 AC-4), the card's, on a lead that is not the reader's; `null` draws nothing. */
  owner?: string | null;
  /** The card's proposal pill, *"PRUWell Medical +1"* (P19.14-T4 AC-1; ADR-0257 §1); `null` draws nothing. */
  proposal?: string | null;
  /** A further pill after the proposal's — the card's *Financial Needs Analysis · <date>* (P19.39; ADR-0298 §6). */
  extra?: ReactNode;
  className?: string;
}) {
  const t = useMessages(leadsMessages);
  const stage = ladder.find((s) => s.code === lead.statusCode)?.label ?? (lead.statusCode ? t.retired({ code: lead.statusCode }) : null);
  return (
    <div className={cn(className, 'flex flex-wrap items-center gap-1.5')}>
      {lead.type ? (
        <span
          className={cn(
            'inline-flex items-center rounded-pill px-2 py-px text-xs font-semibold',
            lead.type === 'sales' ? 'bg-primary/[0.12] text-primary-ink' : 'bg-lavender/20 text-navy',
          )}
        >
          {t.types[lead.type]}
        </span>
      ) : (
        <TonePill tone="grey">{t.noType}</TonePill>
      )}
      {stage && (
        <span data-lead-stage="" className="inline-flex min-w-0 max-w-full items-center gap-1.5">
          <span aria-hidden="true" data-pill-separator="" className="shrink-0 text-xs font-semibold leading-5 text-muted">›</span>
          <TonePill tone={stageTone(ladder, lead.statusCode)} className="min-w-0 max-w-full shrink truncate">{stage}</TonePill>
        </span>
      )}
      {proposal && (
        <span data-lead-proposal="" className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-pill bg-hover-row px-2 py-px text-xs font-semibold text-navy">
          <LineIcon name="document" className="h-3 w-3 shrink-0" />
          <span className="sr-only">{t.list.proposalPill}: </span>
          <span className="min-w-0 truncate">{proposal}</span>
        </span>
      )}
      {extra}
      {owner && <span data-lead-owner="" className="min-w-0 max-w-full truncate text-xs font-semibold leading-5 text-muted">{owner}</span>}
    </div>
  );
}
