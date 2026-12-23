import { defineMessages, type MessagesOf } from '@/i18n/catalogue';

/**
 * **What each KPM Overview section counts, behind its ⓘ** (owner, 2026-12-21: *"buat icon i di sebelah header2nya dari
 * 1-7"*, every metric inside it explained). Kept apart from `kpm-overview.ts` and read only by `section-info.tsx`, which
 * the page loads with `next/dynamic`: the explanations are long, and the route's first load stays under its 200 kB
 * budget (`scripts/check-bundle-size.mjs`). Lines are broken with `\n`; the tip keeps them (`whitespace-pre-line`).
 */
const en = {
  usageInfo: ({ system }: { system: string }) =>
    `Using = did at least one thing in ${system} themselves in the last 30 days, today included: logged an activity, `
    + 'changed a lead or a goal, finished a training module, checked in at an event by QR, joined a campaign, made a '
    + 'Proposal or a Financial Needs Analysis, added a Calendar item, or had a 1-on-1. Signing in alone does not count, and what somebody '
    + 'else fills in for them counts for whoever filled it in.\nLeader = AB and AAB. Test accounts are never counted.',
  peopleInfo: 'From the last day the person did something in the app themselves (the same actions as section 1) to today.'
    + '\nNever used = no such day. Used > 14 days ago = the last was 15 days back or more. Used ≤ 14 days = within the last 14.'
    + '\nUsed > 14 days ago still counts as using in section 1 while it is inside the 30 days.',
  powerInfo: 'Power user = an activity logged for them on at least 10 of the last 30 days, a day their leader logged for them '
    + 'included.\nWas a power user = 10 or more such days in one calendar month before, not now.',
  coachingInfo: 'From the last finalized 1-on-1 the person received, to today: never, more than 14 days ago, or within 14 '
    + 'days. Coaching they gave somebody else is not counted here. Somebody with no coach above them, usually the Owner, reads '
    + 'No coach and is counted under none of the three.',
  complianceInfo: 'Each card counts the members who did it, lowest % first:'
    + '\nLeads Mgmt: added, changed or worked on a lead themselves in the last 30 days.'
    + '\nHome screen: opened as an installed app, from its icon on a phone or tablet home screen, not in a browser, in the last 30 days.'
    + '\nNotifications: notifications on, on at least one device, now.'
    + '\nActivity Mgmt: an activity logged for them in the last 30 days, by them or their leader.'
    + '\nFinancial Needs Analysis: saved one in the last 30 days.'
    + '\nProposal: made a Proposal PDF in the last 30 days.'
    + '\nCalendar: added a Calendar item themselves in the last 30 days.'
    + '\nCampaigns: chasing at least one campaign this year, of those eligible.'
    + '\nEvents: attended an event this year (confirmed), or registered for one still to come.'
    + '\nTraining: finished the first module in the Training list; the card counts that module only.'
    + '\nActivation: this year\'s new agents who are activated (first sale), of every new agent this year.'
    + '\nGoal Setting: a goal for this year with an APE target above 0, whoever filled it in.',
  performanceInfo: 'For the month picked. APE = the APE in the production file uploaded for that month, against the AB group\'s '
    + 'APE target. Active Agent = active agents in that file, against the monthly target. Rekrut = recruits who joined '
    + 'that month, counted for whoever registered them.\n– = that month\'s file is not uploaded. Total KPM also counts '
    + 'people and recruits under no AB group, so it can be more than the groups added up.',
  productionInfo: 'APE per month, the last 6 months including this one, from the uploaded production files, over the people '
    + 'in the group picked.\n– = that month\'s file is not uploaded.',
  /** The ⓘ on the Overview's Activation card (23 December 2026): kept short (the owner). */
  activationInfo: 'New recruits this year who have made their first sale, of every new recruit this year.',
};

