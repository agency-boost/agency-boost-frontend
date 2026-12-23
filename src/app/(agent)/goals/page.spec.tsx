import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AgentLayout from '@/app/(agent)/layout';
import { FLOATING_SAVE_ROOM } from '@/components/ui/save-state';
import { SEGMENT_WRAP_PHONE } from '@/components/ui/phone';
import { atWidth, InLanguage, makeMe, renderInLayout, renderWithSession, stubFetch, wears } from '@test/harness';
import GoalSettingsPage from './page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/goals',
}));

/**
 * **Goal Settings** (P8-T3), as UI V1 draws it (P18.11-T5; the report's UI-014 to UI-022, `goals-mobile` and
 * `goals-desktop`). jsdom has no width, so a spec reads the desktop unless it says otherwise (`atWidth`).
 */

const AGENT = makeMe({ permissions: ['goal:read', 'goal:update'] });

const PERIOD = String(new Date().getFullYear());

/**
 * The prototype's defaults over five months: 6 policies, 20 appointments, 67 leads — policies per week to one
 * decimal since ADR-0160 §5, as the server answers it.
 */
const projection = (over: Record<string, unknown> = {}) => ({
  annualApeTargetMinor: 500_000_000_00,
  apeAchievedMinor: 0,
  remainingApeMinor: 500_000_000_00,
  monthlyApeTargetMinor: 100_000_000_00,
  policiesPerMonth: 6,
  policiesPerWeek: 1.4,
  appointmentsPerMonth: 20,
  appointmentsPerWeek: 5,
  leadsPerMonth: 67,
  leadsPerWeek: 16,
  targetMet: false,
  ...over,
});

const goal = (over: Record<string, unknown> = {}) => ({
  period: PERIOD,
  mode: 'direct',
  annualApeTargetMinor: 500_000_000_00,
  savingsTargetMinor: 50_000_000_00,
  commissionRatePct: 10,
  monthsLeft: 5,
  apeAchievedMinor: 0,
  // No production held yet: the plan is measured against the agent's own figure (P9-T6).
  achieved: { minor: (over.apeAchievedMinor as number | undefined) ?? 0, provenance: 'self_reported', month: null },
  caseSizeMinor: 18_000_000_00,
  leadsToApptPct: 30,
  closingRatePct: 30,
  snapshot: { monthlyApeTargetMinor: 100_000_000_00, policiesPerMonth: 6, appointmentsPerMonth: 20, leadsPerMonth: 67 },
  projected: projection(),
  cascadeMapping: { leadsCode: 'LEADS_CONTACTED', appointmentsCode: 'SELL_PRESENTATION', closingsCode: 'SELL_SUBMISSION' },
  cascadeBinding: { leads: ['LEADS_CONTACTED'], appointments: ['SELL_PRESENTATION'], closings: ['SELL_SUBMISSION'] },
  measured: { from: '2026-08-15', to: '2026-09-13', days: 30, leadToAppointmentRate: 0.25, closingRate: null },
  monthsLeftIsOverride: false,
  calendarMonthsLeft: 5,
  savedAt: '2026-09-13T04:00:00.000Z',
  savedByMembershipId: 'mem-1',
  ...over,
});

/** `POST /goals/:period/preview`'s answer (P18.11-T5): the plan the inputs on screen would make, saved nowhere. */
const previewOf = (over: Record<string, unknown> = {}) => ({
  period: PERIOD,
  monthsLeft: 5,
  monthsLeftIsOverride: false,
  calendarMonthsLeft: 5,
  achieved: { minor: 0, provenance: 'self_reported', month: null },
  projected: projection(),
  ...over,
});
const PREVIEW = `POST /goals/${PERIOD}/preview`;

/** An activity type as the published configuration carries it; only its code, label and number matter here. */
const type = (code: string, categoryCode: string, label: string, displayOrder: number, over: Record<string, unknown> = {}) => ({
  id: `t-${code}`, code, categoryCode, label, description: null, appliesToOrgLevelCodes: [], displayOrder, version: 1,
  status: 'active', ...over,
});
const category = (code: string, label: string, displayOrder: number, types: unknown[]) => ({
  id: `c-${code}`, code, label, description: null, appliesToOrgLevelCodes: [], displayOrder, version: 1, status: 'active', types,
});
/** The seed's numbering: the cascade's three types are the prototype's #3, #4 and #6. */
const SEED_ACTIVITY = [
  category('LEADS_GENERATION', 'Leads Generation', 1, [
    type('LEADS_CONTACTED', 'LEADS_GENERATION', 'Set Appointment', 3),
  ]),
  category('SELLING', 'Selling', 2, [
    type('SELL_PRESENTATION', 'SELLING', 'Melakukan presentasi penjualan untuk calon atau existing nasabah', 4),
    type('SELL_FOLLOWUP', 'SELLING', 'Melakukan diskusi follow up dari presentasi penjualan sebelumnya', 5),
    type('SELL_SUBMISSION', 'SELLING', 'Submission polis', 6),
  ]),
];
const config = (activity: unknown[]) => ({ '/kpm/config': { body: { activity, ratios: [], leadPipelines: [], version: 1 } } });

const base = {
  ...config(SEED_ACTIVITY),
  '/kpm/org-levels': { body: [] },
  [PREVIEW]: { body: previewOf() },
};

const render = (routes: Record<string, unknown>, me = AGENT) => {
  const stub = stubFetch({ ...base, ...routes } as Parameters<typeof stubFetch>[0]);
  renderInLayout(AgentLayout, <GoalSettingsPage />, { me });
  return stub;
};

/** The orange result card (UI-014), once it is drawn. */
const resultCard = async () => (await screen.findByRole('region', { name: 'Monthly activity target' }));
/** One of its three tiles, by the stage it names. */
const tile = (card: HTMLElement, label: string) =>
  [...card.querySelectorAll('[data-result-tile]')].find((t) => t.textContent?.includes(label)) as HTMLElement;
/** The desktop's right column (UI-022). */
const aside = () => document.querySelector('[data-goal-aside]') as HTMLElement;
/** The save status, wherever the size puts it: the right column on a desktop, the floating pill below 1024px. */
// The save's state: the floating pill below 1024px, the save card in the right column from it.
const status = () => within((document.querySelector('[data-floating-save]') ?? document.querySelector('[data-goal-save]')) as HTMLElement)
  .getByRole('status');
const sent = (calls: { url: string; init: RequestInit }[], method: string) =>
  calls.filter((c) => c.init.method === method).map((c) => JSON.parse(String(c.init.body)));
const commitmentSentence = async () => (await screen.findByText(/^This month, APE/)).closest('p')!;
const save = () => userEvent.click(screen.getByRole('button', { name: 'Save goal' }));

afterEach(() => vi.unstubAllGlobals());

