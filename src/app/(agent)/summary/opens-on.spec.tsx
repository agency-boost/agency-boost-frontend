import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useSummaryPeriod } from '@/components/summary-period';
import { SUMMARY_OPENS_ON } from './opens-on';

const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace }),
  usePathname: () => '/summary',
  useSearchParams: () => new URLSearchParams(),
}));

/** **P19.33-T2 AC-2 — `/summary` opens on *Tahunan*** (UI-224 of 24 November, mockup F); *Bulanan* is one tap away. */
describe('P19.33-T2 the Personal Summary opens on Tahunan (UI-224)', () => {
  it('P19.33-T2 AC-2 the page’s own opening view is the year', () => {
    expect(SUMMARY_OPENS_ON).toBe('year');
  });

  it('P19.33-T2 AC-2 with no period in the address it is Tahunan; one tap to Bulanan, reading nothing new', () => {
    const { result } = renderHook(() => useSummaryPeriod({}, SUMMARY_OPENS_ON));
    expect(result.current.view).toBe('year');
    act(() => result.current.chooseView('month'));
    expect(result.current.view).toBe('month');
    // Nothing asked: the switch changes what the page shows, never the address or the read.
    expect(replace).not.toHaveBeenCalled();
  });

  it('P19.33-T2 AC-2 an address naming a month or a year opens on it, as before', () => {
    expect(renderHook(() => useSummaryPeriod({ month: '2026-08' }, SUMMARY_OPENS_ON)).result.current.view).toBe('month');
    expect(renderHook(() => useSummaryPeriod({ year: '2025' }, SUMMARY_OPENS_ON)).result.current.view).toBe('year');
    // A coachee's tab, which passes nothing, keeps Bulanan.
    expect(renderHook(() => useSummaryPeriod({})).result.current.view).toBe('month');
  });
});
