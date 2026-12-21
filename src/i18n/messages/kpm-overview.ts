import { defineMessages, type MessagesOf } from '@/i18n/catalogue';
import { kept } from '@/i18n/kept';

/**
 * **The KPM Overview's own words** (P19.19, the second version; ADR-0272): the page's seven
 * sections (`components/overview/*`), the words `lib/kpm-overview.ts` builds, the compliance card's list and the override
 * of a final campaign standing it opens (`components/overview/standing-override.tsx`, `lib/standing-override.ts`), the
 * setup card, *Sudah sesuai*, and the directory's *Last activity* (`daysAgoWords`).
 *
 * **The Indonesian is the approved mockup's, verbatim**: *Semua
 * group*, *Pemakaian AgencyBoost*, *Sudah pakai AgencyBoost*, *Belum pernah pakai*, *Pakai > 14 hari lalu*, *n orang di
 * timnya*, *Lihat semua (n) ›*, *terendah dulu*, *Belum selesai* / *Sudah selesai*, *Total KPM*, *target bulanan*,
 * *Produksi 6 bulan*. **English is the source** of the keys. **Kept in both languages**: *Overview*, *Leader*, *Agent*,
 * *Compliance*, *Coaching*, the cards' names (*Training*, *Goal Setting*, *Activity Mgmt*, *Leads Mgmt*, *Activation*,
 * *Events*, *Campaigns*), *APE*, *Active Agent*, *Rekrut*, *Total KPM*, *Group*, *KPM*. **A figure is never a message's**:
 * a count, a percentage, a sum and a month are written by the caller in the figures' language and passed in. The app's
 * name is the KPM's own (`system`, `useSystemName`).
 *
 * @moved app/(tenant)/kpm/overview/page.tsx
 * @moved components/overview/
 * @moved lib/kpm-overview.ts
 * @moved lib/standing-override.ts
 */
