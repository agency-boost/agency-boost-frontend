import { defineMessages, type MessagesOf } from '@/i18n/catalogue';
import type { TutorialCode } from '@/lib/tutorials';

/**
 * **The tutorial videos, in words** (feat-tutorial-video; the prototype *kartu Home + Panduan* of 17 Dec 2026, whose
 * Indonesian this follows). English is ours.
 */
const en = {
  titles: {
    coaching: 'How to use Coaching',
    'log-activity': 'How to use Log Activity',
    calendar: 'How to use Calendar',
    leads: 'How to use Leads',
    'goal-setting': 'How to use Goal Setting',
    'personal-summary': 'How to use Personal Summary',
  } as Record<TutorialCode, string>,
  lines: {
    coaching: 'From picking a member to finalising the session.',
    'log-activity': 'Log your day’s activity and see the totals.',
    calendar: 'See this week’s tasks and add an event.',
    leads: 'Add a lead and keep its status up to date.',
    'goal-setting': 'Set a year’s APE target and see the monthly one.',
    'personal-summary': 'Check your targets, ratios and leads in one place.',
  } as Record<TutorialCode, string>,
  /** The feature page's button. */
  how: {
    coaching: 'How to coach',
    'log-activity': 'How to log',
    calendar: 'How to use it',
    leads: 'How to use it',
    'goal-setting': 'How to set it',
    'personal-summary': 'How to read it',
  } as Record<TutorialCode, string>,
  card: {
    eyebrow: 'Guides for you',
    count: ({ n, total }: { n: number; total: number }) => `${n} of ${total}`,
    watch: 'Watch',
    later: 'Not now',
    hide: 'Hide guides from Home',
    seeAll: 'See all guides',
  },
  snooze: {
    title: 'When should we remind you?',
    description: 'We take the guide card off Home until then.',
    tomorrow: 'Tomorrow',
    tomorrowLine: 'Back tomorrow morning',
    threeDays: 'In 3 days',
    threeDaysLine: ({ day }: { day: string }) => `Back on ${day}`,
    hint: 'Want to watch before then? Every guide is here:',
  },
  hideSheet: {
    title: 'Hide guides from Home?',
    description: 'This card won’t come back to Home. You can still watch every video any time on the Guides page:',
    confirm: 'Hide',
    done: 'Guides hidden from Home. Every video is on the Guides page.',
    where: 'Show me',
  },
  /** Where the page lives on a phone: *Lainnya › Saya › Panduan*, each step with its menu icon. */
  where: { more: 'More', me: 'Me', guides: 'Guides' },
  cancel: 'Cancel',
  player: {
    close: 'Close',
    oneDone: 'Nice, one done!',
    allDone: 'All guides done!',
    progress: ({ d, n }: { d: number; n: number }) => `${d} of ${n} guides watched.`,
    open: ({ feature }: { feature: string }) => `Open ${feature}`,
    next: 'Next',
    again: 'Watch again',
    nextReady: ({ title }: { title: string }) => `Your next guide is ready on Home: ${title}.`,
    failed: 'This video can’t play right now. Try again later.',
  },
  page: {
    title: 'Guides',
    subtitle: 'Short videos on how to use AgencyBoost. Tap one to watch; replay any time.',
    progress: ({ d, n }: { d: number; n: number }) => `${d} of ${n} watched`,
    next: ({ title }: { title: string }) => `Next: ${title}`,
    allDone: 'All done. Replay any time.',
    forLeader: 'For leaders',
    forAll: 'For everyone',
    forYou: 'For you',
    watched: 'Watched',
    notWatched: 'Not watched yet',
  },
};

const id: MessagesOf<typeof en> = {
  titles: {
    coaching: 'Cara memakai fitur Coaching',
    'log-activity': 'Cara memakai fitur Log Activity',
    calendar: 'Cara memakai fitur Calendar',
    leads: 'Cara memakai fitur Leads',
    'goal-setting': 'Cara memakai fitur Goal Setting',
    'personal-summary': 'Cara memakai fitur Personal Summary',
  },
  lines: {
    coaching: 'Dari pilih anggota sampai sesinya difinalkan.',
    'log-activity': 'Catat aktivitas harian dan lihat totalnya.',
    calendar: 'Lihat tugas minggu ini dan tambah event.',
    leads: 'Tambah lead dan perbarui statusnya.',
    'goal-setting': 'Atur target APE setahun dan lihat target bulanannya.',
    'personal-summary': 'Cek target, ratio dan leads di satu layar.',
  },
  how: {
    coaching: 'Cara coaching',
    'log-activity': 'Cara mencatat',
    calendar: 'Cara memakai',
    leads: 'Cara memakai',
    'goal-setting': 'Cara mengatur',
    'personal-summary': 'Cara membaca',
  },
  card: {
    eyebrow: 'Panduan untukmu',
    count: ({ n, total }) => `${n} dari ${total}`,
    watch: 'Tonton',
    later: 'Nanti saja',
    hide: 'Sembunyikan panduan dari Home',
    seeAll: 'Lihat semua panduan',
  },
  snooze: {
    title: 'Kapan mau diingatkan lagi?',
    description: 'Kartu panduan kami simpan dulu dari Home.',
    tomorrow: 'Besok',
    tomorrowLine: 'Muncul lagi besok pagi',
    threeDays: '3 hari lagi',
    threeDaysLine: ({ day }) => `Muncul lagi hari ${day}`,
    hint: 'Mau nonton sebelum itu? Semua panduan ada di sini:',
  },
  hideSheet: {
    title: 'Sembunyikan panduan dari Home?',
    description: 'Kartu ini tidak muncul lagi di Home. Semua video tetap bisa ditonton kapan saja di halaman Panduan:',
    confirm: 'Sembunyikan',
    done: 'Panduan disembunyikan dari Home. Semua video ada di halaman Panduan.',
    where: 'Lihat letaknya',
  },
  where: { more: 'Lainnya', me: 'Saya', guides: 'Panduan' },
  cancel: 'Batal',
  player: {
    close: 'Tutup',
    oneDone: 'Sip, satu beres!',
    allDone: 'Semua panduan beres!',
    progress: ({ d, n }) => `${d} dari ${n} panduan sudah ditonton.`,
    open: ({ feature }) => `Buka ${feature}`,
    next: 'Berikutnya',
    again: 'Tonton lagi',
    nextReady: ({ title }) => `Panduan berikutnya sudah siap di Home: ${title}.`,
    failed: 'Video belum bisa diputar. Coba lagi nanti.',
  },
  page: {
    title: 'Panduan',
    subtitle: 'Video singkat cara pakai AgencyBoost. Ketuk untuk menonton, bisa diulang kapan saja.',
    progress: ({ d, n }) => `${d} dari ${n} sudah ditonton`,
    next: ({ title }) => `Berikutnya: ${title}`,
    allDone: 'Semua beres. Tonton ulang kapan saja.',
    forLeader: 'Untuk leader',
    forAll: 'Untuk semua',
    forYou: 'Untukmu',
    watched: 'Sudah ditonton',
    notWatched: 'Belum ditonton',
  },
};

export const tutorialMessages = defineMessages({ en, id });
