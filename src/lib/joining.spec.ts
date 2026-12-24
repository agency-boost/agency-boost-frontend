import { describe, expect, it } from 'vitest';
import { codeIssuedLate, daysSinceIssued, joinedAsFor } from './joining';

describe('joinedAsFor — the server rule shown before saving (owner, 24 Dec 2026)', () => {
  it('a code issued up to the same day a year before joining is a new hire, both ends included', () => {
    expect(joinedAsFor('2026-12-24', '2026-12-24')).toBe('new_hire');
    expect(joinedAsFor('2026-12-24', '2025-12-24')).toBe('new_hire');
    expect(joinedAsFor('2026-01-05', '2025-06-30')).toBe('new_hire');
  });
  it('a day earlier than that, or after joining, is an existing agent', () => {
    expect(joinedAsFor('2026-12-24', '2025-12-23')).toBe('existing_agent');
    expect(joinedAsFor('2026-06-01', '2026-06-02')).toBe('existing_agent');
  });
  it('says nothing until both are whole days', () => {
    expect(joinedAsFor('2026-12-24', '')).toBeNull();
    expect(joinedAsFor('', '2026-12-01')).toBeNull();
    expect(joinedAsFor('2026-12-24', '2026-12')).toBeNull();
  });
});

describe('the code day around it', () => {
  it('codeIssuedLate: after today only, and never while empty', () => {
    expect(codeIssuedLate('2026-12-25', '2026-12-24')).toBe(true);
    expect(codeIssuedLate('2026-12-24', '2026-12-24')).toBe(false);
    expect(codeIssuedLate('', '2026-12-24')).toBe(false);
  });
  it('daysSinceIssued: the code day is day 1', () => {
    expect(daysSinceIssued('2026-12-24', '2026-12-24')).toBe(1);
    expect(daysSinceIssued('2026-10-03', '2026-10-27')).toBe(25);
  });
});
