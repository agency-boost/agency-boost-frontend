import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubFetch } from '@test/harness';
import {
  AGUS_ROW, BUDI, dashboard, DIMAS, goalCell, rp, SARI, SARI_UNIT, TONO, unitRow, WULAN, YANTI,
} from '@test/unit-dashboard-fixtures';
import {
  candidates, countWords, dialogGroups, everyRow, gapWords, goalBar, goalWords, inputsOf, lockedWords, missingWords,
  namesMissing, namesNewHires, notUploaded, targetWords, newHireWords, onPaceWords, OWN_COPY, periodFrom, prefill, productionChanges, productionToast,
  PROTOTYPE_COPY, provenanceWords, readUnitDashboard, readerName, recruitLine, regroup, rowName, salesLine, STATUS_TOOLTIP,
  totalNote, totalRecruitLine, touchesWords, UNIT_PERIODS, unitPeriods, updateUnitProduction,
  goalMet, marksOf, matchesFilter, readUnitActivities, rowHref, sectionCount, splitMoney, statusShown, statusTally, tabFrom,
  addGroupMembers, DEFAULT_PERIOD, keepView, progressTone, readUnitPotensi, storedView, UNIT_VIEWS, unitViews, viewFrom,
  type UnitRow,
} from './unit-dashboard';
import { formatMonthLong } from './format';
import { messagesIn } from '@/i18n/catalogue';
import { unitDashboardMessages } from '@/i18n/messages/unit-dashboard';

describe('the Unit Dashboard’s client', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('P19.18-T1 AC-1 reads the period from the address, Tahun ini when it names none or one it does not know', () => {
    expect(DEFAULT_PERIOD).toBe('year');
    expect(periodFrom('7d')).toBe('7d');
    expect(periodFrom('month')).toBe('month');
    expect(periodFrom(['month', 'year'])).toBe('month');
    expect(periodFrom(undefined)).toBe('year');
    expect(periodFrom('week')).toBe('year');
    expect(periodFrom(null)).toBe('year');
  });

  it('P15-T2 asks for the period, and with for only when it names a unit below the reader', async () => {
    const { calls } = stubFetch({ '/unit/dashboard': { body: dashboard() } });
    await readUnitDashboard({ period: '7d' });
    await readUnitDashboard({ period: 'year', for: 'mem-sari' });
    await readUnitDashboard();
    expect(calls.map((c) => c.url)).toEqual([
      'http://api.test/api/v1/unit/dashboard?period=7d',
      'http://api.test/api/v1/unit/dashboard?period=year&for=mem-sari',
      'http://api.test/api/v1/unit/dashboard',
    ]);
  });

  it('P15-T3 AC-3 saves with PATCH /unit/dashboard/production, the body as given', async () => {
    const { calls } = stubFetch({ 'PATCH /unit/dashboard/production': { body: { updated: 1, state: {} } } });
    const body = { month: '2026-10', revision: 7, rows: [{ membershipId: 'mem-dimas', apeMonthlyMinor: rp(70) }] };
    await expect(updateUnitProduction(body)).resolves.toEqual({ updated: 1, state: {} });
    expect(calls[0].url).toBe('http://api.test/api/v1/unit/dashboard/production');
    expect(calls[0].init.method).toBe('PATCH');
    expect(JSON.parse(calls[0].init.body as string)).toEqual(body);
  });
});

