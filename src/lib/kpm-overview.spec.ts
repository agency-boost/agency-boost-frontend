import { describe, expect, it } from 'vitest';
import { kpmOverviewMessages } from '@/i18n/messages/kpm-overview';
import {
  adoptionNote, barWidth, cardPeriod, complianceTone, daysAgoWords, firstRows, groupParam, officeLine, REVIEWED_PAGES, rowCount, SETTINGS_HUB_HREF,
  SETTINGS_PAGE_COUNT, SETTINGS_PAGES, settingsLine, SETUP_STEPS, shiftMonth, uploadHref, visibleRows, type OverviewPerson,
} from './kpm-overview';

/** A person on the Overview's lists. */
const person = (membershipId: string, over: Partial<OverviewPerson> = {}): OverviewPerson => ({
  membershipId, name: membershipId.toUpperCase(), role: 'agent', photoUrl: null, phone: null, groupId: 'g',
  abMembershipId: 'ab', depth: 1, leaderIds: ['ab'],
  usage: { status: 'recent', days: 1, usedInWindow: true }, coaching: { status: 'never', days: null },
  power: { status: 'never', lastMonth: null }, signedIn: true, ...over,
});

/** Agus (AB), Sari (AAB) over Rina, Indah his own; Maya (AB) in Tanpa group. */
const PEOPLE = [
  person('agus', { role: 'ab', depth: 0, leaderIds: [] }),
  person('sari', { role: 'aab', depth: 1, leaderIds: ['agus'] }),
  person('rina', { depth: 2, leaderIds: ['agus', 'sari'], usage: { status: 'never', days: null, usedInWindow: false } }),
  person('indah', { leaderIds: ['agus'], usage: { status: 'lapsed', days: 20, usedInWindow: true } }),
  person('maya', { role: 'ab', depth: 0, groupId: null, abMembershipId: 'maya', leaderIds: [] }),
];
const GROUPS = [{ groupId: 'g', name: 'Circle' }, { groupId: null, name: null }];

describe('P19.19-T1 AC-3 the tree for a tile', () => {
  it('P19.19-T1 AC-3 the people who match, and every leader whose team matches, with their team’s real size (UI-305, UI-306)', () => {
    const tree = visibleRows(PEOPLE, GROUPS, (p) => p.usage.status === 'never');
    expect(tree.map((g) => g.name)).toEqual(['Circle']);
    expect(tree[0].rows.map((r) => [r.person.membershipId, r.matches, r.teamSize])).toEqual([
      ['agus', false, 3], ['sari', false, 1], ['rina', true, 0],
    ]);
  });

  it('P19.19-T1 AC-3 the team’s size is the same whatever the tile; a group with nobody to show is left out', () => {
    const tree = visibleRows(PEOPLE, GROUPS, (p) => p.usage.status === 'recent');
    expect(tree.map((g) => [g.name, g.rows.map((r) => [r.person.membershipId, r.teamSize])])).toEqual([
      ['Circle', [['agus', 3], ['sari', 1]]], [null, [['maya', 0]]],
    ]);
  });

  it('P19.19-T1 AC-1 the first people across groups, then the rest behind Lihat semua', () => {
    const tree = visibleRows(PEOPLE, GROUPS, () => true);
    expect(rowCount(tree)).toBe(5);
    expect(rowCount(firstRows(tree, 3))).toBe(3);
    expect(firstRows(tree, 3).map((g) => g.name)).toEqual(['Circle']);
    expect(rowCount(firstRows(tree, 7))).toBe(5);
  });

  it('a leader there for their team alone is not counted, and is shown above the first who match', () => {
    const tree = firstRows(visibleRows(PEOPLE, GROUPS, (p) => p.depth > 0 && p.role === 'agent'), 1);
    expect(tree.flatMap((g) => g.rows.map((r) => [r.person.membershipId, r.matches]))).toEqual([['agus', false], ['sari', false], ['rina', true]]);
    expect(rowCount(tree)).toBe(1);
  });
});

