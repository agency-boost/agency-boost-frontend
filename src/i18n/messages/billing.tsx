import type { ReactNode } from 'react';
import { defineMessages, type MessagesOf } from '@/i18n/catalogue';
import { kept } from '@/i18n/kept';

/**
 * ***Langganan & akses*** — `/admin/billing` (P19.23-T5; ADR-0279; *Pricing Simple*, the client's spec and mockups of
 * 17 December 2026): the two tabs, the calculator (on its tab and in a KPM's dialog), *Langganan per KPM*, and the
 * states.
 *
 * **The Indonesian is the mockups' copy, verbatim** (*Pilih atau tulis KPM baru*, *+ Tambah jumlah agent*, *tidak
 * ditagih*, *HEMAT 5%*, *Ubah*, *Diskon*, *Rekomendasi n leader*, *Pakai*, *Alasan diskon*, *Diskon dari AgencyBoost*,
 * *Hemat tahunan 5%*, *Balik modal jika 1 KPM jual tambahan*, *Simpan ke KPM*, *Kirim penawaran*, *Buat PDF*, *setelah
 * semua diskon*, *Melewati batas*, *Berakhir ≤ 30 hari*, *Ditangguhkan*, *Tambah leader*, *Perpanjang*, *Aktifkan*,
 * *Atur*); the English is the source the catalogue keeps. **Kept** (§A): *KPM*, *leader*,
 * *AgencyBoost*; *Total* and *Trial* are spelled alike. **A figure is never a message's**: every sum, percentage, count and date
 * is written by its caller in the figures' language and passed in.
 *
 * @moved app/(admin)/admin/billing/
 * @moved components/admin/billing/
 */

/** A run of words drawn bold. */
type Bold = (words: string) => ReactNode;

/** *Diskon 12,2%*, or *Diskon* alone for a Diskon too small to show as a percent (`discountPct` gives `null`). */
const withPct = (words: string, pct: string | null) => (pct ? `${words} ${pct}` : words);