describe('the words a row is drawn in', () => {
  it('P15-T2 AC-3 names the reader’s own row You ({first name})', () => {
    expect(readerName('Agus Santoso')).toBe('You (Agus)');
    expect(rowName(AGUS_ROW)).toBe('You (Agus)');
    expect(rowName(DIMAS)).toBe('Dimas Pratama');
  });

  it('P15-T2 AC-3, P18.9-T3 AC-1 writes the goal line over or short — the percentage whole — over its achieved-of-target, compact, one Rp (UI-030)', () => {
    expect(goalWords(goalCell())).toEqual({ tone: 'short', line: '82% · Rp 14,4 Jt short', sub: 'Rp 65,6 Jt of 80 Jt' });
    expect(goalWords(goalCell({ actualMinor: rp(108), attainmentPct: 135, targetMet: true, overMinor: rp(28) })))
      .toEqual({ tone: 'over', line: '135% · +Rp 28 Jt over', sub: 'Rp 108 Jt of 80 Jt' });
    // The client's own example (UI-030): it wrapped as *Rp 357.500.000 of Rp 712.666.667*.
    expect(goalWords({ targetMinor: rp(712.666667), actualMinor: rp(357.5), attainmentPct: 50 }).sub).toBe('Rp 357,5 Jt of 712,7 Jt');
  });

  it('P15-T2 AC-3 never shows a missing figure as 0: Not uploaded yet, and No goal set', () => {
    expect(goalWords(goalCell({ actualMinor: null, attainmentPct: null })))
      .toEqual({ tone: 'missing', line: 'Not uploaded yet', sub: 'of Rp 80 Jt target' });
    // The figure alone is labelled (P18.7-T3 AC-2; UI-030), which it was not until 2026-10-26.
    expect(goalWords(goalCell({ set: false, targetMinor: null, attainmentPct: null })))
      .toEqual({ tone: 'none', line: 'No goal set', sub: 'produced Rp 65,6 Jt' });
    expect(goalWords({ targetMinor: null, actualMinor: null, attainmentPct: null }))
      .toEqual({ tone: 'none', line: 'No goal set', sub: null });
  });

  it('P18.7-T3 AC-2 labels a figure that stands without a target: produced Rp 29 Jt, on every row and total', () => {
    // The client's own row (UI-030): *"You (Agus): No goal set · Rp 29.000.000"*, an unlabelled number.
    const agus = goalWords({ set: false, targetMinor: null, actualMinor: rp(29), attainmentPct: null });
    expect(agus).toEqual({ tone: 'none', line: 'No goal set', sub: 'produced Rp 29 Jt' });
    expect(OWN_COPY.produced('Rp 29 Jt')).toBe('produced Rp 29 Jt');
    // A total of nobody's targets says it the same way, and a figure beside its target needs no label.
    expect(goalWords({ targetMinor: null, actualMinor: rp(131.2), attainmentPct: null }).sub).toBe('produced Rp 131,2 Jt');
    expect(goalWords(goalCell()).sub).toBe('Rp 65,6 Jt of 80 Jt');
    expect(goalWords(goalCell({ actualMinor: null, attainmentPct: null })).sub).toBe('of Rp 80 Jt target');
  });

  it('P18.7-T3 AC-1 draws a phone card’s goal bar from the server’s percentage, capped, and none without a figure or a target', () => {
    expect(goalBar(goalCell())).toBe(82);
    expect(goalBar(goalCell({ attainmentPct: 135 }))).toBe(100);
    expect(goalBar(goalCell({ attainmentPct: 45.6 }))).toBe(46);
    expect(goalBar(goalCell({ attainmentPct: -3 }))).toBe(0);
    // A percentage with nothing to show is the cell's own zero (the line's *0%*), drawn as an empty bar.
    expect(goalBar({ targetMinor: rp(100), actualMinor: rp(0), attainmentPct: null })).toBe(0);
    // No target, a month made already, no figure: nothing to draw — an empty track would read as zero.
    expect(goalBar(goalCell({ set: false, targetMinor: null, attainmentPct: null }))).toBeNull();
    expect(goalBar({ targetMinor: null, actualMinor: rp(29), attainmentPct: null })).toBeNull();
    expect(goalBar(goalCell({ targetMinor: 0, attainmentPct: null }))).toBeNull();
    expect(goalBar(goalCell({ actualMinor: null, attainmentPct: null }))).toBeNull();
  });

  it('P15-T2 AC-3 says a month made before it began is made, never 0% of Rp 0 (ADR-0047)', () => {
    const made = goalCell({ targetMinor: 0, actualMinor: rp(12), attainmentPct: null, gapMinor: 0, overMinor: rp(12), policiesNeeded: 0, targetMet: true });
    expect(goalWords(made)).toEqual({ tone: 'over', line: 'Year’s target made', sub: 'produced Rp 12 Jt' });
    expect(goalWords({ ...made, actualMinor: null })).toEqual({ tone: 'over', line: 'Year’s target made', sub: 'Not uploaded yet' });
    // A total whose target-holding rows were all made sums to a target of 0, and says the same.
    expect(goalWords({ targetMinor: 0, actualMinor: rp(30), attainmentPct: null }).line).toBe('Year’s target made');
    expect(gapWords(made)).toEqual({
      value: 'Year’s target made',
      note: 'The year’s target was made before this month began — this month needs nothing more.',
    });
  });

  it('P15-T2 AC-4 works a total’s over and short from its two sums, when the server sends no gap', () => {
    expect(goalWords({ targetMinor: rp(100), actualMinor: rp(120), attainmentPct: 120 }).line).toBe('120% · +Rp 20 Jt over');
    expect(goalWords({ targetMinor: rp(100), actualMinor: rp(40), attainmentPct: 40 }).line).toBe('40% · Rp 60 Jt short');
    // A percentage with nothing to show is the cell's own zero, not a missing one.
    expect(goalWords({ targetMinor: rp(100), actualMinor: rp(40), attainmentPct: null }).line).toBe('0% · Rp 60 Jt short');
  });

  it('P15-T2 AC-3 writes the leads lines, the recruit line a dash when there is nothing to recruit', () => {
    const counts = { salesOpen: 12, salesClosing: 3, recruitOpen: 2, recruitNominated: 1 };
    expect(salesLine(counts)).toEqual({ count: 12, rest: '· 3 closing' });
    expect(recruitLine(counts)).toEqual({ count: 2, rest: '· 1 nominated' });
    expect(recruitLine({ ...counts, recruitOpen: 0, recruitNominated: 0 })).toBeNull();
    expect(recruitLine({ ...counts, recruitOpen: 0, recruitNominated: 1 })).toEqual({ count: 0, rest: '· 1 nominated' });
  });

  it('P15-T2 AC-4 writes a total’s recruits as potential recruit or recruits', () => {
    const counts = { salesOpen: 1, salesClosing: 0, recruitOpen: 4, recruitNominated: 1 };
    expect(totalRecruitLine(counts)).toEqual({ count: 1, rest: 'potential recruit' });
    expect(totalRecruitLine({ ...counts, recruitNominated: 3 })).toEqual({ count: 3, rest: 'potential recruits' });
    expect(totalRecruitLine({ ...counts, recruitNominated: 0 })).toBeNull();
  });

  it('P15-T2 AC-3 writes goal activities against their target, pro-rated under Last 7 days, and no bar without a target', () => {
    // *Goal activities*, not *touches*, since ADR-0165 §2 (P18.5-T15 AC-5).
    expect(touchesWords({ logged: 85, target: 95 }, 'month')).toEqual({ logged: 85, rest: '/ 95 goal activities', pct: 89 });
    expect(touchesWords({ logged: 20, target: 22 }, '7d')).toEqual({ logged: 20, rest: '/ 22 pro-rated goal activities', pct: 91 });
    expect(touchesWords({ logged: 140, target: 95 }, 'year').pct).toBe(100);
    expect(touchesWords({ logged: 0, target: 0 }, 'month').pct).toBe(100);
    expect(touchesWords({ logged: 7, target: null }, 'month')).toEqual({ logged: 7, rest: 'goal activities', pct: null });
  });

  it('P18.5-T15 AC-5 never calls the figure touches, singular at one, and names the three types it counts', () => {
    expect(touchesWords({ logged: 1, target: null }, 'month').rest).toBe('goal activity');
    expect(touchesWords({ logged: 0, target: 1 }, 'month').rest).toBe('/ 1 goal activity');
    expect(touchesWords({ logged: 2, target: null }, 'month').rest).not.toContain('touch');
    expect(OWN_COPY.activityRule).toBe(
      'The activities a goal is built from: Set appointment, Sales meeting, Submission polis. Not every activity logged.',
    );
  });

  it('P15-T2 AC-5 writes the breakdown’s counts, pro-rated under Last 7 days', () => {
    expect(countWords({ logged: 63, target: 70 }, 'month')).toBe('63/70');
    expect(countWords({ logged: 14, target: 16 }, '7d')).toBe('14/16 pro-rated');
    expect(countWords({ logged: 3, target: null }, 'year')).toBe('3');
  });

  it('P15-T2 AC-5 writes the gap and the policies it needs, singular at one', () => {
    expect(gapWords(goalCell())).toEqual({
      value: 'Rp 14,4 Jt remaining', note: '≈ 1 policy needed at their avg case size of Rp 18 Jt.',
    });
    expect(gapWords(goalCell({ policiesNeeded: 3 })).note).toBe('≈ 3 policies needed at their avg case size of Rp 18 Jt.');
    expect(gapWords(goalCell({ policiesNeeded: null })).note).toBeNull();
    expect(gapWords(goalCell({ set: false }))).toEqual({ value: 'No goal set', note: null });
    expect(gapWords(goalCell({ gapMinor: null }))).toEqual({ value: 'Not uploaded yet', note: null });
  });

  it('P15-T3 AC-1 marks a correction with who and when, the agent’s own figure as theirs, and the file’s with nothing', () => {
    const corrected = {
      provenance: 'corrected' as const, month: '2026-10',
      correctedBy: { membershipId: 'mem-owner', name: 'Ibu Ratna' }, correctedAt: '2026-10-05T18:00:00.000Z',
    };
    // 18:00 UTC is the next morning in Jakarta: the day is the office's.
    expect(provenanceWords(corrected, 'month', false)).toBe('Corrected after the production upload, Okt 2026, by Ibu Ratna on 6 Okt 2026');
    expect(provenanceWords(corrected, 'year', true))
      .toBe('Corrected after the production upload, year to date as of Okt 2026, by Ibu Ratna on 6 Okt 2026');
    expect(provenanceWords({ ...corrected, correctedAt: null }, 'month', false)).toBe('Corrected after the production upload, Okt 2026, by Ibu Ratna');
    expect(provenanceWords({ ...corrected, correctedBy: null }, 'month', false)).toBe('Corrected after the production upload, Okt 2026');
    const own = { provenance: 'self_reported' as const, month: null, correctedBy: null, correctedAt: null };
    expect(provenanceWords(own, 'month', true)).toBe('Your own figure, entered in Goal Settings');
    expect(provenanceWords(own, 'month', false)).toBe('Their own figure, entered in Goal Settings');
    expect(provenanceWords({ ...own, provenance: 'imported', month: '2026-10' }, 'month', false)).toBeNull();
    expect(provenanceWords(null, 'month', false)).toBeNull();
  });

  it('S2 a figure a coach typed is never called the member’s own: it names who typed it', () => {
    const typed = {
      provenance: 'self_reported' as const, month: null, correctedBy: null, correctedAt: null,
      typedBy: { membershipId: 'mem-agus', name: 'Agus Salim' },
    };
    expect(provenanceWords(typed, 'year', false)).toBe('Entered by Agus Salim, not uploaded');
    expect(provenanceWords(typed, 'year', true)).toBe('Entered by Agus Salim, not uploaded');
    expect(provenanceWords(typed, 'year', false, 'id')).toBe('Diisi oleh Agus Salim, bukan dari unggahan');
    expect(provenanceWords({ ...typed, typedBy: { membershipId: 'mem-x', name: null } }, 'year', false))
      .toBe('Entered by a leader, not uploaded');
  });

  it('P15-T2 AC-4 names who a total leaves out, by name where the rows say, else by count', () => {
    expect(missingWords(0, [])).toBeNull();
    expect(missingWords(1, ['Yanti Puspita'])).toBe('Not uploaded yet for Yanti Puspita: counted with their own numbers.');
    expect(missingWords(2, ['Yanti Puspita'])).toBe('Not uploaded yet for 2 people: counted with their own numbers.');
    expect(missingWords(1, [])).toBe('Not uploaded yet for 1 person: counted with their own numbers.');
  });

  it('P19.33-T1 AC-2 a row is not uploaded by its achieved number; a total’s target is every goal (R3)', () => {
    const own = { ...BUDI, goal: { ...BUDI.goal, achievedApe: { minor: 0, source: 'own' as const, uploaded: false, edited: false } } };
    const up = { ...BUDI, goal: { ...BUDI.goal, achievedApe: { minor: 1, source: 'uploaded' as const, uploaded: true, edited: false } } };
    expect(notUploaded(own)).toBe(true);
    expect(notUploaded(up)).toBe(false);
    expect(targetWords([{ ...own, goal: { ...own.goal, targetMinor: 120 } }, { ...up, goal: { ...up.goal, targetMinor: 0 } }]))
      .toBe('Target = the yearly goals of 1 person.');
    expect(targetWords([{ ...own, goal: { ...own.goal, targetMinor: 120 } }], 'id')).toBe('Target = goal tahunan 1 orang.');
    expect(targetWords([{ ...own, goal: { ...own.goal, targetMinor: null } }])).toBeNull();
  });

  it('P18.8-T5 AC-4 names the new hires a total leaves out, by name where the rows say, else by count', () => {
    expect(newHireWords(0, [])).toBeNull();
    expect(newHireWords(1, ['Yanti Puspita'])).toBe('No first sale yet for Yanti Puspita, a new hire, so not counted in this total.');
    expect(newHireWords(2, ['Yanti Puspita', 'Tono Saputra']))
      .toBe('No first sale yet for Yanti Puspita, Tono Saputra, new hires, so not counted in this total.');
    expect(newHireWords(2, ['Yanti Puspita'])).toBe('No first sale yet for 2 new hires, so not counted in this total.');
    expect(newHireWords(1, [])).toBe('No first sale yet for 1 new hire, so not counted in this total.');
  });

  it('P18.8-T5 AC-4 a new hire before a first sale is named as one, never as missing, though their figure is not held', () => {
    const yanti = { ...YANTI, newHireBeforeFirstSale: true };
    expect(YANTI.goal.actualMinor).toBeNull();
    expect(namesMissing([BUDI, YANTI])).toEqual(['Yanti Puspita']);
    expect(namesMissing([BUDI, yanti])).toEqual([]);
    expect(namesNewHires([BUDI, yanti, DIMAS])).toEqual(['Yanti Puspita']);
    expect(namesNewHires([{ ...AGUS_ROW, newHireBeforeFirstSale: true }])).toEqual(['You (Agus)']);
  });

  it('P18.8-T5 AC-4 a total’s marks together, missing first; none when neither applies', () => {
    expect(totalNote(null, null)).toBeNull();
    expect(totalNote('A.', null)).toBe('A.');
    expect(totalNote(null, 'B.')).toBe('B.');
    expect(totalNote('A.', 'B.')).toBe('A. B.');
  });

  it('P18.8-T5 AC-3 the tag is the client’s word, and its screen-reader words say why', () => {
    expect(PROTOTYPE_COPY.newHire).toBe('New hire');
    expect(`${PROTOTYPE_COPY.newHire}${OWN_COPY.newHireMark}`).toBe('New hire, no first sale yet');
  });

  it('P15-T2 AC-2 counts candidates and the toast’s agents, singular at one', () => {
    expect(candidates(1)).toBe('1 candidate');
    expect(candidates(0)).toBe('0 candidates');
    expect(productionToast(1)).toBe('Production updated for 1 agent.');
    expect(productionToast(3)).toBe('Production updated for 3 agents.');
  });

  it('P15-T3 says the month is locked and who reopens it, with none of the six words', () => {
    const words = lockedWords('2026-10');
    expect(words).toBe('Production for Okt 2026 is locked. The Owner or Admin can reopen it.');
    expect(words).not.toMatch(/office|KPM|reports to|tagged to|untagged|unassigned/i);
  });
});

