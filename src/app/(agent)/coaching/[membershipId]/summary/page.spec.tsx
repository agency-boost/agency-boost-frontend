import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AgentLayout from '@/app/(agent)/layout';
import { NONE_CHASED, RINA_CHASING } from '@test/campaigns-fixtures';
import { makeMe, renderInLayout, routeParams, stubFetch, type StubReply } from '@test/harness';
import CoachingPersonLayout from '../layout';
import CoacheeSummaryTab from './page';

const nav = vi.hoisted(() => ({ replace: vi.fn(), search: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: nav.replace }),
  usePathname: () => '/coaching/mem-rina/summary',
  useSearchParams: () => new URLSearchParams(nav.search),
}));

/** The address's query (`useQuery`, `lib/use-query.ts`): each test names its own, and starts from none. */
beforeEach(() => { nav.search = ''; });

const LEADER = makeMe({
  user: {
    id: 'u-agus', email: 'agus@kpm0417.test', fullName: 'Agus Santoso', preferredName: 'Agus',
    pronoun: 'he', initials: 'AS', platformRole: 'none',
  },
  membership: {
    membershipId: 'mem-agus', kpmId: 'kpm-1', orgLevelCode: 'AB', hierarchyRole: 'ab', status: 'active',
    isKpmOwner: false, isKpmAdmin: false, directCount: 4,
  },
  permissions: ['coaching_session:read', 'personal_summary:read', 'goal:read', 'goal:update'],
});

const person = (pronoun: 'she' | 'he' | 'they', name = 'Rina Wijaya') => ({
  membershipId: 'mem-rina', name, pronoun, rung: { code: 'AGENT', label: 'Agent' },
  leader: { membershipId: 'mem-agus', name: 'Agus Santoso' }, direct: true, downline: { members: 0, leaders: 0 },
});

const M = 1_000_000 * 100;
const figures = (over: Record<string, unknown> = {}) => ({
  targetMinor: 75 * M, actualMinor: 30 * M, attainmentPct: 40, gapMinor: 45 * M, overMinor: 0,
  policiesNeeded: 3, targetMet: false, ...over,
});
const chip = (key: string, code: string, logged: number, target: number | null, attainmentPct: number | null) =>
  ({ key, code, logged, target, attainmentPct, targetMet: target !== null && logged >= target });
const activity = {
  from: '2026-09-01', to: '2026-09-14',
  targets: [
    chip('leads', 'LEADS_CONTACTED', 20, 57, 35),
    chip('appointments', 'SELL_PRESENTATION', 6, 17, 35),
    chip('closings', 'SELL_SUBMISSION', 2, 5, 40),
  ],
  total: 42,
  sections: [],
};
/** One of Rina's open leads, in `GET /leads`' row shape (P19.11-T5 AC-4): hers, so the coach's card is the not-mine one. */
const lead = (over: Record<string, unknown>) => ({
  id: 'l-1', ownerMembershipId: 'mem-rina', owner: { membershipId: 'mem-rina', name: 'Rina Wijaya' }, type: 'sales',
  name: 'Desi Pratama', contact: { phone: null, email: null }, statusCode: 'FOLLOW_UP', thisMonth: false,
  committedMonths: [], closedThisMonth: false, lastEditedBy: null, remarks: null, nextActionDate: '2026-09-20',
  nextActionNote: null, outcome: null, source: null, dateRegistered: '2026-09-01T03:00:00.000Z', version: 1, flags: [],
  overdueDays: null, proposals: null, ...over,
});
const summary = (over: Record<string, unknown> = {}) => ({
  year: '2026', month: '2026-09', today: '2026-09-14',
  period: { firstMonth: '2026-01', thisMonth: '2026-09', currentMonth: true, currentYear: true },
  goal: { set: true, savedAt: '2026-09-01T02:00:00.000Z' }, caseSizeMinor: 18 * M,
  monthly: { ...figures(), source: { provenance: 'imported', month: '2026-09' } },
  yearly: { ...figures({ targetMinor: 500 * M }), source: { provenance: 'imported', month: '2026-09' } },
  pace: {
    closingTarget: 5, closingsLast30Days: 4, dayOfMonth: 14, daysInMonth: 30, weeksLeft: 3, policiesNeeded: 3,
    neededPerWeek: 1, targetMet: false,
  },
  activity: { monthly: activity, yearly: activity },
  leads: {
    rows: [
      lead({ thisMonth: true, flags: ['overdue'], overdueDays: 6, nextActionNote: 'Confirm submission paperwork' }),
      lead({ id: 'l-2', name: 'Alvin Sanjaya', type: null, statusCode: null, flags: ['no-next-action', 'no-remarks'], nextActionDate: null }),
    ],
    total: 2,
  },
  insights: [
    { rule: 'NOTHING_LOGGED', kind: 'action', facts: { windowDays: 7, lastLoggedOn: '2026-09-04' } },
    { rule: 'LEAD_OVERDUE', kind: 'action', facts: { leadId: 'l-1', name: 'Desi Pratama', overdueDays: 6, others: 2 } },
    {
      rule: 'RATIO_BELOW', kind: 'improve',
      facts: { code: 'SELLING_SUCCESS_RATE', label: 'Selling success rate', value: 0.09, benchmark: 0.15, displayUnit: 'percent' },
    },
  ],
  ...over,
});

