'use client';

import { useEffect, useState } from 'react';
import { InviteQr } from '@/components/ui/invite-qr';
import { LineIcon } from '@/components/ui/line-icon';
import { linkTail, MiddleEllipsis } from '@/components/ui/middle-ellipsis';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { Toast, useToast } from '@/components/ui/toast';
import { useMessages } from '@/i18n/language-provider';
import { confirmationMessages } from '@/i18n/messages/confirmations';
import { inviteShareMessages } from '@/i18n/messages/invite-share';
import { uiMessages } from '@/i18n/messages/ui';
import { cn } from '@/lib/cn';

/**
 * **The invite share block** (UI V1, Phase 18.11 T9: UI-084, UI-090; D-08, D-22) — a leader's link and the ways to hand it
 * on: *Salin tautan*, the QR, and WhatsApp. Built once for User Management's *Undang seseorang* and for New Hires'
 * *+ Tambah agent* modal (UI-024, T6), which reuses it.
 *
 * **Link-only since P19.32-T1** (ADR-0291 §1; OD-490; the 24 November brief's R1 and open question 2): *Kode leader* and
 * *Salin kode* are gone — nobody types a code, so a code to copy serves nothing. The code stays in the link, and the
 * link's middle is what is cut on one line, never the code (`linkTail`).
 *
 * - **`variant="page"`** (UI-084, *Add New Agents*): **below 768px** one row of pill buttons — *Salin tautan* · *QR* —
 *   with the round green WhatsApp at the end; the link is not shown (*Salin tautan* copies it) and *QR* opens a sheet.
 *   **From 768px** the link · WhatsApp · the QR tile in one row, the copy a pill button (≥ 36px; 44px on a tablet).
 * - **`variant="modal"`** (UI-024's centred modal): three equal buttons — the QR drawn inline under them.
 * - **A copy that worked toasts** *Tersalin ✓* (UI-090) through the shell's toast — above the tab bar on a phone,
 *   bottom-right on a desktop (UI-070) — or the caller's words (`copiedLink`: New Hires' *Tautan disalin*). **A copy the
 *   browser refused** shows the link, selectable, and the shared sentence to copy it by hand.
 * - **WhatsApp opens `https://wa.me/?text=<the link>`** — the reader picks the chat; `whatsAppText` replaces the text.
 */
export function InviteShareBlock({
  code,
  link,
  variant = 'page',
  copiedLink,
  whatsAppText,
  className,
}: {
  /** The leader's code, *AGUS01*, as stored: never drawn (OD-490), only kept whole when the link is cut. */
  code: string;
  /** The invite link the code makes, as the server sends it. */
  link: string;
  variant?: 'page' | 'modal';
  /** The toast once the link is copied; *Tersalin ✓* when absent (UI-090). */
  copiedLink?: string;
  /** Retired with *Salin kode* (OD-490); accepted so a caller need not change. */
  copiedCode?: string;
  /** What WhatsApp's message says; the link alone when absent (UI-084). */
  whatsAppText?: string;
  className?: string;
}) {
  const t = useMessages(inviteShareMessages);
  const confirmed = useMessages(confirmationMessages);
  const copyWords = useMessages(uiMessages).copy;
  const { toast, show } = useToast();
  const [failed, setFailed] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  // The fallback stays long enough to select the text, then goes.
  useEffect(() => {
    if (!failed) return;
    const timer = setTimeout(() => setFailed(false), 8000);
    return () => clearTimeout(timer);
  }, [failed]);

  async function copy() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('no clipboard');
      await navigator.clipboard.writeText(link);
      setFailed(false);
      show(copiedLink ?? confirmed.copied);
    } catch {
      setFailed(true);
    }
  }

  const whatsApp = `https://wa.me/?text=${encodeURIComponent(whatsAppText ?? link)}`;
  const pill = cn(
    'inline-flex h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-pill border border-line bg-card px-2.5 text-md font-semibold text-navy',
    'hover:bg-hover-row focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus-ring md:px-3.5 lg:h-9',
  );
  const copyLink = (
    <button type="button" className={pill} onClick={() => void copy()}>
      <LineIcon name="link" className="h-4 w-4 max-md:hidden" />
      {t.copyLink}
    </button>
  );
  const whatsAppButton = (round: string) => (
    <a
      href={whatsApp}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t.whatsApp}
      data-channel="whatsapp"
      className={cn('flex shrink-0 items-center justify-center rounded-full bg-whatsapp text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus-ring', round)}
    >
      <LineIcon name="whatsapp" className="h-5 w-5" />
    </a>
  );
  const fallback = failed && (
    <div role="status" className="mt-2">
      <p className="select-all break-all text-md font-semibold text-navy">{link}</p>
      <p className="mt-0.5 text-sm text-alert">{copyWords.failed}</p>
    </div>
  );

  if (variant === 'modal') {
    return (
      <div data-invite-share="modal" className={className}>
        <p className="text-sm text-muted">{t.linkLabel}</p>
        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          {copyLink}
          <button type="button" className={pill} aria-expanded={qrOpen} aria-label={qrOpen ? t.hideQr : t.showQr} onClick={() => setQrOpen((o) => !o)}>
            {t.qr}
          </button>
          <a
            href={whatsApp}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t.whatsApp}
            data-channel="whatsapp"
            className={pill}
          >
            <LineIcon name="whatsapp" className="h-5 w-5 text-whatsapp" />
            <span className="max-sm:sr-only">{t.whatsAppShort}</span>
          </a>
        </div>
        {qrOpen && (
          <div className="mt-2.5 flex flex-col items-center gap-1.5 rounded-row bg-base p-3 text-sm text-muted">
            <InviteQr url={link} size={150} />
            <span>{t.scanToJoin}</span>
          </div>
        )}
        {fallback}
        <Toast toast={toast} />
      </div>
    );
  }

  return (
    <div data-invite-share="page" className={className}>
      {/* Below 768px (UI-084): one row of pills and WhatsApp; the link behind *Salin tautan*, the QR in a sheet. */}
      <div className="md:hidden" data-testid="invite-share-phone">
        <div className="flex items-center gap-1.5">
          {copyLink}
          <button type="button" className={cn(pill, 'min-w-11')} aria-label={t.showQr} aria-haspopup="dialog" onClick={() => setQrOpen(true)}>
            {t.qr}
          </button>
          {whatsAppButton('ml-auto h-11 w-11')}
        </div>
      </div>

      {/*
        * From 768px (UI-084): link · WhatsApp · the QR tile in one row. **The link on one line, cut in its middle, its code
        * never split** (P19.1-T1 AC-5; UI-124): the whole of it is what *Salin tautan* copies, what a screen reader says
        * and the tooltip.
        */}
      <div className="flex items-end gap-6 max-md:hidden" data-testid="invite-share-wide">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted">{t.linkLabel}</p>
          <p className="mb-2 mt-0.5 min-w-0 text-md text-ink"><MiddleEllipsis text={link} tail={linkTail(link, code)} /></p>
          {copyLink}
        </div>
        {whatsAppButton('h-11 w-11 lg:h-9 lg:w-9')}
        <div className="self-center">
          <InviteQr url={link} />
        </div>
      </div>

      {fallback}

      <ResponsiveSheet open={qrOpen} title={t.scanToJoin} onClose={() => setQrOpen(false)}>
        <div className="flex justify-center py-2">
          <InviteQr url={link} size={240} />
        </div>
      </ResponsiveSheet>
      <Toast toast={toast} />
    </div>
  );
}
