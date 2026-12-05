import { defineMessages, type MessagesOf } from '@/i18n/catalogue';
import { kept } from '@/i18n/kept';

/**
 * **QR check-in, in words** (P19.34-T2; ADR-0293; the 24 Nov brief R9, UI-239; stop motion section L): the Home card,
 * the QR screen, the scanner, the result and *Daftar hadir* with *Check-in manual*.
 *
 * **The Indonesian is the brief's and the stop motion's, verbatim** — *Check-in dibuka · mulai 09.00*, *Tampilkan QR*,
 * *Scan QR*, *Scan untuk check-in*, *Kode berganti setiap 30 detik*, *Sudah check-in*, *Arahkan kamera ke QR di layar*,
 * *Check-in berhasil · 09.05 · +5 poin*, *Daftar hadir*, *Check-in · Tidak datang · Tidak ikut*, *Check-in manual*,
 * *oleh admin*, *Akan hadir*, *· dari Calendar* — **kept** (§A): *Check-in*, *Scan*, *event*, *Calendar*. English is
 * ours. A time is written by the caller in the figures' language and passed in.
 */
const en = {
  /** The Home card's label (R9 §1). */
  opens: ({ time }: { time: string }) => `Check-in open · starts ${time}`,
  running: 'Happening now',
  showQr: 'Show QR',
  scanQr: 'Scan the QR',
  showQrCheckIn: 'Show check-in QR',
  scanQrCheckIn: 'Scan check-in QR',
  closeCard: ({ title }: { title: string }) => `Close the card for ${title}`,
  /** The toast (R9 §1), the points only once they are given (Phase 19.35). */
  success: ({ time }: { time: string }) => `Checked in · ${time}`,
  points: ({ n }: { n: number }) => `+${n} points`,
  already: ({ time }: { time: string }) => `Already checked in · ${time}`,
  /** The QR screen (stop motion L, `qrShow`). */
  scanToCheckIn: 'Scan to check in',
  rotates: ({ seconds }: { seconds: number }) => `The code changes every ${seconds} seconds`,
  checkedInHeading: 'Checked in',
  nobodyYet: 'Nobody has checked in yet.',
  closedNotYet: ({ time }: { time: string }) => `Check-in opens at ${time}.`,
  closedEnded: 'This event has ended.',
  qrAlt: ({ title }: { title: string }) => `Check-in QR code for ${title}`,
  drawing: 'Drawing the code…',
  close: 'Close',
  /** The scanner (stop motion L, `qrScan`). */
  scannerTitle: 'Scan check-in QR',
  aimCamera: 'Point the camera at the QR on the screen',
  noCamera: 'This browser cannot open the camera here. Open your phone’s camera and point it at the QR: it opens the app on the check-in.',
  cameraDenied: 'The camera is not allowed. Allow it in your browser, or open your phone’s camera and point it at the QR.',
  /**
   * Permission given, no camera to open (`NotFoundError`, `OverconstrainedError`): a laptop with none, say. Not
   * *not allowed*, which asked the reader to allow what they had allowed (the walk of 19.32–19.41, finding 8).
   */
  cameraMissing: 'This device has no camera to open. Open your phone’s camera and point it at the QR: it opens the app on the check-in.',
  notOurCode: 'This is not an AgencyBoost check-in QR.',
  checking: 'Checking in…',
  /** The check-in page a phone camera opens. */
  pageTitle: 'Check-in',
  noCode: 'Open this page by scanning the check-in QR on the organiser’s screen.',
  toEvents: 'Back to events',
  addedToActivity: ({ activity }: { activity: string }) => `+1 ${activity} in Activity`,
  /** The event's own place (the modal, Lainnya › Event). */
  yourCheckIn: ({ time }: { time: string }) => `Checked in · ${time}`,
  going: 'Coming',
  checkedInCount: 'Checked in',
  /** *Daftar hadir* (R9; stop motion L, `qrList`). */
  attendanceList: 'Attendance list',
  tabs: { checkIn: 'Checked in', noShow: 'Did not come', notComing: 'Not coming' },
  tabName: ({ tab, n }: { tab: string; n: number }) => `${tab} ${n}`,
  byAdmin: 'by admin',
  declined: 'Declined',
  noAnswer: 'No answer yet',
  emptyTab: 'Nobody here.',
  manual: 'Check in by hand',
  manualTitle: 'Check in by hand',
  manualHint: 'For somebody without a phone. They are checked in now, as if they had scanned.',
  manualSearch: 'Search a name',
  manualOne: 'Check in',
  manualName: ({ name }: { name: string }) => `Check in ${name}`,
  manualDone: ({ name }: { name: string }) => `${name} checked in`,
  manualNotYet: 'Check-in by hand opens 15 minutes before the start.',
  loading: 'Loading…',
  tryAgain: 'Try again',
  /** Log Activity's grey note (R11; stop motion N). */
  fromCalendar: 'from Calendar',
};