const SHELL = {
  '/kpm/config': { body: { activity: [], ratios: [], leadPipelines: [], version: 1 } },
  '/kpm/org-levels': { body: [] },
};

const RATIOS = {
  membershipId: 'mem-rina', from: '2026-08-16', to: '2026-09-14', days: 30,
  ratios: [{
    code: 'SELLING_SUCCESS_RATE', label: 'Selling success rate', comparison: 'gte', displayUnit: 'percent', benchmark: 0.15,
    tag: null, sides: null, numerator: [], denominator: [], purpose: null, divergesFromStandard: false,
    value: 0.18, share: null, numeratorCount: 9, denominatorCount: 50, status: 'success',
  }],
};

const show = (
  body: unknown, who = person('she'), me = LEADER, ratios: { status?: number; body?: unknown } = { body: RATIOS },
  chasing: StubReply | StubReply[] = { body: RINA_CHASING },
) => {
  const stub = stubFetch({
    ...SHELL, '/coaching/coachees/': { body: who }, '/summary': { body }, '/activity/ratios': ratios, 'GET /campaigns/chasing': chasing,
  });
  renderInLayout(
    AgentLayout,
    <CoachingPersonLayout params={routeParams({ membershipId: 'mem-rina' })}><CoacheeSummaryTab /></CoachingPersonLayout>,
    { me },
  );
  return stub;
};
const card = (name: string | RegExp) => screen.findByRole('region', { name });

/** The six words coaching's own strings never use (ADR-0084). */
const SIX_WORDS = /\boffice\b|\bKPM\b|reports to|tagged to|untagged|unassigned/i;

