import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { atWidth, makeMe, renderWithSession, stubFetch } from '@test/harness';
import { smallTargets } from '@test/touch-audit';
import { TenantConfigProvider } from '@/lib/tenant-config-cache';
import CampaignsSettingsPage from './page';

/** P19.33-T4 (UI-227): *Bulan mulai / Bulan selesai* are month fields — `YYYY-MM`. */
const month = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/kpm/settings/campaigns',
}));

const member = {
  membershipId: 'mem-1', kpmId: 'kpm-1', orgLevelCode: 'AB', hierarchyRole: 'ab' as const,
  status: 'active' as const, isKpmOwner: true, isKpmAdmin: false, directCount: 0,
};
const OWNER = makeMe({ membership: member, permissions: ['tenant_config:read', 'tenant_config:write', 'campaign_settings:read'] });
const READER = makeMe({ membership: member, permissions: ['tenant_config:read', 'campaign_settings:read'] });

const campaign = (over: Record<string, unknown> = {}) => ({
  id: 'c1', code: 'YEAR_END_DRIVE', title: 'Year-End Star Club Drive',
  description: 'Push to Star Club before the year closes.',
  startsAt: '2026-10-01T00:00:00.000Z', endsAt: '2026-12-31T16:59:59.000Z',
  phase: 'running',
  requirements: [{
    metricKey: 'APE_ACHIEVED', metricName: 'APE achieved', comparator: 'gte',
    value: 50_000_000_000, unit: 'idr_minor', measured: true,
  }],
  reward: 'Extra unit budget', status: 'active', version: 1,
  // D-fields (P18.2-T7 AC-9).
  kind: 'seasonal', subtype: null, window: 'campaign_dates', appliesToOrgLevelCodes: [],
  poster: { emoji: '⭐', color: 'amber' }, blurb: 'The last push of the year.',
  ...over,
});

function render(campaigns: unknown[] = [campaign()], me = OWNER) {
  const stub = stubFetch({
    '/kpm/settings/campaigns': { body: campaigns },
    // The metric vocabulary is served, not listed in the screen (P5-T9, invariant 7).
    '/metrics': {
      body: [
        { key: 'APE_ACHIEVED', name: 'APE achieved', unit: 'idr_minor', phase: '9', computed: true, campaign: true },
        {
          key: 'SELLING_SUCCESS_RATE', name: 'Selling success rate', unit: 'percentage',
          phase: '9', computed: true, campaign: true,
        },
        { key: 'NEW_HIRES', name: 'New Hire', unit: 'count', phase: '18.2', computed: true, campaign: true },
        // Measured, but nothing a member achieves over a window (D-evaluable): not offered.
        { key: 'TRAINING_COMPLETION_PCT', name: 'Training completion', unit: 'percentage', phase: '18.2', computed: true, campaign: false },
        { key: 'GOAL_PACE_STATUS', name: 'Goal pace status', unit: 'enum', phase: '11', computed: true, campaign: false },
        // Not measured by the time campaigns are evaluated: it must not be offered. A stand-in:
        // since the 2026-10-08 re-plan campaigns are evaluated after every metric registered
        // today, so the server answers `computed: false` for none. Coaching coverage stood here
        // until coaching moved ahead of campaigns, and Event NPS until that re-plan.
        { key: 'LATER_METRIC', name: 'A metric measured later', unit: 'count', phase: '20', computed: false, campaign: false },
      ],
    },
    '/kpm/settings/publish-state': {
      body: { publishedVersion: 1, workingVersion: 1, hasUnpublishedChanges: false, publishedAt: null },
    },
  });
  renderWithSession(<CampaignsSettingsPage />, { me });
  return stub;
}

/** ⋯ → *Edit* on a campaign's row (P19.25-T5 AC-1): the form opens in its sheet. */
const openEdit = async (title = 'Year-End Star Club Drive') => {
  await userEvent.click(await screen.findByRole('button', { name: `More for ${title}` }));
  await userEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
};

/**
 * Campaigns, and the carrier rules (P5-T7, ADR-0026).
 *
 * The thing this screen exists to make visible: **two rows that look alike behave differently.**
 * The office's campaign is editable; the insurer's tier is not, and the reason is on the card
 * rather than left as inert controls beside live ones.
 */