const en = {
  title: kept('Overview'),
  /** *Semua group ⌄*: the page's one filter, and its choices. */
  allGroups: 'All groups',
  noGroup: 'No group',
  groupFilter: 'Informal group',
  /** The seven sections. */
  usageTitle: ({ system }: { system: string }) => `1 · ${system} usage`,
  peopleTitle: '2 · Usage per person',
  powerTitle: `3 · ${kept('Power user')}`,
  coachingTitle: `4 · ${kept('Coaching')}`,
  complianceTitle: `5 · ${kept('Compliance')}`,
  performanceTitle: '6 · Performance vs target',
  productionTitle: '7 · Production, 6 months',
  /** Each section's ⓘ beside its title: what it counts and over which days, as the server counts it. */
  usageInfo: ({ system }: { system: string }) =>
    `Using = did at least one thing in ${system} themselves in the last 30 days, today included: logged an activity, `
    + 'changed a lead or a goal, finished a training module, checked in at an event by QR, joined a campaign, made a '
    + 'Proposal or an FNA, added a Calendar item, or had a 1-on-1. Signing in alone does not count, and what somebody '
    + 'else fills in for them counts for whoever filled it in.\nLeader = AB and AAB. Test accounts are never counted.',
  peopleInfo: 'From the last day the person did something in the app themselves (the same actions as section 1) to today.'
    + '\nNever used = no such day. Used > 14 days ago = the last was 15 days back or more. Used ≤ 14 days = within the last 14.'
    + '\nUsed > 14 days ago still counts as using in section 1 while it is inside the 30 days.',
  powerInfo: 'Power user = an activity logged for them on at least 10 of the last 30 days, a day their leader logged for them '
    + 'included.\nWas a power user = 10 or more such days in one calendar month before, not now.',
  coachingInfo: 'From the last finalized 1-on-1 the person received, to today: never, more than 14 days ago, or within 14 '
    + 'days. Coaching they gave somebody else is not counted here, so the Owner, whom nobody above coaches, reads never.',
  complianceInfo: 'Each card counts the members who did it, lowest % first:'
    + '\nLeads Mgmt: added, changed or worked on a lead themselves in the last 30 days.'
    + '\nHome screen: opened as an installed app, from its icon on a phone or tablet home screen, not in a browser, in the last 30 days.'
    + '\nNotifications: notifications on, on at least one device, now.'
    + '\nActivity Mgmt: an activity logged for them in the last 7 days, by them or their leader.'
    + '\nFinancial Needs Analysis: saved one, ever.'
    + '\nProposal: made a Proposal PDF, ever.'
    + '\nCalendar: added a Calendar item themselves, ever.'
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
  /** Section 1. */
  usedHeadline: ({ system }: { system: string }) => `Using ${system}`,
  usedOf: ({ of }: { of: string }) => `of ${of} members`,
  usedName: ({ used, of, pct, system }: { used: string; of: string; pct: string; system: string }) =>
    `${used} of ${of} members using ${system} in the last 30 days, ${pct}`,
  leader: kept('Leader'),
  agent: kept('Agent'),
  groupRow: ({ leaders, agents }: { leaders: string; agents: string }) => `${kept('Leader')} ${leaders} · ${kept('Agent')} ${agents}`,
  filterTo: ({ name }: { name: string }) => `Show the page for ${name}`,
  /** Sections 2 and 4's tiles. */
  usageNever: 'Never used',
  usageLapsed: 'Used > 14 days ago',
  usageRecent: 'Used ≤ 14 days',
  coachingNever: 'Never coached',
  coachingLapsed: 'Coached > 14 days ago',
  coachingRecent: 'Coached ≤ 14 days',
  /** Section 3 (UI-304): its rule beside the title, its tiles, and the pill of somebody who was one. */
  powerRule: '10+ active days / 30 days',
  powerNever: 'Never',
  powerPast: 'Was a power user',
  powerNow: kept('Power user'),
  powerLast: ({ month }: { month: string }) => `Last in ${month}`,
  newTag: 'NEW',
  usedDaysAgo: ({ n }: { n: string }) => `Used ${n} days ago`,
  usedToday: 'Used today',
  inTeam: ({ n }: { n: string }) => `${n} in their team`,
  seeAll: ({ n }: { n: string }) => `See all (${n}) ›`,
  showFewer: 'Show fewer',
  nobodyHere: 'Nobody here.',
  /** Section 5. */
  lowestFirst: 'lowest first',
  category: {
    training: kept('Training'),
    goals: kept('Goal Setting'),
    activity: kept('Activity Mgmt'),
    leads: kept('Leads Mgmt'),
    activation: kept('Activation'),
    events: kept('Events'),
    campaigns: kept('Campaigns'),
    homescreen: 'Home screen',
    notif: 'Notifications',
    calendar: kept('Calendar'),
    proposal: 'Proposal',
    fna: kept('Financial Needs Analysis'),
  },
  cardOf: ({ count, of, unit }: { count: string; of: string; unit: string }) => `${count} of ${of} ${unit}`,
  unitMembers: 'members',
  unitNewAgents: 'new agents',
  cardName: ({ name, pct, count, of, unit }: { name: string; pct: string; count: string; of: string; unit: string }) =>
    `${name}: ${pct}, ${count} of ${of} ${unit}. Open the list`,
  dialogTitle: ({ name, done, of }: { name: string; done: string; of: string }) => `${name} · ${done} of ${of} done`,
  /** The line on top of each card's list (UI-303): what *done* means, and over which period (`complianceRule`). */
  ruleLine: ({ rule, period }: { rule: string; period: string }) => `Done = ${rule} · ${period}`,
  rule: {
    training: 'finished this module',
    goals: `${kept('APE')} target filled in`,
    activity: 'has an activity logged',
    leads: 'added, changed or followed up a lead themselves',
    activation: 'has made their first sale',
    events: 'attended, or registered for an event to come',
    eventUpcoming: 'registered for this event',
    eventPast: 'attendance at this event confirmed',
    campaigns: 'joined at least one campaign',
    campaign: 'joined this campaign',
    homescreen: 'opened from the icon on the home screen',
    notif: 'notifications on, on at least one device',
    calendar: 'added an item of their own',
    proposal: 'made a Proposal PDF',
    fna: 'saved an analysis result',
  },
  period: {
    anyTime: 'any time',
    year: ({ year }: { year: string }) => `year ${year}`,
    last7Days: 'last 7 days',
    last30Days: 'last 30 days',
    now: 'now',
    today: 'today',
    newAgents: ({ year }: { year: string }) => `joined in ${year}`,
    campaign: 'this campaign’s period',
  },
  /** The five cards of 17 December 2026: the way there, over the list and in the WhatsApp message. */
  howTo: ({ path }: { path: string }) => `How: ${path}`,
  path: {
    homescreen: 'Profile › Install the app',
    notif: 'Profile › Notifications › Turn on',
    calendar: `${kept('Calendar')} › + Add`,
    proposal: 'More › Activities › Proposal',
    fna: `More › Activities › ${kept('Financial Needs Analysis')}`,
  },
  step: {
    homescreen: ({ system }: { system: string }) => `please put ${system} on your phone’s home screen`,
    notif: ({ system }: { system: string }) => `please turn on ${system} notifications`,
    calendar: ({ system }: { system: string }) => `please add your own schedule in ${system}`,
    proposal: ({ system }: { system: string }) => `please try making a proposal in ${system}`,
    fna: ({ system }: { system: string }) => `please try a ${kept('Financial Needs Analysis')} in ${system}`,
  },
  nudge: ({ name, step, path }: { name: string; step: string; path: string }) => `Hello ${name}, ${step}: ${path}. Thank you!`,
  /** Why not, under a name in *Not done*. */
  why: {
    neverSignedIn: 'Never signed in',
    iconLapsed: ({ days }: { days: number }) => `Last from the icon ${days} days ago`,
    iosNotInstalled: 'iPhone · not installed',
    neverFromIcon: 'Never opened from the icon',
    blocked: 'Blocked on the device',
    neverAsk: 'Chose “Don’t ask again”',
    later: ({ n }: { n: string }) => `Chose “Later” ${n}×`,
    turnedOff: ({ day }: { day: string }) => `Turned off on ${day}`,
    notAsked: 'Not asked yet',
    noItem: 'No item of their own',
    draft: 'Has a draft, no PDF yet',
    neverMade: 'Never made one',
    notSaved: 'Reached the result, not saved',
    started: 'Stopped in the questions',
    noLeads: 'No lead yet',
    leadsLapsed: ({ days }: { days: number }) => `Last worked on a lead ${days} days ago`,
    leadsUntouched: 'Has leads, never worked on one themselves',
    leadsLate: ({ n }: { n: string }) => `${n} lead${n === '1' ? '' : 's'} late`,
  },
  /** What they did, under a name in *Done*. */
  did: {
    homescreen: ({ days }: { days: number }) => `From the icon · ${days === 0 ? 'today' : `${days} day${days === 1 ? '' : 's'} ago`}`,
    notif: ({ n }: { n: string }) => `On, on ${n} device${n === '1' ? '' : 's'}`,
    calendar: ({ n, day }: { n: string; day: string }) => `${n} item${n === '1' ? '' : 's'} · last ${day}`,
    proposal: ({ n, day }: { n: string; day: string }) => `${n} proposal${n === '1' ? '' : 's'} · last ${day}`,
    fna: ({ n, day }: { n: string; day: string }) => `${n} saved · ${day}`,
    leads: ({ days }: { days: number }) => `Last worked on a lead ${days === 0 ? 'today' : `${days} day${days === 1 ? '' : 's'} ago`}`,
  },
  /** Under a name on *Goal Setting*'s list: somebody else set the goal (UI-307). */
  filledByLeader: `Filled in by a ${kept('leader')}`,
  module: ({ name }: { name: string }) => `Module: ${name}`,
  event: ({ name }: { name: string }) => `Event: ${name}`,
  campaign: ({ name }: { name: string }) => `Campaign: ${name}`,
  allEvents: 'All events',
  allCampaigns: 'All campaigns',
  pickItem: 'Choose',
  notDone: 'Not done',
  done: 'Done',
  close: 'Close',
  /** Section 6. */
  totalKpm: kept('Total KPM'),
  groupCounts: ({ groups, abGroups }: { groups: string; abGroups: string }) => `${groups} informal groups · ${abGroups} AB groups`,
  groupTotal: ({ n }: { n: string }) => `Total · ${n} AB groups`,
  abGroup: ({ name }: { name: string }) => `${kept('Group')} ${name}`,
  people: ({ n }: { n: string }) => `${n} people`,
  ape: kept('APE'),
  activeAgent: kept('Active Agent'),
  rekrut: 'Recruits',
  monthlyTarget: 'monthly target',
  noGoal: `${kept('Goal')} not set`,
  notUploaded: 'Not uploaded yet',
  group: kept('Group'),
  groupFor: ({ name }: { name: string }) => `${kept('Group')} for ${name}`,
  setTarget: ({ what, name }: { what: string; name: string }) => `${what} of ${name}: set the monthly target`,
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
  noAbGroups: 'No AB group yet.',
  /** Section 7. */
  notUploadedMonths: ({ months }: { months: string }) => `${months}: not uploaded yet`,
  chartName: ({ month, value }: { month: string; value: string }) => `${month}: ${value}`,
  /** The states the mockup lacks (L-01). */
  loading: `Loading the ${kept('Overview')}…`,
  tryAgain: 'Try again',
  noData: 'No data yet',
  /** The setup card. */
  setupTitle: `Set up your ${kept('KPM')}`,
  setupDone: ({ n }: { n: number }) => `${n} of 7 done`,
  stepDone: 'done',
  stepOpen: 'to do',
  importStep: 'Import members',
  uploadStep: ({ month }: { month: string | null }) => (month ? `Upload production ${month}` : 'Upload production'),
  targetStep: 'Set the AB groups’ monthly targets',
  noTarget: `${kept('Target')} not set`,
  targetGroups: ({ n }: { n: number }) => `${n} AB group${n === 1 ? '' : 's'} with a target`,
  branchEmpty: 'Address and phone not filled in yet',
  activityMeta: 'Check the activities and ratio benchmarks',
  checklistMeta: 'Check the 90-day checklist for new agents',
  productsMeta: 'Choose the products agents sell',
  onlyYou: 'Only 1 member so far: you',
  members: ({ n }: { n: number }) => `${n} member${n === 1 ? '' : 's'}`,
  openUntil: ({ day }: { day: string }) => `Open until ${day}`,
  allSettings: 'All settings',
  allSettingsMeta: ({ n }: { n: number }) => `${n} pages`,
  /** *Pengaturan KPM ›*, while something there waits for the Owner. */
  settingsTitle: `${kept('KPM')} settings`,
  settingsCount: ({ n }: { n: number }) => `${n} settings`,
  productsAwaiting: ({ n }: { n: number }) => `${n} product${n === 1 ? '' : 's'} waiting for you`,
  checklistDraft: ({ version }: { version: number }) => `checklist draft version ${version}`,
  /** ***Sudah sesuai*** on the four settings pages. */
  reviewedAction: 'Mark as reviewed',
  reviewedDone: 'Reviewed ✓',
  reviewedNote: 'Its step on the Overview is ticked. Nothing on this page changed.',
  /** The directory's *Last activity* and *Last coached*. */
  never: 'Never',
  today: 'Today',
  daysAgo: ({ days }: { days: number }) => `${days} day${days === 1 ? '' : 's'} ago`,
  /** **The override of a final campaign standing** (P18.3-T2 AC-8; ADR-0144 §4): our words, the prototype draws none. */
  override: {
    overrideFor: ({ name, campaign }: { name: string; campaign: string }) => `Override ${name}’s result for ${campaign}`,
    overriddenBy: ({ name, day, reason }: { name: string; day: string; reason: string }) =>
      `Overridden by ${name} on ${day}: ${reason}`,
    resultNow: 'Result now',
    newResult: 'New result',
    reason: 'Reason',
    save: 'Save',
    clear: 'Clear override',
    close: 'Close',
    saved: 'Result overridden',
    cleared: 'Override cleared',
    achieved: 'Achieved',
    notAchieved: 'Not achieved',
  },
};

