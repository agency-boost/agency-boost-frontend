import { defineMessages, type MessagesOf } from '@/i18n/catalogue';

/**
 * **The invite's share block** (UI V1, Phase 18.11 T9; UI-084, UI-090 — and UI-024's *+ Tambah agent* modal on New
 * Hires, T6, which reuses it): a leader's link, *Salin tautan*, the QR and WhatsApp (`components/invite-share-block.tsx`).
 * **Link-only since P19.32-T1** (ADR-0291 §1; OD-490): *Kode leader*, *Salin kode* and the code under the QR are gone.
 *
 * **English is the source.** The Indonesian is the report's (Appendix A: *Kode leader*, *Tautan undangan* in sentence
 * case, *Salin tautan*, *Salin kode*, *QR*; the New Hires mockup's *Pindai untuk bergabung*) and the approved glossary's
 * (§B.1 *Salin tautan*); *QR* and *WhatsApp* read alike in both (§B.10, proposed). **Kept** (§A): *leader*. The code and
 * the link are shown as they are.
 *
 * @moved components/invite-share-block.tsx
 */
const en = {
  linkLabel: 'Invite link',
  copyLink: 'Copy link',
  /** The QR button's words, and what it does for a screen reader. */
  qr: 'QR',
  showQr: 'Show the QR code',
  hideQr: 'Hide the QR code',
  /** The QR's sheet: its title. */
  scanToJoin: 'Scan to join',
  /** The round green button. */
  whatsApp: 'Share the invite on WhatsApp',
  /** The modal's fourth button, under its icon. */
  whatsAppShort: 'WhatsApp',
};

const id: MessagesOf<typeof en> = {
  linkLabel: 'Tautan undangan',
  copyLink: 'Salin tautan',
  qr: 'QR',
  showQr: 'Tampilkan kode QR',
  hideQr: 'Sembunyikan kode QR',
  scanToJoin: 'Pindai untuk bergabung',
  whatsApp: 'Bagikan undangan lewat WhatsApp',
  whatsAppShort: 'WhatsApp',
};

export const inviteShareMessages = defineMessages({ en, id });
