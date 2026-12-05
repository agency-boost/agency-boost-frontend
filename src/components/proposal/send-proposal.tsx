'use client';

import { useState } from 'react';
import { PhoneNumberSheet } from '@/components/phone-number-sheet';
import { useToast } from '@/components/ui/toast';
import { useMessages } from '@/i18n/language-provider';
import { proposalFlowMessages } from '@/i18n/messages/proposal-flow';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { readLead, type Lead } from '@/lib/leads';
import { saveLeadPhone, whatsAppHref } from '@/lib/phone-number';
import { firstNameOf, sendProposal, type Proposal, type SentProposal } from '@/lib/proposals';
import { useSession } from '@/lib/session';

/** A tab opened inside the tap — a browser blocks one opened after a wait — that never reaches back into the app. */
function openBlank(): Window | null {
  const tab = typeof window !== 'undefined' && typeof window.open === 'function' ? window.open('about:blank', '_blank') : null;
  if (tab) tab.opener = null;
  return tab;
}

/**
 * ***Kirim*** (P19.38-T3 AC-2; ADR-0297 §7; R2 *Send*, case 2c): WhatsApp to the lead's number with the PDF and a
 * prefilled message — *"Halo Pak Budi, ini proposal PRUCinta yang kita bahas. Ada pertanyaan, kabari saya ya. – Rina"*.
 *
 * - **On a phone that shares files** (`navigator.canShare({ files })`): the share sheet with the PDF itself and the
 *   message, opened while the tap is still a tap — so the file is fetched before (the PDF screen holds it). Shared,
 *   the proposal is sent (`POST …/send`); cancelled, nothing changes.
 * - **Elsewhere**: `wa.me/62…?text=` with the message and **a short link to the PDF** (`link: true`), the tab opened at
 *   once and pointed once the link is in.
 * - **No number on the lead**: ***Isi nomor WhatsApp*** first (D-22), and WhatsApp opens once it is saved.
 *
 * After it, the proposal is ***Terkirim*** and the toast says *"Terkirim ke {NAME}"*. AgencyBoost sends nothing itself.
 */

const HONORIFIC = /^(pak|bapak|bpk\.?|bu|ibu)\s+/i;

/** **The greeting's name**: the lead's own *Pak* / *Ibu* kept, else one by the insured's gender where the lead is insured. */
export function greetingName(proposal: Pick<Proposal, 'client' | 'insured'>): string {
  const name = proposal.client.name.trim();
  const first = firstNameOf(name);
  const own = HONORIFIC.exec(name)?.[1]?.toLowerCase();
  const pretty = first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
  if (own) return `${own.startsWith('i') || own === 'bu' ? 'Bu' : 'Pak'} ${pretty}`;
  const gender = proposal.insured?.relation === 'client' ? proposal.insured.gender : proposal.client.gender;
  return gender === 'male' ? `Pak ${pretty}` : gender === 'female' ? `Bu ${pretty}` : pretty;
}

/** Whether this browser can share the file itself (Web Share with files). */
export function canShareFile(file: File | null): boolean {
  return !!file && typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
}

export interface SendState {
  sending: boolean;
  error: ApiError | null;
}

/**
 * **The send, for the PDF screen and for a *Terkirim* row**: `send(proposal, file)` — `file` the PDF already fetched (the
 * PDF screen's), or `null` (a row: the short link). `write` pins the call to the version the screen holds.
 */
export function useSendProposal(write: (run: (version: number) => Promise<SentProposal>) => Promise<SentProposal | null>) {
  const t = useMessages(proposalFlowMessages).send;
  const { me } = useSession();
  const { show } = useToast();
  const [state, setState] = useState<SendState>({ sending: false, error: null });
  const [asking, setAsking] = useState<{ lead: Lead; proposal: Proposal } | null>(null);

  const messageOf = (proposal: Proposal) => t.message({
    greeting: t.greeting({ name: greetingName(proposal) }),
    products: proposal.items.map((item) => item.name).join(' & '),
    agent: me?.user.fullName ? firstNameOf(me.user.fullName) : '',
  });

  /** The short link's way: the tab opened now, pointed at `wa.me` once the proposal is sent and its link is in. */
  const byLink = async (proposal: Proposal, phone: string, tab: Window | null) => {
    const sent = await write((version) => sendProposal(proposal.id, version, true));
    if (!sent) { tab?.close(); return null; }
    const text = `${messageOf(sent)}${sent.link ? `\n${sent.link.url}` : ''}`;
    const href = whatsAppHref(phone, text);
    if (href) {
      if (tab) tab.location.href = href;
      else window.location.assign(href);
    }
    return sent;
  };

  const send = async (proposal: Proposal, file: File | null) => {
    if (state.sending) return;
    setState({ sending: true, error: null });
    try {
      if (canShareFile(file)) {
        // The share sheet, inside the tap: the file and the message; the proposal is sent once it was shared.
        try {
          await navigator.share({ files: [file!], text: messageOf(proposal) });
        } catch (err) {
          if ((err as Error)?.name === 'AbortError') return;
          throw err;
        }
        const sent = await write((version) => sendProposal(proposal.id, version, false));
        if (sent) show(t.sent({ who: proposal.client.name.toUpperCase() }));
        return;
      }
      const tab = openBlank();
      const lead = await readLead(proposal.leadId);
      const phone = lead.contact?.phone ?? null;
      if (!phone) {
        tab?.close();
        setAsking({ lead, proposal });
        return;
      }
      const sent = await byLink(proposal, phone, tab);
      if (sent) show(t.sent({ who: proposal.client.name.toUpperCase() }));
    } catch (err) {
      setState({ sending: false, error: toDisplayError(err) });
      return;
    } finally {
      setState((s) => ({ ...s, sending: false }));
    }
  };

  /** ***Isi nomor WhatsApp*** (D-22), when the lead has no number: saved on the lead, then WhatsApp as above. */
  const phoneSheet = (
    <PhoneNumberSheet
      open={asking !== null}
      name={asking?.lead.name ?? ''}
      phone={asking?.lead.contact?.phone ?? null}
      then={null}
      onClose={() => setAsking(null)}
      onSave={async (phone) => {
        if (!asking) return phone;
        const saved = await saveLeadPhone(asking.lead, phone);
        return saved.contact?.phone ?? phone;
      }}
      onSaved={(stored) => {
        const pending = asking;
        setAsking(null);
        if (!pending) return;
        const tab = openBlank();
        void byLink(pending.proposal, stored, tab).then((sent) => {
          if (sent) show(t.sent({ who: pending.proposal.client.name.toUpperCase() }));
        });
      }}
    />
  );

  return { send, state, phoneSheet };
}
