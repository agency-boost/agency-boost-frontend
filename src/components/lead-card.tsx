'use client';

import dynamic from 'next/dynamic';
import { useState, type ReactNode } from 'react';
import { LeadContactButtons } from '@/components/contact-buttons';
import { PotensiBadge } from '@/components/potensi-switch';
import { LineIcon } from '@/components/ui/line-icon';
import { Avatar } from '@/components/ui/avatar';
import { TonePill, type PillTone } from '@/components/ui/tone-pill';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { leadToolsMessages } from '@/i18n/messages/lead-tools';
import { leadsMessages } from '@/i18n/messages/leads';
import { cn } from '@/lib/cn';
import { dayInZone, formatShortDay, OFFICE_TIME_ZONE } from '@/lib/format';
import { nextActionState, type Lead } from '@/lib/leads';
import { useCan, useSession } from '@/lib/session';
import type { LeadStatusRow } from '@/lib/tenant-config';
import { useTenantConfig } from '@/lib/tenant-config-cache';

/**
 * **The document icon's sheet, loaded on the tap** (P19.43-T2; the bundle, `performance-and-scale.md`): every list of lead
 * cards — Leads, Home, the Summary, a coachee's *Leads* — draws the icon and never the sheet until it is tapped.
 */
const LeadToolsSheet = dynamic(() => import('@/components/lead-tools').then((m) => m.LeadToolsSheet), { ssr: false });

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
 * **Always three rows** (P19.43-T2 AC-1; ADR-0303 §2; §4.1 (2 Dec), agreed 2 Dec): the NAME · *Sales › stage* **on one
 * line** (the stage truncated, never wrapped onto a line of its own) · the follow-up date and its note. No product name,
 * no count, no word about an analysis or a proposal: the proposal pill (ADR-0257 §1) and the *Financial Needs Analysis ·
 * <date>* pill (ADR-0298 §6) are gone.
 *
 * **One document icon before WhatsApp** (§4.1): a round 30px icon, an orange line on the orange tint, in a 44px target —
 * **only when the lead has a Financial Needs Analysis or at least one proposal**, draft or sent, which the server answers
 * on the reader's own lead alone; named ***Financial Needs Analysis & Proposal***. It opens the sheet of both
 * (`LeadToolsSheet`). It replaces the *Buat proposal* shortcut every Sales lead wore (ADR-0257 §2). A lead with neither
 * shows WhatsApp only, which keeps its place at the right edge.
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
  const tools = useMessages(leadToolsMessages);
  const canReadProposals = useCan('proposal:read');
  const canReadFna = useCan('fna:read');
  const [toolsOpen, setToolsOpen] = useState(false);
  const ladder = given ?? config?.leadPipelines.find((p) => p.pipeline === lead.type)?.statuses ?? [];
  const mine = lead.ownerMembershipId === me?.membership?.membershipId;
  /*
   * P19.43-T2 AC-2 (§4.1): the icon only on the reader's own lead that has an analysis or a proposal (draft or sent), and
   * only for a reader who may open the section that holds it.
   */
  const hasTools = mine && ((canReadFna && !!lead.fna) || (canReadProposals && (lead.proposals?.count ?? 0) > 0));
  const stageLabel = ladder.find((s) => s.code === lead.statusCode)?.label
    ?? (lead.statusCode ? t.retired({ code: lead.statusCode }) : t.sheet.noStage);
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
          oneLine
          className="mt-1"
        />
        <LeadNextAction lead={lead} today={today} />
      </div>
      {hasTools && (
        <button
          type="button"
          onClick={() => setToolsOpen(true)}
          aria-haspopup="dialog"
          aria-label={tools.icon}
          title={tools.icon}
          data-lead-tools-icon={lead.id}
          className="relative z-[1] -mr-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
        >
          <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-primary-50 text-primary-ink">
            <LineIcon name="document" className="h-4 w-4" />
          </span>
        </button>
      )}
      <LeadContactButtons lead={lead} channels={['whatsapp']} size={36} onSaved={onSaved} />
      {toolsOpen && (
        <LeadToolsSheet
          open
          lead={lead}
          meta={t.sheet.meta({ stage: stageLabel, type: lead.type ? t.types[lead.type] : t.noType })}
          onClose={() => setToolsOpen(false)}
        />
      )}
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
export function LeadPills({ lead, ladder, owner = null, oneLine = false, extra = null, className }: {
  lead: Pick<Lead, 'type' | 'statusCode'>;
  ladder: readonly LeadStatusRow[];
  /** *Milik {nama}* (P19.9-T1 AC-4), the card's, on a lead that is not the reader's; `null` draws nothing. */
  owner?: string | null;
  /**
   * **One line, never two** (P19.43-T2 AC-1; §4.1 (2 Dec): *"Sales › stage, on one line"*): the card's — the type pill
   * whole, the stage and *Milik …* truncated to the room left, so the card stays three rows. The pane's head wraps.
   */
  oneLine?: boolean;
  /** A further pill after the stage's. */
  extra?: ReactNode;
  className?: string;
}) {
  const t = useMessages(leadsMessages);
  const stage = ladder.find((s) => s.code === lead.statusCode)?.label ?? (lead.statusCode ? t.retired({ code: lead.statusCode }) : null);
  return (
    <div
      data-lead-pills={oneLine ? 'one-line' : undefined}
      className={cn(className, 'flex min-w-0 items-center gap-1.5', oneLine ? 'flex-nowrap overflow-hidden' : 'flex-wrap')}
    >
      {lead.type ? (
        <span
          className={cn(
            'inline-flex shrink-0 items-center rounded-pill px-2 py-px text-xs font-semibold',
            lead.type === 'sales' ? 'bg-primary/[0.12] text-primary-ink' : 'bg-lavender/20 text-navy',
          )}
        >
          {t.types[lead.type]}
        </span>
      ) : (
        <TonePill tone="grey" className="shrink-0">{t.noType}</TonePill>
      )}
      {stage && (
        <span data-lead-stage="" className="inline-flex min-w-0 max-w-full shrink items-center gap-1.5">
          <span aria-hidden="true" data-pill-separator="" className="shrink-0 text-xs font-semibold leading-5 text-muted">›</span>
          <TonePill tone={stageTone(ladder, lead.statusCode)} className="min-w-0 max-w-full shrink truncate">{stage}</TonePill>
        </span>
      )}
      {extra}
      {owner && <span data-lead-owner="" className="min-w-0 max-w-full shrink truncate text-xs font-semibold leading-5 text-muted">{owner}</span>}
    </div>
  );
}