const id: MessagesOf<typeof en> = {
  opens: ({ time }) => `${kept('Check-in')} dibuka · mulai ${time}`,
  running: 'Sedang berlangsung',
  showQr: 'Tampilkan QR',
  scanQr: `${kept('Scan')} QR`,
  showQrCheckIn: `Tampilkan QR ${kept('check-in')}`,
  scanQrCheckIn: `${kept('Scan')} QR ${kept('check-in')}`,
  closeCard: ({ title }) => `Tutup kartu ${title}`,
  success: ({ time }) => `${kept('Check-in')} berhasil · ${time}`,
  points: ({ n }) => `+${n} poin`,
  already: ({ time }) => `Sudah ${kept('check-in')} · ${time}`,
  scanToCheckIn: `${kept('Scan')} untuk ${kept('check-in')}`,
  rotates: ({ seconds }) => `Kode berganti setiap ${seconds} detik`,
  checkedInHeading: `Sudah ${kept('check-in')}`,
  nobodyYet: `Belum ada yang ${kept('check-in')}.`,
  closedNotYet: ({ time }) => `${kept('Check-in')} dibuka pukul ${time}.`,
  closedEnded: `${kept('Event')} ini sudah berakhir.`,
  qrAlt: ({ title }) => `Kode QR ${kept('check-in')} untuk ${title}`,
  drawing: 'Menggambar kode…',
  close: 'Tutup',
  scannerTitle: `${kept('Scan')} QR ${kept('check-in')}`,
  aimCamera: 'Arahkan kamera ke QR di layar',
  noCamera: `Kamera tidak bisa dibuka di sini. Buka kamera HP Anda dan arahkan ke QR: HP akan membuka aplikasi di halaman ${kept('check-in')}.`,
  cameraDenied: 'Kamera belum diizinkan. Izinkan di browser, atau buka kamera HP Anda dan arahkan ke QR.',
  cameraMissing: `Tidak ada kamera di perangkat ini. Buka kamera HP Anda dan arahkan ke QR: HP akan membuka aplikasi di halaman ${kept('check-in')}.`,
  notOurCode: `Ini bukan QR ${kept('check-in')} AgencyBoost.`,
  checking: `Sedang ${kept('check-in')}…`,
  pageTitle: kept('Check-in'),
  noCode: `Buka halaman ini dengan ${kept('scan')} QR ${kept('check-in')} di layar penyelenggara.`,
  toEvents: `Kembali ke daftar ${kept('event')}`,
  addedToActivity: ({ activity }) => `+1 ${activity} di ${kept('Activity')}`,
  yourCheckIn: ({ time }) => `${kept('Check-in')} berhasil · ${time}`,
  going: 'Akan hadir',
  checkedInCount: `Sudah ${kept('check-in')}`,
  attendanceList: 'Daftar hadir',
  tabs: { checkIn: kept('Check-in'), noShow: 'Tidak datang', notComing: 'Tidak ikut' },
  tabName: ({ tab, n }) => `${tab} ${n}`,
  byAdmin: 'oleh admin',
  declined: 'Tolak',
  noAnswer: 'Belum menjawab',
  emptyTab: 'Tidak ada.',
  manual: `${kept('Check-in')} manual`,
  manualTitle: `${kept('Check-in')} manual`,
  manualHint: `Untuk yang tidak membawa HP. Langsung tercatat ${kept('check-in')} sekarang, sama seperti ${kept('scan')} QR.`,
  manualSearch: 'Cari nama',
  manualOne: kept('Check-in'),
  manualName: ({ name }) => `${kept('Check-in')} ${name}`,
  manualDone: ({ name }) => `${name} sudah ${kept('check-in')}`,
  manualNotYet: `${kept('Check-in')} manual dibuka 15 menit sebelum mulai.`,
  loading: 'Memuat…',
  tryAgain: 'Coba lagi',
  fromCalendar: `dari ${kept('Calendar')}`,
};

export const checkInMessages = defineMessages({ en, id });
