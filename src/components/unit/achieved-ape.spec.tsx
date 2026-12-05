import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderInIndonesian, renderWithSession } from '@test/harness';
import { goalCell, rp } from '@test/unit-dashboard-fixtures';
import { NewItemTag } from '@/components/activation-parts';
import { GoalProgress } from './unit-roster';

/**
 * **P19.33-T1 AC-2 — a member row with nothing uploaded** (R3, UI-225; mockup F): the same line as an uploaded row,
 * *Rp 0 / 120 Jt*, and a small grey *belum diunggah* tag — no dashed *Belum diunggah* in place of the figures.
 */
describe('P19.33-T1 the Unit Dashboard row of a member not uploaded (R3)', () => {
  it('P19.33-T1 AC-2 reads Rp 0 / 120 Jt with the grey belum diunggah tag, in Indonesian', () => {
    renderInIndonesian(<GoalProgress goal={goalCell({
      period: 'year', targetMinor: rp(120), actualMinor: 0, attainmentPct: 0,
      achievedApe: { minor: 0, source: 'own', uploaded: false, edited: false },
    })} />);
    expect(screen.getByText('Rp 0 / 120 Jt')).toBeInTheDocument();
    const tag = screen.getByText('belum diunggah');
    expect(tag).toHaveAttribute('data-not-uploaded');
    expect(tag.className).toContain('text-signal-grey');
    expect(document.querySelector('[data-goal-bar="none"]')).toBeNull();
  });

  it('P19.33-T1 AC-1 an uploaded row carries no tag', () => {
    renderWithSession(<GoalProgress goal={goalCell({
      achievedApe: { minor: rp(65.6), source: 'uploaded', uploaded: true, edited: false },
    })} />);
    expect(document.querySelector('[data-not-uploaded]')).toBeNull();
  });
});

/** **P19.33-T3 AC-1 — *Baru*** (UI-226, mockup G): an item the office added after the hire started, and when. */
describe('P19.33-T3 the Baru tag', () => {
  it('P19.33-T3 AC-1 tags an added item, saying when the office added it', () => {
    renderInIndonesian(<NewItemTag addedAt="2026-11-24T03:00:00.000Z" />);
    const tag = document.querySelector('[data-new-item]')!;
    expect(tag).toHaveTextContent('Baru');
    expect(tag).toHaveAttribute('title', 'Ditambahkan admin 24 Nov 2026');
  });

  it('P19.33-T3 AC-1 draws nothing for an item the checklist began with', () => {
    renderWithSession(<NewItemTag addedAt={null} />);
    expect(document.querySelector('[data-new-item]')).toBeNull();
  });
});
