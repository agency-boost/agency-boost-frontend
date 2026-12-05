import { defineMessages, type MessagesOf } from '@/i18n/catalogue';

/**
 * ***Tanya Boost*** (P19.40-T3; ADR-0299 §5; R10; UI-261 (26 Nov); the stop motion's section C). **The Indonesian is the
 * source**: *Tanya Boost*, *Halo RINA!*, *Mau tanya apa hari ini?*, *Ketik pertanyaan*; the rest is ours in its idiom
 * (parity L-243). Boost's answers are the server's, in Bahasa Indonesia (OD-585). The English is ours.
 */
const en = {
  title: 'Ask Boost',
  button: 'Ask Boost',
  hello: ({ name }: { name: string }) => `Hi ${name}!`,
  helloLine: 'What would you like to ask today?',
  suggested: 'Suggested questions',
  placeholder: 'Type a question',
  inputLabel: 'Your question',
  send: 'Send',
  typing: 'Boost is typing',
  you: 'You',
  boost: 'Boost',
  source: 'Source',
  failed: 'Boost could not answer just now. Try again.',
  conversation: 'Conversation with Boost',
};

const id: MessagesOf<typeof en> = {
  title: 'Tanya Boost',
  button: 'Tanya Boost',
  hello: ({ name }) => `Halo ${name}!`,
  helloLine: 'Mau tanya apa hari ini?',
  suggested: 'Pertanyaan yang bisa dicoba',
  placeholder: 'Ketik pertanyaan',
  inputLabel: 'Pertanyaan Anda',
  send: 'Kirim',
  typing: 'Boost sedang mengetik',
  you: 'Anda',
  boost: 'Boost',
  source: 'Sumber',
  failed: 'Boost belum bisa menjawab sekarang. Coba lagi.',
  conversation: 'Percakapan dengan Boost',
};

export const tanyaBoostMessages = defineMessages({ en, id });
