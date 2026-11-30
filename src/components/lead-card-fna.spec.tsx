import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeMe, renderInIndonesian, renderWithSession, stubFetch } from '@test/harness';
import { KARTIKA_LEAD } from '@test/fna-fixtures';
import { SHELL } from '@test/proposal-fixtures';
import { LeadCard } from './lead-card';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/leads',
}));

const member = (permissions: string[], membershipId = 'mem-rina') => makeMe({
  membership: { membershipId, kpmId: 'kpm-1', orgLevelCode: 'AGENT', hierarchyRole: 'agent', status: 'active', isKpmOwner: false, isKpmAdmin: false, directCount: 0 },
  permissions,
});

function card(me: ReturnType<typeof makeMe>, lead = KARTIKA_LEAD, id = false) {
  stubFetch({ ...SHELL });
  const ui = <ul><LeadCard lead={lead} today="2026-11-30" onOpen={() => undefined} onSaved={() => undefined} /></ul>;
  return id ? renderInIndonesian(ui, { me }) : renderWithSession(ui, { me });
}

/**
 * **The lead card's *Financial Needs Analysis · <date>*** (P19.39-T3 AC-1; ADR-0298 §6; R8 *"the lead card shows
 * 'Financial Needs Analysis · <date>'; tapping reopens the result"*): on the owner's own lead, a link to ③; never on
 * somebody else's, and not for a reader without `fna:read`.
 */
describe('the lead card’s Financial Needs Analysis pill (P19.39-T3 AC-1)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('on the owner’s own lead: the name in full and the saved day, a link to the result', () => {
    card(member(['lead:read', 'fna:read']));
    const pill = screen.getByRole('link', { name: 'Open the Financial Needs Analysis of Ibu Kartika Dewanti' });
    expect(pill).toHaveAttribute('href', '/fna/analisa/l-kartika?step=hasil');
    expect(pill).toHaveTextContent('Financial Needs Analysis · 27 Nov');
  });

  it('in Indonesian: Financial Needs Analysis · 27 Nov', () => {
    card(member(['lead:read', 'fna:read']), KARTIKA_LEAD, true);
    expect(screen.getByRole('link', { name: 'Buka Financial Needs Analysis Ibu Kartika Dewanti' })).toHaveTextContent('Financial Needs Analysis · 27 Nov');
  });

  it('nothing on a lead that is not the reader’s, and nothing without fna:read', () => {
    card(member(['lead:read', 'fna:read'], 'mem-ab'));
    expect(document.querySelector('[data-lead-fna]')).toBeNull();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    card(member(['lead:read']));
    expect(document.querySelector('[data-lead-fna]')).toBeNull();
  });
});