describe('the roster’s order and the dialog’s groups', () => {
  it('P15-T2 AC-4 lists everybody in the server’s order: your unit, then each unit head first and nested units after', () => {
    expect(everyRow(dashboard()).map((r) => r.membershipId)).toEqual([
      'mem-agus', 'mem-dimas', 'mem-indah', 'mem-siti',
      'mem-arief', 'mem-novi', 'mem-wahyu',
      'mem-dewi',
      'mem-sari', 'mem-budi', 'mem-rina', 'mem-yanti', 'mem-wulan', 'mem-tono',
    ]);
  });

  it('P15-T3 AC-3 groups the dialog as drawn: Your direct agents, then each unit, indented by depth', () => {
    const groups = dialogGroups(dashboard());
    expect(groups.map((g) => g.label)).toEqual([
      'Your direct agents', 'Arief Wibowo’s unit', 'Dewi Kartika’s unit', 'Sari Wulandari’s unit',
    ]);
    expect(groups[0].rows.map((r) => [r.row.membershipId, r.indent])).toEqual([
      ['mem-agus', 0], ['mem-dimas', 0], ['mem-indah', 0], ['mem-siti', 0],
    ]);
    expect(groups[3].rows.map((r) => [r.row.membershipId, r.indent])).toEqual([
      ['mem-sari', 0], ['mem-budi', 1], ['mem-rina', 1], ['mem-yanti', 1], ['mem-wulan', 1], ['mem-tono', 2],
    ]);
  });

  it('P15-T4 AC-2 names the first group for the head of a unit below the reader', () => {
    expect(dialogGroups(SARI_UNIT)[0].label).toBe('Sari Wulandari’s direct agents');
  });
});