const en = {
  title: 'Subscriptions & access',
  loading: 'Loading…',
  failed: 'This could not be loaded.',
  retry: 'Try again',
  close: 'Close',

  /** The two tabs (*Paket & harga* removed by Pricing Simple). */
  tabs: {
    label: 'Subscriptions & access sections',
    calculator: 'Calculator',
    kpms: `Subscriptions per ${kept('KPM')}`,
  },

  /** The one line under the tabs on *Kalkulator*. */
  intro: ({ price, pct, days }: { price: string; pct: string; days: string }) =>
    `${price} / ${kept('leader')} / month · agents free · Annual saves ${pct} · ${days}-day trial`,

  calc: {
    title: 'Price calculator',
    kpm: kept('KPM'),
    kpmPlaceholder: `Pick or type a new ${kept('KPM')}`,
    kpmOption: ({ company, leaders }: { company: string; leaders: string }) => `${company} · ${leaders} ${kept('leader')}`,
    leaders: `Number of ${kept('leader')}s`,
    agents: 'Number of agents',
    addAgents: '+ Add number of agents',
    notBilled: '(not billed)',
    period: 'Period',
    annual: 'Annual',
    sixMonths: '6 months',
    saveBadge: ({ pct }: { pct: string }) => `SAVE ${pct}`,
    dates: ({ start, end }: { start: string; end: string }) => `${start} → ${end}`,
    change: 'Change',
    changeDates: 'Change the start and end dates',
    start: 'Start',
    end: 'End',
    discount: 'Discount',
    discountPercent: 'Discount in percent',
    discountRupiah: 'Discount in rupiah, for the whole period',
    bulb: 'Show the recommended discount',
    bulbHide: 'Hide the recommended discount',
    recommendation: ({ n, pct }: { n: string; pct: string }) => `Recommendation for ${n} ${kept('leader')}s: ${pct}`,
    use: 'Use',
    decrease: ({ label }: { label: string }) => `Fewer: ${label}`,
    increase: ({ label }: { label: string }) => `More: ${label}`,
    note: 'Note',
    reason: 'Reason for the discount',
    notePlaceholder: 'Write a note (Optional)',
    errors: {
      leaders: ({ max }: { max: string }) => `Enter a whole number from 1 to ${max}.`,
      agents: ({ max }: { max: string }) => `Enter a whole number up to ${max}, or leave it empty.`,
      percent: ({ max }: { max: string }) => `Enter a discount from 0 to ${max}%, with at most one decimal.`,
      amount: 'Enter a discount up to the price, in whole rupiah.',
      dates: 'Enter an end date on or after the start date.',
      pickKpm: `Pick an existing ${kept('KPM')} to save this for it.`,
      nameKpm: `Pick a ${kept('KPM')} or type the new ${kept('KPM')}’s name.`,
    },
  },

  result: {
    label: 'The price',
    price: 'Price',
    perLeaderMonth: `/ ${kept('leader')} / month`,
    pill: ({ pct }: { pct: string | null }) => withPct('Discount', pct),
    lineGross: ({ n, money, months }: { n: string; money: string; months: string }) => `Price (${n} × ${money} × ${months} mo)`,
    lineDiscount: ({ pct }: { pct: string | null }) => withPct(`Discount from ${kept('AgencyBoost')}`, pct),
    lineAnnual: ({ pct }: { pct: string }) => `Annual saving ${pct}`,
    totalAnnual: 'Total 1 year',
    totalSix: 'Total 6 months',
    perMonth: 'per month',
    perLeaderPerMonth: `per ${kept('leader')} / month`,
    perLeaderDay: `per ${kept('leader')} / day`,
    perAgentDay: 'per agent / day',
    fixInputs: 'Fix the field marked to see the total.',
  },

  breakEven: {
    title: `Payback if 1 ${kept('KPM')} sells more`,
    perYear: 'policies / year',
    perSix: 'policies / 6 months',
    perMonth: 'policies / month',
    explain: ({ ape, income, kom, ovr, bon, bold }: {
      ape: string; income: string; kom: string; ovr: string; bon: string; bold: Bold;
    }) => (
      <>1 policy APE {ape} = {bold(income)} for the {kept('KPM')} (commission {kom} + overriding {ovr} + bonus {bon})</>
    ),
  },

  actions: {
    save: `Save to ${kept('KPM')}`,
    whatsapp: 'Send offer',
    pdf: 'Create PDF',
    saving: 'Saving…',
    making: 'Making the PDF…',
    saved: ({ branch }: { branch: string }) => `Saved to ${branch}`,
    saveFailed: 'The subscription could not be saved.',
    pdfFailed: 'The PDF could not be made.',
  },

  /** *Kirim penawaran*'s message, as WhatsApp opens it: the result card's order, every figure written by the caller. */
  offer: {
    greeting: ({ name }: { name: string | null }) => (name ? `Hello ${name},` : 'Hello,'),
    intro: ({ kpm }: { kpm: string }) => `here is the ${kept('AgencyBoost')} subscription offer for ${kpm}:`,
    price: ({ money }: { money: string }) => `Price: ${money} / ${kept('leader')} / month`,
    leaders: ({ n, period, start, end }: { n: string; period: string; start: string; end: string }) =>
      `${n} ${kept('leader')}s · ${period} (${start} – ${end})`,
    discount: ({ pct, money }: { pct: string | null; money: string }) => `${withPct(`Discount from ${kept('AgencyBoost')}`, pct)}: − ${money}`,
    annual: ({ pct, money }: { pct: string; money: string }) => `Annual saving ${pct}: − ${money}`,
    perLeader: ({ money }: { money: string }) => `After discounts: ${money} / ${kept('leader')} / month`,
    total: ({ period, money }: { period: string; money: string }) => `Total ${period}: ${money}`,
    agents: 'Agents under a leader are not billed.',
  },

  dialog: {
    title: ({ branch }: { branch: string }) => `Subscription ${branch}`,
    sub: ({ company, used, paid }: { company: string; used: string; paid: string | null }) =>
      (paid === null ? `${company} · ${used} active ${kept('leader')}s` : `${company} · ${used} active ${kept('leader')}s, ${paid} paid`),
  },

  kpms: {
    summaryLabel: 'At a glance',
    revenue: 'Income per month',
    revenueSub: 'after every discount',
    billed: `${kept('Leader')}s billed`,
    billedSub: `across every ${kept('KPM')}`,
    soon: 'Ending ≤ 30 days',
    soonSub: 'to renew',
    action: 'Needs action',
    actionSub: 'over the limit · ended',
    filterLabel: 'Which KPMs',
    all: ({ n }: { n: string }) => `All ${n}`,
    needsAction: ({ n }: { n: string }) => `Needs action ${n}`,
    caption: `Subscriptions per ${kept('KPM')}`,
    paid: ({ max }: { max: string }) => `/ ${max} ${kept('leader')}`,
    usedNoLimit: ({ used }: { used: string }) => `${used} ${kept('leader')} · no limit`,
    usedLabel: ({ used, max }: { used: string; max: string }) => `${used} of ${max} paid ${kept('leader')}s in use`,
    perYear: '/ year',
    perSix: '/ 6 mo',
    discount: ({ pct }: { pct: string | null }) => withPct('Discount', pct),
    until: ({ date }: { date: string }) => `until ${date}`,
    trialUntil: ({ date }: { date: string }) => `Free trial until ${date}`,
    stopped: 'Subscription stopped',
    none: 'No subscription yet',
    pills: {
      over: 'Over the limit',
      ending_soon: 'Ending ≤ 30 days',
      trial: 'Trial',
      ended: 'Ended',
      suspended: 'Suspended',
    },
    /** The button is named after what it does (Pricing Simple). */
    buttons: {
      over: `Add ${kept('leader')}s`,
      ended: 'Renew',
      ending_soon: 'Renew',
      trial: 'Activate',
      suspended: 'Activate again',
      none: 'Manage',
    },
    buttonOf: ({ action, branch }: { action: string; branch: string }) => `${action}: ${branch}`,
    ownersNote: `Who is owner, admin and core leader: inside the ${kept('KPM')} › ${kept('KPM admins')}`,
    lapseNote: ({ days }: { days: string }) => `Not renewed ${days} days after it ends = ${kept('KPM')} suspended automatically`,
    empty: `No ${kept('KPM')} yet.`,
    emptyAction: 'Nothing needs action.',
  },
};

