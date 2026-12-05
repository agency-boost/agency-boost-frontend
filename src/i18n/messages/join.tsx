import { defineMessages, type MessagesOf } from '@/i18n/catalogue';
import { kept } from '@/i18n/kept';

/**
 * **`/join`** (P18.10-T4, public and account; `functional/org-hierarchy.md`, *Invites*, *Redemption*, *Accepting an
 * invite*): a leader's link or QR, and a leader's invite to one person, read before anybody signs in — for somebody
 * signed out, with no office, or already in one. **Link-only since P19.32-T1** (ADR-0291 §1; UI-219 (24 Nov)): the code
 * field, its hint and *Use a different code* are gone, with every word that named a code.
 *
 * **English is the source**, word for word as the page wrote it. The Indonesian is the approved glossary's — the two
 * titles (§A.2: *Bergabung ke KPM*, *Bergabung ke tim leader Anda*), *Terima dan bergabung*, *Masuk* (§B.1), *Kode
 * agen*, *Tanggal bergabung* (§B.4), *office* is *KPM* and *reports to* *melapor ke* (§B.9), *link* *tautan* (§B.0 rule
 * 6) — with what it lacked proposed in the glossary for approval's §B.10 (*Kode undangan*, *Kembali ke halaman kerja
 * Anda* …). **Kept** (§A): *KPM*, *leader*.
 *
 * **Typed content stays as typed**: the office's label (*Prudential — KPM 0417 · BSD City Branch*, the server's), a
 * leader's name, an office's code and branch, a company's name, an agent code, the server's refusals. **A figure is
 * never a message's**: the invite's join date is written by the page in the figures' language and passed in.
 *
 * @moved app/join/
 */

const en = {
  /**
   * **A leader's link** (P19.32-T1; ADR-0291 §1; UI-219, UI-220 (24 Nov)): **link-only** — no code field anywhere. It opens
   * on who invites, signed out, with *Create an account & join* and *Sign in*; a link that opens nothing says so in plain
   * words, never a code.
   */
  link: {
    title: 'Join an office',
    invitedBy: 'You are invited by',
    create: 'Create an account & join',
    signIn: 'Already have an account? Sign in',
    alreadyIn: 'You are already in an office, so this invite is not for you.',
    alreadyInLine: 'Moving between offices is not something you do to yourself — ask whoever administers yours.',
    backToWork: 'Back to your work',
    checking: 'Checking your link…',
    joining: 'Joining…',
    accept: 'Accept and join',
    /** UI-220 (24 Nov), Appendix A: the only words a dead link gets. */
    deadTitle: 'This link is no longer valid',
    deadLine: 'Ask your leader for a new link.',
  },
  /** A leader's invite to one person (P18.8-T3 AC-4, ADR-0170 §3, §4), drawn as a leader's link is since P19.32-T1. */
  invite: {
    title: 'Join your leader’s team',
    accept: 'Accept and join',
    accepting: 'Joining…',
    signIn: 'Sign in to accept',
    checking: 'Checking your invite…',
  },
};

const id: MessagesOf<typeof en> = {
  link: {
    title: `Bergabung ke ${kept('KPM')}`,
    invitedBy: 'Anda diundang oleh',
    create: 'Buat akun & bergabung',
    signIn: 'Sudah punya akun? Masuk',
    alreadyIn: `Anda sudah tergabung di ${kept('KPM')}, jadi undangan ini bukan untuk Anda.`,
    alreadyInLine: `Pindah antar-${kept('KPM')} tidak dapat Anda lakukan sendiri — minta kepada pengelola ${kept('KPM')} Anda.`,
    backToWork: 'Kembali ke halaman kerja Anda',
    checking: 'Memeriksa tautan…',
    joining: 'Sedang bergabung…',
    accept: 'Terima dan bergabung',
    deadTitle: 'Tautan tidak berlaku',
    deadLine: `Minta tautan baru ke ${kept('leader')} Anda.`,
  },
  invite: {
    title: `Bergabung ke tim ${kept('leader')} Anda`,
    accept: 'Terima dan bergabung',
    accepting: 'Sedang bergabung…',
    signIn: 'Masuk untuk menerima',
    checking: 'Memeriksa undangan Anda…',
  },
};

export const joinMessages = defineMessages({ en, id });