describe('the dialog’s figures', () => {
  it('P15-T3 AC-3 prefills whole rupiah, grouped, and blank where nothing is held', () => {
    expect(prefill(YANTI.production.monthly)).toBe('');
    expect(prefill(YANTI.production.ytd)).toBe('120.000.000');
    expect(inputsOf([YANTI])).toEqual({ 'mem-yanti': { monthly: '', ytd: '120.000.000' } });
  });

  it('P15-T3 AC-3 regroups what is typed, and leaves an emptied box empty', () => {
    expect(regroup('70000000')).toBe('70.000.000');
    expect(regroup('Rp 7.500.000x')).toBe('7.500.000');
    expect(regroup('')).toBe('');
    expect(regroup('abc')).toBe('');
  });

  it('P15-T3 AC-3, P19.5-T2 sends only the months that changed, in minor units — never a year to date, the months’ sum (R4)', () => {
    const rows = [DIMAS, YANTI, BUDI];
    const inputs = inputsOf(rows);
    inputs['mem-dimas'].monthly = '70.000.000';
    inputs['mem-yanti'].monthly = '12.500.000';
    // A year typed somehow is not sent: the server calculates it, and refuses one (400).
    inputs['mem-yanti'].ytd = '132.500.000';
    inputs['mem-budi'].ytd = '1';
    expect(productionChanges(rows, inputs)).toEqual([
      { membershipId: 'mem-dimas', apeMonthlyMinor: rp(70) },
      { membershipId: 'mem-yanti', apeMonthlyMinor: rp(12.5) },
    ]);
  });

  it('P15-T3 AC-3 treats an emptied box, an untouched one and a figure typed back as unchanged', () => {
    const rows = [DIMAS, YANTI];
    const inputs = inputsOf(rows);
    inputs['mem-dimas'].monthly = '';
    inputs['mem-dimas'].ytd = '620000000';
    expect(productionChanges(rows, inputs)).toEqual([]);
    // A figure held in sen that is not a whole rupiah is left alone unless it is typed over.
    const odd = unitRow('mem-odd', 'Odd', {
      production: { monthly: { valueMinor: 12_345, provenance: 'imported', correctedBy: null, correctedAt: null }, ytd: YANTI.production.monthly },
    });
    expect(productionChanges([odd], inputsOf([odd]))).toEqual([]);
    // A row the inputs do not hold is skipped.
    expect(productionChanges([SARI, WULAN, TONO], {})).toEqual([]);
  });

  it('P15-T3 AC-3 sends 0 for a box typed 0 where nothing was held', () => {
    const inputs = inputsOf([YANTI]);
    inputs['mem-yanti'].monthly = '0';
    expect(productionChanges([YANTI], inputs)).toEqual([{ membershipId: 'mem-yanti', apeMonthlyMinor: 0 }]);
  });
});

