import { screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { resetPending } from '@/lib/survey-pending';
import type { SurveyPending } from '@/lib/surveys';
import { makeMe, renderInIndonesian, stubFetch } from '@test/harness';
import { SurveyWaitingCard } from './survey-waiting-card';

/** A member of a KPM, who holds `survey:respond` as every active tenant role does. */
const MEMBER = makeMe({ permissions: ['survey:respond'] });

const RUN = {
  runId: 'run-q4', kind: 'nps' as const, periodKey: '2026-Q4', opensOn: '2026-11-17', closesOn: '2026-12-31', daysLeft: 31,
  answeredCount: 0, totalCount: 6, minutes: 2, anonymous: true, notice: 'anonymous' as const,
};
const pendingWith = (open: SurveyPending['open']): SurveyPending => ({
  today: '2026-11-30', kpmCode: '0417', open, sentOpen: [], popup: null,
});

describe('P19.40-T2 AC-1 Home’s SURVEI MENUNGGU card (ADR-0299 §4; R9, the owner, 27 Nov)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    act(() => resetPending(null));
  });

  it('shows the waiting survey — its title, ±2 menit · sampai <date> — with Isi opening its form', async () => {
    act(() => resetPending(pendingWith([RUN])));
    stubFetch({ '/surveys/pending': { body: pendingWith([RUN]) } });
    const { container } = renderInIndonesian(<SurveyWaitingCard />, { me: MEMBER });
    const card = screen.getByRole('region', { name: 'Survei NPS KPM Q4 2026' });
    expect(card).toHaveTextContent('SURVEI MENUNGGU');
    expect(card).toHaveTextContent('±2 menit · sampai 31 Des');
    expect(screen.getByRole('link', { name: 'Isi Survei NPS KPM Q4 2026' })).toHaveAttribute('href', '/surveys/run-q4');
    // fix-brand-colors: on the KPM's secondary, the eyebrow and the facts read the tokens derived from it, never on-navy.
    expect(screen.getByText('SURVEI MENUNGGU')).toHaveClass('text-on-secondary-accent');
    expect(screen.getByText('±2 menit · sampai 31 Des')).toHaveClass('text-secondary-muted');
    expect(card.innerHTML).not.toMatch(/on-navy-/);
    // The button is the action colour, never the primary: on a secondary as red as the primary it vanished.
    expect(card.querySelector('a')).toHaveClass('bg-action-on-secondary', 'text-action-on-secondary-contrast');
    const results = await axe(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });

  it('is gone once sent or past its last day — the server answers no open run', () => {
    act(() => resetPending(pendingWith([])));
    stubFetch({ '/surveys/pending': { body: pendingWith([]) } });
    const { container } = renderInIndonesian(<SurveyWaitingCard />, { me: MEMBER });
    expect(container.querySelector('[data-survey-waiting]')).toBeNull();
  });

  it('draws nothing while nothing is read, or when the read failed', () => {
    stubFetch({ '/surveys/pending': { status: 500, body: { error: { code: 'INTERNAL_ERROR', message: 'x', requestId: 'r' } } } });
    const { container } = renderInIndonesian(<SurveyWaitingCard />, { me: MEMBER });
    expect(container.querySelector('[data-survey-waiting]')).toBeNull();
  });
});