describe('P19.19-T3 AC-2 the compliance cards’ colour', () => {
  const SPLITS = { lowBelowPct: 34, highFromPct: 67 };
  it.each([[0, 'red'], [33, 'red'], [34, 'amber'], [66, 'amber'], [67, 'green'], [100, 'green'], [null, 'grey']] as const)(
    'P19.19-T3 AC-2 %s%% is %s: red below 34, yellow below 67, green from 67', (pct, tone) => {
      expect(complianceTone(pct, SPLITS)).toBe(tone);
    },
  );

  it('P19.19-T3 AC-2 a bar: a sliver for anything above zero, never past full, nothing over nobody', () => {
    expect([barWidth(1, 1000), barWidth(0, 5), barWidth(5, 0), barWidth(7, 5), barWidth(null, 5), barWidth(13, 30)])
      .toEqual([2, 0, 0, 100, 0, 43]);
  });
});

describe('P19.19 the Overview’s links, the setup card and the month switcher', () => {
  it('P19.19-T1 AC-2 the group filter’s parameter: an id, none for Tanpa group, nothing for the KPM', () => {
    expect([groupParam(null), groupParam({ groupId: 'g1', name: 'Circle' }), groupParam({ groupId: null, name: null })])
      .toEqual([null, 'g1', 'none']);
  });

  it('P19.19-T2 AC-1 the month switcher steps across a year', () => {
    expect([shiftMonth('2026-11', -1), shiftMonth('2026-01', -1), shiftMonth('2026-12', 1)]).toEqual(['2026-10', '2025-12', '2027-01']);
  });

  it('P19.3-T2 AC-4, P19.19-T4 AC-2 the seven steps in the card’s order; the last is the AB groups’ monthly targets', () => {
    expect([...SETUP_STEPS]).toEqual([
      'branch-info', 'activity-types', 'activation-checklist', 'products', 'import', 'upload', 'recruit-target',
    ]);
    expect([...REVIEWED_PAGES]).toEqual(SETUP_STEPS.slice(0, 4));
    expect(uploadHref('2026-11')).toBe('/kpm/data-upload?month=2026-11');
  });

  it('P19.19 Pengaturan KPM opens the hub; its line counts the pages and says what waits', () => {
    expect(SETTINGS_HUB_HREF).toBe('/kpm/settings');
    expect(SETTINGS_PAGE_COUNT).toBe(SETTINGS_PAGES.length + 1);
    expect(settingsLine({ productsAwaiting: 2, checklistDraftVersion: 2 }, 'id'))
      .toBe('11 pengaturan · 2 produk menunggu Anda · checklist draf versi 2');
    expect(settingsLine({ productsAwaiting: 0, checklistDraftVersion: null })).toBe('11 settings');
  });

  it('the office’s line and the directory’s days', () => {
    expect(officeLine({ companyName: 'Prudential', code: '0417', branch: 'BSD' })).toBe('Prudential · KPM 0417 — BSD');
    expect([daysAgoWords(0), daysAgoWords(1), daysAgoWords(14), daysAgoWords(null)]).toEqual(['Today', '1 day ago', '14 days ago', 'Never']);
    expect(daysAgoWords(3, 'id')).toBe('3 hari lalu');
  });
});

describe('The five cards of 17 December 2026: the line under a name', () => {
  const t = kpmOverviewMessages.id as never;
  const note = (category: Parameters<typeof adoptionNote>[0], cell: object, signedIn = true) =>
    adoptionNote(category, { membershipId: 'm', done: false, on: null, status: 'none', ...cell } as never, { signedIn }, '2026-12-17', t, 'id');

  it.each([
    ['homescreen', { status: 'lapsed', on: '2026-11-07' }, 'Terakhir dari ikon 40 hari lalu'],
    ['homescreen', { status: 'ios_not_installed' }, 'iPhone · belum instal'],
    ['homescreen', { status: 'never' }, 'Belum pernah buka dari ikon'],
    ['notif', { status: 'blocked' }, 'Diblokir di perangkat'],
    ['notif', { status: 'never_ask' }, 'Pilih "Jangan tanya lagi"'],
    ['notif', { status: 'later', count: 2 }, 'Pilih "Nanti saja" 2×'],
    ['notif', { status: 'not_asked' }, 'Belum ditanya'],
    ['calendar', {}, 'Belum ada jadwal sendiri'],
    ['proposal', { status: 'draft' }, 'Ada draf, belum jadi PDF'],
    ['proposal', {}, 'Belum pernah buat'],
    ['fna', { status: 'not_saved' }, 'Sudah sampai hasil, belum disimpan'],
    ['fna', { status: 'started' }, 'Berhenti di pertanyaan'],
  ] as const)('%s %o says why not, in red: %s', (category, cell, text) => {
    expect(note(category, cell)).toEqual({ text, tone: 'red' });
  });

  it('somebody who never signed in says only that, whatever the card', () => {
    for (const c of ['homescreen', 'notif', 'calendar', 'proposal', 'fna'] as const) expect(note(c, {}, false)?.text).toBe('Belum pernah login');
  });

  it('who has done it says what they did, in grey; the seven older cards say nothing', () => {
    expect(note('homescreen', { done: true, status: 'opened', on: '2026-12-17' })).toEqual({ text: 'Dibuka dari ikon · hari ini', tone: 'grey' });
    expect(note('notif', { done: true, status: 'active', count: 2 })?.text).toBe('Aktif di 2 perangkat');
    expect(note('fna', { done: true, status: 'finished', count: 3, on: '2026-12-10' })?.text).toMatch(/^3 selesai · 10 Des/);
    expect(note('training', { done: true })).toBeNull();
  });
});