/**
 * **P18.10-T4 (coaching and unit): the words in Indonesian, the figures in theirs.** Each function takes the words'
 * language — English when passed none, every case above — and one that writes a figure takes the figures' after it,
 * Indonesian when passed none, as before T3. Asked for Indonesian, the words are the approved glossary's: one form for
 * one and many (§B.0 rule 8), the kept terms English, names as typed.
 */
describe('P18.10-T4 the Unit Dashboard’s words in Indonesian', () => {
  it('names the reader’s row, counts agents and candidates, and toasts the rows changed', () => {
    expect(readerName('Agus Santoso', 'id')).toBe('Anda (Agus)');
    expect(rowName(AGUS_ROW, 'id')).toBe('Anda (Agus)');
    expect(rowName(DIMAS, 'id')).toBe('Dimas Pratama');
    expect(candidates(1, 'id')).toBe('1 kandidat');
    expect(candidates(3, 'id')).toBe('3 kandidat');
    expect(productionToast(1, 'id')).toBe('Produksi diperbarui untuk 1 agent.');
    expect(productionToast(3, 'id')).toBe('Produksi diperbarui untuk 3 agent.');
  });

  it('writes the goal line over and short, Not uploaded yet and No goal set, the figures in theirs', () => {
    expect(goalWords(goalCell(), 'id')).toEqual({ tone: 'short', line: '82% · kurang Rp 14,4 Jt', sub: 'Rp 65,6 Jt dari 80 Jt' });
    expect(goalWords(goalCell({ actualMinor: rp(108), attainmentPct: 135, targetMet: true, overMinor: rp(28) }), 'id').line)
      .toBe('135% · lebih Rp 28 Jt');
    expect(goalWords(goalCell({ actualMinor: null, attainmentPct: null }), 'id'))
      .toEqual({ tone: 'missing', line: 'Belum diunggah', sub: 'dari target Rp 80 Jt' });
    expect(goalWords(goalCell({ set: false, targetMinor: null, attainmentPct: null }), 'id'))
      .toEqual({ tone: 'none', line: 'Goal belum diatur', sub: 'produksi Rp 65,6 Jt' });
    expect(goalWords({ targetMinor: 0, actualMinor: rp(12), attainmentPct: null }, 'id').line).toBe('Target tahun ini tercapai');
    // The words' language and the figures' are apart: English words, Indonesian figures, as a reader with no choice reads.
    expect(goalWords(goalCell())).toEqual({ tone: 'short', line: '82% · Rp 14,4 Jt short', sub: 'Rp 65,6 Jt of 80 Jt' });
    expect(goalWords(goalCell(), 'en', 'en')).toEqual({ tone: 'short', line: '82% · IDR 14.4M short', sub: 'IDR 65.6M of 80M' });
  });

  it('writes the leads lines, the goal activities and the breakdown, pro-rated', () => {
    const counts = { salesOpen: 12, salesClosing: 3, recruitOpen: 2, recruitNominated: 1 };
    expect(salesLine(counts, 'id')).toEqual({ count: 12, rest: '· 3 closing' });
    expect(recruitLine(counts, 'id')).toEqual({ count: 2, rest: '· 1 dinominasikan' });
    expect(totalRecruitLine({ ...counts, recruitNominated: 3 }, 'id')).toEqual({ count: 3, rest: 'rekrut potensial' });
    expect(touchesWords({ logged: 20, target: 22 }, '7d', 'id')).toEqual({ logged: 20, rest: '/ 22 prorata aktivitas goal', pct: 91 });
    expect(touchesWords({ logged: 1, target: null }, 'month', 'id').rest).toBe('aktivitas goal');
    expect(countWords({ logged: 14, target: 16 }, '7d', 'id')).toBe('14/16 prorata');
  });

  it('writes the gap, the provenance, the totals’ marks and the lock', () => {
    expect(gapWords(goalCell(), 'id')).toEqual({ value: 'Sisa Rp 14,4 Jt', note: '≈ perlu 1 polis lagi, dengan rata-rata ukuran case-nya Rp 18 Jt.' });
    const corrected = {
      provenance: 'corrected' as const, month: '2026-10',
      correctedBy: { membershipId: 'mem-owner', name: 'Ibu Ratna' }, correctedAt: '2026-10-05T18:00:00.000Z',
    };
    expect(provenanceWords(corrected, 'month', false, 'id')).toBe('Dikoreksi setelah unggahan produksi, Okt 2026, oleh Ibu Ratna pada 6 Okt 2026');
    expect(provenanceWords(corrected, 'year', false, 'id'))
      .toBe('Dikoreksi setelah unggahan produksi, sejak awal tahun per Okt 2026, oleh Ibu Ratna pada 6 Okt 2026');
    expect(provenanceWords(corrected, 'month', false, 'en', 'en')).toBe('Corrected after the production upload, Oct 2026, by Ibu Ratna on 6 Oct 2026');
    const own = { provenance: 'self_reported' as const, month: null, correctedBy: null, correctedAt: null };
    expect(provenanceWords(own, 'month', true, 'id')).toBe('Angka Anda sendiri, diisi di Goal Settings');
    expect(provenanceWords(own, 'month', false, 'id')).toBe('Angkanya sendiri, diisi di Goal Settings');
    expect(missingWords(1, ['Yanti Puspita'], 'id')).toBe('Belum diunggah untuk Yanti Puspita: dihitung dengan angka mereka sendiri.');
    expect(missingWords(2, ['Yanti Puspita'], 'id')).toBe('Belum diunggah untuk 2 orang: dihitung dengan angka mereka sendiri.');
    expect(newHireWords(2, ['Yanti Puspita', 'Tono Saputra'], 'id'))
      .toBe('Belum ada penjualan pertama untuk Yanti Puspita, Tono Saputra, new hire, jadi tidak dihitung dalam total ini.');
    expect(newHireWords(2, [], 'id')).toBe('Belum ada penjualan pertama untuk 2 new hire, jadi tidak dihitung dalam total ini.');
    expect(namesNewHires([{ ...AGUS_ROW, newHireBeforeFirstSale: true }], 'id')).toEqual(['Anda (Agus)']);
    expect(lockedWords('2026-10', 'id')).toBe('Produksi untuk Okt 2026 dikunci. Owner atau Admin dapat membukanya kembali.');
    expect(lockedWords('2026-10', 'en', 'en')).toBe('Production for Oct 2026 is locked. The Owner or Admin can reopen it.');
    // UI V1 (UI-006): translated, *Berpotensi aktif* (proposed in §B.10, P18.11).
    expect(onPaceWords({ count: 6, of: 12 }, 'id')).toBe('Berpotensi aktif: 6/12');
  });

  it('names the dialog’s groups, a unit below the reader for its head', () => {
    expect(dialogGroups(dashboard(), 'id').map((g) => g.label)).toEqual([
      'Agen langsung Anda', 'Unit Arief Wibowo', 'Unit Dewi Kartika', 'Unit Sari Wulandari',
    ]);
    expect(dialogGroups(SARI_UNIT, 'id')[0].label).toBe('Agen langsung Sari Wulandari');
  });

  it('keeps the old shapes as the catalogue’s English', () => {
    expect(unitPeriods('id').map((p) => p.label)).toEqual(['7 hari terakhir', 'Bulan ini', 'Tahun ini']);
    expect(UNIT_PERIODS.map((p) => p.label)).toEqual(['Last 7 days', 'This month', 'This year']);
    expect(PROTOTYPE_COPY.title).toBe('Unit Dashboard');
    expect(STATUS_TOOLTIP.on_track).toBe('Pacing to qualify as a Monthly Active Agent, at or above 90% of expected goal pace.');
  });
});

