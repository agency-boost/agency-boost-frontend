import { defineMessages, type MessagesOf } from '@/i18n/catalogue';
import { kept } from '@/i18n/kept';

/**
 * **A lead's *Financial Needs Analysis & Proposal*** (P19.43-T2, T3; ADR-0303 §2, §3; §4.1–§4.3
 * (2 Dec)): the round document icon on the lead card, the bottom sheet it opens, and the same two sections the lead sheet
 * draws above *Riwayat*. An area of its own (the bundle): the card loads only the icon's
 * name, and the sheet's words arrive with the sheet, on the tap.
 *
 * The words are the package's mockups' (the 2 December leads fna proposal mockup, the 2 December prototype proposal fna leads mockup).
 * ***Financial Needs Analysis* is always written in full and kept** (ADR-0290 §6; §4.4 (2 Dec): *"never 'FNA'"*), and so
 * are *Proposal* and the ladder's three layers. **A message never writes a figure**: the caller writes the date and the
 * premium, in the figures' language.
 */
const en = {
  /** The card's icon: its accessible name and tooltip (§4.1: *"Financial Needs Analysis & Proposal"*). */
  icon: `${kept('Financial Needs Analysis')} & Proposal`,
  close: 'Close',
  fna: {
    heading: kept('Financial Needs Analysis'),
    /** *Laporan 1 Des 2026*. */
    report: ({ date }: { date: string }) => `Report ${date}`,
    /** *Tangga 2 dari 5 · Foundation*. */
    step: ({ n, layer }: { n: number; layer: string }) => `Step ${n} of 5 · ${layer}`,
    allDone: ({ layer }: { layer: string }) => `All five steps in place · ${layer}`,
    layers: { foundation: kept('Foundation'), growth: kept('Growth'), freedom: kept('Freedom') },
    none: 'No analysis for this lead yet.',
    add: 'New analysis',
    draft: 'Draft · not saved yet', resume: 'Continue',
  },
  proposals: {
    heading: 'Proposal',
    seeAll: ({ n }: { n: number }) => `See all (${n})`,
    none: 'No proposal for this lead yet.',
    add: 'Make a proposal',
    loading: 'Loading the proposals…',
    draft: 'Draft',
    sent: 'Sent',
    /** *Rp 6.138.000 / tahun*: the figure is the caller's. */
    per: { monthly: 'month', quarterly: '3 months', semiannual: '6 months', annual: 'year', single: 'once' },
  },
};

const id: MessagesOf<typeof en> = {
  icon: `${kept('Financial Needs Analysis')} & Proposal`,
  close: 'Tutup',
  fna: {
    heading: kept('Financial Needs Analysis'),
    report: ({ date }) => `Laporan ${date}`,
    step: ({ n, layer }) => `Tangga ${n} dari 5 · ${layer}`,
    allDone: ({ layer }) => `Kelima tangga sudah terpenuhi · ${layer}`,
    layers: { foundation: kept('Foundation'), growth: kept('Growth'), freedom: kept('Freedom') },
    none: 'Belum ada analisa untuk lead ini.',
    add: 'Analisa baru',
    draft: 'Draft · belum disimpan', resume: 'Lanjutkan',
  },
  proposals: {
    heading: 'Proposal',
    seeAll: ({ n }) => `Lihat semua (${n})`,
    none: 'Belum ada proposal untuk lead ini.',
    add: 'Buat proposal',
    loading: 'Memuat proposal…',
    draft: 'Draf',
    sent: 'Terkirim',
    per: { monthly: 'bulan', quarterly: '3 bulan', semiannual: '6 bulan', annual: 'tahun', single: 'sekali bayar' },
  },
};

export const leadToolsMessages = defineMessages({ en, id });