const id: MessagesOf<typeof en> = {
  title: kept('Overview'),
  allGroups: 'Semua group',
  noGroup: 'Tanpa group',
  groupFilter: 'Informal group',
  usageTitle: ({ system }) => `1 · Pemakaian ${system}`,
  peopleTitle: '2 · Pemakaian per orang',
  powerTitle: `3 · ${kept('Power user')}`,
  coachingTitle: `4 · ${kept('Coaching')}`,
  complianceTitle: `5 · ${kept('Compliance')}`,
  performanceTitle: '6 · Performa vs target',
  productionTitle: '7 · Produksi 6 bulan',
  usageInfo: ({ system }) =>
    `Pakai = melakukan sendiri minimal satu hal di ${system} dalam 30 hari terakhir, hari ini termasuk: isi Activity, `
    + 'ubah lead atau goal, menyelesaikan modul training, check-in event lewat QR, ikut campaign, membuat Proposal atau '
    + 'FNA, menambah Calendar, atau 1-on-1. Hanya login tidak dihitung, dan yang diisikan orang lain dihitung untuk '
    + 'pengisinya.\nLeader = AB dan AAB. Akun tes tidak pernah dihitung.',
  peopleInfo: 'Dari hari terakhir orang itu melakukan sesuatu sendiri di aplikasi (aturan sama dengan bagian 1) sampai hari ini.'
    + '\nBelum pernah pakai = tidak pernah sama sekali. Pakai > 14 hari lalu = terakhir 15 hari lalu atau lebih. Pakai ≤ 14 '
    + 'hari = dalam 14 hari terakhir.\nPakai > 14 hari lalu tetap terhitung pakai di bagian 1 selama masih dalam 30 hari.',
  powerInfo: 'Power user = ada Activity tercatat untuknya di minimal 10 dari 30 hari terakhir, termasuk hari yang diisikan '
    + 'leader.\nDulu power user = pernah 10 hari atau lebih dalam satu bulan kalender, tapi tidak sekarang.',
  coachingInfo: 'Dari 1-on-1 terakhir yang diterima orang itu dan sudah difinalisasi, sampai hari ini: belum pernah, lebih dari '
    + '14 hari lalu, atau dalam 14 hari. Coaching yang ia berikan ke orang lain tidak dihitung, jadi Owner yang tidak punya '
    + 'atasan selalu terbaca belum pernah.',
  complianceInfo: 'Tiap kartu menghitung anggota yang sudah melakukannya, urut dari persen terendah:'
    + '\nLeads Mgmt: menambah, mengubah atau menindaklanjuti lead sendiri dalam 30 hari terakhir.'
    + '\nHome screen: membuka AgencyBoost sebagai aplikasi terpasang (dari ikon di layar utama HP atau tablet, bukan di browser) dalam 30 hari terakhir.'
    + '\nNotifikasi: notifikasi aktif di minimal satu perangkat, saat ini.'
    + '\nActivity Mgmt: ada Activity tercatat untuknya dalam 7 hari terakhir, diisi sendiri atau oleh leader.'
    + '\nFinancial Needs Analysis: pernah menyimpan satu.'
    + '\nProposal: pernah membuat PDF Proposal.'
    + '\nCalendar: pernah menambah item Calendar sendiri.'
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
  usedHeadline: ({ system }) => `Sudah pakai ${system}`,
  usedOf: ({ of }) => `dari ${of} anggota`,
  usedName: ({ used, of, pct, system }) => `${used} dari ${of} anggota sudah pakai ${system} dalam 30 hari terakhir, ${pct}`,
  leader: kept('Leader'),
  agent: kept('Agent'),
  groupRow: ({ leaders, agents }) => `${kept('Leader')} ${leaders} · ${kept('Agent')} ${agents}`,
  filterTo: ({ name }) => `Tampilkan halaman untuk ${name}`,
  usageNever: 'Belum pernah pakai',
  usageLapsed: 'Pakai > 14 hari lalu',
  usageRecent: 'Pakai ≤ 14 hari',
  coachingNever: 'Belum pernah coaching',
  coachingLapsed: 'Coaching > 14 hari lalu',
  coachingRecent: 'Coaching ≤ 14 hari',
  powerRule: '10+ hari aktif / 30 hari',
  powerNever: 'Belum pernah',
  powerPast: 'Dulu power user',
  powerNow: kept('Power user'),
  powerLast: ({ month }) => `Terakhir ${month}`,
  newTag: 'BARU',
  usedDaysAgo: ({ n }) => `Pakai ${n} hari lalu`,
  usedToday: 'Pakai hari ini',
  inTeam: ({ n }) => `${n} orang di timnya`,
  seeAll: ({ n }) => `Lihat semua (${n}) ›`,
  showFewer: 'Tampilkan lebih sedikit',
  nobodyHere: 'Tidak ada orang di sini.',
  lowestFirst: 'terendah dulu',
  category: {
    training: kept('Training'),
    goals: kept('Goal Setting'),
    activity: kept('Activity Mgmt'),
    leads: kept('Leads Mgmt'),
    activation: kept('Activation'),
    events: kept('Events'),
    campaigns: kept('Campaigns'),
    homescreen: 'Home screen',
    notif: 'Notifikasi',
    calendar: kept('Calendar'),
    proposal: 'Proposal',
    fna: kept('Financial Needs Analysis'),
  },
  cardOf: ({ count, of, unit }) => `${count} dari ${of} ${unit}`,
  unitMembers: 'anggota',
  unitNewAgents: 'agent baru',
  cardName: ({ name, pct, count, of, unit }) => `${name}: ${pct}, ${count} dari ${of} ${unit}. Buka daftarnya`,
  dialogTitle: ({ name, done, of }) => `${name} · ${done} dari ${of} selesai`,
  ruleLine: ({ rule, period }) => `Selesai = ${rule} · ${period}`,
  rule: {
    training: 'modul ini sudah diselesaikan',
    goals: `target ${kept('APE')} sudah diisi`,
    activity: 'ada aktivitas tercatat',
    leads: 'menambah, mengubah atau menindaklanjuti lead sendiri',
    activation: 'sudah ada penjualan pertama',
    events: 'hadir, atau terdaftar di event mendatang',
    eventUpcoming: 'terdaftar di event ini',
    eventPast: 'kehadiran di event ini dikonfirmasi',
    campaigns: 'ikut minimal satu campaign',
    campaign: 'ikut campaign ini',
    homescreen: 'dibuka dari ikon di layar utama',
    notif: 'notifikasi aktif di minimal satu perangkat',
    calendar: 'pernah menambah jadwal sendiri',
    proposal: 'pernah membuat PDF Proposal',
    fna: 'pernah menyimpan hasil analisa',
  },
  period: {
    anyTime: 'kapan saja',
    year: ({ year }) => `tahun ${year}`,
    last7Days: '7 hari terakhir',
    last30Days: '30 hari terakhir',
    now: 'saat ini',
    today: 'hari ini',
    newAgents: ({ year }) => `bergabung tahun ${year}`,
    campaign: 'selama periode campaign',
  },
  howTo: ({ path }) => `Caranya: ${path}`,
  path: {
    homescreen: 'Profil › Instal aplikasi di HP',
    notif: 'Profil › Notifikasi › Nyalakan',
    calendar: `${kept('Calendar')} › + Tambah`,
    proposal: 'Lainnya › Aktivitas › Proposal',
    fna: `Lainnya › Aktivitas › ${kept('Financial Needs Analysis')}`,
  },
  step: {
    homescreen: ({ system }) => `yuk pasang ${system} di layar utama HP`,
    notif: ({ system }) => `yuk nyalakan notifikasi ${system}`,
    calendar: ({ system }) => `yuk isi jadwal kamu di ${system}`,
    proposal: ({ system }) => `yuk coba buat proposal di ${system}`,
    fna: ({ system }) => `yuk coba ${kept('Financial Needs Analysis')} di ${system}`,
  },
  nudge: ({ name, step, path }) => `Halo ${name}, ${step}: ${path}. Terima kasih!`,
  why: {
    neverSignedIn: 'Belum pernah login',
    iconLapsed: ({ days }) => `Terakhir dari ikon ${days} hari lalu`,
    iosNotInstalled: 'iPhone · belum instal',
    neverFromIcon: 'Belum pernah buka dari ikon',
    blocked: 'Diblokir di perangkat',
    neverAsk: 'Pilih "Jangan tanya lagi"',
    later: ({ n }) => `Pilih "Nanti saja" ${n}×`,
    turnedOff: ({ day }) => `Notifikasi dimatikan ${day}`,
    notAsked: 'Belum ditanya',
    noItem: 'Belum ada jadwal sendiri',
    draft: 'Ada draf, belum jadi PDF',
    neverMade: 'Belum pernah buat',
    notSaved: 'Sudah sampai hasil, belum disimpan',
    started: 'Berhenti di pertanyaan',
    noLeads: 'Belum punya lead',
    leadsLapsed: ({ days }) => `Terakhir mengubah lead ${days} hari lalu`,
    leadsUntouched: 'Punya lead, belum pernah mengubahnya sendiri',
    leadsLate: ({ n }) => `${n} lead terlambat`,
  },
  did: {
    homescreen: ({ days }) => `Dibuka dari ikon · ${days === 0 ? 'hari ini' : `${days} hari lalu`}`,
    notif: ({ n }) => `Aktif di ${n} perangkat`,
    calendar: ({ n, day }) => `${n} jadwal · terakhir ${day}`,
    proposal: ({ n, day }) => `${n} proposal · terakhir ${day}`,
    fna: ({ n, day }) => `${n} selesai · ${day}`,
    leads: ({ days }) => `Terakhir mengubah lead ${days === 0 ? 'hari ini' : `${days} hari lalu`}`,
  },
  filledByLeader: `Diisi oleh ${kept('leader')}`,
  module: ({ name }) => `Modul: ${name}`,
  event: ({ name }) => `Event: ${name}`,
  campaign: ({ name }) => `Campaign: ${name}`,
  allEvents: 'Semua event',
  allCampaigns: 'Semua campaign',
  pickItem: 'Pilih',
  notDone: 'Belum selesai',
  done: 'Sudah selesai',
  close: 'Tutup',
  totalKpm: kept('Total KPM'),
  groupCounts: ({ groups, abGroups }) => `${groups} informal group · ${abGroups} group AB`,
  groupTotal: ({ n }) => `Total · ${n} group AB`,
  abGroup: ({ name }) => `${kept('Group')} ${name}`,
  people: ({ n }) => `${n} orang`,
  ape: kept('APE'),
  activeAgent: kept('Active Agent'),
  rekrut: 'Rekrut',
  monthlyTarget: 'target bulanan',
  noGoal: `${kept('Goal')} belum diatur`,
  notUploaded: 'Belum diunggah',
  group: kept('Group'),
  groupFor: ({ name }) => `${kept('Group')} untuk ${name}`,
  setTarget: ({ what, name }) => `${what} ${name}: atur target bulanan`,
  previousMonth: 'Bulan sebelumnya',
  nextMonth: 'Bulan berikutnya',
  noAbGroups: 'Belum ada group AB.',
  notUploadedMonths: ({ months }) => `${months}: belum diunggah`,
  chartName: ({ month, value }) => `${month}: ${value}`,
  loading: `Memuat ${kept('Overview')}…`,
  tryAgain: 'Coba lagi',
  noData: 'Belum ada data',
  setupTitle: `Siapkan ${kept('KPM')}`,
  setupDone: ({ n }) => `${n} dari 7 selesai`,
  stepDone: 'selesai',
  stepOpen: 'belum',
  importStep: 'Impor anggota',
  uploadStep: ({ month }) => (month ? `Unggah produksi ${month}` : 'Unggah produksi'),
  targetStep: 'Atur target bulanan group AB',
  noTarget: `${kept('Target')} belum diatur`,
  targetGroups: ({ n }) => `${n} group AB sudah punya target`,
  branchEmpty: 'Alamat dan telepon belum diisi',
  activityMeta: 'Cek aktivitas dan ratio benchmarks',
  checklistMeta: 'Cek checklist 90 hari agen baru',
  productsMeta: 'Pilih produk yang dijual agen',
  onlyYou: 'Baru 1 anggota: Anda',
  members: ({ n }) => `${n} anggota`,
  openUntil: ({ day }) => `Terbuka sampai ${day}`,
  allSettings: 'Semua pengaturan',
  allSettingsMeta: ({ n }) => `${n} halaman`,
  settingsTitle: `Pengaturan ${kept('KPM')}`,
  settingsCount: ({ n }) => `${n} pengaturan`,
  productsAwaiting: ({ n }) => `${n} produk menunggu Anda`,
  checklistDraft: ({ version }) => `checklist draf versi ${version}`,
  reviewedAction: 'Sudah sesuai',
  reviewedDone: 'Sudah sesuai ✓',
  reviewedNote: `Langkahnya di ${kept('Overview')} sudah dicentang. Tidak ada yang berubah di halaman ini.`,
  never: 'Tidak pernah',
  today: 'Hari ini',
  daysAgo: ({ days }) => `${days} hari lalu`,
  override: {
    overrideFor: ({ name, campaign }) => `Ubah hasil ${name} untuk ${campaign}`,
    overriddenBy: ({ name, day, reason }) => `Diubah oleh ${name} pada ${day}: ${reason}`,
    resultNow: 'Hasil saat ini',
    newResult: 'Hasil baru',
    reason: 'Alasan',
    save: 'Simpan',
    clear: 'Pulihkan hasil',
    close: 'Tutup',
    saved: 'Hasil diubah',
    cleared: 'Hasil dipulihkan',
    achieved: 'Tercapai',
    notAchieved: 'Tidak tercapai',
  },
};

export const kpmOverviewMessages = defineMessages({ en, id });