describe('UI V1 (Phase 18.11 T4): the page’s small rules', () => {
  it('UI-001 the tab is the address’s, Overview when it names none or another', () => {
    expect(tabFrom('activities')).toBe('activities');
    expect(tabFrom(['activities', 'overview'])).toBe('activities');
    for (const value of [undefined, null, '', 'overview', 'ACTIVITIES', 'ratios']) expect(tabFrom(value)).toBe('overview');
  });

  /*
   * *Retired 2026-11-07:* UI-001's heat map (`heatStep`, D-17) — the owner replaced it with plain numbers and a subtotal
   * per category (P19.8-T4 AC-6, MOB UI-183; ADR-0229 §6). Its test went with it.
   */
  it('P19.8-T4 AC-6 MOB UI-183 a category’s subtotal sums its types’ counts by code; a code it lacks counts nothing', () => {
    const section = { types: [{ code: 'A' }, { code: 'B' }] } as Parameters<typeof sectionCount>[1];
    expect(sectionCount([{ code: 'A', count: 2 }, { code: 'B', count: 3 }, { code: 'C', count: 9 }], section)).toBe(5);
    expect(sectionCount([], section)).toBe(0);
  });

  const uploaded = (status: UnitRow['status']) => ({ status, goal: goalCell() }) as UnitRow;
  const notUploaded = (status: UnitRow['status']) => ({ status, goal: goalCell({ actualMinor: null }) }) as UnitRow;

  it('UI-002 the chips’ counts are the rows’ statuses, and a chip keeps the rows it names', () => {
    const rows = [uploaded('needs_attention'), uploaded('watch_closely'), uploaded('needs_attention'), uploaded('on_track')];
    expect(statusTally(rows)).toEqual({ all: 4, needs_attention: 2, watch_closely: 1 });
    expect(rows.filter((r) => matchesFilter(r, 'needs_attention'))).toHaveLength(2);
    expect(rows.filter((r) => matchesFilter(r, 'all'))).toHaveLength(4);
  });

  it('P19.8-T4 AC-2 MOB UI-177 a row with no production shows no status and counts in no status chip — only in Semua', () => {
    expect([statusShown(uploaded('needs_attention')), statusShown(notUploaded('needs_attention'))]).toEqual([true, false]);
    const rows = [notUploaded('needs_attention'), notUploaded('needs_attention'), uploaded('watch_closely'), notUploaded('on_track')];
    expect(statusTally(rows)).toEqual({ all: 4, needs_attention: 0, watch_closely: 1 });
    expect(rows.filter((r) => matchesFilter(r, 'needs_attention'))).toHaveLength(0);
    expect(rows.filter((r) => matchesFilter(r, 'watch_closely'))).toHaveLength(1);
    expect(rows.filter((r) => matchesFilter(r, 'all'))).toHaveLength(4);
  });

  it('P19.8-T4 AC-9 MOB UI-186 a person’s mark: the orange number, the ✓, both, or ✕ — by the tile chosen', () => {
    const p = (potensi: number, aa: boolean, rekrutPotensi: number, rekrut: number) => ({
      aa: { potensi, aa, switched: potensi }, rekrut: { potensi: rekrutPotensi, rekrut, switched: rekrutPotensi },
    });
    expect(marksOf(p(1, false, 0, 0), 'aa')).toEqual({ potensi: 1, done: false, none: false });
    expect(marksOf(p(1, true, 0, 0), 'aa')).toEqual({ potensi: 1, done: true, none: false });
    expect(marksOf(p(0, true, 0, 0), 'aa')).toEqual({ potensi: 0, done: true, none: false });
    expect(marksOf(p(0, false, 0, 0), 'aa')).toEqual({ potensi: 0, done: false, none: true });
    // On *Rekrut*: the recruit potensi, and a rekrut this month as the ✓.
    expect(marksOf(p(2, true, 0, 2), 'rekrut')).toEqual({ potensi: 0, done: true, none: false });
    expect(marksOf(p(2, true, 1, 0), 'rekrut')).toEqual({ potensi: 1, done: false, none: false });
  });

  it('UI-011 a row opens the reader’s own Summary, a coachee’s Personal Summary tab with ‹ back here, or nothing', () => {
    expect(rowHref({ membershipId: 'mem-agus', isReader: true, coached: true }, '/unit/dashboard')).toBe('/summary');
    expect(rowHref({ membershipId: 'mem-indah', isReader: false, coached: true }, '/unit/dashboard?period=7d'))
      .toBe('/coaching/mem-indah/summary?from=%2Funit%2Fdashboard%3Fperiod%3D7d');
    expect(rowHref({ membershipId: 'mem-x', isReader: false, coached: false }, '/unit/dashboard')).toBeNull();
  });

  it('UI-003 a tile’s sum splits into its figure and its unit, in either language', () => {
    expect(splitMoney('Rp 333,5 Jt')).toEqual({ value: 'Rp 333,5', unit: 'Jt' });
    expect(splitMoney('IDR 333.5M')).toEqual({ value: 'IDR 333.5', unit: 'M' });
    expect(splitMoney('Rp 750')).toEqual({ value: 'Rp 750', unit: null });
  });

  it('UI-005 a goal is met from 100, on the unrounded figure', () => {
    expect([goalMet(99.6), goalMet(100), goalMet(135)]).toEqual([false, true, true]);
  });

  it('P19.18-T1 AC-5 progress is navy below 100% and green from 100% — never red', () => {
    expect([progressTone(0), progressTone(99.6), progressTone(100), progressTone(135)]).toEqual(['navy', 'navy', 'green', 'green']);
  });

  it('UI-003 the month in full for a label, in each language, from its number', () => {
    expect(formatMonthLong('2026-10', 'id')).toBe('Oktober');
    expect(formatMonthLong('2026-10', 'en')).toBe('October');
    expect(formatMonthLong('2026-13', 'en')).toBe('');
  });
});