describe('a coachee’s Personal Summary tab (P11-T7 AC-4)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('P11-T7 AC-4 reads the coachee’s Summary through GET /summary?for=, and her ratios through GET /activity/ratios?for= (P11-T8)', async () => {
    const { calls } = show(summary());
    await card('Goal vs. actual (APE)');

    const reads = calls.filter((c) => c.url.includes('/summary'));
    expect(reads.map((c) => c.url)).toEqual(['http://api.test/api/v1/summary?for=mem-rina']);
    // Her pulse is hers: the reader's own ratios, with no subject, would be the wrong person's.
    expect(calls.filter((c) => c.url.includes('/activity/ratios')).map((c) => c.url))
      .toEqual(['http://api.test/api/v1/activity/ratios?for=mem-rina']);
  });

  it('P11-T7 AC-4 writes the cards in her pronoun, as the prototype’s coaching tab does', async () => {
    show(summary());

    // P19.1-T4 AC-6 (UI-121): no helper line under the targets, on her tab as on /summary.
    expect(await card('Her sales activity targets')).not.toHaveTextContent('From Goal Settings');
    expect(await card('Leads that need her')).toHaveTextContent('All active leads, nearest date first');
    // UI-054: her gap is inside her goal card, as on her own page, and the pace box is gone.
    expect((await card('Goal vs. actual (APE)')).querySelector('dl')).toHaveTextContent('Remaining this month');
    expect(await card('How she can improve')).toBeInTheDocument();
    expect(screen.getByRole('main').textContent).not.toMatch(/\byou\b|\byour\b/i);
  });

  it('UI-054 her page is her own page’s: the gap inside the goal card, the behind-pace message the AI card’s alone', async () => {
    show(summary({
      insights: [{ rule: 'BEHIND_PACE', kind: 'action', facts: { closingsLast30Days: 2, closingTarget: 5, neededPerWeek: 1, weeksLeft: 3 } }],
    }));
    const goal = await card('Goal vs. actual (APE)');
    expect(goal.querySelector('dl')).toHaveTextContent('Remaining this monthIDR 45MPolicies needed± 3 policies');
    expect(screen.queryByRole('region', { name: 'The gap' })).not.toBeInTheDocument();
    expect(await card('What to do next')).toHaveTextContent('She’s behind pace');
    expect(screen.getAllByText(/behind pace|tracking to close|current pace/)).toHaveLength(1);
    expect(document.body.textContent).not.toMatch(/⚠️|✅/u);
  });

  it('staging review 2026-10-31: her Leads directly after the ratio card, then the campaigns, then the next steps', async () => {
    show(summary());
    const ratiosCard = await card(/^Ratio/);
    const leads = await card('Leads that need her');
    expect(ratiosCard.nextElementSibling).toBe(leads);
    const campaigns = await card("Campaigns she's chasing");
    expect(leads.nextElementSibling).toBe(campaigns);
    expect(campaigns.compareDocumentPosition(await card('What to do next')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('P11-T7 AC-4 says him and his for a man, and them and their for somebody who chose neither', async () => {
    show(summary(), person('he', 'Fajar Hidayat'));
    expect(await card('His sales activity targets')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Leads that need him' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'How he can improve' })).toBeInTheDocument();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';

    show(summary(), person('they', 'Melati Putri'));
    expect(await card('Their sales activity targets')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Leads that need them' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'How they can improve' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'The gap' })).not.toBeInTheDocument();
  });

  it('P11-T7 AC-4 shows the APE produced read-only, its source in her words', async () => {
    show(summary());
    const goal = await card('Goal vs. actual (APE)');

    expect(within(goal).getByText('IDR 30M')).toBeInTheDocument();
    // Never the prototype's input (`#producedInput-cs`, contradiction #7).
    expect(within(goal).queryByRole('textbox')).not.toBeInTheDocument();
    const marker = within(goal).getByRole('button', { name: 'From the production upload, Sep 2026' });
    fireEvent.click(marker);
    expect(screen.getByText('From the production upload, Sep 2026', { selector: '[role="tooltip"]' })).toBeVisible();
  });

  it('P11-T7 AC-4, P19.1-T4 AC-12 names her own figure as hers: her estimate, lighter, on her coach’s reading of her page', async () => {
    show(summary({
      monthly: { ...figures(), source: { provenance: 'self_reported', month: null } },
    }));
    const goal = await card('Goal vs. actual (APE)');
    expect(goal.querySelector('[data-estimate]')).toHaveTextContent('IDR 30M · her own number');
    // Her page, read by her coach: none of the reader's own actions (UI-157 items 1, 3, 4) — those are hers to take.
    expect(within(goal).queryByRole('button', { name: /Enter interim production|Edit|Delete/ })).not.toBeInTheDocument();
    expect(goal.querySelector('[data-who-uploads]')).toBeNull();
  });

  it('S2 names the leader who typed her figure, rather than calling it hers', async () => {
    show(summary({
      monthly: { ...figures(), source: { provenance: 'self_reported', month: null, typedBy: { membershipId: 'mem-agus', name: 'Agus Salim' } } },
    }));
    const goal = await card('Goal vs. actual (APE)');
    expect(within(goal).getByRole('button', { name: 'Entered by Agus Salim, not uploaded' })).toBeInTheDocument();
  });

  /*
   * **P19.11-T4 AC-6 (UX-12)**: the month's APE she typed over the upload is the figure on her page, *Changed manually*
   * beside it — read by her coach as she reads it, and changed by nobody but her: no button, no field, no way back.
   */
  it('P19.11-T4 AC-6 her own month over the upload: the figure and Changed manually, read-only — no field, no Back to uploaded data', async () => {
    show(summary({
      monthly: {
        ...figures({ actualMinor: 100 * M }), source: { provenance: 'self_reported', month: '2026-09' }, production: 'estimate',
        withoutProduction: null,
        realised: { source: 'manual', uploaded: true, manual: { minor: 100 * M, typedAt: '2026-09-14T05:00:00.000Z' } },
      },
    }));
    const goal = await card('Goal vs. actual (APE)');
    expect(within(goal).getByText('IDR 100M')).toBeInTheDocument();
    expect(goal.querySelector('[data-month-ape-manual]')).toHaveTextContent('Changed manually');
    expect(within(goal).queryByRole('button', { name: /change the realised APE/ })).not.toBeInTheDocument();
    expect(within(goal).queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(goal).queryByRole('button', { name: /Back to uploaded data|Clear manual figure/ })).not.toBeInTheDocument();
    expect(goal.querySelector('[data-goal-note]')).toBeNull();
    expect(goal.textContent).not.toMatch(SIX_WORDS);
  });

  it('P19.11-T4 AC-6 her uploaded month: the figure read-only with its source in her words — no button', async () => {
    show(summary({
      monthly: {
        ...figures(), source: { provenance: 'imported', month: '2026-09' }, production: 'official', withoutProduction: null,
        realised: { source: 'uploaded', uploaded: true, manual: null },
      },
    }));
    const goal = await card('Goal vs. actual (APE)');
    expect(within(goal).getByText('IDR 30M')).toBeInTheDocument();
    expect(within(goal).getByRole('button', { name: 'From the production upload, Sep 2026' })).toBeInTheDocument();
    expect(within(goal).queryByRole('button', { name: /change the realised APE/ })).not.toBeInTheDocument();
  });

  it('P11-T7 AC-4 keeps the insight rules under the prototype’s AI-powered badge, in her words, linking nowhere', async () => {
    show(summary());

    const next = await card('What to do next');
    expect(within(next).getByText('AI-powered')).toBeInTheDocument();
    expect(next).toHaveTextContent(
      'Nothing logged in the last 7 days — her last entry was 4 Sep. Every number on this page is made of what she logs.',
    );
    expect(next).toHaveTextContent(
      'Desi Pratama’s next action is 6 days overdue — reschedule it or set a new date this week. 2 more of her leads are overdue too.',
    );
    const improve = screen.getByRole('region', { name: 'How she can improve' });
    expect(within(improve).getByText('AI-powered')).toBeInTheDocument();
    expect(improve).toHaveTextContent('that step is where her activity is not yet converting.');
    expect(within(next).queryByRole('link')).not.toBeInTheDocument();
    expect(within(improve).queryByRole('link')).not.toBeInTheDocument();
  });

  it('P11-T8, UI-053 draws her ratios on the shared card, from her ratios on her rung', async () => {
    show(summary());
    await card('Goal vs. actual (APE)');

    const pulse = await card('Ratio · last 30 days');
    expect(pulse).toHaveAttribute('data-ratio-card');
    expect(await within(pulse).findByText('18%')).toBeInTheDocument();
    expect(within(pulse).getByText('Selling success rate')).toBeInTheDocument();
    expect(within(pulse).queryByText('Upcoming')).not.toBeInTheDocument();
  });

  /*
   * P18.2-T9: *Campaigns she's chasing* (the agent-app prototype at `:4121-4130`), the sign of P11-T7's review replaced — the
   * coachee's chases, from the read `/summary`'s card makes for the member, as 🚀 chips.
   */
  it.each([
    ['she', "Campaigns she's chasing"],
    ['he', "Campaigns he's chasing"],
    ['they', "Campaigns they're chasing"],
  ] as const)('P18.2-T9 AC-1 titles the card in %s’s pronoun, with the bolt and no tag, and draws chips by title, a line icon on each (UI-102)', async (pronoun, title) => {
    const { calls } = show(summary(), person(pronoun));
    const section = await card(title);
    const heading = within(section).getByRole('heading', { level: 2 });
    expect(heading).toHaveTextContent(new RegExp(`^${title}$`));
    expect(within(section).queryByText('From the Campaign list')).not.toBeInTheDocument();
    const chips = await within(section).findAllByRole('listitem');
    // Sorted by title, where the read answers D-lists' order (the sprint, then MDRT).
    expect(chips.map((c) => c.textContent)).toEqual(['MDRT Qualification', 'Q4 APE Sprint']);
    expect(within(section).queryByRole('link')).not.toBeInTheDocument();
    expect(within(section).queryByRole('button')).not.toBeInTheDocument();
    expect(section).not.toHaveClass('print:hidden');
    expect(section.textContent).not.toMatch(SIX_WORDS);
    // P18.2-T9 AC-2: the coachee's chases, through ?for= — the one read the member's own card makes.
    expect(calls.filter((c) => c.url.includes('/campaigns')).map((c) => c.url))
      .toEqual(['http://api.test/api/v1/campaigns/chasing?for=mem-rina']);
  });

  it('P18.2-T9 AC-1 says the Unit Dashboard’s words when she chases nothing', async () => {
    show(summary(), person('she'), LEADER, { body: RATIOS }, { body: NONE_CHASED });
    const section = await card("Campaigns she's chasing");
    expect(await within(section).findByText('Not currently chasing any campaigns.')).toBeInTheDocument();
  });

  it('P18.2-T9 AC-2 fails on its own card, and the Summary stands', async () => {
    show(summary(), person('she'), LEADER, { body: RATIOS }, {
      status: 404, body: { error: { code: 'NOT_FOUND', message: 'Not found', requestId: 'r-9' } },
    });
    const section = await card("Campaigns she's chasing");
    expect(await within(section).findByRole('alert')).toHaveTextContent('Not found');
    expect(screen.getByRole('region', { name: 'Goal vs. actual (APE)' })).toBeInTheDocument();
  });

  it('P11-T8 fails the pulse in its own card, and the Summary stands', async () => {
    show(summary(), person('she'), LEADER, { status: 404, body: { error: { code: 'NOT_FOUND', message: 'Not found', requestId: 'r-1' } } });
    const pulse = await card('Ratio · last 30 days');
    expect(await within(pulse).findByRole('alert')).toHaveTextContent('Not found');
    expect(screen.getByRole('region', { name: 'Goal vs. actual (APE)' })).toBeInTheDocument();
  });

  it('P11-T8 says when her role has no ratios, without ADR-0084’s six words', async () => {
    show(summary(), person('she'), LEADER, { body: { ...RATIOS, ratios: [] } });
    const pulse = await card('Ratio · last 30 days');
    expect(await within(pulse).findByText('No ratio applies here yet.')).toBeInTheDocument();
    expect(pulse.textContent).not.toMatch(SIX_WORDS);
  });

  it('P11-T7 AC-4, P19.1-T4 AC-6 links to no screen of the reader’s — the helper line’s Goal Settings link went with the line (UI-121)', async () => {
    show(summary());
    await card('Goal vs. actual (APE)');

    const links = within(screen.getByRole('main')).queryAllByRole('link')
      .filter((a) => !a.closest('nav') && a.getAttribute('href') !== '/coaching');
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([]);
  });

  it('P11-T7 AC-4 sends a coachee with no goal yet to her Goal Setting tab, in her words', async () => {
    show(summary({ goal: { set: false, savedAt: null } }));

    expect(await screen.findByText('She hasn’t set a goal for 2026 yet, so there is nothing to measure against.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Set her goal' })).toHaveAttribute('href', '/coaching/mem-rina/goal-setting');
  });

  it('P11-T7 AC-4, P19.11-T5 AC-1 says a lead with no type in the Leads screen’s card words, and an empty list in the prototype’s', async () => {
    show(summary());
    const leads = await card('Leads that need her');
    expect(within(leads).getByText('No type yet')).toBeInTheDocument();
    expect(leads).not.toHaveTextContent(SIX_WORDS);
    vi.unstubAllGlobals();
    document.body.innerHTML = '';

    show(summary({ leads: { rows: [], total: 0 } }));
    expect(await card('Leads that need her')).toHaveTextContent('No active leads.');
  });

  /*
   * **P19.11-T5 AC-4: the coach reads her leads on the shared card, in its not-mine form** — as under *Leads milik: Tim*:
   * whose it is, WhatsApp, and no proposal (the server sends a coach none; *Buat proposal* is the owner's). The sheet is
   * hers to edit as the coach's own grant allows, and a save reads her Summary again.
   */
  describe('P19.11-T5 her leads on the shared card', () => {
    const COACH = makeMe({ ...LEADER, permissions: [...LEADER.permissions, 'lead:read', 'lead:update', 'proposal:create', 'proposal:read'] });
    const withPhone = () => summary({
      leads: { rows: [lead({ contact: { phone: '0812-1100-2200', email: null } }), lead({ id: 'l-2', name: 'Alvin Sanjaya' })], total: 2, shown: 5 },
    });
    /** Her tab as `show` draws it, with the sheet's own read of the lead and its pinned save. */
    const showWithSheet = (me: typeof LEADER) => {
      const stub = stubFetch({
        ...SHELL, '/coaching/coachees/': { body: person('she') }, '/summary': { body: withPhone() },
        '/activity/ratios': { body: RATIOS }, 'GET /campaigns/chasing': { body: RINA_CHASING },
        '/leads/l-1': { body: { ...lead({ contact: { phone: '0812-1100-2200', email: null } }), history: [] } },
        'PATCH /leads/l-1': { body: lead({ nextActionNote: 'Ask about the SPAJ.', version: 2 }) },
      });
      renderInLayout(
        AgentLayout,
        <CoachingPersonLayout params={routeParams({ membershipId: 'mem-rina' })}><CoacheeSummaryTab /></CoachingPersonLayout>,
        { me },
      );
      return stub;
    };
    const openFirst = async () => {
      const leads = await card('Leads that need her');
      await userEvent.click(within(within(leads).getAllByRole('listitem')[0]).getByRole('button', { name: 'Desi Pratama' }));
      return within(await screen.findByRole('dialog', { name: 'Desi Pratama' }));
    };

    it('P19.11-T5 AC-4 each card is hers: her name on it, WhatsApp, and no proposal action or pill, whatever the coach holds', async () => {
      show(withPhone(), person('she'), COACH);
      const leads = await card('Leads that need her');
      const [first, second] = within(leads).getAllByRole('listitem');

      expect(within(first).getByText('Rina Wijaya’s')).toBeInTheDocument();
      expect(within(second).getByText('Rina Wijaya’s')).toBeInTheDocument();
      expect(first.querySelector('[data-channel="whatsapp"]')).not.toBeNull();
      expect(leads.querySelector('[data-lead-tools-icon]')).toBeNull();
      expect(leads.querySelector('[data-proposal-pill]')).toBeNull();
    });

    it('P19.11-T5 AC-1 AC-4 a coach who may update her leads edits one in the sheet, pinned, and her Summary is read again', async () => {
      const { calls } = showWithSheet(COACH);
      const sheet = await openFirst();
      await userEvent.type(await sheet.findByLabelText('Next action note'), 'Ask about the SPAJ.');
      await userEvent.click(sheet.getByRole('button', { name: 'Save' }));

      await waitFor(() => expect(calls.filter((c) => c.init.method === 'PATCH').map((c) => [c.url.replace(/^.*\/api\/v1/, ''), c.init.body]))
        .toEqual([['/leads/l-1', JSON.stringify({ nextActionNote: 'Ask about the SPAJ.', version: 1 })]]));
      await waitFor(() => expect(calls.filter((c) => c.url.endsWith('/summary?for=mem-rina'))).toHaveLength(2));
    });

    it('P19.11-T5 AC-4 her lead is never the coach’s to delete: the sheet offers no Delete', async () => {
      showWithSheet(COACH);
      const sheet = await openFirst();
      await sheet.findByLabelText('Next action note');
      expect(sheet.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument();
    });

    it('P19.11-T5 AC-4 a reader the server grants no `lead:update` reads her lead in the sheet and saves nothing', async () => {
      showWithSheet(LEADER);
      const sheet = await openFirst();

      expect(await sheet.findByLabelText('Next action note')).toBeDisabled();
      expect(sheet.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    });
  });

  it('P11-T7 AC-4 uses none of ADR-0084’s six words anywhere on the tab, across both periods', async () => {
    show(summary({
      insights: [{ rule: 'NOTHING_LOGGED', kind: 'action', facts: { windowDays: 7, lastLoggedOn: null } }],
    }));
    await card('Goal vs. actual (APE)');
    expect(screen.getByRole('main').textContent).not.toMatch(SIX_WORDS);

    await userEvent.click(screen.getByRole('button', { name: 'Yearly' }));
    expect(screen.getByRole('main').textContent).not.toMatch(SIX_WORDS);
    expect(screen.getByRole('main')).toHaveTextContent(
      'She hasn’t logged any activity yet — a few minutes each day is what every number on this page is made of.',
    );
  });

  it('P11-T7 AC-4 says so when nothing in her numbers asks for anything', async () => {
    show(summary({ insights: [] }));
    expect(await card('What to do next')).toHaveTextContent('Nothing in her numbers asks for anything right now.');
  });

  it('shows a skeleton in her words while the Summary is read, and the server’s refusal as an error', async () => {
    // The Summary is held until the skeleton has been seen: a read that answers at once can take the
    // skeleton away before the first look, now that the pulse is read beside it (P11-T8).
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    const { mock } = stubFetch({ ...SHELL, '/coaching/coachees/': { body: person('she') }, '/summary': { body: summary() }, '/activity/ratios': { body: RATIOS } });
    const answer = mock.getMockImplementation()!;
    mock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.includes('/summary?')) await held;
      return answer(url, init);
    });
    renderInLayout(
      AgentLayout,
      <CoachingPersonLayout params={routeParams({ membershipId: 'mem-rina' })}><CoacheeSummaryTab /></CoachingPersonLayout>,
      { me: LEADER },
    );
    expect(await screen.findByText('Putting her summary together…')).toBeInTheDocument();
    release();
    await card('Goal vs. actual (APE)');
    vi.unstubAllGlobals();
    document.body.innerHTML = '';

    stubFetch({
      ...SHELL,
      '/coaching/coachees/': { body: person('she') },
      '/summary': { status: 404, body: { error: { code: 'NOT_FOUND', message: 'Not found', requestId: 'r-1' } } },
      '/activity/ratios': { body: RATIOS },
    });
    renderInLayout(
      AgentLayout,
      <CoachingPersonLayout params={routeParams({ membershipId: 'mem-rina' })}><CoacheeSummaryTab /></CoachingPersonLayout>,
      { me: LEADER },
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Not found');
  });

  it('is refused, with no Summary read, to a reader without personal_summary:read', async () => {
    const { calls } = show(summary(), person('she'), { ...LEADER, permissions: ['coaching_session:read'] });
    expect(await screen.findByRole('alert')).toHaveAttribute('data-permission', 'personal_summary:read');
    expect(calls.some((c) => c.url.includes('/summary'))).toBe(false);
  });
});

/**
 * **The coaching tab's period** (P18.5-T11 AC-2): the same month and year selects as `/summary`, in this tab's own
 * address, read with `for` and the period together.
 */
describe('a coachee’s Personal Summary tab — an earlier month or year (P18.5-T11 AC-2)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    nav.replace.mockClear();
  });

  const OPENED = { firstMonth: '2026-06', thisMonth: '2026-09', currentMonth: true, currentYear: true };
  const AUGUST = summary({ month: '2026-08', pace: null, period: { ...OPENED, currentMonth: false } });
  const open = (query: Record<string, string> = {}) => {
    const stub = stubFetch({
      ...SHELL, '/coaching/coachees/': { body: person('she') },
      '/summary?for=mem-rina': { body: summary({ period: OPENED }) },
      '/summary?for=mem-rina&month=2026-08': { body: AUGUST },
      '/activity/ratios': { body: RATIOS }, 'GET /campaigns/chasing': { body: RINA_CHASING },
    });
    nav.search = new URLSearchParams(query).toString();
    renderInLayout(
      AgentLayout,
      <CoachingPersonLayout params={routeParams({ membershipId: 'mem-rina' })}>
        <CoacheeSummaryTab />
      </CoachingPersonLayout>,
      { me: LEADER },
    );
    return stub;
  };
  const reads = (calls: { url: string }[]) => calls.filter((c) => c.url.includes('/summary')).map((c) => new URL(c.url).search);

  /** The pill's sheet: its choices in order. */
  const sheetOf = async (pill: string) => {
    await userEvent.click(await screen.findByRole('button', { name: pill }));
    const sheet = await screen.findByRole('dialog');
    return { sheet, options: within(within(sheet).getByRole('list')).getAllByRole('button').map((b) => b.textContent) };
  };

  it('P18.5-T11 AC-2, UI-051 offers the month pill /summary has, her office’s months newest first, and no download', async () => {
    open();
    const { options } = await sheetOf('Month: Sep 2026');
    expect(options).toEqual(['Sep 2026', 'Aug 2026', 'Jul 2026', 'Jun 2026']);
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sep 2026' }));
    await userEvent.click(screen.getByRole('button', { name: 'Yearly' }));
    expect((await sheetOf('Year: 2026')).options).toEqual(['2026']);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Download' })).not.toBeInTheDocument();
  });

  it('P18.5-T11 AC-2 reads her August with for and the month together, the month in this tab’s own address', async () => {
    const { calls } = open();
    const { sheet } = await sheetOf('Month: Sep 2026');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Aug 2026' }));

    expect(nav.replace).toHaveBeenCalledWith('/coaching/mem-rina/summary?month=2026-08', { scroll: false });
    await waitFor(() => expect(reads(calls)).toEqual(['?for=mem-rina', '?for=mem-rina&month=2026-08']));
    // Her ratios are the last 30 days whatever the period: read once.
    expect(calls.filter((c) => c.url.includes('/activity/ratios'))).toHaveLength(1);
  });

  it('P18.5-T11 AC-3, UI-054 her August from the address: final figures, no gap, no days left', async () => {
    const { calls } = open({ month: '2026-08' });
    const goal = await card('Goal vs. actual (APE)');

    expect(goal.querySelector('dl')).toBeNull();
    expect(goal.querySelector('[data-date-header]')).not.toHaveTextContent(/left|last day/);
    expect(screen.queryByText(/current pace/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Month: Aug 2026' })).toBeInTheDocument();
    expect(reads(calls)).toEqual(['?for=mem-rina&month=2026-08']);
  });
});