describe('Goal Settings (P8-T3) as UI V1 draws it (P18.11-T5)', () => {
  describe('UI-014 — the result first', () => {
    it('UI-014 puts the result card above four numbered steps, and the commitment after them — no step 5', async () => {
      atWidth(375);
      render({ '/goals': { body: goal() } });
      const card = await resultCard();

      // The ordinal's disc is drawn, and hidden from a screen reader: the names are the questions.
      const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent!.replace(/^\d/, ''));
      expect(headings).toEqual([
        'Monthly activity target', "What's your APE target this year?", 'Your current progress',
        'From APE to policy count', 'Conversion assumptions', 'My commitment · as of 13 Sep 2026',
      ]);
      expect(card.compareDocumentPosition(screen.getByRole('heading', { name: /APE target this year/ })))
        .toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it('UI-014 the card: this month’s APE in plain words, a month’s count over its week, Submission polis on navy', async () => {
      render({ '/goals': { body: goal() } });
      const card = await resultCard();

      // 2026-12-17 (no navy pill): *IDR 100M/mo* in the card's own ink, no navy pill.
      expect(card.querySelector('[data-goal-per-month]')).toHaveTextContent(/^IDR 100M\/mo$/);
      expect(card.querySelector('.rounded-pill.bg-secondary')).toBeNull();
      expect(tile(card, 'Set appointment')).toHaveTextContent(/^67Set appointment≈ 16\/week$/);
      expect(tile(card, 'Sales meeting')).toHaveTextContent(/^20Sales meeting.*≈ 5\/week$/);
      const hero = tile(card, 'Submission polis');
      expect(hero).toHaveTextContent(/^6Submission polis≈ 1\.4\/week$/);
      expect(hero).toHaveAttribute('data-hero', 'true');
      expect(hero).toHaveClass('bg-secondary');
      expect(hero.firstElementChild).toHaveClass('text-primary-on-secondary');
      // The accent's words are navy, never white (parity I-542).
      expect(card).toHaveClass('bg-primary');
      expect(card.firstElementChild).toHaveClass('text-primary-contrast');
    });

    it('UI-014 AC-2 renders what the server answered — the recomputed figure, not the stored snapshot', async () => {
      render({
        '/goals': {
          body: goal({
            projected: projection({ monthlyApeTargetMinor: 250_000_000_00, policiesPerMonth: 14, appointmentsPerMonth: 47, leadsPerMonth: 157 }),
          }),
        },
      });
      const card = await resultCard();
      expect(tile(card, 'Set appointment')).toHaveTextContent(/^157/);
      expect(card).not.toHaveTextContent(/^67/);
    });

    it('UI-014 moving the APE target changes the three figures at once, from the server’s preview, and saves nothing', async () => {
      const moved = previewOf({
        projected: projection({
          annualApeTargetMinor: 600_000_000_00, remainingApeMinor: 600_000_000_00, monthlyApeTargetMinor: 120_000_000_00,
          policiesPerMonth: 7, appointmentsPerMonth: 24, leadsPerMonth: 80,
        }),
      });
      const { calls } = render({ '/goals': { body: goal() }, [PREVIEW]: { body: moved } });
      const card = await resultCard();

      fireEvent.change(screen.getByRole('slider', { name: 'Annual APE target' }), { target: { value: '600000000' } });

      await waitFor(() => expect(tile(card, 'Set appointment')).toHaveTextContent(/^80/));
      expect(tile(card, 'Submission polis')).toHaveTextContent(/^7/);
      expect(card).toHaveTextContent('IDR 120M');
      expect(sent(calls, 'POST').at(-1)).toMatchObject({ annualApeTargetMinor: 600_000_000_00, caseSizeMinor: 18_000_000_00 });
      expect(calls.find((c) => c.init.method === 'POST')!.url).toContain(`/goals/${PERIOD}/preview`);
      expect(calls.some((c) => c.init.method === 'PUT')).toBe(false);
    });

    it('UI-014 moving the case size changes them too', async () => {
      const { calls } = render({
        '/goals': { body: goal() },
        [PREVIEW]: { body: previewOf({ projected: projection({ policiesPerMonth: 12, appointmentsPerMonth: 40, leadsPerMonth: 134 }) }) },
      });
      const card = await resultCard();

      fireEvent.change(screen.getByRole('slider', { name: /^Average case size/ }), { target: { value: '9000000' } });

      await waitFor(() => expect(tile(card, 'Submission polis')).toHaveTextContent(/^12/));
      expect(sent(calls, 'POST').at(-1)).toMatchObject({ caseSizeMinor: 9_000_000_00 });
    });

    it('UI-014 says the plan cannot be worked out when the preview cannot take a figure', async () => {
      render({
        '/goals': { body: goal() },
        [PREVIEW]: { status: 400, body: { error: { code: 'VALIDATION_FAILED', message: 'monthsLeft is out of range.', requestId: 'r' } } },
      });
      const card = await resultCard();

      fireEvent.change(screen.getByRole('slider', { name: 'Annual APE target' }), { target: { value: '600000000' } });

      expect(await within(card).findByText(/cannot be worked out/)).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('UI-014 a preview that never arrived is a banner, and the figures stay as they were', async () => {
      render({
        '/goals': { body: goal() },
        [PREVIEW]: { status: 500, body: { error: { code: 'INTERNAL_ERROR', message: 'Nope.', requestId: 'r' } } },
      });
      const card = await resultCard();

      fireEvent.change(screen.getByRole('slider', { name: 'Annual APE target' }), { target: { value: '600000000' } });

      expect(await screen.findByText('Nope.')).toBeInTheDocument();
      expect(tile(card, 'Set appointment')).toHaveTextContent(/^67/);
    });
  });

  describe('UI-016 — sliders and steppers', () => {
    it('UI-016 sets all four values without a keyboard, and saves them', async () => {
      const { calls } = render({ '/goals': [{ body: goal() }, { body: goal() }] });
      await resultCard();

      fireEvent.change(screen.getByRole('slider', { name: 'Annual APE target' }), { target: { value: '700000000' } });
      fireEvent.change(screen.getByRole('slider', { name: /^Average case size/ }), { target: { value: '20000000' } });
      await userEvent.click(screen.getByRole('button', { name: 'Increase Appointment to meeting' }));
      await userEvent.click(screen.getByRole('button', { name: 'Decrease Closing rate' }));
      expect(within(screen.getByRole('group', { name: 'Appointment to meeting' })).getByText('35%')).toBeInTheDocument();
      expect(within(screen.getByRole('group', { name: 'Closing rate' })).getByText('25%')).toBeInTheDocument();

      await save();

      await waitFor(() => expect(sent(calls, 'PUT')).toHaveLength(1));
      expect(sent(calls, 'PUT')[0]).toMatchObject({
        annualApeTargetMinor: 700_000_000_00, caseSizeMinor: 20_000_000_00, leadsToApptPct: 35, closingRatePct: 25,
      });
    });

    it('UI-016 still takes an exact amount, typed — past the track’s end too', async () => {
      const { calls } = render({ '/goals': [{ body: goal() }, { body: goal() }] });
      await resultCard();

      await userEvent.click(screen.getByRole('button', { name: 'Type an exact amount for Annual APE target' }));
      const field = screen.getByRole('textbox', { name: 'Type an exact amount for Annual APE target' });
      await userEvent.clear(field);
      await userEvent.type(field, '1500000000{Enter}');
      await save();

      await waitFor(() => expect(sent(calls, 'PUT')).toHaveLength(1));
      expect(sent(calls, 'PUT')[0].annualApeTargetMinor).toBe(1_500_000_000_00);
    });

    it('UI-016 shows each value large beside its label: the target and the case size compact, the rates whole', async () => {
      render({ '/goals': { body: goal({ leadsToApptPct: 50 }) } });
      await resultCard();

      expect(screen.getByRole('button', { name: 'Type an exact amount for Annual APE target' })).toHaveTextContent('IDR 500M');
      expect(screen.getByRole('slider', { name: 'Annual APE target' })).toHaveAttribute('aria-valuetext', 'IDR 500M');
      expect(screen.getByRole('slider', { name: /^Average case size/ })).toHaveAttribute('aria-valuetext', 'IDR 18M');
      expect(within(screen.getByRole('group', { name: 'Appointment to meeting' })).getByText('50%')).toBeInTheDocument();
    });

    it('UI-016 saving and reloading shows the same values', async () => {
      const after = goal({ leadsToApptPct: 55, closingRatePct: 35, annualApeTargetMinor: 800_000_000_00 });
      render({ '/goals': [{ body: goal() }, { body: after }] });
      await resultCard();
      await save();

      await waitFor(() => expect(status()).toHaveTextContent('Saved ✓'));
      expect(within(screen.getByRole('group', { name: 'Appointment to meeting' })).getByText('55%')).toBeInTheDocument();
      expect(within(screen.getByRole('group', { name: 'Closing rate' })).getByText('35%')).toBeInTheDocument();
      expect(screen.getByRole('slider', { name: 'Annual APE target' })).toHaveAttribute('aria-valuetext', 'IDR 800M');
    });

    it('UI-016 calls the first rate Appointment to meeting, the owner’s name, and steps both by 5 between 5 and 100', async () => {
      render({ '/goals': { body: goal({ leadsToApptPct: 5, closingRatePct: 100 }) } });
      await resultCard();

      expect(screen.queryByText('Appointment to Sales meeting')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Decrease Appointment to meeting' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Increase Closing rate' })).toBeDisabled();
    });

    it('UI-016 the savings mode: its target on a slider, the commission on − / +, the hint and the APE target it makes', async () => {
      const { calls } = render({ '/goals': [{ body: goal() }, { body: goal() }] });
      await userEvent.click(await screen.findByRole('tab', { name: 'From savings' }));

      expect(screen.getByRole('slider', { name: 'Annual savings target' })).toHaveAttribute('aria-valuetext', 'IDR 50M');
      await userEvent.click(screen.getByRole('button', { name: 'Increase Commission rate' }));
      expect(within(screen.getByRole('group', { name: 'Commission rate' })).getByText('15%')).toBeInTheDocument();
      // The hint: an ⓘ beside the label at every size, no grey line under the row (2026-12-17, the UI standard).
      const hint = screen.getByRole('button', { name: 'Commission rate' });
      expect(hint).toHaveAccessibleDescription('% of APE that becomes income / savings');
      expect(hint.closest('[class*="md:hidden"]')).toBeNull();
      expect(screen.getAllByText('% of APE that becomes income / savings').some((el) => el.tagName === 'P')).toBe(false);
      expect(screen.getByText('That is an APE target of').closest('[data-variant]')).toHaveTextContent('IDR 500M');

      await save();
      await waitFor(() => expect(sent(calls, 'PUT')).toHaveLength(1));
      expect(sent(calls, 'PUT')[0]).toMatchObject({ mode: 'from_savings', commissionRatePct: 15, savingsTargetMinor: 50_000_000_00 });
    });

    it('UI-016 the step tiles: the figure 24px/800 under a 13px label, this month’s target in the accent', async () => {
      render({ '/goals': { body: goal() } });
      await resultCard();

      const monthly = screen.getByText('APE target per month').closest('[data-variant]')!;
      expect(monthly).toHaveAttribute('data-variant', 'insight');
      expect(monthly).toHaveTextContent('IDR 100M');
      expect(monthly.lastElementChild).toHaveClass('text-[1.5rem]', 'font-extrabold', 'text-primary-deep');
      expect(screen.getByText('Remaining needed')).toHaveClass('text-base', 'font-medium');
      expect(screen.getByText('Policies per month').closest('[data-variant]')).toHaveTextContent('6policies');
      // One decimal (ADR-0160 §5).
      expect(screen.getByText('Policies per week').closest('[data-variant]')).toHaveTextContent('≈ 1.4');
    });
  });

  describe('UI-017 — one commitment, in the result card’s words', () => {
    it('UI-017 says the three activities with the same numbers as the result card, each figure amber on the dark card', async () => {
      render({ '/goals': { body: goal() } });

      const sentence = await commitmentSentence();
      expect(sentence).toHaveTextContent(
        'This month, APE IDR 100M (on the way to IDR 500M this year): 67 Set appointment, 20 Sales meeting, 6 Submission polis.',
      );
      expect([...sentence.querySelectorAll('strong')].map((s) => s.textContent))
        .toEqual(['IDR 100M', 'IDR 500M', '67 Set appointment', '20 Sales meeting', '6 Submission polis']);
      for (const strong of sentence.querySelectorAll('strong')) expect(strong).toHaveClass('text-primary-on-secondary');
      // The dark card that closes the page (decision D-21).
      expect(sentence.closest('[data-goal-commitment]')).toHaveClass('bg-secondary');
      expect(screen.queryByText(/will contact|appointments, and close/)).not.toBeInTheDocument();
    });

    it('UI-017 changing an input updates the result card and the commitment together', async () => {
      render({
        '/goals': { body: goal() },
        [PREVIEW]: { body: previewOf({ projected: projection({ policiesPerMonth: 7, appointmentsPerMonth: 24, leadsPerMonth: 80 }) }) },
      });
      const card = await resultCard();

      await userEvent.click(screen.getByRole('button', { name: 'Increase Closing rate' }));

      await waitFor(() => expect(tile(card, 'Set appointment')).toHaveTextContent(/^80/));
      expect(await commitmentSentence()).toHaveTextContent('80 Set appointment, 24 Sales meeting, 7 Submission polis.');
    });

    it('UI-017 dates the commitment from the goal, and keeps the disclaimer (L-29)', async () => {
      render({ '/goals': { body: goal({ savedAt: '2026-09-13T04:00:00.000Z' }) } });

      const heading = await screen.findByRole('heading', { name: 'My commitment · as of 13 Sep 2026' });
      // Sentence case (the UI standard), no longer capitals.
      expect(heading).toHaveClass('text-primary-on-secondary');
      expect(heading).not.toHaveClass('uppercase');
      expect(screen.getByRole('button', { name: 'About these numbers' }))
        .toHaveAccessibleDescription('Estimates for personal planning — assumptions vary per individual.');
    });
  });

  describe('UI-015, UI-018, UI-022 — where the save is, and the two columns', () => {
    /*
     * *Changed 2026-12-17* (the owner): the numbered cards ①②③④ in order on the left, the cards with no number on the
     * right. It replaces step ④ on the right (UI-195, ADR-0252): the columns no longer end together, so the right one
     * stays in view (`page-frame.browser.spec.ts` measures it).
     */
    it('UI-022, P19.13-T4 AC-2 a desktop: ①②③④ in order on the left; the result, the save and the commitment in a sticky right column', async () => {
      render({ '/goals': { body: goal() } });
      const card = await resultCard();

      const right = aside();
      expect(right).toHaveClass('sticky', 'top-[max(var(--sidebar-inset),env(safe-area-inset-top))]', 'gap-cards');
      expect(right.parentElement).toHaveClass('grid', 'grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]', 'gap-cards');
      expect(right).toContainElement(card);
      expect(right).toContainElement(screen.getByRole('button', { name: 'Save goal' }));
      expect(status()).toHaveTextContent('Saved ✓');
      expect(right).not.toContainElement(screen.getByRole('heading', { name: /APE target this year/ }));
      expect(right.firstElementChild).toBe(card);
      expect(card.nextElementSibling).toHaveAttribute('data-goal-save');
      const titles = (column: Element) => [...column.querySelectorAll('h2')].map((h) => h.textContent);
      expect(titles(document.querySelector('[data-goal-steps]')!)).toEqual([
        expect.stringMatching(/^1.*APE target this year/), expect.stringMatching(/^2/), expect.stringMatching(/^3/), expect.stringMatching(/^4/),
      ]);
      expect(titles(right)).toEqual(['Monthly activity target', expect.stringMatching(/^My commitment/)]);
      // The steps' ordinals are filled dark circles (decision D-21).
      for (const h of document.querySelectorAll('[data-goal-steps] h2, [data-goal-aside] h2')) {
        if (/^\d/.test(h.textContent!)) expect(h.firstElementChild).toHaveClass('bg-secondary', 'text-secondary-contrast');
      }
      // No floating pill, and no centred measure: the title's left edge is the cards'.
      expect(document.querySelector('[data-floating-save]')).toBeNull();
      expect(right.closest('.max-w-\\[51\\.25rem\\]')).toBeNull();
      // The 🔗 line's words, behind an ⓘ in the result card's title (2026-12-17: no emoji, no grey line).
      expect(within(card).getByRole('button', { name: 'Which activities count' }))
        .toHaveAccessibleDescription('Maps to activities #3, #4, #6 in Activity Management.');
    });

    it('2026-12-17 a desktop: a line marks where the steps scroll under the top, only once they have reached it', async () => {
      render({ '/goals': { body: goal() } });
      await resultCard();
      const edge = () => document.querySelector('[data-goal-scroll-edge]');
      const track = document.querySelector('[data-goal-steps]')!.firstElementChild as HTMLElement;
      const scrolledTo = (top: number) => {
        vi.spyOn(track, 'getBoundingClientRect').mockReturnValue({ top } as DOMRect);
        fireEvent.scroll(window);
      };
      expect(edge()).toBeNull();

      scrolledTo(-1);
      expect(edge()).toHaveClass('sticky', 'top-0', 'border-b');
      expect(track).toHaveAttribute('aria-hidden', 'true');
      expect(track).toHaveClass('pointer-events-none');

      scrolledTo(88);
      expect(edge()).toBeNull();
    });

    it.each([375, 768])('UI-015 UI-018 at %ipx the save floats above the tab bar, and step 1 has none', async (px) => {
      atWidth(px);
      render({ '/goals': { body: goal() } });
      await resultCard();

      const pill = document.querySelector('[data-floating-save]') as HTMLElement;
      expect(screen.getAllByRole('button', { name: 'Save goal' })).toHaveLength(1);
      expect(pill).toContainElement(screen.getByRole('button', { name: 'Save goal' }));
      expect(within(pill).getByRole('status')).toHaveTextContent('Saved ✓');
      expect(pill).toHaveClass('fixed');
      expect(pill.className).toContain('var(--tab-bar-space)');
      // Room under the last line, so the commitment is never behind the pill.
      expect(screen.getByRole('heading', { name: /My commitment/ }).closest(`.${FLOATING_SAVE_ROOM.replace(':', '\\:')}`)).not.toBeNull();
      expect(aside()).toBeNull();
      // The 🔗 line's words at every size since 2026-12-17, behind the result card's ⓘ (it was a desktop's alone).
      expect(screen.getByRole('button', { name: 'Which activities count' }))
        .toHaveAccessibleDescription('Maps to activities #3, #4, #6 in Activity Management.');
    });

    it('UI-015 the floating pill saves, and says so', async () => {
      atWidth(375);
      const { calls } = render({ '/goals': [{ body: goal() }, { body: goal() }] });
      await resultCard();

      await userEvent.click(screen.getByRole('button', { name: 'Increase Closing rate' }));
      expect(status()).toHaveTextContent('Not saved yet');
      await save();

      await waitFor(() => expect(sent(calls, 'PUT')).toHaveLength(1));
      await waitFor(() => expect(status()).toHaveTextContent('Saved ✓'));
      expect(await screen.findByText('Goal saved ✓')).toBeInTheDocument();
      // The pill is the shared floating bar, whose own marker lifts the shell's toast above it on a phone.
      expect(document.querySelector('[data-floating-save]')).toHaveAttribute('data-floating-bar');
      expect(document.querySelector('[data-action-bar]')).toBeNull();
    });

    it.each([375, 768, 1280])('UI-022 the disclaimer at %ipx: an ⓘ in the commitment’s title, no footnote (2026-12-17)', async (px) => {
      atWidth(px);
      render({ '/goals': { body: goal() } });
      await resultCard();

      const info = screen.getByRole('button', { name: 'About these numbers' });
      expect(info).toHaveAccessibleDescription('Estimates for personal planning — assumptions vary per individual.');
      expect(info.closest('[class*="hidden"]')).toBeNull();
      // In the ⓘ alone: no footnote under the sentence at any size.
      expect(screen.getAllByText('Estimates for personal planning — assumptions vary per individual.')
        .every((el) => el.closest('[role="tooltip"]') !== null || el.classList.contains('sr-only'))).toBe(true);
    });

    it('UI-015 a phone is about 1.8 screens: two rows in step 2, both rates stacked, the tiles two up', async () => {
      atWidth(375);
      render({ '/goals': { body: goal() } });
      await resultCard();

      // Each prefilled figure is one 56px row, its label on the left.
      const months = screen.getByRole('textbox', { name: 'Months left this year' });
      expect(months.closest('.min-h-14')).not.toBeNull();
      expect(screen.getByText('Remaining needed').closest('.grid')).toHaveClass('grid-cols-2');
      expect(screen.getByText('Policies per month').closest('.grid')).toHaveClass('grid-cols-2');
      expect(screen.getByRole('group', { name: 'Closing rate' }).parentElement).not.toHaveClass('grid-cols-2');
    });

    it('P19.1-T4 AC-4 a laptop: step ②’s two fields side by side, then its two tiles; step ③’s tiles two across; step ④ stacked', async () => {
      // *Changed 2026-11-05 (UI-114, UI-122; `goals-desktop-2026-11-02`, Conflicts row 152):* step 2 was four across.
      for (const px of [1024, 1280]) {
        atWidth(px);
        render({ '/goals': { body: goal() } });
        await resultCard();

        const fields = document.querySelector('[data-step-two="fields"]')!;
        expect(fields).toHaveClass('grid-cols-2');
        expect(within(fields as HTMLElement).getByRole('textbox', { name: 'Months left this year' })).toBeInTheDocument();
        expect(within(fields as HTMLElement).getByRole('textbox', { name: 'APE already produced this year' })).toBeInTheDocument();
        const tiles = document.querySelector('[data-step-two="tiles"]')!;
        expect(tiles).toHaveClass('grid-cols-2');
        expect(tiles).toHaveTextContent('Remaining needed');
        expect(tiles).toHaveTextContent('APE target per month');
        expect(document.querySelector('[data-step-three="tiles"]')).toHaveClass('grid-cols-2');
        expect(screen.getByRole('group', { name: 'Closing rate' }).parentElement).not.toHaveClass('grid-cols-2');
        cleanup();
        vi.unstubAllGlobals();
      }
    });
  });

  describe('UI-019 — the save state compares what is on screen with what was saved', () => {
    it('UI-019 switching the mode and back reads Saved again', async () => {
      render({ '/goals': { body: goal() } });
      await resultCard();

      await userEvent.click(screen.getByRole('tab', { name: 'From savings' }));
      expect(status()).toHaveTextContent('Not saved yet');
      await userEvent.click(screen.getByRole('tab', { name: 'Set directly' }));
      expect(status()).toHaveTextContent('Saved ✓');
    });

    it('UI-019 a value changed and changed back reads Saved again, and shows the read’s figures again', async () => {
      const { calls } = render({ '/goals': { body: goal() } });
      const card = await resultCard();

      await userEvent.click(screen.getByRole('button', { name: 'Increase Closing rate' }));
      expect(status()).toHaveTextContent('Not saved yet');
      await userEvent.click(screen.getByRole('button', { name: 'Decrease Closing rate' }));
      expect(status()).toHaveTextContent('Saved ✓');
      expect(tile(card, 'Set appointment')).toHaveTextContent(/^67/);
      // Back at the saved plan within the pause, nothing was asked.
      await new Promise((r) => setTimeout(r, 300));
      expect(calls.some((c) => c.init.method === 'POST')).toBe(false);
    });

    it('UI-019 a plan nobody has saved says not saved yet, though nothing was changed', async () => {
      render({ '/goals': { body: goal({ savedAt: null, savedByMembershipId: null }) } });
      await resultCard();

      expect(status()).toHaveTextContent('Not saved yet');
    });

    it('UI-019 a save that lands says Goal saved ✓ and Saved; a refused one toasts nothing and shows its reason', async () => {
      render({
        '/goals': [
          { body: goal({ savedAt: null, savedByMembershipId: null }) },
          { status: 422, body: { error: { code: 'GOAL_INVALID_ASSUMPTION', message: 'Average case size must be above zero.', requestId: 'r' } } },
          { body: goal() },
        ],
      });
      await resultCard();

      await save();
      expect(await screen.findByText('Average case size must be above zero.')).toBeInTheDocument();
      expect(screen.queryByText('Goal saved ✓')).not.toBeInTheDocument();
      expect(status()).toHaveTextContent('Not saved yet');

      await save();
      expect(await screen.findByText('Goal saved ✓')).toBeInTheDocument();
      expect(status()).toHaveTextContent('Saved ✓');
    });
  });

  describe('UI-020 — the two prefilled figures look alike, and editable', () => {
    it('P19.1-T4 AC-1, P19.11-T4 AC-1 both in one white pill, the same width, the figure in normal ink, no ✎; each with its line', async () => {
      render({ '/goals': { body: goal({ apeAchievedMinor: 290_000_000_00, monthsLeft: 2.1 }) } });
      await resultCard();

      const months = screen.getByRole('textbox', { name: 'Months left this year' });
      const produced = screen.getByRole('textbox', { name: 'APE already produced this year' });
      // A real value, not a placeholder. The months short; the APE compact at rest since UX-7 (P19.11-T4), its mark its own.
      expect(months).toHaveValue('2.1');
      expect(months).not.toHaveAttribute('placeholder');
      expect(produced).toHaveValue('IDR 290M');
      expect(produced.previousElementSibling).toBeNull();
      for (const field of [months, produced]) {
        expect(field).toHaveClass('text-ink', 'font-bold');
        expect(field.parentElement).toHaveClass('h-12', 'rounded-pill', 'border-[1.5px]', 'bg-card');
        // UI-122 (Conflicts row 146): no ✎ — the pill holds the figure and its unit alone.
        expect(field.closest('label')!.querySelector('svg')).toBeNull();
      }
      expect(months.parentElement).toHaveTextContent('months');
      // The months are the office's calendar: *From the calendar* under the name (it was ⚡ *Automatic*). The APE is the
      // reader's own, nothing uploaded: R3's *Your own number* (*Angka Anda*, P19.33-T1) — *Edited by you* is a figure
      // typed over an upload.
      expect(months).toHaveAccessibleDescription('From the calendar');
      expect(produced).toHaveAccessibleDescription('Your own number');
      expect(screen.queryByText(/^auto$|^OTOMATIS$/i)).not.toBeInTheDocument();
    });

    it('P19.1-T4 AC-1 the two pills are the same width, in a row below 1024px and in their column from it', async () => {
      for (const px of [375, 768, 1024, 1280]) {
        atWidth(px);
        render({ '/goals': { body: goal({ apeAchievedMinor: 290_000_000_00, monthsLeft: 2 }) } });
        await resultCard();
        const pills = ['Months left this year', 'APE already produced this year']
          .map((name) => screen.getByRole('textbox', { name }).closest('label')!);
        const width = px < 1024 ? 'w-40' : 'w-full';
        for (const pill of pills) expect(pill).toHaveClass(width);
        cleanup();
        vi.unstubAllGlobals();
      }
    });

    it('P19.1-T4 AC-2, P19.11-T4 AC-1 the months read short — 2 months, whole at 1024 — and the APE compact, IDR 290M', async () => {
      atWidth(1024);
      render({ '/goals': { body: goal({ apeAchievedMinor: 290_000_000_00, monthsLeft: 2 }) } });
      await resultCard();
      const months = screen.getByRole('textbox', { name: 'Months left this year' });
      expect(months).toHaveValue('2');
      expect(months.closest('label')).toHaveTextContent('months');
      // The pill takes the column's whole width from 1024px, two to a row: the figure and its unit never share 1/4 of it.
      expect(months.closest('label')).toHaveClass('w-full');
      expect(document.querySelector('[data-step-two="fields"]')).toHaveClass('grid-cols-2');
      // Compact at rest (UX-7, reversing ADR-0230 §2): the sliders' format, so it never clips.
      const produced = screen.getByRole('textbox', { name: 'APE already produced this year' });
      expect(produced).toHaveValue('IDR 290M');
      expect(produced.closest('label')).toHaveClass('w-full');
    });

    it('P19.33-T1 AC-1 the reader’s own figure, nothing uploaded, reads Your own number (Angka Anda, R3)', async () => {
      render({ '/goals': { body: goal({ apeAchievedMinor: 120_000_000_00 }) } });
      await resultCard();
      expect(document.querySelector('[data-figure-line="estimate"]')).toHaveTextContent('Your own number');
      expect(document.querySelector('[data-figure-line="edited"]')).toBeNull();
      expect(document.querySelector('[data-estimate-label]')).toBeNull();
      // Nothing uploaded, so no automatic figure to go back to (AC-4).
      expect(screen.queryByRole('button', { name: /^Use admin figure/ })).not.toBeInTheDocument();
    });

    it('P19.33-T1 AC-2 nothing typed and nothing uploaded: Rp 0, the reader’s own number (Angka Anda, R3)', async () => {
      render({ '/goals': { body: goal({ apeAchievedMinor: 0 }) } });
      await resultCard();
      expect(document.querySelector('[data-estimate-label]')).toBeNull();
      expect(screen.getByRole('textbox', { name: 'APE already produced this year' })).toHaveAccessibleDescription('Your own number');
    });

    it('UI-020 the months: null while the office’s, the typed figure once overridden, null again once cleared', async () => {
      const { calls } = render({ '/goals': [{ body: goal() }, { body: goal() }, { body: goal() }] });
      await resultCard();
      const months = screen.getByRole('textbox', { name: 'Months left this year' });

      await save();
      await waitFor(() => expect(sent(calls, 'PUT')).toHaveLength(1));
      expect(sent(calls, 'PUT')[0].monthsLeft).toBeNull();

      await userEvent.clear(months);
      await userEvent.type(months, '2,5');
      expect(months).toHaveValue('2,5');
      expect(status()).toHaveTextContent('Not saved yet');
      // The ⚡ goes once the figure is the reader's.
      expect(screen.getByText('Months left this year').parentElement!.querySelector('[data-auto-marker]')).toBeNull();
      await save();
      await waitFor(() => expect(sent(calls, 'PUT')).toHaveLength(2));
      expect(sent(calls, 'PUT')[1].monthsLeft).toBe(2.5);

      await userEvent.clear(months);
      await save();
      await waitFor(() => expect(sent(calls, 'PUT')).toHaveLength(3));
      expect(sent(calls, 'PUT')[2].monthsLeft).toBeNull();
    });

    /*
     * *2026-12-17* (the UI standard's review of Goal Setting): the months typed over say so, and go back to the calendar's
     * the way the APE goes back to the admin's — a button naming the figure, or typing the calendar's figure itself.
     */
    it('the months typed over read Edited by you, and Use calendar (5 months) puts the calendar’s back', async () => {
      const { calls } = render({ '/goals': [{ body: goal() }, { body: goal() }] });
      await resultCard();
      const months = screen.getByRole('textbox', { name: 'Months left this year' });
      expect(months).toHaveAccessibleDescription('From the calendar');
      expect(screen.queryByRole('button', { name: /^Use calendar/ })).not.toBeInTheDocument();

      await userEvent.clear(months);
      await userEvent.type(months, '3');
      await userEvent.tab();
      expect(months).toHaveAccessibleDescription('Edited by you');
      const back = screen.getByRole('button', { name: 'Use calendar (5 months)' });
      expect(back).toHaveClass('min-h-11');

      await userEvent.click(back);
      expect(months).toHaveValue('5');
      expect(months).toHaveAccessibleDescription('From the calendar');
      expect(screen.queryByRole('button', { name: /^Use calendar/ })).not.toBeInTheDocument();
      expect(status()).toHaveTextContent('Saved ✓');
      await save();
      await waitFor(() => expect(sent(calls, 'PUT')).toHaveLength(1));
      expect(sent(calls, 'PUT')[0].monthsLeft).toBeNull();
    });

    it('typing the calendar’s own figure back is no typing: From the calendar again, nothing to put back', async () => {
      render({ '/goals': { body: goal() } });
      await resultCard();
      const months = screen.getByRole('textbox', { name: 'Months left this year' });

      await userEvent.clear(months);
      await userEvent.type(months, '2');
      await userEvent.tab();
      expect(months).toHaveAccessibleDescription('Edited by you');
      await userEvent.clear(months);
      await userEvent.type(months, '5');
      await userEvent.tab();
      expect(months).toHaveAccessibleDescription('From the calendar');
      expect(screen.queryByRole('button', { name: /^Use calendar/ })).not.toBeInTheDocument();
      expect(status()).toHaveTextContent('Saved ✓');
    });

    it('UI-020, P19.11-T4 AC-1 the agent’s own APE: grouped as typed, sent in sen, exact — and compact once left', async () => {
      const { calls } = render({ '/goals': [{ body: goal() }, { body: goal() }] });
      await resultCard();
      const produced = screen.getByRole('textbox', { name: 'APE already produced this year' });

      await userEvent.clear(produced);
      await userEvent.type(produced, '120000000');
      expect(produced).toHaveValue('120,000,000');
      expect(status()).toHaveTextContent('Not saved yet');
      await userEvent.tab();
      expect(produced).toHaveValue('IDR 120M');

      await save();
      await waitFor(() => expect(sent(calls, 'PUT')).toHaveLength(1));
      expect(sent(calls, 'PUT')[0].apeAchievedMinor).toBe(120_000_000_00);
    });
  });

  /*
   * The staging review of 2026-10-31 (the product owner, on an iPhone): only the figure's own ~48px of a 144px pill took
   * a tap, the ✎ and the unit were decorations, and a tap left the caret at the end, so typing *3* over *2* made *23*.
   */
  describe('staging review 2026-10-31 — the whole pill is the field, and a tap selects the figure', () => {
    it('P19.1-T4 AC-1 a tap on the unit or anywhere on the pill focuses the field: the pill is a label for it, 48px high', async () => {
      render({ '/goals': { body: goal({ monthsLeft: 2 }) } });
      await resultCard();
      const months = screen.getByRole('textbox', { name: 'Months left this year' });
      const pill = months.closest('label')!;
      expect(pill).toHaveAttribute('for', months.id);
      expect(pill).toHaveClass('h-12', 'w-full', 'cursor-text');
      // Named by its line's label alone, never by the unit or the figure in the pill.
      expect(months).toHaveAccessibleName('Months left this year');

      await userEvent.click(pill);
      expect(months).toHaveFocus();
      await userEvent.tab();
      await userEvent.click(within(pill).getByText('months'));
      expect(months).toHaveFocus();
    });

    it('focus selects the whole figure, so typing 3 over 2 is 3, not 23', async () => {
      const { calls } = render({ '/goals': [{ body: goal({ monthsLeft: 2 }) }, { body: goal({ monthsLeft: 3 }) }] });
      await resultCard();
      const months = screen.getByRole('textbox', { name: 'Months left this year' }) as HTMLInputElement;

      await userEvent.click(within(months.closest('label')!).getByText('months'));
      await waitFor(() => expect([months.selectionStart, months.selectionEnd]).toEqual([0, months.value.length]));
      expect(months.value).toBe('2');
      await userEvent.keyboard('3');
      expect(months).toHaveValue('3');
      expect(status()).toHaveTextContent('Not saved yet');
      await save();
      await waitFor(() => expect(sent(calls, 'PUT')).toHaveLength(1));
      expect(sent(calls, 'PUT')[0].monthsLeft).toBe(3);
    });

    it('the APE produced: a tap anywhere on its pill selects every digit, and what is typed replaces them', async () => {
      render({ '/goals': { body: goal({ apeAchievedMinor: 290_000_000_00 }) } });
      await resultCard();
      const produced = screen.getByRole('textbox', { name: 'APE already produced this year' }) as HTMLInputElement;

      await userEvent.click(produced.closest('label')!);
      expect(produced).toHaveFocus();
      await waitFor(() => expect([produced.selectionStart, produced.selectionEnd]).toEqual([0, produced.value.length]));
      expect(produced.value).toBe('290,000,000');
      await userEvent.keyboard('300000000');
      expect(produced).toHaveValue('300,000,000');
    });

    it('the selection survives the mouse-up that ends the tap, once; a later click places the caret', async () => {
      render({ '/goals': { body: goal({ monthsLeft: 2 }) } });
      await resultCard();
      const months = screen.getByRole('textbox', { name: 'Months left this year' }) as HTMLInputElement;
      months.focus();
      const first = new MouseEvent('mouseup', { bubbles: true, cancelable: true });
      months.dispatchEvent(first);
      expect(first.defaultPrevented).toBe(true);
      const second = new MouseEvent('mouseup', { bubbles: true, cancelable: true });
      months.dispatchEvent(second);
      expect(second.defaultPrevented).toBe(false);
    });
  });

  describe('UI-021 — no description pill under Sales meeting', () => {
    it('UI-021 an ⓘ beside Sales meeting names the office’s activity at every size; no pill anywhere', async () => {
      atWidth(375);
      render({ '/goals': { body: goal() } });
      const card = await resultCard();

      const info = within(tile(card, 'Sales meeting')).getByRole('button', {
        name: 'Melakukan presentasi penjualan untuk calon atau existing nasabah',
      });
      // On a phone too since 2026-12-17 (the UI standard: every piece of information reachable at every size).
      expect(info.closest('[class*="hidden"]')).toBeNull();
      // Its words are the ⓘ's bubble alone: no pill under the tile.
      expect(screen.getAllByText('Melakukan presentasi penjualan untuk calon atau existing nasabah')
        .every((el) => el.closest('[role="tooltip"]') !== null || el.classList.contains('sr-only'))).toBe(true);
      // *Set Appointment* and *Submission polis* are their tiles' own names, so nothing repeats them.
      expect(within(tile(card, 'Set appointment')).queryByRole('button')).toBeNull();
      expect(within(tile(card, 'Submission polis')).queryByRole('button')).toBeNull();
      expect(screen.queryByText(/LEADS_CONTACTED|SELL_PRESENTATION|SELL_SUBMISSION|^Activity #/)).not.toBeInTheDocument();
    });

    it('UI-021 an office that renamed its activities is named in its own words, on every tile', async () => {
      const renamed = [
        category('LEADS_GENERATION', 'Leads Generation', 1, [type('LEADS_CONTACTED', 'LEADS_GENERATION', 'Menghubungi prospek', 3)]),
        category('SELLING', 'Selling', 2, [
          type('SELL_PRESENTATION', 'SELLING', 'Presentasi penjualan', 4),
          type('SELL_SUBMISSION', 'SELLING', 'Closing polis', 6),
        ]),
      ];
      render({ '/goals': { body: goal() }, ...config(renamed) });
      const card = await resultCard();

      await waitFor(() => expect(within(tile(card, 'Set appointment')).getByRole('button', { name: 'Menghubungi prospek' })).toBeInTheDocument());
      expect(within(tile(card, 'Sales meeting')).getByRole('button', { name: 'Presentasi penjualan' })).toBeInTheDocument();
      expect(within(tile(card, 'Submission polis')).getByRole('button', { name: 'Closing polis' })).toBeInTheDocument();
    });

    it('UI-021 P18.6-T2 a stage bound to a replaced activity and its replacement names both, from the API’s binding', async () => {
      const replaced = [
        category('LEADS_GENERATION', 'Leads Generation', 1, [type('LEADS_CONTACTED', 'LEADS_GENERATION', 'Set Appointment', 3)]),
        category('SELLING', 'Selling', 2, [
          type('SELL_PRESENTATION', 'SELLING', 'Presentasi', 4),
          type('SELL_SUBMISSION', 'SELLING', 'Submission polis', 6),
          type('SALES_MEETING', 'SELLING', 'Sales meeting baru', 13),
        ]),
      ];
      const rebound = goal({
        cascadeBinding: { leads: ['LEADS_CONTACTED'], appointments: ['SELL_PRESENTATION', 'SALES_MEETING'], closings: ['SELL_SUBMISSION'] },
      });
      render({ '/goals': { body: rebound }, ...config(replaced) });

      expect(await screen.findByRole('button', { name: 'Presentasi + Sales meeting baru' })).toBeInTheDocument();
      expect(screen.getByText('Maps to activities #3, #4, #13, #6 in Activity Management.')).toBeInTheDocument();
    });

    it('UI-021 AC-11 a type with no live row, or an archived section, names nothing and numbers nothing — never a code', async () => {
      const archived = [
        category('LEADS_GENERATION', 'Leads Generation', 1, [type('LEADS_CONTACTED', 'LEADS_GENERATION', 'Set Appointment', 3)]),
        category('SELLING', 'Selling', 2, [
          type('SELL_PRESENTATION', 'SELLING', 'Melakukan presentasi penjualan', 4, { status: 'archived' }),
          type('SELL_SUBMISSION', 'SELLING', 'Submission polis', 6),
        ]),
      ];
      render({ '/goals': { body: goal() }, ...config(archived) });
      const card = await resultCard();

      expect(within(tile(card, 'Sales meeting')).queryByRole('button')).toBeNull();
      expect(screen.queryByText(/Maps to activities/)).not.toBeInTheDocument();
      expect(screen.queryByText('SELL_PRESENTATION')).not.toBeInTheDocument();
    });

    it('AC-11 the 🔗 line follows the office’s order: a type dragged elsewhere renumbers it, and the plan still binds by code', async () => {
      const reordered = [
        category('SELLING', 'Selling', 1, [
          type('SELL_SUBMISSION', 'SELLING', 'Submission polis', 1),
          type('SELL_PRESENTATION', 'SELLING', 'Melakukan presentasi penjualan untuk calon atau existing nasabah', 2),
        ]),
        category('LEADS_GENERATION', 'Leads Generation', 2, [type('LEADS_CONTACTED', 'LEADS_GENERATION', 'Set Appointment', 7)]),
      ];
      render({ '/goals': { body: goal() }, ...config(reordered) });

      expect(await screen.findByText('Maps to activities #7, #2, #1 in Activity Management.')).toBeInTheDocument();
      expect(document.querySelector('[data-hero="true"]')).toHaveTextContent('Submission polis');
    });
  });

  describe('UI-004 and the report’s Appendix A — the title row', () => {
    // *Changed 2026-11-04 (P19.1-T1 AC-1; UI-112, Conflicts row 150 names Goals):* the line is drawn at no size.
    // *Changed 2026-11-12 (P19.13-T4 AC-1; UI-197):* the title is the menu's *Goal Setting*, where it was *Goal Settings*.
    it('Appendix A, P19.1-T1 AC-1, P19.13-T4 AC-1 is titled Goal Setting, its menu label; its line is drawn at no size', async () => {
      render({ '/goals': { body: goal() } });

      expect(screen.getByRole('heading', { level: 1, name: 'Goal Setting' })).toBeInTheDocument();
      const line = screen.getByText('Turn your annual target into this month\'s activity numbers.');
      for (const px of [375, 768, 1024, 1280]) expect(wears(line, px)).toContain('hidden');
      await resultCard();
    });
  });
});

describe('Goal Settings — what a requirement keeps', () => {
  it('ADR-0047 replaces the three counts with a sentence when the target is met, and says no pledge', async () => {
    render({
      '/goals': {
        body: goal({
          projected: projection({
            targetMet: true, remainingApeMinor: 0, monthlyApeTargetMinor: 0, policiesPerMonth: 0, appointmentsPerMonth: 0, leadsPerMonth: 0,
          }),
        }),
      },
    });
    const card = await resultCard();

    expect(within(card).getByText('You have passed your annual target.')).toBeInTheDocument();
    expect(card.querySelectorAll('[data-result-tile]')).toHaveLength(0);
    expect(screen.queryByText(/^This month, APE/)).not.toBeInTheDocument();
  });

  it('says which numbers it cannot work from, rather than showing nothing', async () => {
    render({ '/goals': { body: goal({ projected: null }) } });
    const card = await resultCard();

    expect(within(card).getByText(/cannot be worked out/)).toHaveTextContent(/case size and the two/);
  });

  it('shows a skeleton while it loads, and an error instead of an empty form', async () => {
    render({ '/goals': { status: 500, body: { error: { code: 'INTERNAL_ERROR', message: 'Nope.', requestId: 'r' } } } });

    expect(await screen.findByText('Nope.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save goal' })).not.toBeInTheDocument();
  });

  it('refuses the screen to somebody without goal:read', async () => {
    render({ '/goals': { body: goal() } }, makeMe({ permissions: [] }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Not available to you');
    expect(screen.getByRole('alert')).toHaveAttribute('data-permission', 'goal:read');
  });

  it('ADR-0046 names the leader who set it, on the day, on the agent’s own screen; nothing when they set it themselves', async () => {
    render({ '/goals': { body: goal({ savedByMembershipId: 'mem-leader' }) } });

    expect((await screen.findByText('Set by your leader')).parentElement)
      .toHaveTextContent(/^Set by your leader on .+2026\. You can change it\.$/);
    document.body.innerHTML = '';
    render({ '/goals': { body: goal({ savedByMembershipId: 'mem-1' }) } });
    await resultCard();
    expect(screen.queryByText('Set by your leader')).not.toBeInTheDocument();
  });

  it('P11-T7 AC-6 offers no Whose plan picker, reads no team, and sends no for=', async () => {
    const leader = makeMe({
      permissions: ['goal:read', 'goal:update'],
      membership: {
        membershipId: 'mem-1', kpmId: 'kpm-1', orgLevelCode: 'AB', hierarchyRole: 'ab', status: 'active',
        isKpmOwner: false, isKpmAdmin: false, directCount: 3,
      },
    });
    const { calls } = render({ '/goals': [{ body: goal() }, { body: goal() }] }, leader);
    await resultCard();

    expect(screen.queryByLabelText('Whose plan')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Increase Closing rate' }));
    await waitFor(() => expect(calls.some((c) => c.init.method === 'POST')).toBe(true));
    await save();
    await waitFor(() => expect(calls.some((c) => c.init.method === 'PUT')).toBe(true));
    expect(calls.some((c) => c.url.includes('/members/my-team'))).toBe(false);
    expect(calls.filter((c) => c.url.includes('/goals/')).every((c) => !c.url.includes('for='))).toBe(true);
  });

  it('P10.1-T6 no measured rates, no 💡 tip, no helper line under a rate, no history — the case size’s tip behind an ⓘ', async () => {
    const { calls } = render({ '/goals': [{ body: goal() }, { body: goal() }] });
    await resultCard();

    expect(screen.queryByText(/logged rate/)).not.toBeInTheDocument();
    expect(screen.queryByText('% of contacted leads that become an appointment')).not.toBeInTheDocument();
    expect(screen.queryByText('💡')).not.toBeInTheDocument();
    // Both mockups draw the case size's ⓘ at every size (UI V1).
    const tip = screen.getByRole('button', { name: 'APE per closing. Increase if one appointment often yields multiple policies.' });
    expect(tip.closest('.md\\:hidden')).toBeNull();
    await save();
    await waitFor(() => expect(calls.some((c) => c.init.method === 'PUT')).toBe(true));
    expect(calls.filter((c) => c.url.includes('/history'))).toHaveLength(0);
  });

  it('P18.7-T5 AC-7 the two ways to set it share the track on a phone, their words wrapping', async () => {
    render({ '/goals': { body: goal() } });
    const list = await screen.findByRole('tablist', { name: 'How you want to set it' });
    for (const tab of within(list).getAllByRole('tab')) {
      for (const cls of SEGMENT_WRAP_PHONE.split(' ')) expect(tab).toHaveClass(cls);
    }
  });
});

describe('Goal Settings — the APE already produced, once the office holds production (P9-T6)', () => {
  const imported = (over: Record<string, unknown> = {}) => goal({
    apeAchievedMinor: 50_000_000_00,
    achieved: { minor: 120_000_000_00, provenance: 'imported', month: '2026-08' },
    projected: projection({ apeAchievedMinor: 120_000_000_00, remainingApeMinor: 380_000_000_00 }),
    ...over,
  });

  /*
   * The staging review of 2026-10-31 drew the office's figure as plain figures; **since ADR-0230 (D-36, MOB UI-190) it is
   * the member's to type over**: the same pill as the months, prefilled with the office's figure in full, *⚡ Automatic ·
   * as of Aug 2026* under its name. Only a coach still reads it plain (ADR-0183; the coachee's tab).
   */
  it('P19.8-T5 AC-1, P19.11-T4 AC-1 the office’s figure is the pill, prefilled compact, ⚡ Automatic · as of its month — no ✎', async () => {
    render({ '/goals': { body: imported() } });
    await resultCard();

    const produced = screen.getByRole('textbox', { name: 'APE already produced this year' });
    expect(produced).toHaveValue('IDR 120M');
    expect(produced).toHaveAttribute('inputmode', 'numeric');
    expect(produced.closest('label')).toHaveClass('h-12', 'rounded-pill', 'border-[1.5px]', 'bg-card');
    expect(produced.closest('label')!.querySelector('svg')).toBeNull();
    expect(produced).toHaveAccessibleDescription('Uploaded by admin · as of Aug 2026');
    expect(document.querySelector('[data-read-only]')).toBeNull();
    // Nothing typed over it: nothing to go back to.
    expect(screen.queryByRole('button', { name: /^Use admin figure/ })).not.toBeInTheDocument();
  });

  it('typing the admin’s own figure back is no typing: Uploaded by admin again, nothing to put back (2026-12-17)', async () => {
    render({ '/goals': { body: imported() } });
    await resultCard();
    const produced = screen.getByRole('textbox', { name: 'APE already produced this year' });

    await userEvent.clear(produced);
    await userEvent.type(produced, '130000000');
    await userEvent.tab();
    expect(produced).toHaveAccessibleDescription('Edited by you');
    expect(screen.getByRole('button', { name: 'Use admin figure (IDR 120M)' })).toHaveClass('min-h-11');
    await userEvent.clear(produced);
    await userEvent.type(produced, '120000000');
    await userEvent.tab();
    expect(produced).toHaveAccessibleDescription('Uploaded by admin · as of Aug 2026');
    expect(screen.queryByRole('button', { name: /^Use admin figure/ })).not.toBeInTheDocument();
  });

  it('says so when the office corrected it by hand', async () => {
    render({ '/goals': { body: imported({ achieved: { minor: 120_000_000_00, provenance: 'corrected', month: '2026-08' } }) } });
    await resultCard();

    await userEvent.click(screen.getByRole('button', { name: 'Who corrected this figure' }));
    expect(await screen.findByText('Corrected by hand, year to date as of Aug 2026')).toBeInTheDocument();
  });

  it('keeps the typed figure on save, untouched — left out of the body, so the server keeps the figure it stores (S1)', async () => {
    const { calls } = render({ '/goals': [{ body: imported() }, { body: imported() }] });
    await resultCard();
    await save();

    await waitFor(() => expect(sent(calls, 'PUT')).toHaveLength(1));
    // Not sent back: a figure typed since this screen read the plan — by a coach, say — stands (S1).
    expect(sent(calls, 'PUT')[0]).not.toHaveProperty('apeAchievedMinor');
    expect(sent(calls, 'PUT')[0]).toMatchObject({ annualApeTargetMinor: expect.any(Number) });
  });
});

/**
 * **P18.10-T3: the screen's figures follow the reader's language** (AC-1, AC-3). Every spec above reads English, the
 * harness's default (ADR-0179 §9); an Indonesian reader sees the same figures in Indonesian, the field's prefix *Rp*.
 */
describe('P18.10-T3 Goal Settings in each language', () => {
  it('P18.10-T3 AC-3 in Indonesian: the sums in juta, a typed figure’s prefix Rp and its digits 120.000.000', async () => {
    stubFetch({ ...base, '/goals': { body: goal() } } as Parameters<typeof stubFetch>[0]);
    renderWithSession(<InLanguage language="id"><AgentLayout><GoalSettingsPage /></AgentLayout></InLanguage>, { me: AGENT });

    const produced = await screen.findByRole('textbox', { name: 'APE yang sudah dicapai tahun ini' });
    expect(screen.getByRole('slider', { name: 'Target APE tahunan' })).toHaveAttribute('aria-valuetext', 'Rp 500 Jt');
    await userEvent.clear(produced);
    await userEvent.type(produced, '120000000');
    expect(produced).toHaveValue('120.000.000');
    expect(produced.previousElementSibling).toHaveTextContent('Rp');
    expect((await screen.findByText('Polis per minggu')).closest('[data-variant]')).toHaveTextContent('≈ 1,4');
  });

  it('P18.10-T3 AC-3 in English: the sums in millions, a typed figure’s prefix IDR and its digits 120,000,000', async () => {
    stubFetch({ ...base, '/goals': { body: goal() } } as Parameters<typeof stubFetch>[0]);
    renderWithSession(<InLanguage language="en"><AgentLayout><GoalSettingsPage /></AgentLayout></InLanguage>, { me: AGENT });

    const produced = await screen.findByRole('textbox', { name: 'APE already produced this year' });
    await userEvent.clear(produced);
    await userEvent.type(produced, '120000000');
    expect(produced).toHaveValue('120,000,000');
    expect(produced.previousElementSibling).toHaveTextContent('IDR');
  });
});

/**
 * **P19.8-T5 — Goal Setting's step ②, as the draft mockup draws it** (MOB UI-190, MOB UI-191; D-36, D-21; ADR-0230;
 * the mockup of 7 November). The mockup's own plan: Rp 500 Jt for
 * the year, 1,8 months left, the office's Rp 67 Jt *per Okt 2026*; the member types Rp 120 Jt.
 */
describe('P19.8-T5 MOB UI-190 the member types over the automatic APE (ADR-0230)', () => {
  const OFFICE = { minor: 67_000_000_00, provenance: 'imported', month: '2026-10' };
  const automatic = (over: Record<string, unknown> = {}) => goal({
    monthsLeft: 1.8, apeAchievedMinor: 0, achieved: { ...OFFICE }, official: OFFICE,
    projected: projection({
      apeAchievedMinor: 67_000_000_00, remainingApeMinor: 433_000_000_00, monthlyApeTargetMinor: 240_555_555_56,
      policiesPerMonth: 14, appointmentsPerMonth: 47, leadsPerMonth: 94,
    }),
    ...over,
  });
  /** The mockup's Rp 120 Jt, worked out by the server: Sisa Rp 380 Jt, Rp 211,1 Jt a month, 12 · 40 · 80. */
  const TYPED = previewOf({
    monthsLeft: 1.8,
    achieved: { minor: 120_000_000_00, provenance: 'self_reported', month: null },
    projected: projection({
      apeAchievedMinor: 120_000_000_00, remainingApeMinor: 380_000_000_00, monthlyApeTargetMinor: 211_111_111_11,
      policiesPerMonth: 12, appointmentsPerMonth: 40, leadsPerMonth: 80,
    }),
  });
  const field = () => screen.getByRole('textbox', { name: 'APE already produced this year' }) as HTMLInputElement;
  const tileValue = (label: string) => screen.getByText(label).closest('[data-variant]')!.textContent;

  for (const px of [375, 360]) {
    it(`P19.8-T5 AC-1, P19.11-T4 AC-1 at ${px}: the pill is the field, prefilled with the office’s figure compact, ⚡ Automatic · as of Oct 2026, no ✎`, async () => {
      atWidth(px);
      render({ '/goals': { body: automatic() } });
      await resultCard();
      const produced = field();
      const pill = produced.closest('label')!;
      expect(pill).toHaveAttribute('for', produced.id);
      expect(pill).toHaveClass('h-12', 'rounded-pill', 'border-[1.5px]', 'bg-card', 'cursor-text');
      expect(pill.querySelector('svg')).toBeNull();
      expect(produced).toHaveAttribute('inputmode', 'numeric');
      // 16px, so a phone does not zoom when it is tapped (AC-5 of T6 walks it on an iPhone).
      expect(produced).toHaveClass('[font-size:16px]');
      expect(produced).toHaveValue('IDR 67M');
      expect(produced).toHaveAccessibleDescription('Uploaded by admin · as of Oct 2026');
      // The ⚡ is drawn beside the words, in the accent's ink (D-25).
      const line = produced.closest('[data-pill-line]')!.querySelector('[data-figure-line="auto"]')!;
      expect(line.querySelector('svg')).not.toBeNull();
      expect(line).toHaveClass('text-primary-ink', 'text-xs', 'font-semibold');
      await userEvent.click(pill);
      expect(produced).toHaveFocus();
    });

    it(`P19.8-T5 AC-6 MOB UI-191 at ${px}: the label takes the free width at 15px, the pill 150px on the right, the line under the label`, async () => {
      atWidth(px);
      render({ '/goals': { body: automatic() } });
      await resultCard();
      const row = field().closest('[data-pill-line]')!;
      const labelColumn = row.querySelector('span')!;
      const name = labelColumn.firstElementChild!;
      expect(wears(labelColumn, px)).toContain('flex-1');
      expect(wears(name, px).split(' ')).toEqual(expect.arrayContaining(['text-[0.9375rem]', 'font-normal']));
      expect(wears(field().closest('label')!, px).split(' ')).toContain('w-[9.375rem]');
      // The ⚡ line is under the name, inside the label's column; the pill follows it, on the right.
      expect(labelColumn.querySelector('[data-figure-line="auto"]')).not.toBeNull();
      expect(labelColumn.compareDocumentPosition(field().closest('label')!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      // The months' row is the same: its label the free width, its pill as wide.
      const months = screen.getByRole('textbox', { name: 'Months left this year' }).closest('label')!;
      expect(wears(months, px).split(' ')).toContain('w-[9.375rem]');
    });
  }

  it('P19.8-T5 AC-6 a tablet keeps its row: 160px pills, the 14px label (ADR-0226 §4)', async () => {
    atWidth(768);
    render({ '/goals': { body: automatic() } });
    await resultCard();
    const row = field().closest('[data-pill-line]')!;
    const labelColumn = row.querySelector('span')!;
    expect(wears(labelColumn, 768)).not.toContain('flex-1');
    expect(wears(labelColumn.firstElementChild!, 768).split(' ')).toEqual(expect.arrayContaining(['text-md', 'font-medium']));
    expect(wears(field().closest('label')!, 768).split(' ')).toContain('w-40');
    expect(wears(field().closest('label')!, 768)).not.toContain('w-[9.375rem]');
  });

  it('P19.8-T5 AC-2, P19.11-T4 AC-1 typed as the full rupiah figure, the dots added while typing — compact once left', async () => {
    atWidth(375);
    render({ '/goals': { body: automatic() }, [PREVIEW]: { body: TYPED } });
    await resultCard();
    await userEvent.click(field().closest('label')!);
    await waitFor(() => expect([field().selectionStart, field().selectionEnd]).toEqual([0, field().value.length]));
    await userEvent.keyboard('1200');
    expect(field()).toHaveValue('1,200');
    await userEvent.keyboard('00');
    expect(field()).toHaveValue('120,000');
    await userEvent.keyboard('000');
    expect(field()).toHaveValue('120,000,000');
    await userEvent.tab();
    // UX-7 (UXQ7's default): compact on blur, the sum typed kept exact.
    expect(field()).toHaveValue('IDR 120M');
  });

  it('P19.8-T5 AC-2 a digit typed in the middle keeps the caret beside it as the dots move', async () => {
    atWidth(375);
    render({ '/goals': { body: automatic() }, [PREVIEW]: { body: TYPED } });
    await resultCard();
    const produced = field();
    produced.focus();
    // The browser's own edit: a 5 typed after *67,0*, the caret after it.
    fireEvent.change(produced, { target: { value: '67,0500,000', selectionStart: 5, selectionEnd: 5 } });
    expect(produced).toHaveValue('670,500,000');
    // Four digits before the caret: after *670,5*.
    await waitFor(() => expect([produced.selectionStart, produced.selectionEnd]).toEqual([5, 5]));
    // A digit deleted: *670,500,000* less the 5 is *67,000,000*, the caret after *67,0*.
    fireEvent.change(produced, { target: { value: '670,00,000', selectionStart: 4, selectionEnd: 4 } });
    expect(produced).toHaveValue('67,000,000');
    await waitFor(() => expect(produced.selectionStart).toBe(4));
  });

  it('P19.8-T5 AC-3 D-21 typing recalculates Remaining, This month’s target, the policies, meetings and appointments; Not saved yet until Save goal', async () => {
    atWidth(375);
    const { calls } = render({ '/goals': [{ body: automatic() }, { body: automatic() }], [PREVIEW]: { body: TYPED } });
    const card = await resultCard();
    expect(tileValue('Remaining needed')).toContain('IDR 433M');
    expect(status()).toHaveTextContent('Saved');

    await userEvent.click(field().closest('label')!);
    await userEvent.keyboard('120000000');
    // The server's preview, asked of the figure as it is typed, in sen.
    await waitFor(() => expect(sent(calls, 'POST').at(-1)).toMatchObject({ apeAchievedMinor: 120_000_000_00 }));
    await waitFor(() => expect(tileValue('Remaining needed')).toContain('IDR 380M'));
    expect(tileValue('APE target per month')).toContain('IDR 211.1M');
    expect(tile(card, 'Set appointment')).toHaveTextContent('80');
    expect(tile(card, 'Sales meeting')).toHaveTextContent('40');
    expect(tile(card, 'Submission polis')).toHaveTextContent('12');
    expect(status()).toHaveTextContent('Not saved yet');

    await save();
    await waitFor(() => expect(sent(calls, 'PUT')).toHaveLength(1));
    expect(sent(calls, 'PUT')[0].apeAchievedMinor).toBe(120_000_000_00);
  });

  it('P19.8-T5 AC-4 typed over it: Edited by you with a person, the pill’s edge in the second colour, ↶ Use automatic (IDR 67M) puts it back', async () => {
    atWidth(375);
    render({ '/goals': { body: automatic() }, [PREVIEW]: { body: TYPED } });
    await resultCard();
    await userEvent.click(field().closest('label')!);
    await userEvent.keyboard('120000000');
    await userEvent.tab();

    const line = document.querySelector('[data-figure-line="edited"]')!;
    expect(line).toHaveTextContent('Edited by you');
    expect(line.querySelector('svg')).not.toBeNull();
    expect(field()).toHaveAccessibleDescription('Edited by you');
    expect(field().closest('label')).toHaveClass('border-secondary');
    expect(status()).toHaveTextContent('Not saved yet');

    const back = screen.getByRole('button', { name: 'Use admin figure (IDR 67M)' });
    await userEvent.click(back);
    expect(field()).toHaveValue('IDR 67M');
    expect(field()).toHaveAccessibleDescription('Uploaded by admin · as of Oct 2026');
    expect(screen.queryByRole('button', { name: /^Use admin figure/ })).not.toBeInTheDocument();
    // Back at the plan as saved: nothing to save.
    await waitFor(() => expect(status()).toHaveTextContent('Saved'));
  });

  it('P19.8-T5 AC-4 a saved figure typed over the office’s: Use automatic, saved, clears it — null in the body', async () => {
    atWidth(375);
    const typedOver = automatic({
      apeAchievedMinor: 120_000_000_00, achieved: { minor: 120_000_000_00, provenance: 'self_reported', month: null },
    });
    const { calls } = render({ '/goals': [{ body: typedOver }, { body: automatic() }], [PREVIEW]: { body: previewOf({ achieved: { ...OFFICE } }) } });
    await resultCard();
    expect(field()).toHaveValue('IDR 120M');
    expect(field()).toHaveAccessibleDescription('Edited by you');

    await userEvent.click(screen.getByRole('button', { name: 'Use admin figure (IDR 67M)' }));
    expect(status()).toHaveTextContent('Not saved yet');
    await save();
    await waitFor(() => expect(sent(calls, 'PUT')).toHaveLength(1));
    expect(sent(calls, 'PUT')[0]).toHaveProperty('apeAchievedMinor', null);
    // The server's answer: the office's figure again.
    await waitFor(() => expect(field()).toHaveAccessibleDescription('Uploaded by admin · as of Oct 2026'));
  });

  it('P19.8-T5 AC-4 emptied, the field is the automatic figure again once left', async () => {
    atWidth(375);
    render({ '/goals': { body: automatic() }, [PREVIEW]: { body: TYPED } });
    await resultCard();
    await userEvent.click(field().closest('label')!);
    await userEvent.keyboard('5');
    expect(field()).toHaveValue('5');
    await userEvent.clear(field());
    expect(field()).toHaveValue('');
    await userEvent.tab();
    expect(field()).toHaveValue('IDR 67M');
    expect(field()).toHaveAccessibleDescription('Uploaded by admin · as of Oct 2026');
  });

  /*
   * **AC-9: the draft mockup's frames, in its own words** (Indonesian, as the mockup is drawn): *Fixed* (the pill
   * prefilled, *⚡ Otomatis · per Okt 2026*), the tap and the typing (*Rp 120.000.000*), the recalculation and *Belum
   * disimpan*, *Diubah oleh Anda*, and *↶ Pakai otomatis* putting *Rp 67.000.000* back — at 375 and at 360.
   */
  for (const px of [375, 360]) {
    it(`P19.8-T5 AC-9 at ${px}: the draft mockup’s frames, verbatim`, async () => {
      atWidth(px);
      stubFetch({ ...base, '/goals': { body: automatic() }, [PREVIEW]: { body: TYPED } } as Parameters<typeof stubFetch>[0]);
      renderWithSession(<InLanguage language="id"><AgentLayout><GoalSettingsPage /></AgentLayout></InLanguage>, { me: AGENT });
      const produced = await screen.findByRole('textbox', { name: 'APE yang sudah dicapai tahun ini' }) as HTMLInputElement;
      // *Fixed*.
      expect(screen.getByRole('heading', { name: 'Progres Anda saat ini' })).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Sisa bulan tahun ini' })).toHaveValue('1,8');
      expect(screen.getByRole('textbox', { name: 'Sisa bulan tahun ini' })).toHaveAccessibleDescription('Sesuai kalender');
      // Compact at rest since UX-7 (P19.11-T4): the figure the mockup drew in full read clipped on a phone.
      expect(produced).toHaveValue('Rp 67 Jt');
      expect(produced).toHaveAccessibleDescription('Diunggah admin · per Okt 2026');
      // The tap, the keypad, the figure typed with its dots — in full while it is focused, beside its *Rp*.
      await userEvent.click(produced.closest('label')!);
      expect(produced).toHaveValue('67.000.000');
      expect(produced.previousElementSibling).toHaveTextContent('Rp');
      await userEvent.keyboard('1200');
      expect(produced).toHaveValue('1.200');
      await userEvent.keyboard('00000');
      expect(produced).toHaveValue('120.000.000');
      // Everything recalculated, and not saved yet.
      await waitFor(() => expect(screen.getByText('Sisa yang dibutuhkan').closest('[data-variant]')).toHaveTextContent('Rp 380 Jt'));
      expect(screen.getByText('Target APE per bulan').closest('[data-variant]')).toHaveTextContent('Rp 211,1 Jt');
      expect(within(document.querySelector('[data-floating-save]') as HTMLElement).getByRole('status')).toHaveTextContent('Belum disimpan');
      expect(screen.getByRole('button', { name: 'Simpan goal' })).toBeInTheDocument();
      await userEvent.tab();
      expect(produced).toHaveAccessibleDescription('Diubah oleh Anda');
      // *Pakai otomatis* — the findings' words, the short figure (ADR-0226 §2).
      await userEvent.click(screen.getByRole('button', { name: 'Pakai angka admin (Rp 67 Jt)' }));
      expect(produced).toHaveValue('Rp 67 Jt');
      expect(produced).toHaveAccessibleDescription('Diunggah admin · per Okt 2026');
    });
  }
});

/*
 * **P19.11-T4 AC-1 — the amount is never cut off** (UX-7; UXQ7's default: compact only on blur, the full figure while
 * focused, *M* above the *Jt* range). The screenshot's *Rp 400.000.00…* clipped at the pill's right edge on a phone.
 */
describe('P19.11-T4 UX-7 Goal Setting’s pill: compact at rest, the full amount while typed, never clipped', () => {
  const inIndonesian = (body: unknown, extra: Record<string, unknown> = {}) => {
    const stub = stubFetch({ ...base, '/goals': [{ body }, { body }], [PREVIEW]: { body: previewOf({}) }, ...extra } as Parameters<typeof stubFetch>[0]);
    renderWithSession(<InLanguage language="id"><AgentLayout><GoalSettingsPage /></AgentLayout></InLanguage>, { me: AGENT });
    return stub;
  };
  const pill = () => screen.findByRole('textbox', { name: 'APE yang sudah dicapai tahun ini' }) as Promise<HTMLInputElement>;

  it('P19.11-T4 AC-1 400.000.000 reads Rp 400 Jt at rest, 400.000.000 grouped while focused, and is stored exactly', async () => {
    atWidth(375);
    const { calls } = inIndonesian(goal({ apeAchievedMinor: 400_000_000_00 }));
    const produced = await pill();
    expect(produced).toHaveValue('Rp 400 Jt');
    await userEvent.click(produced.closest('label')!);
    expect(produced).toHaveValue('400.000.000');
    // An amount the compact form rounds is typed and kept whole: Rp 123.456.789, shown Rp 123,5 Jt once left.
    await userEvent.keyboard('123456789');
    expect(produced).toHaveValue('123.456.789');
    await userEvent.tab();
    expect(produced).toHaveValue('Rp 123,5 Jt');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan goal' }));
    await waitFor(() => expect(sent(calls, 'PUT')).toHaveLength(1));
    expect(sent(calls, 'PUT')[0].apeAchievedMinor).toBe(123_456_789_00);
  });

  it('P19.11-T4 AC-1 above the Jt range it is M: 1.200.000.000 reads Rp 1,2 M', async () => {
    atWidth(375);
    inIndonesian(goal({ apeAchievedMinor: 1_200_000_000_00 }));
    expect(await pill()).toHaveValue('Rp 1,2 M');
  });

  for (const px of [375, 768]) {
    it(`P19.11-T4 AC-1 at ${px}: the row’s pill fits the compact figure at rest, and grows to the whole figure while it is typed`, async () => {
      atWidth(px);
      inIndonesian(goal({ apeAchievedMinor: 1_200_000_000_00 }));
      const produced = await pill();
      const fixed = px < 768 ? 'w-[9.375rem]' : 'w-40';
      expect(wears(produced.closest('label')!, px).split(' ')).toContain(fixed);
      expect(produced).toHaveClass('w-full');
      await userEvent.click(produced.closest('label')!);
      expect(produced).toHaveValue('1.200.000.000');
      // At least the row's width, as wide as the figure past it: the field is the figure's own width, plus its caret.
      const grown = wears(produced.closest('label')!, px).split(' ');
      expect(grown).not.toContain(fixed);
      expect(grown).toContain(px < 768 ? 'min-w-[9.375rem]' : 'min-w-40');
      expect(produced).toHaveClass('flex-none');
      expect(produced.style.width).toBe(`${'1.200.000.000'.length + 1}ch`);
      await userEvent.tab();
      expect(wears(produced.closest('label')!, px).split(' ')).toContain(fixed);
      expect(produced.style.width).toBe('');
    });
  }

  it('P19.11-T4 AC-1 at 1280 the pill is its column’s whole width, the figure in it whole, focused or not', async () => {
    atWidth(1280);
    inIndonesian(goal({ apeAchievedMinor: 1_200_000_000_00 }));
    const produced = await pill();
    expect(produced.closest('label')).toHaveClass('w-full');
    await userEvent.click(produced.closest('label')!);
    expect(produced).toHaveValue('1.200.000.000');
    expect(produced.closest('label')).toHaveClass('w-full');
    expect(produced).toHaveClass('w-full');
  });
});