describe('UI-001 the Activities read', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('UI-001 asks for the span, the day and the unit, each only when given', async () => {
    const { calls } = stubFetch({ 'GET /unit/dashboard/activities': { body: {} } });
    await readUnitActivities();
    await readUnitActivities({ span: 'month', date: '2026-10-21', for: 'mem-sari' });
    await readUnitActivities({ for: 'mem-sari', ratioFor: 'mem-budi' });
    expect(calls.map((c) => c.url)).toEqual([
      'http://api.test/api/v1/unit/dashboard/activities',
      'http://api.test/api/v1/unit/dashboard/activities?span=month&date=2026-10-21&for=mem-sari',
      // P19.8-T4 AC-7 (MOB UI-184): one person's ratios.
      'http://api.test/api/v1/unit/dashboard/activities?for=mem-sari&ratioFor=mem-budi',
    ]);
  });
});

/**
 * **The three views** (P19.12-T6; the client's message of 11 November 2026, item 7; ADR-0249): the address's word, the
 * picker's names in both languages, the choice kept per membership, and the office-wide view's people with no leader on
 * the roster and in *Perbarui produksi*.
 */
describe('P19.12-T6 the views', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    try { window.localStorage.clear(); } catch { /* none */ }
  });

  it('P19.18-T1 AC-2 reads ?scope= as one of the four, Direct Unit first; anything else as none', () => {
    expect(UNIT_VIEWS).toEqual(['unit', 'direct', 'informal', 'downline']);
    expect(viewFrom('unit')).toBe('unit');
    expect(viewFrom('informal')).toBe('informal');
    expect(viewFrom(['downline', 'direct'])).toBe('downline');
    for (const other of ['', 'all', 'Direct', undefined, null]) expect(viewFrom(other)).toBeNull();
  });

  it('P19.18-T1 AC-2 names the views in the client’s words, Direct Unit kept in both languages', () => {
    expect(unitViews('id').map((v) => v.label)).toEqual(['Direct Unit', 'Grup langsung', 'Grup informal', 'Semua downline']);
    expect(unitViews().map((v) => v.label)).toEqual(['Direct Unit', 'Direct group', 'Informal group', 'All downline']);
  });

  it('P19.12-T6 AC-3 keeps the last view per membership, and nothing when storage is refused', () => {
    keepView('mem-agus', 'informal');
    expect(window.localStorage.getItem('ab.unit.scope.mem-agus')).toBe('informal');
    expect(storedView('mem-agus')).toBe('informal');
    expect(storedView('mem-sari')).toBeNull();
    expect(storedView(null)).toBeNull();
    window.localStorage.setItem('ab.unit.scope.mem-agus', 'everything');
    expect(storedView('mem-agus')).toBeNull();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(storedView('mem-agus')).toBeNull();
    expect(() => keepView('mem-agus', 'direct')).not.toThrow();
  });

  it('P19.12-T6 AC-2 the people with no leader come last on the roster and in the production dialog', () => {
    const nora = { ...dashboard().yourUnit.rows[1], membershipId: 'mem-nora', name: 'Nora Siregar', depth: 1 };
    const view = dashboard({ unled: { rows: [nora], total: dashboard().yourUnit.total } });
    expect(everyRow(view).at(-1)?.membershipId).toBe('mem-nora');
    expect(dialogGroups(view, 'id').at(-1)).toEqual({ label: 'Belum punya leader', rows: [{ row: nora, indent: 0 }] });
    expect(dialogGroups(dashboard()).map((g) => g.label)).not.toContain('No leader yet');
  });

  it('P19.12-T6 AC-4 says the informal line in both languages, the head named in a view of a unit below', () => {
    expect(messagesIn(unitDashboardMessages, 'id').views.absNotInGroup({ n: 3, name: null })).toBe('3 AB di bawah Anda belum masuk grup');
    expect(messagesIn(unitDashboardMessages, 'id').views.absNotInGroup({ n: 1, name: 'Agus Santoso' }))
      .toBe('1 AB di bawah Agus Santoso belum masuk grup');
    expect(messagesIn(unitDashboardMessages, 'en').views.absNotInGroup({ n: 1, name: null })).toBe('1 AB below you is not in a group yet');
  });

  it('P19.12-T6 AC-4 the add is one POST naming the group and the people', async () => {
    const { calls } = stubFetch({ 'POST /members/groups/g-1/members': { body: { groupId: 'g-1', name: 'G', added: 2, memberCount: 2 } } });
    expect(await addGroupMembers('g-1', ['m-1', 'm-2'])).toMatchObject({ added: 2 });
    expect(calls[0].url).toBe('http://api.test/api/v1/members/groups/g-1/members');
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ membershipIds: ['m-1', 'm-2'] });
    vi.unstubAllGlobals();
  });

  it('P19.12-T6 AC-3 sends the view asked for, and none when there is none', async () => {
    const { calls } = stubFetch({ 'GET /unit/dashboard': { body: dashboard() }, 'GET /unit/dashboard/potensi': { body: {} } });
    await readUnitDashboard({ period: 'month', scope: 'informal' });
    await readUnitDashboard({ period: 'month', scope: null });
    await readUnitPotensi({ scope: 'downline' });
    expect(calls.map((c) => c.url)).toEqual([
      'http://api.test/api/v1/unit/dashboard?period=month&scope=informal',
      'http://api.test/api/v1/unit/dashboard?period=month',
      'http://api.test/api/v1/unit/dashboard/potensi?scope=downline',
    ]);
    vi.unstubAllGlobals();
  });
});