const id: MessagesOf<typeof en> = {
  usageInfo: ({ system }) =>
    `Pakai = melakukan sendiri minimal satu hal di ${system} dalam 30 hari terakhir, hari ini termasuk: isi Activity, `
    + 'ubah lead atau goal, menyelesaikan modul training, check-in event lewat QR, ikut campaign, membuat Proposal atau '
    + 'Financial Needs Analysis, menambah Calendar, atau 1-on-1. Hanya login tidak dihitung, dan yang diisikan orang lain dihitung untuk '
    + 'pengisinya.\nLeader = AB dan AAB. Akun tes tidak pernah dihitung.',
  peopleInfo: 'Dari hari terakhir orang itu melakukan sesuatu sendiri di aplikasi (aturan sama dengan bagian 1) sampai hari ini.'
    + '\nBelum pernah pakai = tidak pernah sama sekali. Pakai > 14 hari lalu = terakhir 15 hari lalu atau lebih. Pakai ≤ 14 '
    + 'hari = dalam 14 hari terakhir.\nPakai > 14 hari lalu tetap terhitung pakai di bagian 1 selama masih dalam 30 hari.',
  powerInfo: 'Power user = ada Activity tercatat untuknya di minimal 10 dari 30 hari terakhir, termasuk hari yang diisikan '
    + 'leader.\nDulu power user = pernah 10 hari atau lebih dalam satu bulan kalender, tapi tidak sekarang.',
  coachingInfo: 'Dari 1-on-1 terakhir yang diterima orang itu dan sudah difinalisasi, sampai hari ini: belum pernah, lebih dari '
    + '14 hari lalu, atau dalam 14 hari. Coaching yang ia berikan ke orang lain tidak dihitung. Yang tidak punya coach di '
    + 'atasnya, biasanya Owner, ditandai Tidak punya coach dan tidak masuk hitungan.',
  complianceInfo: 'Tiap kartu menghitung anggota yang sudah melakukannya, urut dari persen terendah:'
    + '\nLeads Mgmt: menambah, mengubah atau menindaklanjuti lead sendiri dalam 30 hari terakhir.'
    + '\nHome screen: membuka AgencyBoost sebagai aplikasi terpasang (dari ikon di layar utama HP atau tablet, bukan di browser) dalam 30 hari terakhir.'
    + '\nNotifikasi: notifikasi aktif di minimal satu perangkat, saat ini.'
    + '\nActivity Mgmt: ada Activity tercatat untuknya dalam 30 hari terakhir, diisi sendiri atau oleh leader.'
    + '\nFinancial Needs Analysis: menyimpan satu dalam 30 hari terakhir.'
    + '\nProposal: membuat PDF Proposal dalam 30 hari terakhir.'
    + '\nCalendar: menambah item Calendar sendiri dalam 30 hari terakhir.'
    + '\nCampaigns: mengejar minimal satu campaign tahun ini, dari yang memenuhi syarat.'
    + '\nEvents: hadir di event tahun ini (dikonfirmasi), atau terdaftar di event yang akan datang.'
    + '\nTraining: menyelesaikan modul pertama di daftar Training; kartu hanya menghitung modul itu.'
    + '\nActivation: agent baru tahun ini yang sudah teraktivasi (penjualan pertama), dari semua agent baru tahun ini.'
    + '\nGoal Setting: punya goal tahun ini dengan target APE di atas 0, siapa pun yang mengisi.',
  performanceInfo: 'Untuk bulan yang dipilih. APE = APE di file produksi yang diunggah untuk bulan itu, dibanding target APE '
    + 'group AB. Active Agent = agent aktif menurut file itu, dibanding target bulanan. Rekrut = rekrut yang bergabung bulan '
    + 'itu, dihitung untuk yang mendaftarkannya.\n– = file bulan itu belum diunggah. Total KPM juga menghitung orang dan '
    + 'rekrut di luar group AB, jadi bisa lebih besar dari jumlah group.',
  productionInfo: 'APE per bulan, 6 bulan terakhir termasuk bulan ini, dari file produksi yang diunggah, untuk orang di group '
    + 'yang dipilih.\n– = file bulan itu belum diunggah.',
  activationInfo: 'Rekrutan baru tahun ini yang sudah pecah telor, dibagi semua rekrutan baru tahun ini.',
};

export const kpmOverviewInfoMessages = defineMessages({ en, id });
