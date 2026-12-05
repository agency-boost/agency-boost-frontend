import { defineMessages, type MessagesOf } from '@/i18n/catalogue';
import { kept } from '@/i18n/kept';

/**
 * **`/staff-invite/[token]`** — *Buat akun admin* (P19.32-T3 AC-2; ADR-0291 §4; UI-221 (24 Nov); the stop motion's
 * section C, frame 6): what an office staff member invited as a KPM's admin opens from their email. **The Indonesian is
 * the source**, the stop motion's words: *Buat akun admin*, *Nama lengkap*, *Email*, *Kata sandi*, *Konfirmasi kata
 * sandi*, *Buat akun*; a dead link *Tautan tidak berlaku* (UI-220). The English is ours. **Kept** (§A): *KPM*.
 */
const en = {
  title: 'Create your admin account',
  fullName: 'Full name',
  email: 'Email',
  password: 'Password',
  confirmPassword: 'Confirm password',
  create: 'Create account',
  creating: 'Creating…',
  checking: 'Checking your link…',
  /** A dead link's second line: the owner sent it, so the owner sends another. */
  deadLine: `Ask your ${kept('KPM')}'s owner for a new link.`,
};

const id: MessagesOf<typeof en> = {
  title: 'Buat akun admin',
  fullName: 'Nama lengkap',
  email: 'Email',
  password: 'Kata sandi',
  confirmPassword: 'Konfirmasi kata sandi',
  create: 'Buat akun',
  creating: 'Membuat…',
  checking: 'Memeriksa tautan…',
  deadLine: `Minta tautan baru ke owner ${kept('KPM')} Anda.`,
};

export const staffInviteMessages = defineMessages({ en, id });