describe('the 12 cards’ periods (owner, 23 December 2026)', () => {
  const t = kpmOverviewMessages.id;
  it('each card says the span it counts over', () => {
    const label = (c: Parameters<typeof cardPeriod>[0]) => t.cardPeriod[cardPeriod(c)];
    expect(['activity', 'leads', 'calendar', 'proposal', 'fna', 'homescreen'].map((c) => label(c as never))).toEqual(Array(6).fill('30 hari terakhir'));
    expect(['goals', 'campaigns', 'events', 'activation'].map((c) => label(c as never))).toEqual(Array(4).fill('tahun ini'));
    expect([label('training'), label('notif')]).toEqual(['sejak bergabung', 'saat ini']);
  });

  it('Calendar, Proposal, FNA done more than 30 days ago say when, in red', () => {
    const note = (category: Parameters<typeof adoptionNote>[0], on: string | null) =>
      adoptionNote(category, { membershipId: 'm', done: false, on, status: 'lapsed' } as never, { signedIn: true }, '2026-12-17', t as never, 'id');
    for (const c of ['calendar', 'proposal', 'fna'] as const) {
      expect(note(c, '2026-11-07')).toEqual({ text: 'Terakhir 40 hari lalu', tone: 'red' });
      expect(note(c, null)).toEqual({ text: 'Terakhir lebih dari 30 hari lalu', tone: 'red' });
    }
  });
});

describe('Leads Mgmt, aktif kelola lead (owner, 2026-12-21): the line under a name', () => {
  const t = kpmOverviewMessages.id as never;
  const note = (cell: object, signedIn = true) =>
    adoptionNote('leads', { membershipId: 'm', done: false, on: null, status: 'inactive', count: 0, ...cell } as never, { signedIn }, '2026-12-21', t, 'id');

  it('done: when they last worked on a lead, in grey, with any late lead', () => {
    expect(note({ done: true, status: 'active', on: '2026-12-21' })).toEqual({ text: 'Terakhir mengelola lead hari ini', tone: 'grey' });
    expect(note({ done: true, status: 'active', on: '2026-12-18', count: 2 }))
      .toEqual({ text: 'Terakhir mengelola lead 3 hari lalu · 2 lead terlambat', tone: 'grey' });
  });

  it.each([
    [{ status: 'no_leads' }, 'Belum punya lead'],
    [{ on: '2026-11-11' }, 'Terakhir mengelola lead 40 hari lalu'],
    [{ on: '2026-11-11', count: 3 }, 'Terakhir mengelola lead 40 hari lalu · 3 lead terlambat'],
    [{ on: null, count: 1 }, 'Punya lead, belum pernah mengelolanya sendiri · 1 lead terlambat'],
  ] as const)('not done %o says why, in red: %s', (cell, text) => {
    expect(note(cell)).toEqual({ text, tone: 'red' });
  });

  it('somebody who never signed in says only that', () => {
    expect(note({ status: 'no_leads' }, false)).toEqual({ text: 'Belum pernah login', tone: 'red' });
  });
});