describe('the office’s Campaigns screen', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads a money requirement as rupiah, from integer sen', async () => {
    // The prototype stores "Rp 600,000,000" as a display string and one campaign's reward in pesos.
    render();

    expect(await screen.findByText(/APE achieved at least IDR 500M/)).toBeInTheDocument();
  });

  it('shows the phase worked out from the dates: a running one its dates, an ended one its dates and Ended', async () => {
    render([campaign(), campaign({ id: 'c2', code: 'OLD', title: 'Last year', phase: 'ended' })]);
    expect(await screen.findByText(/IDR 500M · 1 Oct – 31 Dec 2026$/)).toBeInTheDocument();
    expect(within(screen.getByText('Last year').closest('li')!).getByText(/· Ended$/)).toBeInTheDocument();
  });

  it('sends a money target as integer sen, never as rupiah', async () => {
    const stub = render([]);
    await userEvent.click(await screen.findByRole('button', { name: 'Add a campaign' }));

    await userEvent.type(screen.getByLabelText('Title'), 'Push to Star');
    month('Start month', '2026-10');
    month('End month', '2026-12');
    await userEvent.click(screen.getByRole('button', { name: '+ Add requirement' }));
    await userEvent.selectOptions(screen.getByLabelText('Requirement 1'), 'APE_ACHIEVED');
    await userEvent.type(screen.getByLabelText('Requirement 1 Target (IDR)'), '500000000');
    await userEvent.click(screen.getByRole('button', { name: 'Add the campaign' }));

    await waitFor(() => expect(stub.calls.some((c) => c.init.method === 'POST')).toBe(true));
    const sent = JSON.parse(String(stub.calls.find((c) => c.init.method === 'POST')!.init.body));
    expect(sent.requirements).toEqual([
      { metricKey: 'APE_ACHIEVED', comparator: 'gte', value: 50_000_000_000 },
    ]);
  });

  it('offers only metrics this product measures', async () => {
    // A target nothing computes could never be reached, and the API refuses it anyway — so the
    // screen does not offer it in the first place.
    render([]);
    await userEvent.click(await screen.findByRole('button', { name: 'Add a campaign' }));
    await userEvent.click(screen.getByRole('button', { name: '+ Add requirement' }));

    const options = Array.from(
      screen.getByLabelText('Requirement 1').querySelectorAll('option'),
    ).map((o) => (o as HTMLOptionElement).value);
    expect(options).not.toContain('NET_APE');
    expect(options).toContain('APE_ACHIEVED');
  });

  it('edits a campaign without ever sending its code', async () => {
    const stub = render();
    await openEdit();

    // P19.33-T4 (UI-227): *Kode* hidden — generated by the server.
    expect(screen.queryByLabelText('Code')).not.toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Title'));
    await userEvent.type(screen.getByLabelText('Title'), 'Renamed drive');
    await userEvent.click(screen.getByRole('button', { name: 'Save the campaign' }));

    await waitFor(() => expect(stub.calls.some((c) => c.init.method === 'PATCH')).toBe(true));
    expect(JSON.parse(String(stub.calls.find((c) => c.init.method === 'PATCH')!.init.body)))
      .not.toHaveProperty('code');
  });

  it('archives and restores a campaign, and never deletes one', async () => {
    const stub = render([campaign({ status: 'archived' })]);
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Show archived' }));

    await userEvent.click(await screen.findByRole('button', { name: 'More for Year-End Star Club Drive' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Restore' }));
    await waitFor(() => expect(stub.calls.some((c) => c.url.includes('/c1/restore'))).toBe(true));
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
  });

  it('offers only metrics the product computes, from the registry (P5-T9)', async () => {
    // Five were listed in the screen by hand — a second definition of the product's vocabulary,
    // and unable to name the other thirty. A metric no phase computes by the time campaigns are
    // evaluated is left out: a target nothing computes could never be reached.
    render();
    await userEvent.click(await screen.findByRole('button', { name: 'Add a campaign' }));
    await userEvent.click(screen.getByRole('button', { name: '+ Add requirement' }));

    const select = screen.getByLabelText('Requirement 1');
    expect(within(select).getByRole('option', { name: 'APE achieved' })).toBeInTheDocument();
    expect(within(select).queryByRole('option', { name: 'A metric measured later' })).not.toBeInTheDocument();
  });

  it('shows a reader who cannot write without a control to change anything', async () => {
    render([campaign()], READER);
    await screen.findByText('Year-End Star Club Drive');

    expect(screen.queryByRole('button', { name: 'Add a campaign' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^More for/ })).not.toBeInTheDocument();
  });

  describe('the fields the agent’s card draws (P18.2-T7 AC-9, D-fields)', () => {
    it('P18.2-T7 AC-9 a seasonal campaign: its poster, line, description and who it is for, its days as the office’s instants', async () => {
      const stub = render([]);
      await userEvent.click(await screen.findByRole('button', { name: 'Add a campaign' }));
      expect(screen.getByLabelText('Kind')).toHaveValue('seasonal');
      expect(screen.queryByLabelText('Section')).not.toBeInTheDocument();

      await userEvent.type(screen.getByLabelText('Title'), 'Q4 APE Sprint');
      month('Start month', '2026-10');
      month('End month', '2026-12');
      // P19.33-T4 (UI-227): no emoji and no colour — the picture takes their place.
      expect(screen.queryByLabelText('Poster emoji')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Poster colour')).not.toBeInTheDocument();
      await userEvent.type(screen.getByLabelText('Card line'), 'Push for APE this quarter.');
      await userEvent.type(screen.getByLabelText('Description'), 'All qualifiers get a bonus.');
      // P19.33-T4 (UI-227): *Semua* ticked by default; a rung narrows it.
      expect(screen.getByRole('checkbox', { name: 'Everybody' })).toBeChecked();
      await userEvent.click(screen.getByRole('checkbox', { name: 'Agent' }));
      expect(screen.getByRole('checkbox', { name: 'Everybody' })).not.toBeChecked();
      await userEvent.click(screen.getByRole('button', { name: 'Add the campaign' }));

      await waitFor(() => expect(stub.calls.some((c) => c.init.method === 'POST')).toBe(true));
      const sent = JSON.parse(String(stub.calls.find((c) => c.init.method === 'POST')!.init.body));
      expect(sent).not.toHaveProperty('code');
      expect(sent).not.toHaveProperty('poster');
      expect(sent).toMatchObject({
        title: 'Q4 APE Sprint', kind: 'seasonal', subtype: null, window: 'campaign_dates',
        appliesToOrgLevelCodes: ['AGENT'],
        blurb: 'Push for APE this quarter.', description: 'All qualifiers get a bonus.',
        // 00:00 on the 1st and the last moment of the 31st in Jakarta: whole office months (D-windows).
        startsAt: '2026-09-30T17:00:00.000Z', endsAt: '2026-12-31T16:59:59.999Z',
      });
    });

    it('P18.2-T7 AC-9, P19.25-T5 AC-1 a Struktural campaign: its window and no end, and no section — no subtype sent', async () => {
      const stub = render([]);
      await userEvent.click(await screen.findByRole('button', { name: 'Add a campaign' }));
      await userEvent.type(screen.getByLabelText('Title'), 'MDRT Qualification');
      await userEvent.selectOptions(screen.getByLabelText('Kind'), 'structural');
      expect(screen.queryByLabelText('End month')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Section')).not.toBeInTheDocument();
      expect(within(screen.getByLabelText('Kind')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Seasonal', 'Structural']);
      await userEvent.selectOptions(screen.getByLabelText('Read over'), 'calendar_year');
      month('Start month', '2026-01');
      await userEvent.click(screen.getByRole('button', { name: 'Add the campaign' }));

      await waitFor(() => expect(stub.calls.some((c) => c.init.method === 'POST')).toBe(true));
      const sent = JSON.parse(String(stub.calls.find((c) => c.init.method === 'POST')!.init.body));
      expect(sent).toMatchObject({
        kind: 'structural', subtype: null, window: 'calendar_year', endsAt: null,
        startsAt: '2025-12-31T17:00:00.000Z', appliesToOrgLevelCodes: [],
      });
    });

    it('P19.25-T5 AC-1 editing a stored structural campaign keeps its subtype: nothing about it is sent', async () => {
      const stub = render([campaign({
        id: 'c-mdrt', code: 'MDRT_QUALIFICATION', title: 'MDRT Qualification', kind: 'structural', subtype: 'ongoing',
        window: 'calendar_year', endsAt: null, phase: 'running',
      })]);
      await openEdit('MDRT Qualification');
      await userEvent.click(screen.getByRole('button', { name: 'Save the campaign' }));
      await waitFor(() => expect(stub.calls.some((c) => c.init.method === 'PATCH')).toBe(true));
      expect(JSON.parse(String(stub.calls.find((c) => c.init.method === 'PATCH')!.init.body))).not.toHaveProperty('subtype');
    });

    it('P18.2-T7 AC-9 the server’s refusal is named on the screen, in its words', async () => {
      const stub = stubFetch({
        'GET /kpm/settings/campaigns': { body: [] },
        'POST /kpm/settings/campaigns': {
          status: 400,
          body: {
            error: {
              code: 'VALIDATION_FAILED', requestId: 'r-1',
              message: 'A campaign runs in whole months: start it on the 1st and end it on the last day of a month.',
              details: { violations: ['A campaign runs in whole months: start it on the 1st and end it on the last day of a month.'] },
            },
          },
        },
        '/metrics': { body: [{ key: 'APE_ACHIEVED', name: 'APE achieved', unit: 'idr_minor', phase: '9', computed: true, campaign: true }] },
        '/kpm/settings/publish-state': { body: { publishedVersion: 1, workingVersion: 1, hasUnpublishedChanges: false, publishedAt: null } },
      });
      renderWithSession(<CampaignsSettingsPage />, { me: OWNER });
      await userEvent.click(await screen.findByRole('button', { name: 'Add a campaign' }));
      await userEvent.type(screen.getByLabelText('Title'), 'Mid-month');
      month('Start month', '2026-10');
      month('End month', '2026-11');
      await userEvent.click(screen.getByRole('button', { name: 'Add the campaign' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('runs in whole months: start it on the 1st');
      expect(stub.calls.filter((c) => c.init.method === 'POST')).toHaveLength(1);
    });

    it('P19.33-T4 AC-1 UI-227 a picture uploaded in place of the emoji: signed, sent to storage, its key saved', async () => {
      const stub = stubFetch({
        'GET /kpm/settings/campaigns': { body: [] },
        'POST /kpm/settings/campaigns/poster-uploads': {
          status: 201,
          body: { uploadUrl: 'https://storage.test/up', storageKey: 'k/campaign-posters/0001', signature: 's', expiresAt: '2026-11-24T03:00:00Z', fields: { key: 'k/campaign-posters/0001' } },
        },
        'https://storage.test/up': { status: 204, body: null },
        'POST /kpm/settings/campaigns': { status: 201, body: campaign() },
        '/metrics': { body: [] },
        '/kpm/settings/publish-state': { body: { publishedVersion: 1, workingVersion: 1, hasUnpublishedChanges: false, publishedAt: null } },
      });
      renderWithSession(<CampaignsSettingsPage />, { me: OWNER });
      await userEvent.click(await screen.findByRole('button', { name: 'Add a campaign' }));
      await userEvent.type(screen.getByLabelText('Title'), 'Pruprosper');
      month('Start month', '2026-12');
      month('End month', '2026-12');
      expect(screen.getByRole('button', { name: /Paste or upload a picture/ })).toBeInTheDocument();
      const file = new File(['png'], 'pruprosper.png', { type: 'image/png' });
      await userEvent.upload(document.querySelector('[data-campaign-picture] input[type=file]') as HTMLInputElement, file);
      expect(await screen.findByRole('button', { name: 'Change' })).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Add the campaign' }));
      await waitFor(() => expect(stub.calls.some((c) => c.init.method === 'POST' && c.url.endsWith('/kpm/settings/campaigns'))).toBe(true));
      const sent = JSON.parse(String(stub.calls.find((c) => c.init.method === 'POST' && c.url.endsWith('/kpm/settings/campaigns'))!.init.body));
      expect(sent).toMatchObject({ title: 'Pruprosper', poster: { image: 'k/campaign-posters/0001' }, requirements: [] });
    });

    it('P19.33-T4 AC-1 UI-227 a file that is no picture is refused by name before anything is sent', async () => {
      const stub = render([]);
      await userEvent.click(await screen.findByRole('button', { name: 'Add a campaign' }));
      await userEvent.upload(
        document.querySelector('[data-campaign-picture] input[type=file]') as HTMLInputElement,
        new File(['%PDF'], 'brosur.pdf', { type: 'application/pdf' }),
        { applyAccept: false },
      );
      expect(await screen.findByText('brosur.pdf is not a PNG, JPEG or WebP picture.')).toBeInTheDocument();
      expect(stub.calls.some((c) => c.url.includes('poster-uploads'))).toBe(false);
    });

    it('P18.2-T8 AC-1 the picker offers only what a campaign can measure', async () => {
      render([]);
      await userEvent.click(await screen.findByRole('button', { name: 'Add a campaign' }));
      await userEvent.click(screen.getByRole('button', { name: '+ Add requirement' }));
      const values = Array.from(screen.getByLabelText('Requirement 1').querySelectorAll('option'))
        .map((o) => (o as HTMLOptionElement).value);
      expect(values).toEqual(['', 'APE_ACHIEVED', 'SELLING_SUCCESS_RATE', 'NEW_HIRES']);
    });

    it('P18.2-T8 AC-1 a stored requirement a campaign cannot measure reads Not measured yet, and editing sends it back unchanged', async () => {
      const old = campaign({
        requirements: [{
          metricKey: 'TRAINING_COMPLETION_PCT', metricName: 'Training completion', comparator: 'gt', value: 80, unit: 'percentage', measured: false,
        }],
      });
      const stub = render([old]);
      // A threshold keeps the places it was set with, and no ,0 (P18.9-T3 AC-2).
      const row = (await screen.findByText(/Training completion more than 80%/)).closest('li')!;
      expect(within(row).getByText('Not measured yet')).toBeInTheDocument();
      await openEdit();
      const select = screen.getByLabelText('Requirement 1');
      expect(select).toHaveValue('TRAINING_COMPLETION_PCT');
      expect(within(select).getByRole('option', { name: 'Training completion (not measured yet)' })).toBeInTheDocument();
      await userEvent.clear(screen.getByLabelText('Title'));
      await userEvent.type(screen.getByLabelText('Title'), 'Renamed');
      await userEvent.click(screen.getByRole('button', { name: 'Save the campaign' }));
      await waitFor(() => expect(stub.calls.some((c) => c.init.method === 'PATCH')).toBe(true));
      expect(JSON.parse(String(stub.calls.find((c) => c.init.method === 'PATCH')!.init.body)).requirements)
        .toEqual([{ metricKey: 'TRAINING_COMPLETION_PCT', comparator: 'gt', value: 80 }]);
    });

    /** The seed's *APE Sprint*: two requirements, one of them not *at least*. */
    const sprint = () => campaign({
      id: 'c-sprint', code: 'APE_SPRINT', title: 'Q4 APE Sprint', blurb: 'Push for APE this quarter.',
      requirements: [
        { metricKey: 'APE_ACHIEVED', metricName: 'APE achieved', comparator: 'gte', value: 50_000_000_000, unit: 'idr_minor', measured: true },
        { metricKey: 'NEW_HIRES', metricName: 'New Hire', comparator: 'gt', value: 1, unit: 'count', measured: true },
      ],
    });

    it('P18.2-T7 AC-9 editing a two-requirement campaign’s line sends both requirements back, each with its comparator', async () => {
      const stub = render([sprint()]);
      await openEdit('Q4 APE Sprint');
      expect(screen.getByLabelText('Requirement 1')).toHaveValue('APE_ACHIEVED');
      expect(screen.getByLabelText('Requirement 1 Comparison')).toHaveValue('gte');
      expect(screen.getByLabelText('Requirement 1 Target (IDR)')).toHaveValue('500000000');
      expect(screen.getByLabelText('Requirement 2')).toHaveValue('NEW_HIRES');
      expect(screen.getByLabelText('Requirement 2 Comparison')).toHaveValue('gt');
      expect(screen.getByLabelText('Requirement 2 Target')).toHaveValue('1');
      await userEvent.clear(screen.getByLabelText('Card line'));
      await userEvent.type(screen.getByLabelText('Card line'), 'A new line.');
      await userEvent.click(screen.getByRole('button', { name: 'Save the campaign' }));

      await waitFor(() => expect(stub.calls.some((c) => c.init.method === 'PATCH')).toBe(true));
      const sent = JSON.parse(String(stub.calls.find((c) => c.init.method === 'PATCH')!.init.body));
      expect(sent.blurb).toBe('A new line.');
      expect(sent.requirements).toEqual([
        { metricKey: 'APE_ACHIEVED', comparator: 'gte', value: 50_000_000_000 },
        { metricKey: 'NEW_HIRES', comparator: 'gt', value: 1 },
      ]);
    });

    it('P18.2-T7 AC-9 a row is added and removed, the metric another row names not offered twice', async () => {
      const stub = render([sprint()]);
      await openEdit('Q4 APE Sprint');
      await userEvent.click(screen.getByRole('button', { name: '+ Add requirement' }));
      const third = screen.getByLabelText('Requirement 3');
      expect(within(third).getByRole('option', { name: 'APE achieved' })).toBeDisabled();
      expect(within(third).getByRole('option', { name: 'New Hire' })).toBeDisabled();
      // A row without a metric and a target cannot be saved.
      expect(screen.getByRole('button', { name: 'Save the campaign' })).toBeDisabled();
      await userEvent.selectOptions(third, 'SELLING_SUCCESS_RATE');
      await userEvent.selectOptions(screen.getByLabelText('Requirement 3 Comparison'), 'lte');
      await userEvent.type(screen.getByLabelText('Requirement 3 Target'), '40');
      await userEvent.click(screen.getByRole('button', { name: 'Remove requirement 1' }));
      expect(screen.getAllByRole('button', { name: /^Remove requirement/ })).toHaveLength(2);
      expect(screen.getByLabelText('Requirement 1')).toHaveValue('NEW_HIRES');
      await userEvent.click(screen.getByRole('button', { name: 'Save the campaign' }));

      await waitFor(() => expect(stub.calls.some((c) => c.init.method === 'PATCH')).toBe(true));
      expect(JSON.parse(String(stub.calls.find((c) => c.init.method === 'PATCH')!.init.body)).requirements).toEqual([
        { metricKey: 'NEW_HIRES', comparator: 'gt', value: 1 },
        { metricKey: 'SELLING_SUCCESS_RATE', comparator: 'lte', value: 40 },
      ]);
    });

    it('P18.2-T7 AC-9 removing every row saves a campaign that measures nothing', async () => {
      const stub = render([sprint()]);
      await openEdit('Q4 APE Sprint');
      await userEvent.click(screen.getByRole('button', { name: 'Remove requirement 2' }));
      await userEvent.click(screen.getByRole('button', { name: 'Remove requirement 1' }));
      await userEvent.click(screen.getByRole('button', { name: 'Save the campaign' }));
      await waitFor(() => expect(stub.calls.some((c) => c.init.method === 'PATCH')).toBe(true));
      expect(JSON.parse(String(stub.calls.find((c) => c.init.method === 'PATCH')!.init.body)).requirements).toEqual([]);
    });

    it('P18.2-T7 AC-9 editing reads back the office’s days and the fields as stored', async () => {
      render([campaign({ startsAt: '2026-09-30T17:00:00.000Z', endsAt: '2026-12-31T16:59:59.999Z', appliesToOrgLevelCodes: ['AGENT'] })]);
      await openEdit();
      // It read the UTC day of the instant: 30 Sep for a campaign that starts on 1 Okt in Jakarta.
      expect(screen.getByLabelText('Start month')).toHaveValue('2026-10');
      expect(screen.getByLabelText('End month')).toHaveValue('2026-12');
      expect(screen.getByLabelText('Card line')).toHaveValue('The last push of the year.');
      expect(screen.getByRole('checkbox', { name: 'Agent' })).toBeChecked();
    });

    it('P18.2-T7 AC-9, P19.25-T5 AC-1 the row carries its tag, never its poster or card line', async () => {
      render();
      const title = await screen.findByText('Year-End Star Club Drive');
      const row = title.closest('li')!;
      expect(row).not.toHaveTextContent('The last push of the year.');
      expect(row).not.toHaveTextContent('⭐');
      expect(within(row).getByText('Seasonal')).toBeInTheDocument();
    });
  });
});

/**
 * **The campaigns settings in order, tagged *This office*, a rate as a percentage** (P18.9-T4 AC-8, ADR-0176 §8; the
 * client's KPM Owner review of 2026-10-27, UI-030: *"UPCOMING, RUNNING, ENDED mixed; tag "YOUR OFFICE'S"; "Recruitment
 * success rate at least 0,30""*). Upcoming soonest first, running soonest first, ended latest first; a requirement on
 * one of the office's ratios in that ratio's unit — a success rate *30%*, leads per activity *1,50* (ADR-0174).
 */
describe('P18.9-T4 AC-8 the campaigns settings: order, rates', () => {
  afterEach(() => vi.unstubAllGlobals());

  const ratio = (code: string, label: string, displayUnit: 'percent' | 'decimal') => ({
    id: code, code, label, numerator: [], denominator: [], benchmark: 0.3, comparison: 'gte', displayUnit,
    displayOrder: 1, version: 1, status: 'active', origin: 'platform', appliesToOrgLevelCodes: [],
  });
  const RATIOS = [
    ratio('RECRUITMENT_SUCCESS_RATE', 'Recruitment success rate', 'percent'),
    ratio('LEADS_PER_ACTIVITY', 'Leads per activity', 'decimal'),
  ];

  function renderWithConfig(campaigns: unknown[]) {
    stubFetch({
      '/kpm/settings/campaigns': { body: campaigns },
      '/metrics': { body: [] },
      '/kpm/settings/publish-state': {
        body: { publishedVersion: 1, workingVersion: 1, hasUnpublishedChanges: false, publishedAt: null },
      },
      '/kpm/config': { body: { activity: [], ratios: RATIOS, leadPipelines: [], training: [], version: 1 } },
      '/kpm/org-levels': { body: [] },
    });
    renderWithSession(<TenantConfigProvider><CampaignsSettingsPage /></TenantConfigProvider>, { me: OWNER });
  }

  it('P18.9-T4 AC-8 lists upcoming, then running, then ended — each by date', async () => {
    renderWithConfig([
      campaign({ id: 'a', code: 'OLD', title: 'Last year’s drive', phase: 'ended', startsAt: '2025-10-01T00:00:00.000Z' }),
      campaign({ id: 'b', code: 'NEXT', title: 'January kick-off', phase: 'upcoming', startsAt: '2027-01-05T00:00:00.000Z' }),
      campaign({ id: 'c', code: 'NOW', title: 'Year-End Star Club Drive', phase: 'running', startsAt: '2026-10-01T00:00:00.000Z' }),
      campaign({ id: 'd', code: 'SOON', title: 'November sprint', phase: 'upcoming', startsAt: '2026-11-03T00:00:00.000Z' }),
      campaign({ id: 'e', code: 'SPRING', title: 'Spring drive', phase: 'ended', startsAt: '2026-03-01T00:00:00.000Z' }),
    ]);
    await screen.findByText('Year-End Star Club Drive');
    expect([...document.querySelectorAll('[data-row]')].map((row) => row.querySelector('.font-bold')!.textContent)).toEqual([
      'November sprint', 'January kick-off', 'Year-End Star Club Drive', 'Spring drive', 'Last year’s drive',
    ]);
  });

  it('P18.9-T4 AC-8 writes a requirement on a rate as a percentage, and one on a count of a count as the number', async () => {
    renderWithConfig([campaign({
      requirements: [
        { metricKey: 'RECRUITMENT_SUCCESS_RATE', metricName: 'Recruitment success rate', comparator: 'gte', value: 0.3, unit: 'ratio', measured: true },
        { metricKey: 'LEADS_PER_ACTIVITY', metricName: 'Leads per activity', comparator: 'gte', value: 1.5, unit: 'ratio', measured: true },
      ],
    })]);
    const line = await screen.findByText(/Recruitment success rate at least 30%/);
    expect(line).toHaveTextContent('Recruitment success rate at least 30% + Leads per activity at least 1.50');
    expect(screen.queryByText(/at least 0.30/)).toBeNull();
  });

  it('P18.9-T4 AC-8 writes a ratio the office does not hold as the number, as before', async () => {
    renderWithConfig([campaign({
      requirements: [{ metricKey: 'MEETING_PER_APPROACH', metricName: 'Set appointment to meeting', comparator: 'gte', value: 0.3, unit: 'ratio', measured: true }],
    })]);
    expect(await screen.findByText(/^Set appointment to meeting at least 0.30 · /)).toBeInTheDocument();
  });
});

/**
 * **P19.25-T5 AC-1 — *Struktural* or *Musiman*, and no Production club** (ADR-0282; `data-upload-pengaturan-*` frame
 * 20): the filter with its counts, one white list, each row's tag and ⋯, *+ Tambah campaign* at its foot, the two notes
 * under it — and no *Production club tiers* tab, no MOC, no read of the carrier's rules.
 */
describe('P19.25-T5 AC-1 Pengaturan › Campaigns: Struktural or Musiman', () => {
  afterEach(() => vi.unstubAllGlobals());
  const MDRT = campaign({
    id: 'c-mdrt', code: 'MDRT_QUALIFICATION', title: 'MDRT Qualification', kind: 'structural', subtype: 'ongoing',
    window: 'calendar_year', endsAt: null, phase: 'running', startsAt: '2025-12-31T17:00:00.000Z',
  });
  const PROMO = campaign({
    id: 'c-promo', code: 'PROMOTION_AAB_AB', title: 'Kenaikan jenjang AAB → AB', kind: 'structural', subtype: 'promotion',
    window: 'rolling_12m', endsAt: null, phase: 'running', startsAt: '2025-12-31T17:00:00.000Z', requirements: [],
  });
  const NEXT = campaign({ id: 'c-next', code: 'Q1_2027', title: 'Q1 2027 APE Challenge', phase: 'upcoming', startsAt: '2026-12-31T17:00:00.000Z', endsAt: '2027-03-31T16:59:59.000Z' });
  const ALL = [campaign(), MDRT, PROMO, NEXT];
  const titles = () => [...document.querySelectorAll('[data-row]')].map((row) => row.querySelector('.font-bold')!.textContent);

  it('P19.25-T5 AC-1 filters Semua / Struktural / Musiman with their counts; Struktural first, each row tagged', async () => {
    const stub = render(ALL);
    await screen.findByText('MDRT Qualification');
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['All 4', 'Structural 2', 'Seasonal 2']);
    expect(titles()).toEqual(['Kenaikan jenjang AAB → AB', 'MDRT Qualification', 'Q1 2027 APE Challenge', 'Year-End Star Club Drive']);
    expect(within(screen.getByText('MDRT Qualification').closest('li')!).getByText('Structural')).toBeInTheDocument();
    expect(within(screen.getByText('Q1 2027 APE Challenge').closest('li')!).getByText('Seasonal')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Structural 2' }));
    expect(titles()).toEqual(['Kenaikan jenjang AAB → AB', 'MDRT Qualification']);
    await userEvent.click(screen.getByRole('tab', { name: 'Seasonal 2' }));
    expect(titles()).toEqual(['Q1 2027 APE Challenge', 'Year-End Star Club Drive']);
    // No tiers tab, no MOC, and the carrier's rules are never read.
    expect(screen.queryByRole('link', { name: 'Production club tiers' })).toBeNull();
    expect(screen.queryByText(/Maintenance of Contract|MOC|Club tier/)).toBeNull();
    expect(stub.calls.some((c) => c.url.includes('/kpm/settings/campaigns/rules'))).toBe(false);
  });

  it('P19.25-T5 AC-1 a row’s line: what it asks and when — every year, year-round, its dates, from a day', async () => {
    render(ALL);
    await screen.findByText('MDRT Qualification');
    const line = (title: string) => screen.getByText(title).closest('li')!.querySelector('.text-muted')!.textContent;
    expect(line('MDRT Qualification')).toBe('APE achieved at least IDR 500M · every year');
    expect(line('Kenaikan jenjang AAB → AB')).toBe('year-round');
    expect(line('Year-End Star Club Drive')).toBe('APE achieved at least IDR 500M · 1 Oct – 31 Dec 2026');
    expect(line('Q1 2027 APE Challenge')).toBe('APE achieved at least IDR 500M · from 1 Jan 2027');
    expect(screen.getByText('Structural = always on (promotion paths, MDRT)')).toBeInTheDocument();
    expect(screen.getByText('Seasonal = has a start and an end date')).toBeInTheDocument();
  });

  it('P19.25-T5 AC-1 + Add campaign from the Struktural filter opens the form on Struktural', async () => {
    render(ALL);
    await screen.findByText('MDRT Qualification');
    await userEvent.click(screen.getByRole('tab', { name: 'Structural 2' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add a campaign' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add a campaign' });
    expect(within(sheet).getByLabelText('Kind')).toHaveValue('structural');
    expect(within(sheet).getByLabelText('Read over')).toHaveValue('calendar_year');
  });

  it('P19.25-T5 AC-1 ⋯ archives a campaign, never deletes one', async () => {
    const stub = render(ALL);
    await userEvent.click(await screen.findByRole('button', { name: 'More for MDRT Qualification' }));
    expect(screen.queryByRole('menuitem', { name: /delete/i })).toBeNull();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Archive' }));
    await waitFor(() => expect(stub.calls.some((c) => c.url.includes('/kpm/settings/campaigns/c-mdrt/archive'))).toBe(true));
  });

  it('P19.25-T5 AC-1 a kind with nothing in it says so', async () => {
    render([campaign()]);
    await screen.findByText('Year-End Star Club Drive');
    await userEvent.click(screen.getByRole('tab', { name: 'Structural 0' }));
    expect(screen.getByText('No campaigns of this kind yet.')).toBeInTheDocument();
  });

  it('P19.25-T5 AC-1 says when the campaigns cannot be read', async () => {
    stubFetch({
      '/kpm/settings/campaigns': { status: 500, body: { error: { code: 'INTERNAL', message: 'Something broke.', requestId: 'r' } } },
      '/metrics': { body: [] },
      '/kpm/settings/publish-state': { body: { publishedVersion: 1, workingVersion: 1, hasUnpublishedChanges: false, publishedAt: null } },
    });
    renderWithSession(<CampaignsSettingsPage />, { me: OWNER });
    expect(await screen.findByText('Something broke.')).toBeInTheDocument();
  });

  it.each([375, 768])('P19.25-T5 AC-1 at %ipx finds no target under 44px', async (px) => {
    atWidth(px);
    render(ALL);
    const frame = document.body.firstElementChild!;
    frame.setAttribute('data-surface', 'v1');
    await screen.findByText('MDRT Qualification');
    expect(smallTargets(frame, px)).toEqual([]);
  });
});
