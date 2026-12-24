import { defineMessages, type MessagesOf } from '@/i18n/catalogue';

/**
 * ***Tanggal kode agen terbit*** (owner, 24 Dec 2026): the one field, label and verdict every add path shows — *Tambah
 * anggota*, *Tambah user*, sign-up, *Profil saya* and the member page — so the same words decide the same thing. The
 * system decides new hire or existing agent from it, never the person typing.
 */
const en = {
  label: 'Date the agent code was issued',
  optional: 'Date the agent code was issued (optional)',
  hint: 'As on the contract. The system decides new hire or existing agent from it.',
  hintOptional: 'As on the contract. Left empty, they are saved as an existing agent.',
  future: 'The date cannot be after today.',
  newHire: 'New hire.',
  newHireWhy: ({ day }: { day: number }) => `Code issued within the last 12 months. Activation 3M: day ${day} of 90.`,
  newHireWhyLate: 'Code issued within the last 12 months; its first 90 days have passed.',
  existing: 'Existing agent.',
  existingWhy: 'Code issued more than 12 months ago. Not counted in New Hires.',
};

const id: MessagesOf<typeof en> = {
  label: 'Tanggal kode agen terbit',
  optional: 'Tanggal kode agen terbit (opsional)',
  hint: 'Sesuai kontrak. Sistem menentukan rekrutan baru atau agen lama dari tanggal ini.',
  hintOptional: 'Sesuai kontrak. Jika kosong, disimpan sebagai agen lama.',
  future: 'Tanggal tidak boleh setelah hari ini.',
  newHire: 'Rekrutan baru.',
  newHireWhy: ({ day }) => `Kode terbit dalam 12 bulan terakhir. Activation 3M: hari ke-${day} dari 90.`,
  newHireWhyLate: 'Kode terbit dalam 12 bulan terakhir; 90 hari pertamanya sudah lewat.',
  existing: 'Agen lama.',
  existingWhy: 'Kode terbit lebih dari 12 bulan lalu. Tidak masuk New Hires.',
};

export const codeIssuedMessages = defineMessages({ en, id });
