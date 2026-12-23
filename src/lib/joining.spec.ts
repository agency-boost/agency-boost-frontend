import { describe, expect, it } from 'vitest';
import { joinedAsFor } from './joining';

describe('joinedAsFor — the server rule shown before saving', () => {
  it('is a new hire up to 12 months before the join month, both ends included', () => {
    expect(joinedAsFor('2026-12-23', '2026-12')).toBe('new_hire');
    expect(joinedAsFor('2026-12-23', '2025-12')).toBe('new_hire');
    expect(joinedAsFor('2026-01-05', '2025-01')).toBe('new_hire');
  });
  it('is an existing agent past 12 months, or with a code month after the join month', () => {
    expect(joinedAsFor('2026-12-23', '2025-11')).toBe('existing_agent');
    expect(joinedAsFor('2026-01-05', '2024-12')).toBe('existing_agent');
    expect(joinedAsFor('2026-06-01', '2026-07')).toBe('existing_agent');
  });
  it('says nothing until both are given', () => {
    expect(joinedAsFor('2026-12-23', '')).toBeNull();
    expect(joinedAsFor('', '2026-12')).toBeNull();
    expect(joinedAsFor('2026-12-23', '2026-13')).toBeNull();
  });
});