const id: MessagesOf<typeof en> = {
  title: 'Langganan & akses',
  loading: 'Memuat…',
  failed: 'Data ini tidak dapat dimuat.',
  retry: 'Coba lagi',
  close: 'Tutup',

  tabs: {
    label: 'Bagian Langganan & akses',
    calculator: 'Kalkulator',
    kpms: `Langganan per ${kept('KPM')}`,
  },

  intro: ({ price, pct, days }) => `${price} / ${kept('leader')} / bulan · agent gratis · Tahunan hemat ${pct} · trial ${days} hari`,

  calc: {
    title: 'Kalkulator harga',
    kpm: kept('KPM'),
    kpmPlaceholder: `Pilih atau tulis ${kept('KPM')} baru`,
    kpmOption: ({ company, leaders }) => `${company} · ${leaders} ${kept('leader')}`,
    leaders: `Jumlah ${kept('leader')}`,
    agents: 'Jumlah agent',
    addAgents: '+ Tambah jumlah agent',
    notBilled: '(tidak ditagih)',
    period: 'Periode',
    annual: 'Tahunan',
    sixMonths: '6 bulan',
    saveBadge: ({ pct }) => `HEMAT ${pct}`,
    dates: ({ start, end }) => `${start} → ${end}`,
    change: 'Ubah',
    changeDates: 'Ubah tanggal mulai dan berakhir',
    start: 'Mulai',
    end: 'Berakhir',
    discount: 'Diskon',
    discountPercent: 'Diskon dalam persen',
    discountRupiah: 'Diskon dalam rupiah, untuk satu periode',
    bulb: 'Tampilkan rekomendasi diskon',
    bulbHide: 'Sembunyikan rekomendasi diskon',
    recommendation: ({ n, pct }) => `Rekomendasi ${n} ${kept('leader')}: ${pct}`,
    use: 'Pakai',
    decrease: ({ label }) => `Kurangi: ${label}`,
    increase: ({ label }) => `Tambah: ${label}`,
    note: 'Catatan',
    reason: 'Alasan diskon',
    notePlaceholder: 'Tulis catatan (Opsional)',
    errors: {
      leaders: ({ max }) => `Isi bilangan bulat dari 1 sampai ${max}.`,
      agents: ({ max }) => `Isi bilangan bulat sampai ${max}, atau kosongkan.`,
      percent: ({ max }) => `Isi diskon dari 0 sampai ${max}%, paling banyak satu angka di belakang koma.`,
      amount: 'Isi diskon sampai sebesar harganya, dalam rupiah penuh.',
      dates: 'Isi tanggal berakhir yang sama dengan atau setelah tanggal mulai.',
      pickKpm: `Pilih ${kept('KPM')} yang sudah ada untuk menyimpannya.`,
      nameKpm: `Pilih ${kept('KPM')} atau tulis nama ${kept('KPM')} baru.`,
    },
  },

  result: {
    label: 'Harga',
    price: 'Harga',
    perLeaderMonth: `/ ${kept('leader')} / bulan`,
    pill: ({ pct }) => withPct('Diskon', pct),
    lineGross: ({ n, money, months }) => `Harga (${n} × ${money} × ${months} bln)`,
    lineDiscount: ({ pct }) => withPct(`Diskon dari ${kept('AgencyBoost')}`, pct),
    lineAnnual: ({ pct }) => `Hemat tahunan ${pct}`,
    totalAnnual: 'Total 1 tahun',
    totalSix: 'Total 6 bulan',
    perMonth: 'per bulan',
    perLeaderPerMonth: `per ${kept('leader')} / bulan`,
    perLeaderDay: `per ${kept('leader')} / hari`,
    perAgentDay: 'per agent / hari',
    fixInputs: 'Perbaiki isian yang ditandai untuk melihat totalnya.',
  },

  breakEven: {
    title: `Balik modal jika 1 ${kept('KPM')} jual tambahan`,
    perYear: 'polis / tahun',
    perSix: 'polis / 6 bulan',
    perMonth: 'polis / bulan',
    explain: ({ ape, income, kom, ovr, bon, bold }) => (
      <>1 polis APE {ape} = {bold(income)} untuk {kept('KPM')} (komisi {kom} + overriding {ovr} + bonus {bon})</>
    ),
  },

  actions: {
    save: `Simpan ke ${kept('KPM')}`,
    whatsapp: 'Kirim penawaran',
    pdf: 'Buat PDF',
    saving: 'Menyimpan…',
    making: 'Membuat PDF…',
    saved: ({ branch }) => `Tersimpan ke ${branch}`,
    saveFailed: 'Langganan tidak dapat disimpan.',
    pdfFailed: 'PDF tidak dapat dibuat.',
  },

  offer: {
    greeting: ({ name }) => (name ? `Halo ${name},` : 'Halo,'),
    intro: ({ kpm }) => `berikut penawaran langganan ${kept('AgencyBoost')} untuk ${kpm}:`,
    price: ({ money }) => `Harga: ${money} / ${kept('leader')} / bulan`,
    leaders: ({ n, period, start, end }) => `${n} ${kept('leader')} · ${period} (${start} – ${end})`,
    discount: ({ pct, money }) => `${withPct(`Diskon dari ${kept('AgencyBoost')}`, pct)}: − ${money}`,
    annual: ({ pct, money }) => `Hemat tahunan ${pct}: − ${money}`,
    perLeader: ({ money }) => `Setelah diskon: ${money} / ${kept('leader')} / bulan`,
    total: ({ period, money }) => `Total ${period}: ${money}`,
    agents: 'Agent di bawah leader tidak ditagih.',
  },

  dialog: {
    title: ({ branch }) => `Langganan ${branch}`,
    sub: ({ company, used, paid }) =>
      (paid === null ? `${company} · ${used} ${kept('leader')} aktif` : `${company} · ${used} ${kept('leader')} aktif, ${paid} dibayar`),
  },

  kpms: {
    summaryLabel: 'Ringkasan',
    revenue: 'Pendapatan per bulan',
    revenueSub: 'setelah semua diskon',
    billed: `${kept('Leader')} ditagih`,
    billedSub: `di semua ${kept('KPM')}`,
    soon: 'Berakhir ≤ 30 hari',
    soonSub: 'perlu diperpanjang',
    action: 'Perlu tindakan',
    actionSub: 'lewat batas · berakhir',
    filterLabel: 'KPM yang ditampilkan',
    all: ({ n }) => `Semua ${n}`,
    needsAction: ({ n }) => `Perlu tindakan ${n}`,
    caption: `Langganan per ${kept('KPM')}`,
    paid: ({ max }) => `/ ${max} ${kept('leader')}`,
    usedNoLimit: ({ used }) => `${used} ${kept('leader')} · tanpa batas`,
    usedLabel: ({ used, max }) => `${used} dari ${max} ${kept('leader')} dibayar terpakai`,
    perYear: '/ tahun',
    perSix: '/ 6 bln',
    discount: ({ pct }) => withPct('Diskon', pct),
    until: ({ date }) => `s/d ${date}`,
    trialUntil: ({ date }) => `Trial gratis s/d ${date}`,
    stopped: 'Langganan dihentikan',
    none: 'Belum ada langganan',
    pills: {
      over: 'Melewati batas',
      ending_soon: 'Berakhir ≤ 30 hari',
      trial: 'Trial',
      ended: 'Berakhir',
      suspended: 'Ditangguhkan',
    },
    buttons: {
      over: `Tambah ${kept('leader')}`,
      ended: 'Perpanjang',
      ending_soon: 'Perpanjang',
      trial: 'Aktifkan',
      suspended: 'Aktifkan lagi',
      none: 'Atur',
    },
    buttonOf: ({ action, branch }) => `${action}: ${branch}`,
    ownersNote: `Siapa owner, admin, dan core leader: di dalam ${kept('KPM')} › ${kept('KPM admins')}`,
    lapseNote: ({ days }) => `Tidak diperpanjang ${days} hari setelah berakhir = ${kept('KPM')} otomatis ditangguhkan`,
    empty: `Belum ada ${kept('KPM')}.`,
    emptyAction: 'Tidak ada yang perlu tindakan.',
  },
};

export const billingMessages = defineMessages({ en, id });
