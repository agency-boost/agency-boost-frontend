import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import {
  atWidth, InLanguage, makeMe, renderInLayout, renderWithSession, stubFetch, wears, type StubReply,
} from '@test/harness';
import { openEveryGroup } from '@test/sidebar';
import {
  AAB_RUNG, agendaRead, AGUS, busy, coachingTask, DOWNLINE, entry, joinedEvent, leadTask, monthRead, peoplePage, person, RINA,
  SHELL_STUBS, threeDayRead, trip, WEEK, weekRead,
} from '@test/calendar-fixtures';
import type { CalendarEntry, CalendarRead } from '@/lib/calendar';
import { HOUR_PX } from '@/lib/calendar-layout';
import { PHONE_QUERY } from '@/lib/use-phone';
import AgentLayout from '../layout';
import CalendarPage from './page';

const nav = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/calendar',
  useSearchParams: () => new URLSearchParams(nav.search),
}));

/** The address's query (`useQuery`, `lib/use-query.ts`): each test names its own, and starts from none. */
beforeEach(() => { nav.search = ''; });

/**
 * jsdom has no `PointerEvent`, so a pointer event would arrive without its `clientY` and its type.
 * The grid takes a slot by pointer events (H-18), so the spec gives jsdom the one the browser has.
 */
beforeAll(() => {
  if (!('PointerEvent' in window)) {
    class PointerEventDouble extends MouseEvent {
      pointerId: number;
      pointerType: string;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 1;
        this.pointerType = init.pointerType ?? 'mouse';
      }
    }
    Object.assign(window, { PointerEvent: PointerEventDouble });
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const RANGE = '28 Sep – 4 Oct 2026';
const WEEK_READ = '/calendar/entries?view=week';
const MONTH_READ = '/calendar/entries?view=month';
/** UI-104: the Agenda's own read, seven days from today, and 3 Hari's. */
const AGENDA_READ = '/calendar/entries?view=agenda';
const THREE_READ = '/calendar/entries?view=three_days';
/** The reader's own setting, *Hide my personal activities* (ADR-0110): off, as a new member's is. */
const SETTINGS = '/calendar/settings';

type Query = { view?: string; date?: string; entry?: string; with?: string };

function show(routes: Record<string, StubReply | StubReply[]> = {}, me = AGUS, query?: Query) {
  const stub = stubFetch({
    [WEEK_READ]: { body: weekRead() }, [AGENDA_READ]: { body: agendaRead() }, [SETTINGS]: { body: { hideDetails: false } }, ...routes,
  });
  nav.search = new URLSearchParams(query).toString();
  renderWithSession(<CalendarPage />, { me });
  return stub;
}

const grid = (range = RANGE) => screen.findByRole('region', { name: `Calendar, ${range}` });
const day = async (name: string) => within(await grid()).getByRole('group', { name });
const calls = (stub: ReturnType<typeof stubFetch>, fragment: string, method = 'GET') =>
  stub.calls.filter((c) => c.url.includes(fragment) && (c.init.method ?? 'GET') === method);
const bodyOf = (call: { init: RequestInit }) => JSON.parse(String(call.init.body));
const refusal = (status: number, code: string, details?: Record<string, unknown>) => ({
  status, body: { error: { code, message: `Refused: ${code}`, requestId: 'req-1', ...(details ? { details } : {}) } },
});

/** A tap on a column at an office time: down and up where it went down. */
function tap(column: HTMLElement, minutes: number) {
  const clientY = (minutes / 60) * HOUR_PX;
  fireEvent.pointerDown(column, { clientY, pointerId: 1, pointerType: 'mouse', button: 0 });
  fireEvent.pointerUp(column, { clientY, pointerId: 1, pointerType: 'mouse', button: 0 });
}

function drag(column: HTMLElement, from: number, to: number) {
  const y = (m: number) => (m / 60) * HOUR_PX;
  fireEvent.pointerDown(column, { clientY: y(from), pointerId: 1, pointerType: 'mouse', button: 0 });
  fireEvent.pointerMove(column, { clientY: y(to), pointerId: 1, pointerType: 'mouse' });
  fireEvent.pointerUp(column, { clientY: y(to), pointerId: 1, pointerType: 'mouse' });
}

const standup = () => screen.getByRole('button', { name: 'Internal meeting: Weekly unit standup, 09:00–09:30' });

/** The four views' words, as the picker and the switcher draw them. */
const VIEW_WORDS: Record<string, string> = { agenda: 'Agenda', three_days: '3 Days', week: 'Week', month: 'Month' };
/**
 * **A phone's view picker** (P19.8-T3 AC-1; MOB UI-171): a button named by the picker and its value — *View Agenda* —
 * that opens a small menu under it; never a native select.
 */
const viewButton = () => screen.getByRole('button', { name: /^View / });
/**
 * **The header control's size** (P19.8-T1 AC-7, P19.8-T3 AC-1; MOB UI-171, ADR-0227 §1): 13px (`text-base`), 600, 44px —
 * its own `min-h-11`/`h-11`, or the 44px pill it is half of. Where P19.1-T3 AC-3 (UI-156, superseded) pinned 16px / 48px.
 */
function expectHeaderSize(control: HTMLElement, px: number) {
  const worn = wears(control, px).split(' ');
  expect(worn, control.outerHTML).toEqual(expect.arrayContaining(['text-base', 'font-semibold']));
  expect(worn.includes('min-h-11') || worn.includes('h-11') || control.closest('.h-11') !== null, control.outerHTML).toBe(true);
  expect(worn).not.toContain('text-lg');
  expect(control.closest('.h-12')).toBeNull();
}
/** A row's buttons by what a reader hears: the picker as *View {value}*, the others by name or words. */
const buttonsOf = (row: Element) => [...row.querySelectorAll<HTMLElement>('button')]
  .map((b) => (b.hasAttribute('data-picker-button') ? `View ${b.textContent}` : b.getAttribute('aria-label') ?? b.textContent));
/** Choose a view on a phone: the button, then the option in the menu under it. */
async function chooseView(view: string) {
  await userEvent.click(viewButton());
  await userEvent.click(await screen.findByRole('option', { name: VIEW_WORDS[view] }));
}

/**
 * The *Drag to block* pill's name: its visible words, then *": Block time — {name}"*, read and not drawn
 * (M2). jsdom puts a space before the colon, taking an element's text as a block's; a browser need not.
 */
const PILL_INDAH = /^Drag to block ?: Block time — Indah Permata$/;

describe('P12-T2 — my calendar, week view', () => {
  it('P12-T2 AC-1, UI-004 puts Calendar third in the sidebar’s first section, after Activity, with a glyph of its own', async () => {
    stubFetch({ ...SHELL_STUBS, [WEEK_READ]: { body: weekRead() } });
    renderInLayout(AgentLayout, <CalendarPage />, { me: AGUS });
    const link = (await screen.findByText('Calendar', { selector: 'a *, a' })).closest('a')!;
    expect(link).toHaveAttribute('href', '/calendar');
    // UI V1 (UI-004; D-20): Home · Activity · Calendar · Unit Dashboard · Search agent.
    const items = [...link.closest('ul')!.querySelectorAll('a')].map((a) => a.textContent?.trim());
    expect(items.slice(0, 3)).toEqual(['Home', 'Activity', 'Calendar']);
    // *Changed 2026-11-20 (P19.17-T3 AC-5, AC-6; ADR-0269 §5):* every row carries its own icon, a group's too, and the
    // rail holds one icon per group — so *Event*'s glyph is read in the panel, its group open, not on the rail.
    const own = link.querySelector('svg')!.innerHTML;
    // P19.35-T3 AC-2 (UI-245): *Program* is folded until opened — the current page is in no group.
    const eventList = within(openEveryGroup()).getByRole('link', { name: 'Event' });
    expect(eventList.querySelector('svg')).not.toBeNull();
    expect(own).not.toBe(eventList.querySelector('svg')!.innerHTML);
  });

  it('P12-T2 AC-2 draws the page verbatim: title, toolbar, legend, the Monday-first week and its hours', async () => {
    show();
    expect(screen.getByRole('heading', { level: 1, name: 'Calendar' })).toBeInTheDocument();
    const region = await grid();
    expect(screen.getByRole('button', { name: 'Today' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous week' })).toHaveTextContent('‹');
    expect(screen.getByRole('button', { name: 'Next week' })).toHaveTextContent('›');
    expect(screen.getByText(RANGE)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Week' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Month' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: '+ New event' })).toBeInTheDocument();
    // UI-104 point 9: the *Jenis* tick chips in place of the coloured-dot legend, each pressed until unticked.
    const chips = screen.getByRole('group', { name: 'Type' });
    expect(within(chips).getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
      ['Internal meeting', 'true'], ['1:1 coaching', 'true'], ['Client meeting', 'true'], ['Task', 'true'], ['Travel', 'true'], ['Event', 'true'],
    ]);
    const pane = region.closest('section')!;
    // P19.8-T3 AC-5 (MOB UI-175): no person row on the reader's own calendar — only beside somebody compared.
    expect(within(pane).queryByText('Agus Santoso')).not.toBeInTheDocument();
    expect(within(pane).queryByText('AB · You')).not.toBeInTheDocument();
    for (const [weekday, number] of [['Mon', '28'], ['Wed', '30'], ['Thu', '1 Oct'], ['Sun', '4']]) {
      expect(within(pane).getByText(number).parentElement).toHaveTextContent(`${weekday}${number}`);
    }
    for (const hour of ['00:00', '07:00', '12:00', '23:00']) expect(within(region).getByText(hour)).toBeInTheDocument();
    // A half-hour entry has room for its title alone (P13.1-T8 AC-1): the time is in its name.
    expect(standup()).toHaveTextContent(/^Weekly unit standup$/);
    expect(screen.getByRole('button', { name: 'Task: Prospecting call block, 10:00–11:30' }))
      .toHaveTextContent('Prospecting call block10:00–11:30');
    // P19.1-T3 AC-4 (UI-117): opened an hour before now — 09:45 less an hour, so 08:00 — where it opened at 07:00.
    expect(region.scrollTop).toBe(8 * HOUR_PX);
  });

  it('P12-T2 AC-2, P19.1-T3 AC-5 shades today on a phone and circles it from 768px; the weekend keeps its tint (OD-252)', async () => {
    show();
    const monday = await day('Monday, 28 Sep 2026');
    // UI-154: the phone's column shaded, its date in today's ink and no circle; UI-117: from 768px the amber circle alone.
    expect(wears(monday, 375)).toContain('bg-today');
    expect(wears(monday, 1280)).not.toMatch(/\bbg-(today|amber)/);
    expect((await day('Saturday, 3 Oct 2026')).className).toContain('bg-secondary/[0.015]');
    const date = screen.getByText('28');
    expect(date).toHaveAttribute('aria-current', 'date');
    expect(wears(date, 375)).toContain('text-today-ink');
    expect(wears(date, 375)).not.toContain('bg-primary');
    expect(wears(date, 768).split(' ')).toEqual(expect.arrayContaining(['bg-primary', 'text-primary-contrast', 'rounded-full']));
    expect(screen.getByText('29').className).toContain('text-navy');
  });

  describe('P12-T2 AC-3 the office’s clock', () => {
    it('asks for no date, and labels the week the server answered', async () => {
      const stub = show();
      await grid();
      expect(calls(stub, '/calendar/entries')[0].url).toMatch(/\/calendar\/entries\?view=week$/);
    });

    it('draws the now-line in today’s column only, at the read’s minute', async () => {
      show();
      const monday = await day('Monday, 28 Sep 2026');
      const line = monday.querySelector<HTMLElement>('[data-now]')!;
      expect(parseFloat(line.style.top)).toBeCloseTo((585 / 60) * HOUR_PX);
      expect(document.querySelectorAll('[data-now]')).toHaveLength(1);
    });

    it('draws no now-line in a week that is not this one', async () => {
      show({ [WEEK_READ]: { body: weekRead({ today: '2026-10-07' }) } });
      await grid();
      expect(document.querySelector('[data-now]')).toBeNull();
    });

    // Heavy under a loaded CI runner (5s was missed there on 2026-10-26, alone it takes under a second).
    it('moves the line each minute, and reads again once it passes midnight', { timeout: 20_000 }, async () => {
      vi.useFakeTimers({ toFake: ['setInterval', 'Date'] });
      const late = weekRead({ now: { at: '2026-09-28T16:58:00.000Z', minute: 1438 } });
      const stub = show({ [WEEK_READ]: { body: late } });
      const monday = await day('Monday, 28 Sep 2026');
      const top = () => parseFloat(monday.querySelector<HTMLElement>('[data-now]')!.style.top);
      expect(top()).toBeCloseTo((1438 / 60) * HOUR_PX);
      // The line's clock starts in a passive effect, which a slow runner may not have run when the grid shows: flush it
      // first, or the minute is advanced before the clock exists and it starts a minute late (CI, 2026-10-28).
      await act(async () => {});
      await act(async () => { vi.advanceTimersByTime(60_000); });
      expect(top()).toBeCloseTo((1439 / 60) * HOUR_PX);
      expect(calls(stub, WEEK_READ)).toHaveLength(1);
      await act(async () => { vi.advanceTimersByTime(60_000); });
      await waitFor(() => expect(calls(stub, WEEK_READ)).toHaveLength(2));
    });
  });

  /*
   * P18.8-T6 AC-4 (ADR-0173 §3): `/new-hires`' *Schedule 1:1* opens `/calendar?with={membershipId}` — the new-entry
   * dialog as a 1:1 with them. The name comes from the reader's own downline; the address carries only the id.
   */
  describe('P18.8-T6 AC-4 a 1:1 asked for by the address', () => {
    it('P18.8-T6 AC-4 opens New event as 1:1 coaching with them — titled, invited — on the office’s today', async () => {
      const stub = show({ '/calendar/downline': { body: DOWNLINE } }, AGUS, { with: 'mem-indah' });
      const dialog = await screen.findByRole('dialog', { name: 'New event' });
      expect(within(dialog).getByRole('button', { name: '1:1 coaching' })).toHaveAttribute('aria-pressed', 'true');
      expect(within(dialog).getByLabelText('Title')).toHaveValue('1:1 with Indah Permata');
      expect(within(dialog).getByText('Indah Permata')).toBeInTheDocument();
      expect(within(dialog).getByLabelText('Date')).toHaveValue('2026-09-28');
      expect(calls(stub, '/calendar/downline')).toHaveLength(1);
    });

    it('P18.8-T6 AC-4 somebody not in the downline: the coaching entry with nobody invited and no name', async () => {
      show({ '/calendar/downline': { body: DOWNLINE } }, AGUS, { with: 'mem-nobody' });
      const dialog = await screen.findByRole('dialog', { name: 'New event' });
      expect(within(dialog).getByRole('button', { name: '1:1 coaching' })).toHaveAttribute('aria-pressed', 'true');
      expect(within(dialog).getByLabelText('Title')).toHaveValue('');
    });

    it('P18.8-T6 AC-4 a reader who may not create an entry is opened nothing, and nothing is read for it', async () => {
      const stub = show({ '/calendar/downline': { body: DOWNLINE } }, { ...AGUS, permissions: ['calendar_entry:read'] }, { with: 'mem-indah' });
      await grid();
      expect(screen.queryByRole('dialog', { name: 'New event' })).not.toBeInTheDocument();
      expect(calls(stub, '/calendar/downline')).toHaveLength(0);
    });
  });

  describe('P12-T2 AC-4 creating', () => {
    it('opens *New event* from the button on the office’s today, 10:00 to 10:30, an Internal meeting', async () => {
      show();
      await grid();
      await userEvent.click(screen.getByRole('button', { name: '+ New event' }));
      const dialog = await screen.findByRole('dialog', { name: 'New event' });
      // P19.1-T3 AC-10 (UI-120, UI-112): no grey sub-line from 768px — a phone keeps it (*P19.1-T3*, below).
      expect(dialog).not.toHaveAccessibleDescription();
      expect(within(dialog).getByLabelText('Date')).toHaveValue('2026-09-28');
      expect(within(dialog).getByLabelText('Start')).toHaveValue('10:00');
      expect(within(dialog).getByLabelText('End')).toHaveValue('10:30');
      expect(within(dialog).getByRole('button', { name: 'Internal meeting' })).toHaveAttribute('aria-pressed', 'true');
      expect(within(dialog).getByLabelText('Title')).toHaveAttribute('placeholder', 'e.g. Weekly unit standup');
      expect(within(dialog).getByLabelText('Notes / location')).toHaveAttribute('placeholder', 'Zoom link, office, or agenda notes');
    });

    it('opens on the first day shown when today is not in view', async () => {
      show({ [WEEK_READ]: { body: weekRead({ today: '2026-10-07' }) } });
      await grid();
      await userEvent.click(screen.getByRole('button', { name: '+ New event' }));
      expect(screen.getByLabelText('Date')).toHaveValue('2026-09-28');
    });

    it('shows Travel’s two dates, that day and the next, and any type can be chosen', async () => {
      show();
      await grid();
      await userEvent.click(screen.getByRole('button', { name: '+ New event' }));
      for (const type of ['1:1 coaching', 'Client meeting', 'Task']) {
        await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: type }));
        expect(within(screen.getByRole('dialog')).getByRole('button', { name: type })).toHaveAttribute('aria-pressed', 'true');
      }
      await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Travel' }));
      expect(screen.queryByLabelText('Start')).not.toBeInTheDocument();
      expect(screen.getByLabelText('Departure date')).toHaveValue('2026-09-28');
      expect(screen.getByLabelText('Return date')).toHaveValue('2026-09-29');
    });

    it('resets every field on every open (contradiction 18)', async () => {
      show();
      await grid();
      await userEvent.click(screen.getByRole('button', { name: '+ New event' }));
      await userEvent.type(screen.getByLabelText('Title'), 'Leftover');
      await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Task' }));
      fireEvent.change(screen.getByLabelText('Start'), { target: { value: '15:00' } });
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      await userEvent.click(screen.getByRole('button', { name: '+ New event' }));
      expect(screen.getByLabelText('Title')).toHaveValue('');
      expect(screen.getByLabelText('Start')).toHaveValue('10:00');
      expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Internal meeting' })).toHaveAttribute('aria-pressed', 'true');
    });

    it('a tap on an empty slot opens it at the prototype’s half hour; a drag snaps to a quarter', async () => {
      show();
      tap(await day('Tuesday, 29 Sep 2026'), 14 * 60 + 5);
      const dialog = await screen.findByRole('dialog', { name: 'New event' });
      expect(within(dialog).getByLabelText('Date')).toHaveValue('2026-09-29');
      expect(within(dialog).getByLabelText('Start')).toHaveValue('14:00');
      expect(within(dialog).getByLabelText('End')).toHaveValue('14:30');
      await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

      drag(await day('Wednesday, 30 Sep 2026'), 10 * 60, 11 * 60 + 25);
      expect(screen.getByLabelText('Date')).toHaveValue('2026-09-30');
      expect(screen.getByLabelText('Start')).toHaveValue('10:00');
      expect(screen.getByLabelText('End')).toHaveValue('11:30');
    });

    it('P12-T2 AC-5 a drag to the grid’s foot ends at 00:00, never 24:00', async () => {
      show();
      drag(await day('Thursday, 1 Oct 2026'), 23 * 60, 24 * 60);
      expect(screen.getByLabelText('Start')).toHaveValue('23:00');
      expect(screen.getByLabelText('End')).toHaveValue('00:00');
    });

    it('draws the selection while dragging, takes no slot from a press on an entry, and drops a cancelled drag', async () => {
      show();
      const monday = await day('Monday, 28 Sep 2026');
      fireEvent.pointerDown(monday, { clientY: 600, pointerId: 1, pointerType: 'pen', button: 0 });
      fireEvent.pointerMove(monday, { clientY: 700, pointerId: 1, pointerType: 'pen' });
      expect(monday.querySelector('[data-selection]')).not.toBeNull();
      fireEvent.pointerCancel(monday, { pointerId: 1, pointerType: 'pen' });
      expect(monday.querySelector('[data-selection]')).toBeNull();
      fireEvent.pointerDown(standup(), { clientY: 510, pointerId: 1, pointerType: 'mouse', button: 0 });
      fireEvent.pointerDown(monday, { clientY: 900, pointerId: 1, pointerType: 'mouse', button: 2 });
      expect(monday.querySelector('[data-selection]')).toBeNull();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('saves a new entry and moves the grid to its week, and says Event created ✓ (P18.7-T1 AC-6)', async () => {
      const saved = entry({ entryId: 'e-new', title: 'Call list', date: '2026-10-06', start: '10:00', end: '10:30' });
      const stub = show({ 'POST /calendar/entries': { status: 201, body: saved } });
      await grid();
      await userEvent.click(screen.getByRole('button', { name: '+ New event' }));
      await userEvent.type(screen.getByLabelText('Title'), 'Call list');
      fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-10-06' } });
      await userEvent.type(screen.getByLabelText('Notes / location'), 'Desk');
      await userEvent.click(screen.getByRole('button', { name: 'Save event' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(bodyOf(calls(stub, '/calendar/entries', 'POST')[0])).toEqual({
        type: 'meeting', title: 'Call list', notes: 'Desk', date: '2026-10-06', start: '10:00', end: '10:30', inviteeIds: [],
      });
      await waitFor(() => expect(calls(stub, `${WEEK_READ}&date=2026-10-06`)).toHaveLength(1));
      // The toast said nothing until 2026-10-26; the client's UI review asked for it (UI-008).
      expect(screen.getByText('Event created ✓').closest('[role="status"]')).toHaveAttribute('aria-live', 'polite');
      expect(screen.queryByText(/saved/i)).not.toBeInTheDocument();
    });

    it('P18.7-T1 AC-6: a refused new entry toasts nothing; its reason stays in the dialog', async () => {
      show({ 'POST /calendar/entries': refusal(500, 'INTERNAL_ERROR') });
      await grid();
      await userEvent.click(screen.getByRole('button', { name: '+ New event' }));
      await userEvent.type(screen.getByLabelText('Title'), 'Call list');
      await userEvent.click(screen.getByRole('button', { name: 'Save event' }));

      const dialog = await screen.findByRole('dialog', { name: 'New event' });
      expect(await within(dialog).findByText('Refused: INTERNAL_ERROR')).toBeInTheDocument();
      expect(screen.queryByText('Event created ✓')).not.toBeInTheDocument();
    });
  });

  describe('P12-T2 AC-5 validation', () => {
    it('says what is wrong under the field and sends nothing', async () => {
      const stub = show();
      await grid();
      await userEvent.click(screen.getByRole('button', { name: '+ New event' }));
      fireEvent.change(screen.getByLabelText('End'), { target: { value: '09:00' } });
      fireEvent.change(screen.getByLabelText('Date'), { target: { value: '' } });
      await userEvent.click(screen.getByRole('button', { name: 'Save event' }));
      expect(screen.getByText('Choose an end time after the start.')).toBeInTheDocument();
      expect(screen.getByText('Choose a date.')).toBeInTheDocument();
      expect(screen.getByLabelText('End')).toHaveAccessibleDescription('Choose an end time after the start.');
      expect(calls(stub, '/calendar/entries', 'POST')).toHaveLength(0);
    });

    it('holds a trip to its rules', async () => {
      show();
      await grid();
      await userEvent.click(screen.getByRole('button', { name: '+ New event' }));
      await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Travel' }));
      fireEvent.change(screen.getByLabelText('Return date'), { target: { value: '2026-09-20' } });
      await userEvent.click(screen.getByRole('button', { name: 'Save event' }));
      expect(screen.getByText('Choose a return date on or after the departure date.')).toBeInTheDocument();
      fireEvent.change(screen.getByLabelText('Return date'), { target: { value: '2026-11-30' } });
      await userEvent.click(screen.getByRole('button', { name: 'Save event' }));
      expect(screen.getByText('A trip can be at most 31 days.')).toBeInTheDocument();
    });

    it('puts a server refusal under its field, and keeps the dialog open on anything else (P12-T2 AC-14)', async () => {
      show({
        'POST /calendar/entries': [
          refusal(400, 'VALIDATION_FAILED', { violations: ['title must be 0–120 characters.'] }),
          refusal(500, 'INTERNAL_ERROR'),
        ],
      });
      await grid();
      await userEvent.click(screen.getByRole('button', { name: '+ New event' }));
      await userEvent.click(screen.getByRole('button', { name: 'Save event' }));
      expect(await screen.findByText('Keep the title to 120 characters.')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Save event' }));
      const dialog = await screen.findByRole('dialog', { name: 'New event' });
      expect(await within(dialog).findByText('Refused: INTERNAL_ERROR')).toBeInTheDocument();
      expect(within(dialog).getByRole('alert')).toHaveAttribute('data-request-id', 'req-1');
    });
  });

  it('P12-T2 AC-6 puts entries that overlap side by side, and stacks trips that overlap', async () => {
    show({
      [WEEK_READ]: {
        body: weekRead({
          entries: [
            entry({ entryId: 'a', title: 'Goal review', start: '09:00', end: '10:00' }),
            entry({ entryId: 'b', type: 'client', title: 'Client review', start: '09:30', end: '10:30' }),
            trip({ entryId: 't1' }),
            trip({ entryId: 't2', title: 'Training — Jakarta', startsOn: '2026-09-29', endsOn: '2026-09-30' }),
          ],
        }),
      },
    });
    await grid();
    const goal = screen.getByRole('button', { name: /^Internal meeting: Goal review/ });
    const client = screen.getByRole('button', { name: /^Client meeting: Client review/ });
    expect(goal.style.width).toBe('calc(50% - 6px)');
    expect(client.style.left).toBe('calc(50% + 3px)');
    const bars = [screen.getByRole('button', { name: 'Travel: Client trip — Surabaya' }), screen.getByRole('button', { name: 'Travel: Training — Jakarta' })];
    expect(bars.map((b) => b.style.top)).toEqual(['3px', '28px']);
    expect((bars[0].parentElement!.parentElement as HTMLElement).style.minHeight).toBe('53px');
  });

  describe('P12-T2 AC-7 the detail dialog', () => {
    it('reads the badge in the legend’s words, When, the notes and no one else invited, with Delete, Close and Edit for the organiser', async () => {
      show();
      await grid();
      await userEvent.click(standup());
      // The detail's module is fetched on the first opening (P18.11-T16).
      const dialog = await screen.findByRole('dialog', { name: 'Weekly unit standup' });
      // P18.7-T8 AC-2: the legend's name, not the prototype's capitalised code (*Meeting*).
      expect(within(dialog).getByText('Internal meeting')).toBeInTheDocument();
      expect(within(dialog).getByText('Monday, 28 Sep 2026 · 09:00 – 09:30')).toBeInTheDocument();
      // P18.7-T8 AC-2: the seed's bare *zoom.us/j/…* is a link, *Join Zoom*; the words around it stay.
      expect(within(dialog).getByText('Location / notes').nextElementSibling).toHaveTextContent('Zoom — Join Zoom, opens in a new tab');
      expect(within(dialog).getByText('No one else invited')).toBeInTheDocument();
      // P19.8-T3 AC-7 (MOB UI-169): red-outline *Delete*, then white *Edit* and orange *Close*.
      expect(within(dialog).getAllByRole('button').map((b) => b.textContent)).toEqual(['Delete', 'Edit', 'Close']);
    });

    // *Rewritten 2026-11-10 (P19.11-T1 AC-6; UX-6):* an empty title reads *(Untitled)* — *(Tanpa judul)* — on the block
    // and in the detail, where it was the prototype's `(untitled event)`.
    it('P19.11-T1 AC-6 reads an empty title as (Untitled) on the block and in the detail, and empty notes as —', async () => {
      show({ [WEEK_READ]: { body: weekRead({ entries: [entry({ title: '', notes: '' })] }) } });
      await grid();
      const block = screen.getByRole('button', { name: /^Internal meeting: \(Untitled\)/ });
      expect(within(block).getByText('(Untitled)')).toBeInTheDocument();
      await userEvent.click(block);
      const dialog = await screen.findByRole('dialog', { name: '(Untitled)' });
      expect(within(dialog).getByText('—')).toBeInTheDocument();
    });

    it('opens a trip from its bar, its When two dates, and edits it as its two dates (contradiction 6)', async () => {
      show();
      await grid();
      await userEvent.click(screen.getByRole('button', { name: 'Travel: Client trip — Surabaya' }));
      const dialog = await screen.findByRole('dialog', { name: 'Client trip — Surabaya' });
      expect(within(dialog).getByText('Travel')).toBeInTheDocument();
      expect(within(dialog).getByText('Monday, 28 Sep 2026 – Tuesday, 29 Sep 2026')).toBeInTheDocument();
      await userEvent.click(within(dialog).getByRole('button', { name: 'Edit' }));
      expect(await screen.findByRole('dialog', { name: 'Edit event' })).toBeInTheDocument();
      expect(screen.getByLabelText('Departure date')).toHaveValue('2026-09-28');
      expect(screen.getByLabelText('Return date')).toHaveValue('2026-09-29');
    });

    it('offers anybody but the organiser Close alone (D-write)', async () => {
      show({ [WEEK_READ]: { body: weekRead({ entries: [entry({ readerIs: 'ancestor' })] }) } });
      await grid();
      await userEvent.click(standup());
      const dialog = await screen.findByRole('dialog', { name: 'Weekly unit standup' });
      expect(within(dialog).getAllByRole('button').map((b) => b.textContent)).toEqual(['★Organiser', 'Close']);
      expect(within(dialog).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    });
  });

  describe('P12-T2 AC-8 editing', () => {
    it('fills *Edit event* from the entry and saves it pinned to the version it read', async () => {
      const stub = show({
        'PATCH /calendar/entries/e-standup': ({ body }) => ({ body: entry({ ...(body as Partial<CalendarEntry>), version: 2 }) }),
      });
      await grid();
      await userEvent.click(standup());
      await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
      const dialog = await screen.findByRole('dialog', { name: 'Edit event' });
      // P19.1-T3 AC-10: no sub-line from 768px.
      expect(dialog).not.toHaveAccessibleDescription();
      expect(within(dialog).getByLabelText('Title')).toHaveValue('Weekly unit standup');
      expect(within(dialog).getByLabelText('Start')).toHaveValue('09:00');
      await userEvent.clear(within(dialog).getByLabelText('Title'));
      await userEvent.type(within(dialog).getByLabelText('Title'), 'Unit standup');
      await userEvent.click(within(dialog).getByRole('button', { name: 'Save event' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(bodyOf(calls(stub, '/calendar/entries/e-standup', 'PATCH')[0])).toMatchObject({
        version: 1, title: 'Unit standup', date: '2026-09-28', start: '09:00', end: '09:30', inviteeIds: [],
      });
      // An edit creates nothing: the entry it redraws is its answer (P18.7-T1 AC-6).
      expect(screen.queryByText('Event created ✓')).not.toBeInTheDocument();
    });

    it('reads a stale entry again, and says so (409 VERSION_CONFLICT)', async () => {
      const stub = show({
        'PATCH /calendar/entries/e-standup': refusal(409, 'VERSION_CONFLICT'),
        'GET /calendar/entries/e-standup': { body: entry({ version: 3, title: 'Standup, moved', start: '10:00', end: '10:30' }) },
      });
      await grid();
      await userEvent.click(standup());
      await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
      await userEvent.click(screen.getByRole('button', { name: 'Save event' }));
      expect(await screen.findByText('This entry was changed somewhere else, so it has been read again.')).toBeInTheDocument();
      expect(screen.getByLabelText('Title')).toHaveValue('Standup, moved');
      expect(screen.getByLabelText('Start')).toHaveValue('10:00');
      await userEvent.click(screen.getByRole('button', { name: 'Save event' }));
      expect(bodyOf(calls(stub, '/calendar/entries/e-standup', 'PATCH')[1]).version).toBe(3);
    });
  });

  describe('P12-T2 AC-9 deleting', () => {
    it('asks first in the product’s dialog — since P19.8-T3 AC-7 *Delete this event?* over the title and day — with no *can’t be undone*, and deletes pinned', async () => {
      const stub = show({ 'DELETE /calendar/entries/e-standup': { body: { entryId: 'e-standup', deletedAt: '2026-09-28T03:00:00.000Z' } } });
      await grid();
      await userEvent.click(standup());
      // The detail's module is fetched on the first opening (P18.11-T16).
      await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));
      const question = await screen.findByRole('dialog', { name: 'Delete this event?' });
      expect(question).not.toHaveTextContent(/undone/);
      expect(question).toHaveAccessibleDescription('Weekly unit standup · Monday, 28 Sep 2026');
      await userEvent.click(within(question).getByRole('button', { name: 'Delete' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(calls(stub, '/calendar/entries/e-standup?version=1', 'DELETE')).toHaveLength(1);
      expect(calls(stub, WEEK_READ)).toHaveLength(2);
    });

    it('keeps the entry when the question is cancelled, and reads a stale one again', async () => {
      const stub = show({
        'DELETE /calendar/entries/e-standup': refusal(409, 'VERSION_CONFLICT'),
        'GET /calendar/entries/e-standup': { body: entry({ version: 2 }) },
      });
      await grid();
      await userEvent.click(standup());
      await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
      await userEvent.click(within(await screen.findByRole('dialog', { name: 'Delete this event?' })).getByRole('button', { name: 'Cancel' }));
      expect(calls(stub, '/calendar/entries/e-standup', 'DELETE')).toHaveLength(0);
      await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
      await userEvent.click(within(await screen.findByRole('dialog', { name: 'Delete this event?' })).getByRole('button', { name: 'Delete' }));
      expect(await screen.findByText('This entry was changed somewhere else, so it has been read again.')).toBeInTheDocument();
    });

    const deleted = { body: { entryId: 'e-standup', deletedAt: '2026-09-28T03:00:00.000Z' } };
    const confirmDelete = async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
      await userEvent.click(within(await screen.findByRole('dialog', { name: 'Delete this event?' })).getByRole('button', { name: 'Delete' }));
    };

    it('m7 puts the focus on the reader’s own week once the read without the entry lands', async () => {
      show({
        [WEEK_READ]: [{ body: weekRead() }, { body: weekRead({ entries: [] }) }],
        'DELETE /calendar/entries/e-standup': deleted,
      });
      await grid();
      await userEvent.click(standup());
      await confirmDelete();
      await waitFor(() => expect(screen.queryByRole('button', { name: /^Internal meeting: Weekly unit standup/ })).not.toBeInTheDocument());
      await waitFor(() => expect(screen.getByRole('region', { name: `Calendar, ${RANGE}` })).toHaveFocus());
    });

    it('m7 puts it on *+ New event* in Month, where there is no week to land on', async () => {
      show({
        [MONTH_READ]: [{ body: monthRead() }, { body: monthRead({ entries: [] }) }],
        'DELETE /calendar/entries/e-standup': deleted,
      }, AGUS, { view: 'month' });
      await userEvent.click(await screen.findByRole('button', { name: 'Internal meeting: Weekly unit standup, 9-9:30' }));
      await confirmDelete();
      await waitFor(() => expect(screen.queryByRole('button', { name: /^Internal meeting: Weekly unit standup, 9-9:30/ })).not.toBeInTheDocument());
      await waitFor(() => expect(screen.getByRole('button', { name: '+ New event' })).toHaveFocus());
    });

    /*
     * The staging review of 2026-10-31 (the product owner: *di calendar tidak bisa hapus*): *Edit event* offers the
     * detail's *Delete* too, the same question and the same pinned delete.
     */
    describe('from Edit event (staging review 2026-10-31)', () => {
      const editDialog = async () => {
        await userEvent.click(standup());
        await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
        return screen.findByRole('dialog', { name: 'Edit event' });
      };

      it('offers Delete left of Cancel and Save event, asks the detail’s question, deletes pinned and reads again', async () => {
        const stub = show({
          [WEEK_READ]: [{ body: weekRead() }, { body: weekRead({ entries: [] }) }],
          'DELETE /calendar/entries/e-standup': deleted,
        });
        await grid();
        const dialog = await editDialog();
        expect(within(dialog).getAllByRole('button').map((b) => b.textContent).slice(-3)).toEqual(['Delete', 'Cancel', 'Save event']);
        await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
        const question = await screen.findByRole('dialog', { name: 'Delete this event?' });
        expect(question).not.toHaveTextContent(/undone/);
        await userEvent.click(within(question).getByRole('button', { name: 'Delete' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(calls(stub, '/calendar/entries/e-standup?version=1', 'DELETE')).toHaveLength(1);
        expect(calls(stub, WEEK_READ)).toHaveLength(2);
        await waitFor(() => expect(screen.queryByRole('button', { name: /^Internal meeting: Weekly unit standup/ })).not.toBeInTheDocument());
      });

      it('keeps the entry when the question is cancelled; a stale one is read again, and the next delete sends its version', async () => {
        const stub = show({
          'DELETE /calendar/entries/e-standup': [refusal(409, 'VERSION_CONFLICT'), deleted],
          'GET /calendar/entries/e-standup': { body: entry({ version: 2 }) },
        });
        await grid();
        const dialog = await editDialog();
        await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
        await userEvent.click(within(await screen.findByRole('dialog', { name: 'Delete this event?' })).getByRole('button', { name: 'Cancel' }));
        expect(calls(stub, '/calendar/entries/e-standup', 'DELETE')).toHaveLength(0);
        expect(screen.getByRole('dialog', { name: 'Edit event' })).toBeInTheDocument();

        await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
        await userEvent.click(within(await screen.findByRole('dialog', { name: 'Delete this event?' })).getByRole('button', { name: 'Delete' }));
        expect(await screen.findByText('This entry was changed somewhere else, so it has been read again.')).toBeInTheDocument();
        await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
        await userEvent.click(within(await screen.findByRole('dialog', { name: 'Delete this event?' })).getByRole('button', { name: 'Delete' }));
        await waitFor(() => expect(calls(stub, '/calendar/entries/e-standup?version=2', 'DELETE')).toHaveLength(1));
      });

      it('create → edit → delete: the delete after an edit sends the version the edit answered, never a stale one', async () => {
        const stub = show({
          [WEEK_READ]: [{ body: weekRead() }, { body: weekRead({ entries: [entry({ title: 'Unit standup', version: 2 })] }) }],
          'PATCH /calendar/entries/e-standup': ({ body }) => ({ body: entry({ ...(body as Partial<CalendarEntry>), version: 2 }) }),
          'DELETE /calendar/entries/e-standup': deleted,
        });
        await grid();
        const dialog = await editDialog();
        await userEvent.clear(within(dialog).getByLabelText('Title'));
        await userEvent.type(within(dialog).getByLabelText('Title'), 'Unit standup');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Save event' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        await userEvent.click(await screen.findByRole('button', { name: 'Internal meeting: Unit standup, 09:00–09:30' }));
        await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
        await userEvent.click(within(await screen.findByRole('dialog', { name: 'Edit event' })).getByRole('button', { name: 'Delete' }));
        await userEvent.click(within(await screen.findByRole('dialog', { name: 'Delete this event?' })).getByRole('button', { name: 'Delete' }));
        await waitFor(() => expect(calls(stub, '/calendar/entries/e-standup', 'DELETE')).toHaveLength(1));
        expect(calls(stub, '/calendar/entries/e-standup', 'DELETE')[0].url).toMatch(/\?version=2$/);
      });

      it('offers no Delete to a reader who may edit and not delete, and none on a new event', async () => {
        show({}, makeMe({ ...AGUS, permissions: AGUS.permissions.filter((p) => p !== 'calendar_entry:delete') }));
        await grid();
        const dialog = await editDialog();
        expect(within(dialog).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
        await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
        await userEvent.click(screen.getByRole('button', { name: '+ New event' }));
        expect(within(await screen.findByRole('dialog', { name: 'New event' })).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
      });

      it('shows a refused delete in the dialog, which stays open', async () => {
        show({ 'DELETE /calendar/entries/e-standup': refusal(403, 'PERM_DENIED') });
        await grid();
        const dialog = await editDialog();
        await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
        await userEvent.click(within(await screen.findByRole('dialog', { name: 'Delete this event?' })).getByRole('button', { name: 'Delete' }));
        expect(await within(dialog).findByText('Refused: PERM_DENIED')).toBeInTheDocument();
      });
    });

    it('shows a refused delete in the detail', async () => {
      show({ 'DELETE /calendar/entries/e-standup': refusal(403, 'PERM_DENIED') });
      await grid();
      await userEvent.click(standup());
      await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
      await userEvent.click(within(await screen.findByRole('dialog', { name: 'Delete this event?' })).getByRole('button', { name: 'Delete' }));
      expect(await screen.findByText('Refused: PERM_DENIED')).toBeInTheDocument();
    });
  });

  describe('P12-T2 AC-10 moving about', () => {
    it('steps a week with ‹ and ›, by the dates the server named, and Today returns to an hour before now (P19.1-T3 AC-4)', async () => {
      const stub = show();
      const region = await grid();
      await userEvent.click(screen.getByRole('button', { name: 'Next week' }));
      await waitFor(() => expect(calls(stub, `${WEEK_READ}&date=2026-10-05`)).toHaveLength(1));
      await userEvent.click(screen.getByRole('button', { name: 'Previous week' }));
      await waitFor(() => expect(calls(stub, `${WEEK_READ}&date=2026-09-21`)).toHaveLength(1));
      region.scrollTop = 900;
      await userEvent.click(screen.getByRole('button', { name: 'Today' }));
      await waitFor(() => expect(calls(stub, `${WEEK_READ}&date=2026-09-28`)).toHaveLength(1));
      expect(region.scrollTop).toBe(8 * HOUR_PX);
    });
  });

  it('P12-T2 AC-11 names every entry by its type, title and time, and the grid by its week', async () => {
    show();
    const region = await grid();
    expect(region).toHaveAttribute('tabindex', '0');
    expect(standup().tagName).toBe('BUTTON');
    expect(screen.getByRole('button', { name: 'Task: Prospecting call block, 10:00–11:30' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Travel: Client trip — Surabaya' })).toBeInTheDocument();
  });

  it('P12-T2 AC-11 closes the dialogs on Escape and gives the focus back', async () => {
    show();
    await grid();
    await userEvent.click(standup());
    expect(await screen.findByRole('dialog', { name: 'Weekly unit standup' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(standup()).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: '+ New event' }));
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Internal meeting' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: '+ New event' })).toHaveFocus();
  });

  it('P12-T2 AC-13, P19.1-T3 AC-4, P19.8-T3 AC-4 fits the week’s seven days on a phone — a 46px gutter, no minimum width, nothing scrolling sideways', async () => {
    show();
    const region = await grid();
    const pane = region.closest('section')!;
    // UI-144 (*Conflicts* row 155): *Sen* to *Min* in view at 360px, where it scrolled — since MOB UI-174 46px of hours
    // and 7 × ~45px, the grid running the screen's full width.
    expect(pane.innerHTML).not.toMatch(/min-w-\[388px\]|overflow-x-auto/);
    const gutter = within(region).getByText('07:00').parentElement!;
    expect(wears(gutter, 360).split(' ')).toContain('w-[46px]');
    expect(wears(gutter, 768).split(' ')).toContain('w-14');
    expect(within(region).getAllByRole('group')).toHaveLength(7);
    // *Changed 2026-11-10 (P19.11-T1 AC-6; UX-6):* an entry shows its title there — one line, cut with an ellipsis, at
    // 10px — where it was its colour alone; it still names itself in full and opens its details.
    const title = standup().querySelector('span')!;
    expect(title).toHaveTextContent('Weekly unit standup');
    expect(wears(title, 360)).not.toContain('sr-only');
    expect(wears(title, 360).split(' ')).toEqual(expect.arrayContaining(['truncate', 'text-2xs', 'font-bold']));
    expect(wears(title, 768).split(' ')).not.toContain('text-2xs');
  });

  describe('P12-T2 AC-14 the states the prototype lacks', () => {
    it('holds a skeleton grid while the read is out', async () => {
      show();
      // The toast's live region is always in the page too, so the skeleton is found by what it says.
      expect(screen.getAllByRole('status').some((r) => r.textContent?.includes('Loading the calendar…'))).toBe(true);
      await grid();
    });

    it('says the calendar could not be loaded, with the code and a way to try again', async () => {
      const stub = show({ [WEEK_READ]: [refusal(500, 'INTERNAL_ERROR'), { body: weekRead() }] });
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('The calendar couldn\'t be loaded.');
      expect(alert).toHaveAttribute('data-request-id', 'req-1');
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await grid();
      expect(calls(stub, WEEK_READ)).toHaveLength(2);
    });

    it('draws an empty week as the bare grid, with no sentence added', async () => {
      show({ [WEEK_READ]: { body: weekRead({ entries: [] }) } });
      const region = await grid();
      expect(within(region).queryAllByRole('button')).toHaveLength(0);
      expect(screen.queryByText(/nothing|no entries|empty/i)).not.toBeInTheDocument();
    });
  });

  it('P12-T2 AC-15 shows a role with no calendar the refusal, and asks the API for nothing', () => {
    const stub = stubFetch({});
    renderWithSession(<CalendarPage />, { me: makeMe({ permissions: [] }) });
    expect(screen.getByRole('heading', { name: 'Not available to you' })).toBeInTheDocument();
    expect(stub.calls).toHaveLength(0);
  });
});

describe('P12-T3 — month view', () => {
  const fourOnTheDay = [
    entry({ entryId: 'm1' }),
    entry({ entryId: 'm2', type: 'coaching', title: '1:1 Coaching — Rina Wijaya', start: '11:00', end: '12:00' }),
    entry({ entryId: 'm3', type: 'client', title: 'Client review — Hartono family', start: '14:00', end: '15:00' }),
    entry({ entryId: 'm4', title: 'Quick call', start: '16:00', end: '16:30' }),
    entry({ entryId: 'm5', type: 'task', title: 'Leads follow-up block', date: '2026-10-01', start: '13:00', end: '14:00' }),
    trip({ entryId: 'm6', startsOn: '2026-09-29', endsOn: '2026-09-30' }),
  ];
  const showMonth = (routes: Record<string, StubReply | StubReply[]> = {}) => show({
    [MONTH_READ]: { body: monthRead({ entries: fourOnTheDay }) },
    ...routes,
  });

  it('P12-T3 AC-1 switches to the month, labelled *Sep 2026*, Mon to Sun, a month at a time', async () => {
    const stub = showMonth();
    await grid();
    await userEvent.click(screen.getByRole('button', { name: 'Month' }));
    expect(await screen.findByText('Sep 2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Month' })).toHaveAttribute('aria-pressed', 'true');
    expect(calls(stub, MONTH_READ)[0].url).toMatch(/\?view=month$/);
    for (const name of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) expect(screen.getByText(name)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^\S+, \d{1,2} \S+ 2026$/ })).toHaveLength(35);
    await userEvent.click(screen.getByRole('button', { name: 'Next month' }));
    await waitFor(() => expect(calls(stub, `${MONTH_READ}&date=2026-10-01`)).toHaveLength(1));
    await userEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    await waitFor(() => expect(calls(stub, `${MONTH_READ}&date=2026-08-01`)).toHaveLength(1));
  });

  it('opens on the month from the address, its frame held while the read is out', async () => {
    const stub = show({ [MONTH_READ]: { body: monthRead() } }, AGUS, { view: 'month', date: '2026-09-14' });
    // The toast's live region is always in the page too, so the skeleton is found by what it says.
      expect(screen.getAllByRole('status').some((r) => r.textContent?.includes('Loading the calendar…'))).toBe(true);
    expect(await screen.findByText('Sep 2026')).toBeInTheDocument();
    expect(calls(stub, MONTH_READ)[0].url).toMatch(/\?view=month&date=2026-09-14$/);
  });

  it('P12-T3 AC-2, AC-3 lists a day’s entries by start, three then *+{n} more…*, in the month’s own time', async () => {
    showMonth();
    await grid();
    await userEvent.click(screen.getByRole('button', { name: 'Month' }));
    await screen.findByText('Sep 2026');
    const cell = document.querySelector<HTMLElement>('[data-date="2026-09-28"]')!;
    const lines = within(cell).getAllByRole('listitem').map((li) => li.textContent);
    // P19.1-T3 AC-9 (UI-119): a line reads its title first, then its time.
    expect(lines).toEqual(['Weekly unit standup9-9:30', '1:1 Coaching — Rina Wijaya11-12', 'Client review — Hartono family14-15', '+1 more…']);
    expect(within(cell).getByRole('button', { name: 'Internal meeting: Weekly unit standup, 9-9:30' })).toBeInTheDocument();
    // An adjacent month's day shows its entries; a trip shows on each day it spans, with no time.
    const october = document.querySelector<HTMLElement>('[data-date="2026-10-01"]')!;
    expect(within(october).getByText('Leads follow-up block')).toBeInTheDocument();
    for (const date of ['2026-09-29', '2026-09-30']) {
      const trips = within(document.querySelector<HTMLElement>(`[data-date="${date}"]`)!);
      expect(trips.getByRole('button', { name: 'Travel: Client trip — Surabaya' })).toBeInTheDocument();
    }
  });

  it('P12-T3 AC-6, P19.1-T3 AC-5, AC-9 greys an adjacent month’s day, and circles today in amber from 768px with no tint', async () => {
    showMonth();
    await grid();
    await userEvent.click(screen.getByRole('button', { name: 'Month' }));
    await screen.findByText('Sep 2026');
    const cell = (date: string) => document.querySelector<HTMLElement>(`[data-date="${date}"]`)!;
    const number = (date: string) => document.querySelector(`[data-date="${date}"] > span > span`)!;
    // UI-119: the days outside the month grey — the cell and its number.
    expect(number('2026-08-31').className).toContain('text-muted');
    expect(cell('2026-08-31').className).toContain('bg-hover-row');
    expect(cell('2026-09-15').className).not.toContain('bg-hover-row');
    // UI-117: today is the amber circle behind its number, and the cell is not tinted.
    expect(number('2026-09-28').className).toContain('rounded-full');
    expect(number('2026-09-28').className).toContain('bg-primary');
    expect(cell('2026-09-28').className).not.toMatch(/\bbg-(today|amber)/);
    expect(number('2026-09-15').className).toContain('text-navy');
    expect(screen.getByRole('button', { name: 'Monday, 28 Sep 2026' })).toHaveAttribute('aria-current', 'date');
  });

  it('F4 draws *+{n} more…* as its count alone on a phone, the whole phrase read, and keeps it in its cell', async () => {
    showMonth();
    await grid();
    await userEvent.click(screen.getByRole('button', { name: 'Month' }));
    const more = await screen.findByRole('button', { name: '+1 more…' });
    expect(more).toHaveTextContent('+1 more…');
    expect(more.firstChild!.textContent).toBe('+1');
    const rest = more.querySelector('span')!;
    expect(rest.textContent).toBe(' more…');
    expect(rest.className).toContain('max-sm:sr-only');
    expect(more.className).toContain('max-w-full');
    expect(more.className).toContain('truncate');
    expect(more.closest('li')!.className).toContain('min-w-0');
  });

  describe('P12-T3 AC-4 clicking (D-month)', () => {
    it('a cell opens Week on that day’s week, and *+{n} more…* the week it hides', async () => {
      const stub = showMonth();
      await grid();
      await userEvent.click(screen.getByRole('button', { name: 'Month' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Wednesday, 16 Sep 2026' }));
      await waitFor(() => expect(calls(stub, `${WEEK_READ}&date=2026-09-16`)).toHaveLength(1));
      expect(screen.getByRole('button', { name: 'Week' })).toHaveAttribute('aria-pressed', 'true');
      await userEvent.click(screen.getByRole('button', { name: 'Month' }));
      await userEvent.click(await screen.findByRole('button', { name: '+1 more…' }));
      await waitFor(() => expect(calls(stub, `${WEEK_READ}&date=2026-09-28`)).toHaveLength(1));
    });

    it('a line opens its entry’s detail', async () => {
      showMonth();
      await grid();
      await userEvent.click(screen.getByRole('button', { name: 'Month' }));
      await userEvent.click(await screen.findByRole('button', { name: '1:1 coaching: 1:1 Coaching — Rina Wijaya, 11-12' }));
      expect(await screen.findByRole('dialog', { name: '1:1 Coaching — Rina Wijaya' })).toBeInTheDocument();
    });

    it('P18.7-T8 AC-2 offers compare in Month as in Week (UI-020): the chips stay, and each compared month is a pane of its own, read once', async () => {
      const indahMonth = monthRead({
        subject: { membershipId: 'mem-indah', name: 'Indah Permata', rung: { code: 'AGENT', label: 'Agent' }, phone: null },
        entries: [
          entry({ entryId: 'i-m1', type: 'task', title: 'Prospecting', date: '2026-09-15', organiser: { membershipId: 'mem-indah', name: 'Indah Permata' }, readerIs: 'ancestor' }),
          busy({ date: '2026-09-16' }),
        ],
      });
      const stub = showMonth({
        '/calendar/downline': { body: DOWNLINE },
        'for=mem-indah': { body: weekRead() },
        'view=month&date=2026-09-01&for=mem-indah': { body: indahMonth },
      });
      await grid();
      await userEvent.click(screen.getByRole('button', { name: '+ Compare with downline' }));
      await userEvent.click(await screen.findByRole('button', { name: /Indah Permata/ }));
      await userEvent.keyboard('{Escape}');
      await userEvent.click(screen.getByRole('button', { name: 'Month' }));
      await screen.findByText('Sep 2026');
      // The same controls as the week's: the compare button and the chip chosen.
      expect(screen.getByRole('button', { name: '+ Compare with downline' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Remove Indah Permata' })).toBeInTheDocument();
      // Her month under its head, her entries in full and her busy block as *Busy*, which opens nothing.
      const theirs = await screen.findByRole('region', { name: 'Indah Permata' });
      expect(within(theirs).getByText('Agent')).toBeInTheDocument();
      expect(within(theirs).getByRole('button', { name: 'Task: Prospecting, 9-9:30' })).toBeInTheDocument();
      const busyLine = within(theirs.querySelector<HTMLElement>('[data-date="2026-09-16"]')!).getByText('Busy');
      expect(busyLine.closest('[data-busy]')).toHaveTextContent('Busy13-14');
      expect(busyLine.closest('button')).toBeNull();
      // The reader's own month heads its pane too, as the week's does.
      expect(screen.getByRole('region', { name: 'Agus Santoso' })).toHaveTextContent('AB · You');
      expect(calls(stub, 'view=month&date=2026-09-01&for=mem-indah')).toHaveLength(1);
      // Back in Week, her week again, from its last read.
      await userEvent.click(screen.getByRole('button', { name: 'Week' }));
      expect(await screen.findByRole('region', { name: `Calendar, Indah Permata, ${RANGE}` })).toBeInTheDocument();
      expect(calls(stub, 'view=week&date=2026-09-28&for=mem-indah')).toHaveLength(1);
    });
  });

  it('P12-T3 AC-7 keeps seven columns at any width', async () => {
    showMonth();
    await grid();
    await userEvent.click(screen.getByRole('button', { name: 'Month' }));
    await screen.findByText('Sep 2026');
    expect(document.querySelector('[data-date="2026-09-28"]')!.parentElement!.className).toContain('grid-cols-7');
  });
});

describe('P12-T4 — invitations and the people picker', () => {
  const openNew = async () => {
    await grid();
    await userEvent.click(screen.getByRole('button', { name: '+ New event' }));
    return (await screen.findByRole('dialog', { name: 'New event' }));
  };

  it('P12-T4 AC-1, AC-3 lists the office on focus, grouped relative to the reader, tagged by rung and leader', async () => {
    const stub = show({ '/calendar/people': { body: peoplePage() } });
    const dialog = await openNew();
    const field = within(dialog).getByLabelText('Invite (optional) — anyone in your KPM');
    expect(field).toHaveAttribute('placeholder', 'Search your KPM by name…');
    await userEvent.click(field);
    const heading = await within(dialog).findByText('Your direct unit');
    expect(calls(stub, '/calendar/people')[0].url).toMatch(/\/calendar\/people\?limit=50$/);
    expect(heading).toBeInTheDocument();
    for (const name of ['Your group (AAB teams)', 'Other units in your KPM', 'KPM leadership']) {
      expect(within(dialog).getByText(name)).toBeInTheDocument();
    }
    const tag = (name: string) => within(dialog).getByRole('option', { name: new RegExp(`^${name}`) }).textContent;
    expect(tag('Indah Permata')).toBe('IPIndah PermataAgent');
    expect(tag('Sari Dewi')).toBe('SDSari DewiAAB');
    expect(tag('Rina Wijaya')).toBe('RWRina WijayaAgent · under Sari Dewi');
    expect(tag('Budi Wicaksono')).toBe('BWBudi WicaksonoAB · under Hendra Kusnadi');
    expect(tag('Hendra Kusnadi')).toBe('HKHendra KusnadiAB');
  });

  it('P12-T4 AC-3 takes a direct report from the server’s `direct`, never from a leader’s name matching the reader’s', async () => {
    show({
      '/calendar/people': {
        body: peoplePage([
          // An AAB in Agus's group who reports to him, as the server says.
          person('mem-sari', 'Sari Dewi', 'group', { rung: AAB_RUNG, direct: true }),
          // An agent in his group led by a namesake of his: the same name, somebody else.
          person('mem-dewi', 'Dewi Lestari', 'group', { leaderName: 'Agus Santoso', direct: false }),
        ]),
      },
    });
    const dialog = await openNew();
    await userEvent.click(within(dialog).getByLabelText('Invite (optional) — anyone in your KPM'));
    const tag = async (name: string) => (await within(dialog).findByRole('option', { name: new RegExp(`^${name}`) })).textContent;
    expect(await tag('Sari Dewi')).toBe('SDSari DewiAAB');
    expect(await tag('Dewi Lestari')).toBe('DLDewi LestariAgent · under Agus Santoso');
  });

  it('P12-T4 AC-1 draws an empty group not at all: an Agent sees the last two', async () => {
    show({ '/calendar/people': { body: peoplePage([PEOPLE_OTHER, PEOPLE_LEAD]) } }, RINA);
    const dialog = await openNew();
    await userEvent.click(within(dialog).getByLabelText('Invite (optional) — anyone in your KPM'));
    await within(dialog).findByText('Other units in your KPM');
    expect(within(dialog).queryByText('Your direct unit')).not.toBeInTheDocument();
    expect(within(dialog).queryByText('Your group (AAB teams)')).not.toBeInTheDocument();
  });

  it('P12-T4 AC-1 picks into a chip, keeps the list open without them, searches on the server, and removes', async () => {
    const stub = show({
      '/calendar/people?limit': { body: peoplePage() },
      '/calendar/people?q=zz': { body: peoplePage([]) },
      'POST /calendar/entries': { status: 201, body: entry() },
    });
    const dialog = await openNew();
    const field = within(dialog).getByLabelText('Invite (optional) — anyone in your KPM');
    await userEvent.click(field);
    await userEvent.click(await within(dialog).findByRole('option', { name: /^Indah Permata/ }));
    expect(within(dialog).getByRole('button', { name: 'Remove Indah Permata' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('option', { name: /^Indah Permata/ })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('option', { name: /^Sari Dewi/ })).toBeInTheDocument();
    expect(field).toHaveFocus();
    await userEvent.click(within(dialog).getByRole('option', { name: /^Sari Dewi/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove Sari Dewi' }));
    await userEvent.type(field, 'zz');
    expect(await within(dialog).findByText('No matches.')).toBeInTheDocument();
    expect(calls(stub, '/calendar/people?q=zz')).toHaveLength(1);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save event' }));
    await waitFor(() => expect(calls(stub, '/calendar/entries', 'POST')).toHaveLength(1));
    expect(bodyOf(calls(stub, '/calendar/entries', 'POST')[0]).inviteeIds).toEqual(['mem-indah']);
  });

  it('closes the list on Escape without closing the dialog, and on a press outside it', async () => {
    show({ '/calendar/people': { body: peoplePage() } });
    const dialog = await openNew();
    await userEvent.click(within(dialog).getByLabelText('Invite (optional) — anyone in your KPM'));
    await within(dialog).findByText('Your direct unit');
    await userEvent.keyboard('{Escape}');
    expect(within(dialog).queryByText('Your direct unit')).not.toBeInTheDocument();
    expect(await screen.findByRole('dialog', { name: 'New event' })).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText('Invite (optional) — anyone in your KPM'), 'i');
    await within(dialog).findByText('Your direct unit');
    await userEvent.click(within(dialog).getByLabelText('Title'));
    expect(within(dialog).queryByText('Your direct unit')).not.toBeInTheDocument();
  });

  it('says *Searching…*, and when the list fails, says so with a way to try again', async () => {
    const stub = show({ '/calendar/people': [refusal(500, 'INTERNAL_ERROR'), { body: peoplePage() }] });
    // The first search is held, so the wait can be seen; the stub answers it once released.
    const answer = stub.mock.getMockImplementation()!;
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    const dialog = await openNew();
    stub.mock.mockImplementationOnce(async (url: string, init?: RequestInit) => {
      await held;
      return answer(url, init);
    });
    await userEvent.click(within(dialog).getByLabelText('Invite (optional) — anyone in your KPM'));
    expect(within(dialog).getByText('Searching…')).toBeInTheDocument();
    release();
    expect(await within(dialog).findByText('The list couldn\'t be loaded.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Try again' }));
    expect(await within(dialog).findByText('Your direct unit')).toBeInTheDocument();
  });

  it('loads the next page when the list is scrolled to its foot', async () => {
    const stub = show({
      '/calendar/people?limit': { body: peoplePage(PEOPLE_FIRST, true) },
      '/calendar/people?cursor=c-2': { body: peoplePage([PEOPLE_LEAD]) },
    });
    const dialog = await openNew();
    await userEvent.click(within(dialog).getByLabelText('Invite (optional) — anyone in your KPM'));
    const list = (await within(dialog).findByText('Your direct unit')).closest('[id$="-people"]')!;
    fireEvent.scroll(list);
    expect(await within(dialog).findByRole('option', { name: /^Hendra Kusnadi/ })).toBeInTheDocument();
    expect(calls(stub, '/calendar/people?cursor=c-2&limit=50')).toHaveLength(1);
  });

  const combobox = (dialog: HTMLElement) => within(dialog).getByRole('combobox', { name: 'Invite (optional) — anyone in your KPM' });

  it('m1 is a combobox: ↓ and ↑ reach a person, Enter picks them, and the focus stays in the field', async () => {
    const stub = show({ '/calendar/people': { body: peoplePage() } });
    const dialog = await openNew();
    const field = combobox(dialog);
    expect(field).toHaveAttribute('aria-expanded', 'false');
    expect(field).toHaveAttribute('aria-autocomplete', 'list');
    await userEvent.click(field);
    expect(field).toHaveAttribute('aria-expanded', 'true');
    const list = await within(dialog).findByRole('listbox', { name: 'Invite (optional) — anyone in your KPM' });
    expect(field).toHaveAttribute('aria-controls', list.id);
    const options = within(list).getAllByRole('option');
    expect(options.map((o) => o.tabIndex)).toEqual(options.map(() => -1));
    expect(field).not.toHaveAttribute('aria-activedescendant');

    await userEvent.keyboard('{ArrowDown}');
    expect(field).toHaveAttribute('aria-activedescendant', options[0].id);
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}');
    expect(field).toHaveAttribute('aria-activedescendant', options[1].id);
    expect(options[0]).toHaveAttribute('aria-selected', 'false');
    expect(options[1]).toHaveAccessibleName(/^Sari Dewi/);

    // Enter picks; it does not save the dialog around the field.
    await userEvent.keyboard('{Enter}');
    expect(within(dialog).getByRole('button', { name: 'Remove Sari Dewi' })).toBeInTheDocument();
    expect(calls(stub, '/calendar/entries', 'POST')).toHaveLength(0);
    expect(field).toHaveFocus();
    // The next person takes the place of the one picked.
    expect(field).toHaveAttribute('aria-activedescendant', within(dialog).getByRole('option', { name: /^Rina Wijaya/ }).id);

    await userEvent.keyboard('{Escape}');
    expect(field).toHaveAttribute('aria-expanded', 'false');
    expect(await screen.findByRole('dialog', { name: 'New event' })).toBeInTheDocument();
    // ↓ opens it again; ↑ from nobody reaches the last person.
    await userEvent.keyboard('{ArrowDown}');
    await within(dialog).findByRole('listbox');
    await userEvent.keyboard('{ArrowUp}');
    expect(field).toHaveAttribute('aria-activedescendant', within(dialog).getByRole('option', { name: /^Hendra Kusnadi/ }).id);
  });

  it('m1 closes the list when the focus leaves the field, and not when it moves to a chip’s ✕', async () => {
    show({ '/calendar/people': { body: peoplePage() } });
    const dialog = await openNew();
    const field = combobox(dialog);
    await userEvent.click(field);
    await userEvent.click(await within(dialog).findByRole('option', { name: /^Indah Permata/ }));
    expect(field).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(within(dialog).getByRole('button', { name: 'Remove Indah Permata' })).toHaveFocus();
    expect(within(dialog).getByRole('listbox')).toBeInTheDocument();
    await userEvent.tab();
    expect(field).toHaveFocus();
    await userEvent.tab();
    expect(within(dialog).getByLabelText('Date')).toHaveFocus();
    expect(field).toHaveAttribute('aria-expanded', 'false');
    expect(within(dialog).queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('m1 Escape from the list’s *Try again* closes it, and gives the focus back to the field', async () => {
    show({ '/calendar/people': refusal(500, 'INTERNAL_ERROR') });
    const dialog = await openNew();
    const field = combobox(dialog);
    await userEvent.click(field);
    await within(dialog).findByText('The list couldn\'t be loaded.');
    expect(within(dialog).queryByRole('listbox')).not.toBeInTheDocument();
    await userEvent.tab();
    expect(within(dialog).getByRole('button', { name: 'Try again' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(field).toHaveFocus();
    expect(field).toHaveAttribute('aria-expanded', 'false');
    expect(await screen.findByRole('dialog', { name: 'New event' })).toBeInTheDocument();
  });

  it('m1 ↓ past the last person asks for the next page', async () => {
    const stub = show({
      '/calendar/people?limit': { body: peoplePage(PEOPLE_FIRST, true) },
      '/calendar/people?cursor=c-2': { body: peoplePage([PEOPLE_LEAD]) },
    });
    const dialog = await openNew();
    const field = combobox(dialog);
    await userEvent.click(field);
    await within(dialog).findByRole('option', { name: /^Sari Dewi/ });
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(calls(stub, '/calendar/people?cursor=c-2')).toHaveLength(0);
    await userEvent.keyboard('{ArrowDown}');
    const hendra = await within(dialog).findByRole('option', { name: /^Hendra Kusnadi/ });
    expect(calls(stub, '/calendar/people?cursor=c-2&limit=50')).toHaveLength(1);
    await userEvent.keyboard('{ArrowDown}');
    expect(field).toHaveAttribute('aria-activedescendant', hendra.id);
  });

  it('m6 asks for the next page by itself when everybody on the page is chosen, rather than saying *No matches.*', async () => {
    const stub = show({
      '/calendar/people?limit': { body: peoplePage(PEOPLE_FIRST, true) },
      '/calendar/people?cursor=c-2': { body: peoplePage([PEOPLE_LEAD]) },
    });
    const dialog = await openNew();
    await userEvent.click(combobox(dialog));
    await userEvent.click(await within(dialog).findByRole('option', { name: /^Indah Permata/ }));
    expect(calls(stub, '/calendar/people?cursor=c-2')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('option', { name: /^Sari Dewi/ }));
    expect(await within(dialog).findByRole('option', { name: /^Hendra Kusnadi/ })).toBeInTheDocument();
    expect(within(dialog).queryByText('No matches.')).not.toBeInTheDocument();
    expect(calls(stub, '/calendar/people?cursor=c-2&limit=50')).toHaveLength(1);
  });

  it('marks somebody who can no longer be invited, and says what to do', async () => {
    show({
      '/calendar/people': { body: peoplePage() },
      'POST /calendar/entries': refusal(404, 'NOT_FOUND', { inviteeIds: ['mem-indah'] }),
    });
    const dialog = await openNew();
    await userEvent.click(within(dialog).getByLabelText('Invite (optional) — anyone in your KPM'));
    await userEvent.click(await within(dialog).findByRole('option', { name: /^Indah Permata/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save event' }));
    expect(await within(dialog).findByText('Someone you invited can\'t be invited any more. Remove them and save again.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Remove Indah Permata' }).closest('li')).toHaveAttribute('data-refused');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove Indah Permata' }));
    expect(within(dialog).queryByRole('button', { name: 'Remove Indah Permata' })).not.toBeInTheDocument();
  });

  describe('WCAG 2.4.3 removing a chip keeps the focus in the dialog, never on the page behind it', () => {
    // Each name picked into a chip, in order, and the list closed: the focus is back in the field.
    const withChips = async (names: string[]) => {
      show({ '/calendar/people': { body: peoplePage() } });
      const dialog = await openNew();
      const field = combobox(dialog);
      await userEvent.click(field);
      for (const name of names) {
        await userEvent.click(await within(dialog).findByRole('option', { name: new RegExp(`^${name}`) }));
      }
      await userEvent.keyboard('{Escape}');
      expect(field).toHaveFocus();
      return { dialog, field };
    };
    const remover = (dialog: HTMLElement, name: string) => within(dialog).getByRole('button', { name: `Remove ${name}` });

    it('hands it to the next chip’s ✕ when a middle chip is removed', async () => {
      const { dialog } = await withChips(['Indah Permata', 'Sari Dewi', 'Rina Wijaya']);
      await userEvent.tab({ shift: true });
      await userEvent.tab({ shift: true });
      expect(remover(dialog, 'Sari Dewi')).toHaveFocus();
      await userEvent.keyboard('{Enter}');
      expect(within(dialog).queryByRole('button', { name: 'Remove Sari Dewi' })).not.toBeInTheDocument();
      expect(remover(dialog, 'Rina Wijaya')).toHaveFocus();
      expect(await screen.findByRole('dialog', { name: 'New event' })).toBeInTheDocument();
    });

    it('hands it to the previous chip’s ✕ when the last chip is removed', async () => {
      const { dialog } = await withChips(['Indah Permata', 'Sari Dewi']);
      await userEvent.tab({ shift: true });
      expect(remover(dialog, 'Sari Dewi')).toHaveFocus();
      await userEvent.keyboard('{Enter}');
      expect(within(dialog).queryByRole('button', { name: 'Remove Sari Dewi' })).not.toBeInTheDocument();
      expect(remover(dialog, 'Indah Permata')).toHaveFocus();
    });

    it('hands it to the field, without opening the list, when the only chip is removed', async () => {
      const { dialog, field } = await withChips(['Indah Permata']);
      await userEvent.tab({ shift: true });
      expect(remover(dialog, 'Indah Permata')).toHaveFocus();
      await userEvent.keyboard('{Enter}');
      expect(within(dialog).queryByRole('button', { name: /^Remove / })).not.toBeInTheDocument();
      expect(field).toHaveFocus();
      expect(field).toHaveAttribute('aria-expanded', 'false');
      expect(within(dialog).queryByRole('listbox')).not.toBeInTheDocument();
      // The quiet focus is spent: the next focus the reader gives the field opens the list as before.
      await userEvent.tab({ shift: true });
      await userEvent.tab();
      expect(await within(dialog).findByRole('listbox')).toBeInTheDocument();
    });
  });

  it('P12-T4 AC-4 names a pending invitation as waiting for the reader’s answer', async () => {
    show({ [WEEK_READ]: { body: weekRead({ entries: [entry({ readerIs: 'invitee', myAnswer: 'pending' })] }) } });
    await grid();
    expect(screen.getByRole('button', { name: 'Internal meeting: Weekly unit standup, 09:00–09:30, waiting for your answer' })).toBeInTheDocument();
  });

  describe('P12-T4 AC-5 answering (ADR-0097)', () => {
    const invited = entry({
      readerIs: 'invitee',
      myAnswer: 'pending',
      organiser: { membershipId: 'mem-sari', name: 'Sari Dewi' },
      invitees: [{ membershipId: 'mem-agus', name: 'Agus Santoso', placed: false, readerCoaches: false }],
    });

    it('P19.34-T1 AC-1 asks Decline | Attending side by side (Tolak | Hadir), the organiser’s chip first, the reader’s own answer on theirs', async () => {
      show({ [WEEK_READ]: { body: weekRead({ entries: [invited] }) } });
      await grid();
      await userEvent.click(screen.getByRole('button', { name: /^Internal meeting: Weekly unit standup/ }));
      const dialog = await screen.findByRole('dialog', { name: 'Weekly unit standup' });
      expect(within(dialog).getAllByRole('button').map((b) => b.textContent)).toEqual(['★Organiser', 'Decline', 'Attending']);
      const [first, second] = within(dialog).getAllByRole('listitem');
      expect(first).toHaveTextContent(/^SDSari Dewi/);
      expect(within(first).getByRole('button', { name: 'Organiser' })).toBeInTheDocument();
      expect(second).toHaveTextContent('Agus Santoso');
      expect(within(dialog).getByRole('button', { name: 'Attending' })).toHaveAttribute('aria-pressed', 'false');
    });

    it('P19.34-T1 AC-1 an answered invitation offers Change answer, which asks again', async () => {
      show({ [WEEK_READ]: { body: weekRead({ entries: [{ ...invited, myAnswer: 'accepted' }] }) } });
      await grid();
      await userEvent.click(screen.getByRole('button', { name: /^Internal meeting: Weekly unit standup/ }));
      const dialog = await screen.findByRole('dialog', { name: 'Weekly unit standup' });
      expect(within(dialog).getAllByRole('button').map((b) => b.textContent)).toEqual(['★Organiser', 'Change answer', 'Close']);
      await userEvent.click(within(dialog).getByRole('button', { name: 'Change answer' }));
      expect(within(dialog).getByRole('button', { name: /Attending/ })).toHaveAttribute('aria-pressed', 'true');
      expect(within(dialog).getByRole('button', { name: 'Decline' })).toHaveAttribute('aria-pressed', 'false');
    });

    it('P19.34-T1 AC-1 draws a pending invitation hatched and a declined one faded and struck, with no badge', async () => {
      show({ [WEEK_READ]: { body: weekRead({ entries: [invited, { ...invited, entryId: 'e-no', title: 'Unit meeting', myAnswer: 'declined' }] }) } });
      await grid();
      expect(screen.getByRole('button', { name: /Weekly unit standup.*waiting for your answer/ }).className).toContain('outline-dashed');
      const declined = screen.getByRole('button', { name: /Unit meeting.*declined/ });
      expect(declined.className).toContain('line-through');
      expect(declined.className).toContain('opacity-55');
    });

    it('after an answer the detail closes, a toast says what changed, the grid reads again and the badge is told (the product owner’s walk, 2026-10-03)', async () => {
      const stub = show({
        [WEEK_READ]: { body: weekRead({ entries: [invited] }) },
        'POST /calendar/entries/e-standup/answer': ({ body }) => ({ body: { ...invited, myAnswer: (body as { answer: string }).answer } }),
      });
      const heard = vi.fn();
      window.addEventListener('agencyboost:inbox-changed', heard);
      try {
        await grid();
        const reads = () => calls(stub, '/calendar/entries?', 'GET').length;
        const before = reads();

        await userEvent.click(screen.getByRole('button', { name: /^Internal meeting: Weekly unit standup/ }));
        await userEvent.click(within(await screen.findByRole('dialog', { name: 'Weekly unit standup' })).getByRole('button', { name: 'Attending' }));
        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Weekly unit standup' })).not.toBeInTheDocument());
        expect(bodyOf(calls(stub, '/answer', 'POST')[0])).toEqual({ answer: 'accepted' });
        expect(await screen.findByText('Invitation accepted.')).toBeInTheDocument();
        expect(heard).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(reads()).toBeGreaterThan(before));

        await userEvent.click(screen.getByRole('button', { name: /^Internal meeting: Weekly unit standup/ }));
        // Answered: *Ubah jawaban* first, then the two answers again (P19.34-T1).
        const again = await screen.findByRole('dialog', { name: 'Weekly unit standup' });
        if (within(again).queryByRole('button', { name: 'Change answer' })) {
          await userEvent.click(within(again).getByRole('button', { name: 'Change answer' }));
        }
        await userEvent.click(within(again).getByRole('button', { name: 'Decline' }));
        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Weekly unit standup' })).not.toBeInTheDocument());
        expect(bodyOf(calls(stub, '/answer', 'POST')[1])).toEqual({ answer: 'declined' });
        expect(await screen.findByText('Invitation declined.')).toBeInTheDocument();
        expect(heard).toHaveBeenCalledTimes(2);
      } finally {
        window.removeEventListener('agencyboost:inbox-changed', heard);
      }
    });

    it('shows a refused answer in the dialog', async () => {
      show({
        [WEEK_READ]: { body: weekRead({ entries: [invited] }) },
        'POST /calendar/entries/e-standup/answer': refusal(404, 'NOT_FOUND'),
      });
      await grid();
      await userEvent.click(screen.getByRole('button', { name: /^Internal meeting: Weekly unit standup/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Decline' }));
      expect(await screen.findByText('Refused: NOT_FOUND')).toBeInTheDocument();
    });

    it('P19.34-T1 AC-1 writes each invitee’s answer on the organiser’s chips — Attending, Not answered yet, Declined — the placed member’s too', async () => {
      show({
        [WEEK_READ]: {
          body: weekRead({
            entries: [entry({
              invitees: [
                { membershipId: 'mem-indah', name: 'Indah Permata', placed: false, answer: 'accepted', readerCoaches: false },
                { membershipId: 'mem-sari', name: 'Sari Dewi', placed: false, answer: 'pending', readerCoaches: false },
                { membershipId: 'mem-rina', name: 'Rina Wijaya', placed: false, answer: 'declined', readerCoaches: false },
                { membershipId: 'mem-arief', name: 'Arief Nugroho', placed: true, readerCoaches: false },
              ],
            })],
          }),
        },
      });
      await grid();
      await userEvent.click(standup());
      const dialog = await screen.findByRole('dialog', { name: 'Weekly unit standup' });
      const chip = (name: string) => within(dialog).getByText(name).closest('li')!;
      expect(chip('Indah Permata')).toHaveTextContent('Attending');
      expect(chip('Sari Dewi')).toHaveTextContent('Not answered yet');
      expect(chip('Rina Wijaya')).toHaveTextContent('Declined');
      // A placed member with no answer on the row (before migration 0080) reads as not answered.
      expect(chip('Arief Nugroho')).toHaveTextContent('Arief Nugroho, time placed by the organiserNot answered yet');
    });
  });

  it('P12-T4 AC-7 opens a notice’s entry on its week, with its detail', async () => {
    const stub = show({
      'GET /calendar/entries/e-9': { body: entry({ entryId: 'e-9', title: 'Goal review — Q4 planning', date: '2026-09-30' }) },
    }, AGUS, { entry: 'e-9', date: '2026-09-29' });
    expect(await screen.findByRole('dialog', { name: 'Goal review — Q4 planning' })).toBeInTheDocument();
    await waitFor(() => expect(calls(stub, `${WEEK_READ}&date=2026-09-30`)).toHaveLength(1));
  });

  it('P12-T4 AC-7 opens the notice’s week, and says the entry is gone, when it no longer reads', async () => {
    const stub = show({ 'GET /calendar/entries/e-9': refusal(404, 'NOT_FOUND') }, AGUS, { entry: 'e-9', date: '2026-10-02' });
    expect(await screen.findByText('This entry isn\'t on your calendar any more.')).toBeInTheDocument();
    await waitFor(() => expect(calls(stub, `${WEEK_READ}&date=2026-10-02`)).toHaveLength(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the notice’s week, and shows the refusal, when the entry’s read fails another way', async () => {
    show({ 'GET /calendar/entries/e-9': refusal(500, 'INTERNAL_ERROR') }, AGUS, { entry: 'e-9', date: 'not-a-date' });
    expect(await screen.findByText('Refused: INTERNAL_ERROR')).toBeInTheDocument();
    await grid();
  });
});

const PEOPLE_FIRST = peoplePage().items.slice(0, 2);
const PEOPLE_OTHER = peoplePage().items[3];
const PEOPLE_LEAD = peoplePage().items[4];

describe('P12-T5 — compare and Block time', () => {
  const COMPARED = `${WEEK_READ}&date=2026-09-28&for=`;
  const indahWeek = weekRead({
    subject: { membershipId: 'mem-indah', name: 'Indah Permata', rung: { code: 'AGENT', label: 'Agent' }, phone: null },
    entries: [
      entry({ entryId: 'i-1', type: 'task', title: 'Prospecting', organiser: { membershipId: 'mem-indah', name: 'Indah Permata' }, readerIs: 'ancestor', date: '2026-09-29' }),
      busy(),
      busy({ allDay: true, date: null, start: null, end: null, startsOn: '2026-10-02', endsOn: '2026-10-02' }),
    ],
  });
  const showCompare = (routes: Record<string, StubReply | StubReply[]> = {}, me = AGUS) => show({
    '/calendar/downline': { body: DOWNLINE },
    [`${COMPARED}mem-indah`]: { body: indahWeek },
    [`${COMPARED}mem-sari`]: { body: weekRead({ subject: { membershipId: 'mem-sari', name: 'Sari Dewi', rung: { code: 'AAB', label: 'Associate Agency Builder' }, phone: null }, entries: [] }) },
    [`${COMPARED}mem-rina`]: { body: weekRead({ entries: [] }) },
    ...routes,
  }, me);

  const openPopover = async () => {
    await grid();
    await userEvent.click(screen.getByRole('button', { name: '+ Compare with downline' }));
    return screen.getByPlaceholderText('Search your downline…');
  };

  it('P12-T5 AC-1 draws the bar verbatim, and no compare for somebody who leads nobody', async () => {
    showCompare();
    await grid();
    expect(screen.getByText('Viewing:')).toBeInTheDocument();
    expect(screen.getByText('My Calendar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Compare with downline' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('P12-T5 AC-1 keeps *Viewing:* and *My Calendar* for an Agent, with nothing to add', async () => {
    show({ [WEEK_READ]: { body: weekRead() } }, RINA);
    await grid();
    expect(screen.getByText('My Calendar')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ Compare with downline' })).not.toBeInTheDocument();
  });

  it('P12-T5 AC-2 lists everyone the reader coaches, an AAB’s agents after their AAB, and filters by name', async () => {
    showCompare();
    const search = await openPopover();
    expect(search).toHaveFocus();
    await screen.findByText('Direct unit');
    expect(screen.getByText('AAB & their teams (group)')).toBeInTheDocument();
    const rows = screen.getAllByRole('button', { name: /Permata|Dewi|Wijaya/ }).map((b) => b.textContent);
    expect(rows).toEqual(['IPIndah PermataAgent', 'SDSari DewiAAB', 'RWRina WijayaAgent · under Sari Dewi']);
    await userEvent.type(search, 'zz');
    expect(screen.getByText('No matches.')).toBeInTheDocument();
    await userEvent.clear(search);
    await userEvent.type(search, 'RIN');
    expect(screen.getByRole('button', { name: /Rina Wijaya/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Indah Permata/ })).not.toBeInTheDocument();
  });

  it('P12-T5 AC-2 marks somebody added, stays open after a pick, and at two disables everybody', async () => {
    showCompare();
    await openPopover();
    await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
    const added = screen.getByRole('button', { name: /^Indah Permata/ });
    expect(added).toBeDisabled();
    expect(added).toHaveTextContent('Agent · added ✓');
    await userEvent.click(screen.getByRole('button', { name: /^Sari Dewi/ }));
    expect(screen.getByText('You\'re comparing 2 people already — remove one below to add another.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Rina Wijaya/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remove Indah Permata' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Sari Dewi' })).toBeInTheDocument();
  });

  it('P12-T5 AC-2 closes on Escape, giving the focus back, and on a press outside it', async () => {
    showCompare();
    await openPopover();
    await screen.findByText('Direct unit');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByPlaceholderText('Search your downline…')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Compare with downline' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: '+ Compare with downline' }));
    await screen.findByText('Direct unit');
    await userEvent.click(screen.getByText('Viewing:'));
    expect(screen.queryByPlaceholderText('Search your downline…')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '+ Compare with downline' }));
    await userEvent.click(screen.getByRole('button', { name: '+ Compare with downline' }));
    expect(screen.queryByPlaceholderText('Search your downline…')).not.toBeInTheDocument();
  });

  it('says when the list could not be loaded, and tries again', async () => {
    showCompare({ '/calendar/downline': [refusal(500, 'INTERNAL_ERROR'), { body: DOWNLINE }] });
    await openPopover();
    expect(await screen.findByText('The list couldn\'t be loaded.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Direct unit')).toBeInTheDocument();
  });

  it('P12-T5 AC-3, AC-4 draws the member’s week beside the reader’s: their entries, busy blocks, hours when stacked', async () => {
    const stub = showCompare();
    await openPopover();
    await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
    const theirs = await screen.findByRole('region', { name: `Calendar, Indah Permata, ${RANGE}` });
    expect(calls(stub, `${COMPARED}mem-indah`)).toHaveLength(1);
    const pane = theirs.closest('section')!;
    expect(within(pane).getByText('Agent')).toBeInTheDocument();
    expect(within(pane).getByRole('button', { name: 'Task: Prospecting, 09:00–09:30' })).toBeInTheDocument();
    const busyBlock = within(theirs).getByText('Busy').parentElement!;
    expect(busyBlock.tagName).toBe('DIV');
    expect(busyBlock).toHaveTextContent('Busy, 13:00–14:00');
    expect(within(pane).getAllByText('Busy')).toHaveLength(2);
    // Every stacked pane draws its own hours (contradiction 8): the gutter shows below 980px.
    expect(within(theirs).getByText('07:00').parentElement!.className).toContain('max-[979.98px]:block');
    // P19.1-T3 AC-4: an hour before now, as the reader's own.
    expect(theirs.scrollTop).toBe(8 * HOUR_PX);
  });

  it('P12-T5 AC-4 opens a downline’s entry with Close alone', async () => {
    showCompare();
    await openPopover();
    await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Task: Prospecting, 09:00–09:30' }));
    const dialog = await screen.findByRole('dialog', { name: 'Prospecting' });
    expect(within(dialog).getAllByRole('button').map((b) => b.textContent)).toEqual(['★Organiser', 'Close']);
  });

  it('P12-T5 AC-3 moves every pane together, and back to an hour before now when somebody is removed (P19.1-T3 AC-4)', async () => {
    showCompare();
    await openPopover();
    await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
    const theirs = await screen.findByRole('region', { name: `Calendar, Indah Permata, ${RANGE}` });
    const mine = await grid();
    mine.scrollTop = 800;
    fireEvent.scroll(mine);
    expect(theirs.scrollTop).toBe(800);
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Remove Indah Permata' }));
    expect(mine.scrollTop).toBe(8 * HOUR_PX);
    expect(screen.queryByRole('region', { name: `Calendar, Indah Permata, ${RANGE}` })).not.toBeInTheDocument();
  });

  it('P12-T5 AC-5 takes somebody the read now refuses out of the bar, and says so', async () => {
    showCompare({ [`${COMPARED}mem-indah`]: refusal(404, 'NOT_FOUND') });
    await openPopover();
    await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
    expect(await screen.findAllByText('You can no longer view Indah Permata\'s calendar.')).not.toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Remove Indah Permata' })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByText('You can no longer view Indah Permata\'s calendar.')).not.toBeInTheDocument();
  });

  it('shows a compared pane’s failure in its own frame, with a way to try again', async () => {
    showCompare({ [`${COMPARED}mem-indah`]: [refusal(500, 'INTERNAL_ERROR'), { body: indahWeek }] });
    await openPopover();
    await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
    expect(await screen.findByText('The calendar couldn\'t be loaded.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('region', { name: `Calendar, Indah Permata, ${RANGE}` })).toBeInTheDocument();
  });

  /*
   * Every read of a compared pane writes an audit entry on the server, so a pane is read when what it
   * shows changes — its week, its person, or a write of the reader's that touched them — and never
   * because the reader's own calendar read again.
   */
  describe('D-audit: a compared pane reads again only when what it shows changes', () => {
    const NEXT = ['2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09', '2026-10-10', '2026-10-11'];
    const nextWeek = (over: Partial<CalendarRead> = {}) => weekRead({
      from: NEXT[0], to: NEXT[6], days: NEXT.map((date) => ({ date, inPeriod: true })),
      previous: '2026-09-28', next: '2026-10-12', entries: [], ...over,
    });
    const SARI = { membershipId: 'mem-sari', name: 'Sari Dewi', rung: { code: 'AAB', label: 'Associate Agency Builder' }, phone: null };
    const INDAH = { membershipId: 'mem-indah', name: 'Indah Permata', rung: { code: 'AGENT', label: 'Agent' }, phone: null };
    const reads = (stub: ReturnType<typeof stubFetch>, who: string, date = '2026-09-28') =>
      stub.calls.filter((c) => c.url.endsWith(`view=week&date=${date}&for=${who}`));
    const own = (stub: ReturnType<typeof stubFetch>, date: string) =>
      stub.calls.filter((c) => c.url.endsWith(`view=week&date=${date}`));
    const invitee = (membershipId: string, name: string) => ({ membershipId, name, placed: false, answer: 'pending' as const, readerCoaches: false });

    /** Indah and Sari side by side with the reader, each read once. */
    const compareBoth = async (stub: ReturnType<typeof stubFetch>) => {
      await openPopover();
      await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
      await userEvent.click(screen.getByRole('button', { name: /^Sari Dewi/ }));
      await userEvent.keyboard('{Escape}');
      await screen.findByRole('region', { name: `Calendar, Indah Permata, ${RANGE}` });
      await screen.findByRole('region', { name: `Calendar, Sari Dewi, ${RANGE}` });
      expect(reads(stub, 'mem-indah')).toHaveLength(1);
      expect(reads(stub, 'mem-sari')).toHaveLength(1);
    };

    it('reads no compared pane again when the reader saves their own entry, or answers one', async () => {
      const invited = entry({
        entryId: 'e-invited', title: 'Agency kickoff', readerIs: 'invitee', myAnswer: 'pending', date: '2026-10-01',
        organiser: { membershipId: 'mem-hendra', name: 'Hendra Kusnadi' },
        invitees: [{ membershipId: 'mem-agus', name: 'Agus Santoso', placed: false, readerCoaches: false }],
      });
      const mine = entry({ entryId: 'e-new', title: 'Call list', date: '2026-09-30', start: '10:00', end: '10:30' });
      const stub = showCompare({
        [WEEK_READ]: { body: weekRead({ entries: [invited] }) },
        [`${WEEK_READ}&date=2026-09-30`]: { body: weekRead({ entries: [invited, mine] }) },
        'POST /calendar/entries': { status: 201, body: mine },
        'POST /calendar/entries/e-invited/answer': { body: { ...invited, myAnswer: 'accepted' } },
      });
      await compareBoth(stub);

      await userEvent.click(screen.getByRole('button', { name: '+ New event' }));
      await userEvent.type(screen.getByLabelText('Title'), 'Call list');
      fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-09-30' } });
      await userEvent.click(screen.getByRole('button', { name: 'Save event' }));
      // The reader's own week has read again and drawn the entry: their calendar alone.
      expect(await within(await grid()).findByRole('button', { name: /^Internal meeting: Call list/ })).toBeInTheDocument();
      expect(own(stub, '2026-09-30')).toHaveLength(1);
      expect(reads(stub, 'mem-indah')).toHaveLength(1);
      expect(reads(stub, 'mem-sari')).toHaveLength(1);

      await userEvent.click(within(await grid()).getByRole('button', { name: /^Internal meeting: Agency kickoff/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Attending' }));
      await waitFor(() => expect(own(stub, '2026-09-30')).toHaveLength(2));
      await act(async () => {});
      expect(reads(stub, 'mem-indah')).toHaveLength(1);
      expect(reads(stub, 'mem-sari')).toHaveLength(1);
    });

    it('‹ and › read each compared pane once, for the week the server named', async () => {
      const stub = showCompare({
        [`${WEEK_READ}&date=2026-10-05`]: { body: nextWeek() },
        [`${WEEK_READ}&date=2026-10-05&for=mem-indah`]: { body: nextWeek({ subject: INDAH }) },
        [`${WEEK_READ}&date=2026-10-05&for=mem-sari`]: { body: nextWeek({ subject: SARI }) },
      });
      await compareBoth(stub);

      await userEvent.click(screen.getByRole('button', { name: 'Next week' }));
      await screen.findByRole('region', { name: 'Calendar, Indah Permata, 5 – 11 Oct 2026' });
      await screen.findByRole('region', { name: 'Calendar, Sari Dewi, 5 – 11 Oct 2026' });
      await act(async () => {});
      expect(reads(stub, 'mem-indah', '2026-10-05')).toHaveLength(1);
      expect(reads(stub, 'mem-sari', '2026-10-05')).toHaveLength(1);
      // Not the week left behind, read again on the way out.
      expect(reads(stub, 'mem-indah')).toHaveLength(1);
      expect(reads(stub, 'mem-sari')).toHaveLength(1);

      await userEvent.click(screen.getByRole('button', { name: 'Previous week' }));
      await waitFor(() => expect(reads(stub, 'mem-indah')).toHaveLength(2));
      await waitFor(() => expect(reads(stub, 'mem-sari')).toHaveLength(2));
      await screen.findByRole('region', { name: `Calendar, Indah Permata, ${RANGE}` });
      await act(async () => {});
      expect(reads(stub, 'mem-indah')).toHaveLength(2);
      expect(reads(stub, 'mem-sari')).toHaveLength(2);
      expect(reads(stub, 'mem-indah', '2026-10-05')).toHaveLength(1);
    });

    it('reads again, once, the pane of the member a block is placed on, and nobody else’s', async () => {
      const blocked = entry({
        entryId: 'e-block', type: 'coaching', title: '1:1 with Indah Permata', start: '10:00', end: '10:30',
        invitees: [{ membershipId: 'mem-indah', name: 'Indah Permata', placed: true, readerCoaches: true }],
      });
      const stub = showCompare({ 'POST /calendar/blocks': { status: 201, body: blocked } });
      await compareBoth(stub);

      await userEvent.click(screen.getByRole('button', { name: PILL_INDAH }));
      await userEvent.click(screen.getByRole('button', { name: 'Save event' }));
      await waitFor(() => expect(reads(stub, 'mem-indah')).toHaveLength(2));
      await waitFor(() => expect(own(stub, '2026-09-28')).toHaveLength(1));
      await act(async () => {});
      expect(reads(stub, 'mem-indah')).toHaveLength(2);
      expect(reads(stub, 'mem-sari')).toHaveLength(1);
    });

    it('reads again the pane of somebody an edit takes off an entry, and of somebody on an entry deleted', async () => {
      const review = entry({ entryId: 'e-review', title: 'Unit review', invitees: [invitee('mem-sari', 'Sari Dewi')] });
      const visit = entry({
        entryId: 'e-visit', type: 'client', title: 'Field visit', date: '2026-09-29', start: '13:00', end: '14:00',
        invitees: [invitee('mem-indah', 'Indah Permata')],
      });
      const stub = showCompare({
        [WEEK_READ]: { body: weekRead({ entries: [review, visit] }) },
        'PATCH /calendar/entries/e-review': { body: { ...review, version: 2, invitees: [] } },
        'DELETE /calendar/entries/e-visit': { body: { entryId: 'e-visit', deletedAt: '2026-09-28T03:00:00.000Z' } },
      });
      await compareBoth(stub);

      await userEvent.click(within(await grid()).getByRole('button', { name: /^Internal meeting: Unit review/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
      const dialog = await screen.findByRole('dialog', { name: 'Edit event' });
      await userEvent.click(within(dialog).getByRole('button', { name: 'Remove Sari Dewi' }));
      await userEvent.click(within(dialog).getByRole('button', { name: 'Save event' }));
      // Sari is no longer on it, so it left her calendar: her pane reads again. Indah's does not.
      await waitFor(() => expect(reads(stub, 'mem-sari')).toHaveLength(2));
      await act(async () => {});
      expect(reads(stub, 'mem-indah')).toHaveLength(1);

      await userEvent.click(within(await grid()).getByRole('button', { name: /^Client meeting: Field visit/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
      await userEvent.click(within(await screen.findByRole('dialog', { name: 'Delete this event?' })).getByRole('button', { name: 'Delete' }));
      await waitFor(() => expect(reads(stub, 'mem-indah')).toHaveLength(2));
      await act(async () => {});
      expect(reads(stub, 'mem-sari')).toHaveLength(2);
    });

    it('reads a touched pane once, for the week the grid lands on, when the write also moves the grid', async () => {
      const review = entry({ entryId: 'e-review', title: 'Unit review', invitees: [invitee('mem-sari', 'Sari Dewi')] });
      const moved = { ...review, version: 2, date: '2026-10-06' };
      const stub = showCompare({
        [WEEK_READ]: { body: weekRead({ entries: [review] }) },
        'PATCH /calendar/entries/e-review': { body: moved },
        [`${WEEK_READ}&date=2026-10-06`]: { body: nextWeek({ entries: [moved] }) },
        [`${WEEK_READ}&date=2026-10-05&for=mem-indah`]: { body: nextWeek({ subject: INDAH }) },
        [`${WEEK_READ}&date=2026-10-05&for=mem-sari`]: { body: nextWeek({ subject: SARI }) },
      });
      await compareBoth(stub);

      await userEvent.click(within(await grid()).getByRole('button', { name: /^Internal meeting: Unit review/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
      fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-10-06' } });
      await userEvent.click(screen.getByRole('button', { name: 'Save event' }));
      await screen.findByRole('region', { name: 'Calendar, Sari Dewi, 5 – 11 Oct 2026' });
      await screen.findByRole('region', { name: 'Calendar, Indah Permata, 5 – 11 Oct 2026' });
      await act(async () => {});
      // Sari's week is read once, where the grid went; the week it left is not read on the way out.
      expect(reads(stub, 'mem-sari', '2026-10-05')).toHaveLength(1);
      expect(reads(stub, 'mem-sari')).toHaveLength(1);
      expect(reads(stub, 'mem-indah', '2026-10-05')).toHaveLength(1);
      expect(reads(stub, 'mem-indah')).toHaveLength(1);
    });

    it('draws the pane again from its last read, back from Month, and reads afresh somebody compared again', async () => {
      const stub = showCompare({ [MONTH_READ]: { body: monthRead() } });
      await compareBoth(stub);

      await userEvent.click(screen.getByRole('button', { name: 'Month' }));
      await screen.findByText('Sep 2026');
      // P18.7-T8 AC-2: Month compares too, so each person's month is read — once — for the month shown.
      await waitFor(() => expect(stub.calls.filter((c) => c.url.endsWith('view=month&date=2026-09-01&for=mem-indah'))).toHaveLength(1));
      await userEvent.click(screen.getByRole('button', { name: 'Week' }));
      expect(await screen.findByRole('region', { name: `Calendar, Indah Permata, ${RANGE}` })).toBeInTheDocument();
      await act(async () => {});
      expect(reads(stub, 'mem-indah')).toHaveLength(1);
      expect(reads(stub, 'mem-sari')).toHaveLength(1);
      expect(stub.calls.filter((c) => c.url.endsWith('view=month&date=2026-09-01&for=mem-sari'))).toHaveLength(1);

      await userEvent.click(screen.getByRole('button', { name: 'Remove Indah Permata' }));
      await openPopover();
      await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
      await waitFor(() => expect(reads(stub, 'mem-indah')).toHaveLength(2));
      expect(reads(stub, 'mem-sari')).toHaveLength(1);
    });

    it('moves a compared pane’s today on at midnight from the reader’s read, without reading it again', async () => {
      // `clearInterval` too, so each query's polling stops with it rather than ticking through the minute.
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
      const stub = showCompare({
        [WEEK_READ]: [
          { body: weekRead({ now: { at: '2026-09-28T16:59:00.000Z', minute: 1439 } }) },
          { body: weekRead({ today: '2026-09-29', now: { at: '2026-09-28T17:00:00.000Z', minute: 0 } }) },
        ],
      });
      await openPopover();
      await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
      await userEvent.keyboard('{Escape}');
      const theirs = await screen.findByRole('region', { name: `Calendar, Indah Permata, ${RANGE}` });
      const nowIn = (name: string) => within(theirs).getByRole('group', { name }).querySelector('[data-now]');
      expect(nowIn('Monday, 28 Sep 2026')).not.toBeNull();

      await act(async () => { vi.advanceTimersByTime(60_000); });
      await waitFor(() => expect(calls(stub, WEEK_READ).filter((c) => !c.url.includes('for='))).toHaveLength(2));
      await waitFor(() => expect(nowIn('Tuesday, 29 Sep 2026')).not.toBeNull());
      expect(nowIn('Monday, 28 Sep 2026')).toBeNull();
      expect(reads(stub, 'mem-indah')).toHaveLength(1);
    });
  });

  describe('P12-T5 AC-6 Block time (ADR-0098, D-block-key)', () => {
    const blocked = entry({
      entryId: 'e-block', type: 'coaching', title: '1:1 with Indah Permata', start: '10:00', end: '10:30',
      invitees: [{ membershipId: 'mem-indah', name: 'Indah Permata', placed: true, readerCoaches: true }],
    });

    it('opens from the pill as a button, at the next half hour of today, preset and placed', async () => {
      const stub = showCompare({ 'POST /calendar/blocks': { status: 201, body: blocked } });
      await openPopover();
      await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
      await userEvent.keyboard('{Escape}');
      const pill = await screen.findByRole('button', { name: PILL_INDAH });
      expect(pill).toHaveTextContent('Drag to block');
      await userEvent.click(pill);
      const dialog = await screen.findByRole('dialog', { name: 'Block time — Indah Permata' });
      expect(dialog).toHaveAccessibleDescription('This goes straight onto their calendar — no approval needed, they\'ll just see it appear.');
      expect(within(dialog).getByText('Indah Permata', { selector: 'strong' }).parentElement).toHaveTextContent('Inviting Indah Permata to this slot');
      expect(dialog).not.toHaveTextContent(/request to accept/);
      expect(within(dialog).getByLabelText('Title')).toHaveValue('1:1 with Indah Permata');
      expect(within(dialog).getByRole('button', { name: '1:1 coaching' })).toHaveAttribute('aria-pressed', 'true');
      expect(within(dialog).getByLabelText('Date')).toHaveValue('2026-09-28');
      expect(within(dialog).getByLabelText('Start')).toHaveValue('10:00');
      expect(within(dialog).getByLabelText('End')).toHaveValue('10:30');
      expect(within(dialog).queryByRole('button', { name: 'Remove Indah Permata' })).not.toBeInTheDocument();
      await userEvent.click(within(dialog).getByRole('button', { name: 'Save event' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(bodyOf(calls(stub, '/calendar/blocks', 'POST')[0])).toEqual({
        membershipId: 'mem-indah', type: 'coaching', title: '1:1 with Indah Permata', notes: '',
        date: '2026-09-28', start: '10:00', end: '10:30', inviteeIds: [],
      });
    });

    it('opens from a tap on the member’s pane', async () => {
      showCompare();
      await openPopover();
      await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
      await userEvent.keyboard('{Escape}');
      const theirs = await screen.findByRole('region', { name: `Calendar, Indah Permata, ${RANGE}` });
      tap(within(theirs).getByRole('group', { name: 'Friday, 2 Oct 2026' }), 15 * 60);
      expect(await screen.findByRole('dialog', { name: 'Block time — Indah Permata' })).toBeInTheDocument();
      expect(screen.getByLabelText('Date')).toHaveValue('2026-10-02');
      expect(screen.getByLabelText('Start')).toHaveValue('15:00');
    });

    it('P19.34-T1 AC-1 lets the member a block was placed on answer it — hatched until they do (ADR-0293 §1)', async () => {
      show({
        [WEEK_READ]: {
          body: weekRead({
            entries: [{ ...blocked, readerIs: 'placed', myAnswer: 'pending', organiser: { membershipId: 'mem-agus', name: 'Agus Santoso' } }],
          }),
        },
      }, RINA);
      await grid();
      const block = screen.getByRole('button', { name: '1:1 coaching: 1:1 with Indah Permata, 10:00–10:30, waiting for your answer' });
      expect(block.className).toContain('outline-dashed');
      await userEvent.click(block);
      const dialog = await screen.findByRole('dialog', { name: '1:1 with Indah Permata' });
      expect(within(dialog).getAllByRole('button').map((b) => b.textContent)).toEqual(['★Organiser', 'Decline', 'Attending']);
    });

    it('lets the leader edit their own block, the member kept on it', async () => {
      const stub = show({
        [WEEK_READ]: { body: weekRead({ entries: [blocked] }) },
        'PATCH /calendar/entries/e-block': { body: blocked },
      });
      await grid();
      await userEvent.click(screen.getByRole('button', { name: /^1:1 coaching: 1:1 with Indah Permata/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
      const dialog = await screen.findByRole('dialog', { name: 'Edit event' });
      expect(within(dialog).getByText('Indah Permata').closest('li')!.querySelector('button')).toBeNull();
      await userEvent.click(within(dialog).getByRole('button', { name: 'Save event' }));
      await waitFor(() => expect(calls(stub, '/calendar/entries/e-block', 'PATCH')).toHaveLength(1));
      expect(bodyOf(calls(stub, '/calendar/entries/e-block', 'PATCH')[0]).inviteeIds).toEqual([]);
    });
  });

  const compareIndah = async () => {
    await openPopover();
    await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
    await userEvent.keyboard('{Escape}');
    return screen.findByRole('region', { name: `Calendar, Indah Permata, ${RANGE}` });
  };

  it('M2 names the pill by the words drawn on it, then what it opens, with no aria-label (WCAG 2.5.3)', async () => {
    showCompare();
    await compareIndah();
    const pill = await screen.findByRole('button', { name: PILL_INDAH });
    expect(pill).not.toHaveAttribute('aria-label');
    expect(pill).toHaveTextContent('Drag to block: Block time — Indah Permata');
    const drawn = [...pill.childNodes]
      .filter((node) => !(node instanceof HTMLElement && node.classList.contains('sr-only')))
      .map((node) => node.textContent)
      .join('');
    expect(drawn).toBe('Drag to block');
    expect(pill.querySelector('.sr-only')!.textContent).toBe(': Block time — Indah Permata');
  });

  it('F2 keeps the focus in the popover after a pick, so Escape still closes it; ✕ hands it to the compare button', async () => {
    showCompare();
    await openPopover();
    const indah = await screen.findByRole('button', { name: /^Indah Permata/ });
    await userEvent.click(indah);
    expect(indah).toBeDisabled();
    // The next row that can still be picked.
    expect(screen.getByRole('button', { name: /^Sari Dewi/ })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    // At two, every row is disabled: the search.
    expect(screen.getByRole('button', { name: /^Rina Wijaya/ })).toBeDisabled();
    expect(screen.getByPlaceholderText('Search your downline…')).toHaveFocus();

    // A browser drops the focus of a button that turns disabled to the page: Escape is heard there too.
    act(() => (document.activeElement as HTMLElement).blur());
    expect(document.activeElement).toBe(document.body);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByPlaceholderText('Search your downline…')).not.toBeInTheDocument();
    const compare = screen.getByRole('button', { name: '+ Compare with downline' });
    expect(compare).toHaveFocus();

    // Escape with the focus elsewhere on the page closes it, and leaves the focus where it is.
    await userEvent.click(compare);
    await screen.findByText('Direct unit');
    const today = screen.getByRole('button', { name: 'Today' });
    act(() => today.focus());
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByPlaceholderText('Search your downline…')).not.toBeInTheDocument();
    expect(today).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: 'Remove Indah Permata' }));
    expect(screen.queryByRole('button', { name: 'Remove Indah Permata' })).not.toBeInTheDocument();
    expect(compare).toHaveFocus();
  });

  it('F3 opens nothing from a busy block on a compared pane: it takes no slot', async () => {
    showCompare();
    const theirs = await compareIndah();
    const block = within(theirs).getByText('Busy').parentElement!;
    expect(block).toHaveAttribute('data-busy');
    const clientY = (13.5 * 60 / 60) * HOUR_PX;
    fireEvent.pointerDown(block, { clientY, pointerId: 1, pointerType: 'mouse', button: 0 });
    expect(document.querySelector('[data-selection]')).toBeNull();
    fireEvent.pointerUp(block, { clientY, pointerId: 1, pointerType: 'mouse', button: 0 });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // A free slot on the same pane still opens *Block time*.
    tap(within(theirs).getByRole('group', { name: 'Wednesday, 30 Sep 2026' }), 9 * 60);
    expect(await screen.findByRole('dialog', { name: 'Block time — Indah Permata' })).toBeInTheDocument();
  });

  describe('D-write: a read-only support session draws no write', () => {
    const support = makeMe({ ...AGUS, isImpersonating: true, impersonationReadOnly: true, impersonatedBy: 'u-admin' });
    const invited = entry({
      entryId: 'e-invited', title: 'Agency kickoff', readerIs: 'invitee', myAnswer: 'pending', date: '2026-10-01',
      organiser: { membershipId: 'mem-hendra', name: 'Hendra Kusnadi' },
      invitees: [{ membershipId: 'mem-agus', name: 'Agus Santoso', placed: false, readerCoaches: false }],
    });
    const buttonsIn = (name: string) => within(screen.getByRole('dialog', { name })).getAllByRole('button').map((b) => b.textContent);

    /** No *+ New event*, no slot, *Close* alone in the detail, and no *Block time* on a compared pane. */
    const expectNoWrite = async (stub: ReturnType<typeof stubFetch>) => {
      const region = await grid();
      expect(screen.queryByRole('button', { name: '+ New event' })).not.toBeInTheDocument();
      tap(within(region).getByRole('group', { name: 'Tuesday, 29 Sep 2026' }), 15 * 60);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      await userEvent.click(standup());
      expect(buttonsIn('Weekly unit standup')).toEqual(['Close']);
      await userEvent.click(screen.getByRole('button', { name: 'Close' }));
      await userEvent.click(screen.getByRole('button', { name: /^Internal meeting: Agency kickoff/ }));
      expect(buttonsIn('Agency kickoff')).toEqual(['★Organiser', 'Close']);
      await userEvent.click(screen.getByRole('button', { name: 'Close' }));

      const theirs = await compareIndah();
      expect(screen.queryByRole('button', { name: PILL_INDAH })).not.toBeInTheDocument();
      tap(within(theirs).getByRole('group', { name: 'Friday, 2 Oct 2026' }), 15 * 60);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(stub.calls.filter((c) => (c.init.method ?? 'GET') !== 'GET')).toEqual([]);
    };

    it('hides create, edit, delete, answer and block in a read-only session, whatever permissions it lists', async () => {
      const stub = showCompare({ [WEEK_READ]: { body: weekRead({ entries: [entry(), invited] }) } }, support);
      await expectNoWrite(stub);
    });

    it('hides them as well for a reader whose permissions the server served without the writes', async () => {
      const readsOnly = makeMe({ ...AGUS, permissions: ['calendar_entry:read', 'calendar_invitee:search'] });
      const stub = showCompare({ [WEEK_READ]: { body: weekRead({ entries: [entry(), invited] }) } }, readsOnly);
      await expectNoWrite(stub);
    });

    it('keeps every write for a support session that may write', async () => {
      showCompare({}, makeMe({ ...AGUS, isImpersonating: true, impersonationReadOnly: false, impersonatedBy: 'u-admin' }));
      await grid();
      expect(screen.getByRole('button', { name: '+ New event' })).toBeInTheDocument();
      await userEvent.click(standup());
      expect(buttonsIn('Weekly unit standup')).toEqual(['Delete', 'Edit', 'Close']);
    });
  });

  it('offers no pill and takes no slot on a compared pane for a reader who may not block', async () => {
    const noBlock = makeMe({ ...AGUS, permissions: AGUS.permissions.filter((p) => p !== 'calendar_entry:block') });
    showCompare({}, noBlock);
    await openPopover();
    await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
    await screen.findByRole('region', { name: `Calendar, Indah Permata, ${RANGE}` });
    expect(screen.queryByRole('button', { name: PILL_INDAH })).not.toBeInTheDocument();
  });
});

describe('P12-T6 — 1:1 coaching entries (ADR-0099)', () => {
  const oneToOne = (readerCoaches: boolean, over: Partial<CalendarEntry> = {}) => entry({
    type: 'coaching',
    title: '1:1 Coaching — Indah Permata',
    invitees: [
      { membershipId: 'mem-indah', name: 'Indah Permata', placed: false, answer: 'accepted', readerCoaches },
      { membershipId: 'mem-arief', name: 'Arief Nugroho', placed: false, answer: 'pending', readerCoaches: false },
    ],
    ...over,
  });

  it('P12-T6 AC-1 links the chip of each invitee the reader coaches to their Coaching Session tab', async () => {
    show({ [WEEK_READ]: { body: weekRead({ entries: [oneToOne(true)] }) } });
    await grid();
    await userEvent.click(screen.getByRole('button', { name: /^1:1 coaching: 1:1 Coaching — Indah Permata/ }));
    const dialog = await screen.findByRole('dialog', { name: '1:1 Coaching — Indah Permata' });
    expect(within(dialog).getByRole('link', { name: 'Indah Permata' })).toHaveAttribute('href', '/coaching/mem-indah/session');
    expect(within(dialog).queryByRole('link', { name: 'Arief Nugroho' })).not.toBeInTheDocument();
    // P19.34-T1: the answer is the chip's word now, not a glyph with a tooltip.
    expect(within(dialog).getAllByText('Attending').length).toBeGreaterThan(0);
  });

  it('P12-T6 AC-1 links nowhere for the coachee, nor on an entry of any other type', async () => {
    show({
      [WEEK_READ]: {
        body: weekRead({
          entries: [
            oneToOne(false, { readerIs: 'invitee', myAnswer: 'accepted', organiser: { membershipId: 'mem-sari', name: 'Sari Dewi' } }),
            entry({ entryId: 'e-meet', title: 'Goal review', start: '13:00', end: '14:00', invitees: [{ membershipId: 'mem-indah', name: 'Indah Permata', placed: false, answer: 'accepted', readerCoaches: true }] }),
          ],
        }),
      },
    }, RINA);
    await grid();
    await userEvent.click(screen.getByRole('button', { name: /^1:1 coaching: 1:1 Coaching — Indah Permata/ }));
    // The notes' Zoom address is a link of its own (P18.7-T8 AC-2); no chip is.
    expect(within(screen.getByRole('dialog')).getAllByRole('link').map((a) => a.textContent)).toEqual(['Join Zoom, opens in a new tab']);
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: /^Internal meeting: Goal review/ }));
    expect(within(screen.getByRole('dialog')).getAllByRole('link').map((a) => a.textContent)).toEqual(['Join Zoom, opens in a new tab']);
  });

  it('P12-T6 AC-4 lets any field role make a 1:1 entry', async () => {
    const stub = show({ 'POST /calendar/entries': { status: 201, body: oneToOne(false) } }, RINA);
    await grid();
    await userEvent.click(screen.getByRole('button', { name: '+ New event' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '1:1 coaching' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save event' }));
    await waitFor(() => expect(calls(stub, '/calendar/entries', 'POST')).toHaveLength(1));
    expect(bodyOf(calls(stub, '/calendar/entries', 'POST')[0]).type).toBe('coaching');
  });

  it('P12-T6 AC-7 writes none of the six words, and no phase, on the page and in its dialogs', async () => {
    show({ [WEEK_READ]: { body: weekRead({ entries: [oneToOne(true)] }) } });
    await grid();
    const own = (text: string) => text
      // The prototype's own strings keep *KPM* (ADR-0096); everything else is the calendar's.
      .replaceAll('anyone in your KPM', '').replaceAll('Search your KPM by name…', '');
    expect(own(document.body.textContent ?? '')).not.toMatch(/\boffice\b|\bKPM\b|reports to|tagged to|untagged|unassigned|\bphase\b/i);
    await userEvent.click(screen.getByRole('button', { name: /^1:1 coaching:/ }));
    expect(own(document.body.textContent ?? '')).not.toMatch(/\boffice\b|\bKPM\b|\bphase\b/i);
  });
});

describe('P13.1-T8 — an entry’s words, and Hide my personal activities (ADR-0110)', () => {
  const HIDE = 'Hide my personal activities';
  const LONG = 'Quarterly review with the Hartono family on their two children’s education plans';

  // *Rewritten 2026-11-10 (P19.11-T1 AC-6; UX-6):* a tall block's title wraps to two or three lines; a short one keeps one.
  it('P19.11-T1 AC-6 lays an entry’s words out from its top-left: a tall block’s title wraps to 2–3 lines with its time under it, a short one’s is one line cut with an ellipsis — whole in its name and tooltip', async () => {
    show({
      [WEEK_READ]: {
        body: weekRead({
          entries: [
            entry({ title: LONG, start: '09:00', end: '10:00' }),
            entry({ entryId: 'e-long2', title: `${LONG} II`, date: '2026-09-29', start: '13:00', end: '15:00' }),
            entry({ entryId: 'e-short', title: `${LONG} III`, date: '2026-09-30', start: '08:00', end: '08:30' }),
          ],
        }),
      },
    });
    await grid();
    const block = screen.getByRole('button', { name: `Internal meeting: ${LONG}, 09:00–10:00` });
    // A button centres what it holds; this one is a column from its top edge, as the prototype's `.event`.
    expect(block.className.split(' ')).toEqual(expect.arrayContaining(['flex', 'flex-col', 'justify-start']));
    const title = within(block).getByText(LONG);
    // An hour: two lines and the time under them, from 768px; a phone's narrow Week keeps one line.
    expect(wears(title, 1280).split(' ')).toEqual(expect.arrayContaining(['line-clamp-2', 'break-words', 'shrink-0', 'font-bold']));
    expect(wears(title, 360).split(' ')).toEqual(expect.arrayContaining(['truncate', 'text-2xs']));
    expect(title).toHaveAttribute('title', `${LONG}, 09:00–10:00`);
    expect(title.nextElementSibling).toHaveTextContent('09:00–10:00');
    // Two hours: three lines. Half an hour: one, cut with an ellipsis, and no time drawn.
    const tall = screen.getByRole('button', { name: `Internal meeting: ${LONG} II, 13:00–15:00` });
    expect(wears(within(tall).getByText(`${LONG} II`), 1280).split(' ')).toContain('line-clamp-3');
    const short = screen.getByRole('button', { name: `Internal meeting: ${LONG} III, 08:00–08:30` });
    expect(wears(within(short).getByText(`${LONG} III`), 1280).split(' ')).toEqual(expect.arrayContaining(['block', 'truncate']));
    expect(short).toHaveTextContent(new RegExp(`^${LONG} III$`));
  });

  it('P19.11-T1 AC-6 a joined event with no title reads (Untitled) on its block, in its name and its tooltip', async () => {
    show({ [WEEK_READ]: { body: weekRead({ events: [joinedEvent({ title: '' })] }) } });
    await grid();
    const block = screen.getByRole('link', { name: /^Event: \(Untitled\) \(/ });
    expect(within(block).getByText('(Untitled)')).toHaveAttribute('title', expect.stringMatching(/^\(Untitled\), /));
  });

  it('P13.1-T8 AC-1 draws the time only where the title and the time both fit whole: not on a half hour, on 45 minutes', async () => {
    show({
      [WEEK_READ]: {
        body: weekRead({
          entries: [
            entry(),
            entry({ entryId: 'e-quick', type: 'task', title: 'Quick call', date: '2026-09-29', start: '08:00', end: '08:15' }),
            entry({ entryId: 'e-call', type: 'client', title: 'Client call', date: '2026-09-29', start: '11:00', end: '11:45' }),
          ],
        }),
      },
    });
    await grid();
    for (const [name, title] of [
      ['Internal meeting: Weekly unit standup, 09:00–09:30', 'Weekly unit standup'],
      ['Task: Quick call, 08:00–08:15', 'Quick call'],
    ]) {
      const block = screen.getByRole('button', { name });
      expect([name, block.textContent]).toEqual([name, title]);
      // What is not drawn is still said, and still shown to a pointer.
      expect(within(block).getByText(title)).toHaveAttribute('title', `${title}, ${name.split(', ').pop()}`);
    }
    expect(screen.getByRole('button', { name: 'Client meeting: Client call, 11:00–11:45' })).toHaveTextContent('Client call11:00–11:45');
  });

  it('P13.1-T8 AC-1 a short busy block on a compared pane reads Busy, its time said and not drawn', async () => {
    const COMPARED = `${WEEK_READ}&date=2026-09-28&for=`;
    show({
      '/calendar/downline': { body: DOWNLINE },
      [`${COMPARED}mem-indah`]: {
        body: weekRead({
          subject: { membershipId: 'mem-indah', name: 'Indah Permata', rung: { code: 'AGENT', label: 'Agent' }, phone: null },
          entries: [busy({ start: '13:00', end: '13:30' }), busy({ date: '2026-10-01', start: '09:00', end: '10:00' })],
        }),
      },
    });
    await grid();
    await userEvent.click(screen.getByRole('button', { name: '+ Compare with downline' }));
    await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
    const theirs = await screen.findByRole('region', { name: `Calendar, Indah Permata, ${RANGE}` });
    const [short, long] = within(theirs).getAllByText('Busy').map((b) => b.parentElement!);
    expect(short).toHaveTextContent('Busy, 13:00–13:30');
    expect(within(short).getByText('13:00–13:30')).toHaveClass('sr-only');
    expect(within(short).getByText('Busy')).toHaveAttribute('title', 'Busy, 13:00–13:30');
    expect(within(long).getByText('09:00–10:00')).not.toHaveClass('sr-only');
  });

  it('UI-104 the hide setting lives on Profil saya: Calendar draws no switch at any size, and never reads the setting', async () => {
    for (const width of [375, 1280]) {
      atWidth(width);
      const stub = show();
      await screen.findAllByRole('region', { name: `Calendar, ${RANGE}` });
      expect(screen.queryByRole('switch')).not.toBeInTheDocument();
      expect(screen.queryByText(HIDE)).not.toBeInTheDocument();
      expect(calls(stub, SETTINGS)).toHaveLength(0);
      cleanup();
    }
  });

  it('P13.1-T8 AC-1, UI-104 a short entry, a long title and the type chips pass axe (WCAG 2.1 AA)', async () => {
    show({
      [WEEK_READ]: {
        body: weekRead({ entries: [entry(), entry({ entryId: 'e-long', title: LONG, date: '2026-09-29', start: '10:00', end: '11:00' })] }),
      },
    });
    await grid();
    // jsdom samples no pixels: contrast is held by the tokens, as the screens' axe suite does. The page is
    // drawn here without its shell, whose landmarks hold it, so `region` is the screens' suite's to read.
    const results = await axe(document.body, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect((results.violations ?? []).map((v) => v.id)).toEqual([]);
  });
});

/*
 * P18.7-T8 (the client's UI review of 2026-10-26, UI-020; ADR-0167): below 768px the page opens on an
 * agenda, a month's tap lists its day, and the controls sit in one row with *Filters* for the rest; at
 * every size the popup's meeting link is *Join Zoom* or *Join meeting*, the types have one set of names,
 * and Week and Month offer the same controls. The phone is jsdom with `matchMedia` answering the query
 * `usePhone` asks; without it, the spec is the desktop every test above was written against.
 */
describe('P18.7-T8 — the calendar on a phone, its links and its names (UI-020)', () => {
  const onPhone = () => vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    media: query,
    matches: query === PHONE_QUERY,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })));
  const agenda = (range = RANGE) => screen.findByRole('region', { name: `Calendar, ${range}` });
  /**
   * The week's bands: **every day its own** (P19.9-T5 AC-1, R11; OD-290) — today, a day with things on it, then each empty
   * day under its own band, where P19.1-T3 AC-7 (UI-144) merged the five into *Wednesday, 30 Sep – Sunday, 4 Oct*.
   */
  const BANDS = [
    'Monday, 28 Sep 2026 · Today', 'Tuesday, 29 Sep 2026', 'Wednesday, 30 Sep 2026', 'Thursday, 1 Oct 2026',
    'Friday, 2 Oct 2026', 'Saturday, 3 Oct 2026', 'Sunday, 4 Oct 2026',
  ];
  const dayOf = (region: HTMLElement, date: string) => region.querySelector<HTMLElement>(`[data-day="${date}"]`)!;

  describe('P18.7-T8 AC-1 the agenda', () => {
    it('P18.7-T8 AC-1, UI-104 opens on the Agenda on a phone: its own read from today, as a list by day, each entry by time, title and type', async () => {
      onPhone();
      const stub = show();
      const region = await agenda();
      expect(within(region).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(BANDS);
      expect(within(region).getByRole('heading', { name: 'Monday, 28 Sep 2026 · Today' })).toHaveAttribute('aria-current', 'date');
      // Named as the grid names it; its time, title and type drawn in full.
      const standupLine = within(region).getByRole('button', { name: 'Internal meeting: Weekly unit standup, 09:00–09:30' });
      expect(standupLine).toHaveTextContent('09:00–09:30Weekly unit standupInternal meeting');
      // A trip on each day it spans, first; a day with nothing says so.
      expect(within(dayOf(region, '2026-09-29')).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
        'Travel: Client trip — Surabaya', 'Task: Prospecting call block, 10:00–11:30',
      ]);
      expect(within(dayOf(region, '2026-09-30')).getByText('No events')).toBeInTheDocument();
      // P19.9-T5 AC-1: no merged band — the next empty day is a band of its own.
      expect(within(dayOf(region, '2026-10-01')).getByText('No events')).toBeInTheDocument();
      expect(region.querySelector('[data-days]')).toBeNull();
      // No hours: it is not the grid. One read, the week's, and nothing else asked for.
      expect(within(region).queryByText('07:00')).not.toBeInTheDocument();
      expect(viewButton()).toHaveAccessibleName('View Agenda');
      expect(calls(stub, '/calendar/entries')).toHaveLength(1);
      // UI-104 point 10: the Agenda's own read, asked with no date — the office's today is its first day.
      expect(calls(stub, AGENDA_READ)[0].url).toMatch(/\?view=agenda$/);
      // A line opens the detail the grid opens.
      await userEvent.click(standupLine);
      expect(await screen.findByRole('dialog', { name: 'Weekly unit standup' })).toBeInTheDocument();
    });

    it('P18.7-T8 AC-1, P19.1-T3 AC-1 a laptop opens on Week: the grid, the switcher, no picker, and Filter with its row shown', async () => {
      show();
      const region = await grid();
      expect(within(region).getByText('07:00')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Week' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.queryByRole('button', { name: /^View / })).not.toBeInTheDocument();
      // UI-117: *Filter* is in a laptop's toolbar too; its row — *Melihat* and the chips (UI-118) — is shown until hidden.
      expect(screen.getByRole('button', { name: 'Filters' })).toHaveAttribute('aria-expanded', 'true');
      // UI-104 point 5: the four views at every width — Week pressed, as before.
      expect(screen.getByRole('button', { name: 'Agenda' })).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByRole('button', { name: '+ Compare with downline' })).toBeInTheDocument();
    });

    it('P18.7-T8 AC-1 a phone keeps Week and Month: view=week opens the grid, and the Agenda and the Week share one read', async () => {
      onPhone();
      const stub = show({ [MONTH_READ]: { body: monthRead() } }, AGUS, { view: 'week' });
      const region = await grid();
      expect(within(region).getByText('07:00')).toBeInTheDocument();
      expect(viewButton()).toHaveAccessibleName('View Week');
      // P19.8-T3 AC-1 (MOB UI-171): the menu under the button, the chosen one ticked.
      await userEvent.click(viewButton());
      const menu = await screen.findByRole('listbox', { name: 'View' });
      expect(within(menu).getAllByRole('option').map((o) => o.textContent)).toEqual(['Agenda', '3 Days', 'Week', 'Month']);
      expect(within(menu).getByRole('option', { name: 'Week' })).toHaveAttribute('aria-selected', 'true');
      await userEvent.click(within(menu).getByRole('option', { name: 'Agenda' }));
      // P19.9-T5 AC-1 (R11): every day its own band, the empty days after Tuesday included.
      expect(within(await agenda()).getAllByRole('heading', { level: 2 })).toHaveLength(7);
      // UI-104 point 10: the Agenda asks for its own seven days from the office's today.
      expect(calls(stub, AGENDA_READ)[0].url).toMatch(/\?view=agenda&date=2026-09-28$/);
      expect(calls(stub, WEEK_READ)).toHaveLength(1);
      await chooseView('month');
      expect(await screen.findByText('Sep 2026')).toBeInTheDocument();
      expect(calls(stub, MONTH_READ)).toHaveLength(1);
    });

    it('P18.7-T8 AC-1 opens a notice’s entry on its week’s agenda, with its detail', async () => {
      onPhone();
      show({ '/calendar/entries/e-standup': { body: entry() }, [`${AGENDA_READ}&date=2026-09-28`]: { body: agendaRead() } }, AGUS, {
        entry: 'e-standup', date: '2026-09-28',
      });
      expect(await screen.findByRole('dialog', { name: 'Weekly unit standup' })).toBeInTheDocument();
      expect(viewButton()).toHaveAccessibleName('View Agenda');
    });

    it('P18.7-T8 AC-1 m7 puts the focus on the reader’s own agenda once the read without a deleted entry lands', async () => {
      onPhone();
      show({
        [AGENDA_READ]: [{ body: agendaRead() }, { body: agendaRead({ entries: [] }) }],
        'DELETE /calendar/entries/e-standup': { body: { entryId: 'e-standup', deletedAt: '2026-09-28T03:00:00.000Z' } },
      });
      await userEvent.click(within(await agenda()).getByRole('button', { name: /^Internal meeting: Weekly unit standup/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
      await userEvent.click(within(await screen.findByRole('dialog', { name: 'Delete this event?' })).getByRole('button', { name: 'Delete' }));
      await waitFor(() => expect(screen.getByRole('region', { name: `Calendar, ${RANGE}` })).toHaveFocus());
    });
  });

  describe('P18.7-T8 AC-1 the month on a phone', () => {
    it('P18.7-T8 AC-1, UI-104 draws a day’s entries as dots and its Tugas as a badge, and a tap on the day opens it in the Agenda', async () => {
      onPhone();
      const stub = show({
        [MONTH_READ]: { body: monthRead({ tasks: [leadTask(), coachingTask()] }) },
        [`${AGENDA_READ}&date=2026-09-29`]: { body: agendaRead({ from: '2026-09-29' }) },
      }, AGUS, { view: 'month' });
      expect(await screen.findByText('Sep 2026')).toBeInTheDocument();
      const today = screen.getByRole('button', { name: 'Monday, 28 Sep 2026, 2 events, Tasks on Mon, 28 Sep: 2' });
      expect(today).toHaveAttribute('aria-current', 'date');
      // A cell holds no line to aim at: the dots and the badge are drawn, not read, and its name counts them.
      const cell = document.querySelector<HTMLElement>('[data-date="2026-09-28"]')!;
      expect(within(cell).getAllByRole('button')).toEqual([today]);
      expect(cell.querySelector('[data-task-badge]')).toHaveTextContent('2');
      expect(cell.querySelector('[data-task-badge]')!.className).toContain('rounded-pill');
      // UI-104 point 2: a tap on a day opens that day in the Agenda, and no week.
      await userEvent.click(screen.getByRole('button', { name: 'Tuesday, 29 Sep 2026, 2 events' }));
      await waitFor(() => expect(calls(stub, `${AGENDA_READ}&date=2026-09-29`)).toHaveLength(1));
      expect(viewButton()).toHaveAccessibleName('View Agenda');
      expect(calls(stub, WEEK_READ)).toHaveLength(0);
    });

    it('P18.7-T8 AC-1 at 768px and wider a month cell still opens its week, its lines drawn as before', async () => {
      const stub = show({ [MONTH_READ]: { body: monthRead() } }, AGUS, { view: 'month' });
      await screen.findByText('Sep 2026');
      expect(screen.queryByRole('heading', { level: 2, name: 'Monday, 28 Sep 2026' })).not.toBeInTheDocument();
      const cell = document.querySelector<HTMLElement>('[data-date="2026-09-28"]')!;
      expect(within(cell).getByRole('button', { name: 'Internal meeting: Weekly unit standup, 9-9:30' })).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Wednesday, 16 Sep 2026' }));
      await waitFor(() => expect(calls(stub, `${WEEK_READ}&date=2026-09-16`)).toHaveLength(1));
    });
  });

  describe('P18.7-T8 AC-1 the controls in one row, and Filters', () => {
    it('P18.7-T8 AC-1 puts Today, ‹ ›, the view and Filters in one row, the range and + New event under it', async () => {
      onPhone();
      show({ '/calendar/downline': { body: DOWNLINE } });
      await agenda();
      const row = screen.getByRole('button', { name: 'Today' }).parentElement!;
      expect(buttonsOf(row)).toEqual(['Today', 'Previous week', 'Next week', 'View Agenda', 'Filters']);
      // ‹ and › are the two halves of one pill.
      expect(screen.getByRole('button', { name: 'Previous week' }).parentElement).toBe(screen.getByRole('button', { name: 'Next week' }).parentElement);
      expect(row.querySelector('select')).toBeNull();
      const next = row.nextElementSibling as HTMLElement;
      expect(next).toHaveTextContent(RANGE);
      expect(within(next).getByRole('button', { name: '+ New event' })).toBeInTheDocument();
      // P19.8-T1 AC-7 (was P19.1-T3 AC-3's 16px / 48px): every control 13px / 600 / 44px, on one line that never wraps.
      for (const control of [...row.querySelectorAll<HTMLElement>('button')]) expectHeaderSize(control, 375);
      expect(row.className).toContain('flex-nowrap');
    });

    it('P18.7-T8 AC-1, UI-104, P19.8-T3 AC-6 Filter slides open Melihat alone — My Calendar and the compare chip, no Jenis — turns navy, and closes', async () => {
      onPhone();
      show({ '/calendar/downline': { body: DOWNLINE } });
      await agenda();
      const filters = screen.getByRole('button', { name: 'Filters' });
      expect(filters).toHaveAttribute('aria-expanded', 'false');
      const panel = document.getElementById(filters.getAttribute('aria-controls')!)!;
      expect(panel).not.toBeVisible();
      expect(screen.queryByRole('button', { name: 'Compare with downline' })).not.toBeInTheDocument();
      await userEvent.click(filters);
      expect(filters).toHaveAttribute('aria-expanded', 'true');
      expect(filters.className).toContain('bg-secondary');
      // The brief's Calendar 3: *Melihat* over its chips, and no *Jenis* on a phone.
      expect(within(panel).getByText('Viewing')).toHaveClass('uppercase');
      expect(within(panel).getByText('My Calendar')).toBeInTheDocument();
      expect(within(panel).getByRole('button', { name: 'Compare with downline' })).toBeInTheDocument();
      expect(within(panel).queryByRole('group', { name: 'Type' })).not.toBeInTheDocument();
      expect(within(panel).queryByText('Type')).not.toBeInTheDocument();
      // The switch is Profil saya's now (UI-104 point 9).
      expect(within(panel).queryByRole('switch')).not.toBeInTheDocument();
      await userEvent.click(filters);
      expect(filters).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('button', { name: 'Compare with downline' })).not.toBeInTheDocument();
    });

    it('P18.7-T8 AC-2, UI-104 compares on a phone: the person’s things join the Agenda with their avatar, their Tugas grouped, read once', async () => {
      onPhone();
      const indah = agendaRead({
        subject: { membershipId: 'mem-indah', name: 'Indah Permata', rung: { code: 'AGENT', label: 'Agent' }, phone: '+6281299990000' },
        entries: [
          entry({ entryId: 'i-1', type: 'task', title: 'Prospecting', organiser: { membershipId: 'mem-indah', name: 'Indah Permata' }, readerIs: 'ancestor', date: '2026-09-29' }),
          busy(),
        ],
        tasks: [leadTask({ taskId: 'lead:melati', name: 'Ibu Melati Kusumawardani', note: 'Collect the signed SPAJ.', ownerMembershipId: 'mem-indah', date: '2026-09-28' })],
      });
      const stub = show({ '/calendar/downline': { body: DOWNLINE }, [`${AGENDA_READ}&date=2026-09-28&for=mem-indah`]: { body: indah } });
      await agenda();
      await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
      // A phone's compare chip (P19.8-T3 AC-6).
      await userEvent.click(screen.getByRole('button', { name: 'Compare with downline' }));
      await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
      await userEvent.keyboard('{Escape}');
      const region = await agenda();
      const prospecting = await within(region).findByRole('button', { name: 'Task: Prospecting, 09:00–09:30' });
      expect(prospecting).toHaveTextContent('IP');
      expect(within(dayOf(region, '2026-09-30')).getByText('Busy').closest('[data-busy]')).toHaveTextContent('IP13:00–14:00Busy');
      const group = region.querySelector<HTMLElement>('[data-person-tasks="mem-indah"]')!;
      expect(group).toHaveTextContent('INDAH PERMATA · Tasks 1');
      expect(within(group).getByText('IBU MELATI KUSUMAWARDANI')).toBeInTheDocument();
      // No checkbox on somebody else's task; one WhatsApp to the person.
      expect(within(group).queryByRole('checkbox')).not.toBeInTheDocument();
      expect(within(group).getByRole('link', { name: /WhatsApp.*Indah Permata/ })).toHaveAttribute('href', expect.stringContaining('wa.me/6281299990000'));
      expect(calls(stub, 'for=mem-indah')).toHaveLength(1);
    });

    it('UI-104 a compared person who hides their details shows Sibuk at the time and a count of tasks, and nothing else', async () => {
      onPhone();
      const siti = agendaRead({
        subject: { membershipId: 'mem-indah', name: 'Indah Permata', rung: { code: 'AGENT', label: 'Agent' }, phone: null },
        entries: [busy({ date: '2026-09-28' })],
        tasks: [{ busy: true, date: '2026-09-28' }, { busy: true, date: '2026-09-28' }, { busy: true, date: '2026-09-28' }],
      });
      show({ '/calendar/downline': { body: DOWNLINE }, [`${AGENDA_READ}&date=2026-09-28&for=mem-indah`]: { body: siti } });
      await agenda();
      await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
      // A phone's compare chip (P19.8-T3 AC-6).
      await userEvent.click(screen.getByRole('button', { name: 'Compare with downline' }));
      await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
      await userEvent.keyboard('{Escape}');
      const region = await agenda();
      const group = await waitFor(() => region.querySelector<HTMLElement>('[data-person-tasks="mem-indah"]')!);
      expect(group).toHaveTextContent('INDAH PERMATA · Tasks 3Busy');
      expect(within(group).queryAllByRole('listitem')).toHaveLength(0);
      expect(within(dayOf(region, '2026-09-28')).getByText('Busy', { selector: 'span.flex-1' })).toBeInTheDocument();
    });
  });

  describe('P18.7-T8 AC-2 Join Zoom, Join meeting', () => {
    const NOTES = 'Zoom: https://us02web.zoom.us/j/81234567890?pwd=abc — backup meet.google.com/abc-defg-hij. Not a link: javascript:alert(1)';

    it('P18.7-T8 AC-2 makes a Zoom address Join Zoom and any other Join meeting, each opening a new tab with no opener and no referrer', async () => {
      show({ [WEEK_READ]: { body: weekRead({ entries: [entry({ notes: NOTES })] }) } });
      await grid();
      await userEvent.click(standup());
      const dialog = await screen.findByRole('dialog', { name: 'Weekly unit standup' });
      const [zoom, meet] = within(dialog).getAllByRole('link');
      // jsdom reads the hidden words as a block's, with a space before the comma; a browser need not.
      expect(zoom).toHaveAccessibleName(/^Join Zoom ?, opens in a new tab$/);
      expect(zoom).toHaveTextContent(/^Join Zoom/);
      expect(zoom).toHaveAttribute('href', 'https://us02web.zoom.us/j/81234567890?pwd=abc');
      expect(meet).toHaveAccessibleName(/^Join meeting ?, opens in a new tab$/);
      expect(meet).toHaveAttribute('href', 'https://meet.google.com/abc-defg-hij');
      for (const link of [zoom, meet]) {
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        // The address is never hidden: it is the link's tooltip.
        expect(link).toHaveAttribute('title', link.getAttribute('href'));
        expect(link.className).toContain('max-md:min-h-11');
      }
      // What is not an http(s) address stays the organiser's words, and nothing else is a link.
      const notes = within(dialog).getByText('Location / notes').nextElementSibling!;
      expect(notes).toHaveTextContent('Zoom: Join Zoom, opens in a new tab — backup Join meeting, opens in a new tab. Not a link: javascript:alert(1)');
      expect(within(dialog).getAllByRole('link')).toHaveLength(2);
      expect(dialog.querySelector('a[href^="javascript"]')).toBeNull();
    });

    it('P18.7-T8 AC-2 draws notes with no address as written, and none as —', async () => {
      show({
        [WEEK_READ]: {
          body: weekRead({ entries: [entry({ notes: 'Office — Meeting Room 2' }), entry({ entryId: 'e-bare', title: 'Bare', notes: '', date: '2026-09-29' })] }),
        },
      });
      await grid();
      await userEvent.click(standup());
      let dialog = await screen.findByRole('dialog', { name: 'Weekly unit standup' });
      expect(within(dialog).getByText('Office — Meeting Room 2')).toBeInTheDocument();
      expect(within(dialog).queryByRole('link')).not.toBeInTheDocument();
      await userEvent.keyboard('{Escape}');
      await userEvent.click(screen.getByRole('button', { name: /^Internal meeting: Bare/ }));
      dialog = await screen.findByRole('dialog', { name: 'Bare' });
      expect(within(dialog).getByText('Location / notes').nextElementSibling).toHaveTextContent(/^—$/);
    });
  });

  describe('P18.7-T8 AC-2 one set of type names, the same controls in Week and Month', () => {
    it('P18.7-T8 AC-2 names each type in the popup as the legend names it, and the grid’s entry by the same word', async () => {
      const types = [['meeting', 'e-m'], ['coaching', 'e-c'], ['client', 'e-cl'], ['task', 'e-t']] as const;
      show({
        [WEEK_READ]: {
          body: weekRead({
            entries: [
              ...types.map(([type, id], i) => entry({ entryId: id, type, title: `Entry ${id}`, date: WEEK[i + 1] })),
              trip({ title: 'Trip t', startsOn: '2026-10-03', endsOn: '2026-10-03' }),
            ],
          }),
        },
      });
      await grid();
      // The *Jenis* chips name the types as the legend did (UI-104 point 9), and the entries by the same words.
      const legend = within(screen.getByRole('group', { name: 'Type' })).getAllByRole('button').map((b) => b.textContent!);
      const titles = ['Entry e-m', 'Entry e-c', 'Entry e-cl', 'Entry e-t', 'Trip t'];
      for (const [i, title] of titles.entries()) {
        const line = screen.getByRole('button', { name: new RegExp(`^${legend[i]}: ${title}`) });
        await userEvent.click(line);
        const dialog = await screen.findByRole('dialog', { name: title });
        expect([title, dialog.querySelector('[class*="rounded-pill"]')!.textContent]).toEqual([title, legend[i]]);
        await userEvent.keyboard('{Escape}');
      }
      expect(document.body.textContent).not.toMatch(/\bMeeting\b(?!:)|Coaching\b(?! —)|\bClient\b(?! meeting)/);
    });

    it('P18.7-T8 AC-2 offers the same controls in Week and in Month, + Compare with downline included', async () => {
      show({ [MONTH_READ]: { body: monthRead() }, '/calendar/downline': { body: DOWNLINE } });
      await grid();
      const controls = () => ({
        today: !!screen.queryByRole('button', { name: 'Today' }),
        views: ['Week', 'Month'].every((name) => !!screen.queryByRole('button', { name })),
        create: !!screen.queryByRole('button', { name: '+ New event' }),
        compare: !!screen.queryByRole('button', { name: '+ Compare with downline' }),
        viewing: !!screen.queryByText('Viewing:'),
        hide: !!screen.queryByRole('switch'),
        chips: !!screen.queryByRole('group', { name: 'Type' }),
        steps: screen.getAllByRole('button', { name: /^(Previous|Next) (week|month)$/ }).length,
      });
      const week = controls();
      await userEvent.click(screen.getByRole('button', { name: 'Month' }));
      await screen.findByText('Sep 2026');
      expect(controls()).toEqual(week);
      // UI-104: the type chips in place of the legend, and no hide switch — it lives on Profil saya.
      expect(week).toEqual({ today: true, views: true, create: true, compare: true, viewing: true, hide: false, chips: true, steps: 2 });
    });
  });

  it('P18.7-T8 AC-1, AC-2 the agenda, Filters open, a month’s day list and a Join link pass axe (WCAG 2.1 AA)', async () => {
    onPhone();
    show({
      [AGENDA_READ]: {
        body: agendaRead({
          entries: [...weekRead().entries, entry({ entryId: 'e-z', title: 'Client call', type: 'client', notes: 'https://zoom.us/j/1', date: '2026-09-30' })],
          tasks: [coachingTask(), leadTask()],
          events: [joinedEvent()],
        }),
      },
      [MONTH_READ]: { body: monthRead({ tasks: [leadTask()] }) },
      '/calendar/downline': { body: DOWNLINE },
    });
    const clean = async (state: string) => {
      const results = await axe(document.body, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
      expect([state, (results.violations ?? []).map((v) => v.id)]).toEqual([state, []]);
    };
    await agenda();
    await clean('agenda');
    await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
    await clean('filters open');
    await userEvent.click(screen.getByRole('button', { name: /^Client meeting: Client call/ }));
    await screen.findByRole('link', { name: /^Join Zoom ?, opens in a new tab$/ });
    await clean('detail with Join Zoom');
    await userEvent.keyboard('{Escape}');
    await chooseView('month');
    await screen.findByText('Sep 2026');
    await clean('month with its Tugas badge');
  });
});

/**
 * **P18.10-T3 AC-5: the calendar in each language.** Every case above reads English, the harness's default (ADR-0179
 * §9): *28 Sep – 4 Oct 2026*, *Mon … Sun*, *09:00–09:30*. An Indonesian reader reads the same week the office served,
 * **Monday first in both**, in Indonesian names, and its times with a dot — and, since P18.10-T4 moved the calendar's words,
 * its own words in Indonesian too (*Kalender, …*, *Tugas: …*).
 */
describe('P18.10-T3 AC-5 the calendar in Indonesian', () => {
  const showIn = (routes: Record<string, StubReply | StubReply[]> = {}) => {
    const stub = stubFetch({ [WEEK_READ]: { body: weekRead() }, [SETTINGS]: { body: { hideDetails: false } }, ...routes });
    renderWithSession(<InLanguage language="id"><CalendarPage /></InLanguage>, { me: AGUS });
    return stub;
  };

  it('P18.10-T3 AC-5 labels the week 28 Sep – 4 Okt 2026, Monday first, its hours and times 24-hour with a dot', async () => {
    showIn();
    const region = await screen.findByRole('region', { name: 'Kalender, 28 Sep – 4 Okt 2026' });
    const pane = region.closest('section')!;
    for (const [weekday, number] of [['Sen', '28'], ['Rab', '30'], ['Kam', '1 Okt'], ['Min', '4']]) {
      expect(within(pane).getByText(number).parentElement).toHaveTextContent(`${weekday}${number}`);
    }
    // The first column is Monday's, as in English.
    expect(within(region).getAllByRole('group')[0]).toHaveAccessibleName('Senin, 28 Sep 2026');
    for (const hour of ['00.00', '07.00', '23.00']) expect(within(region).getByText(hour)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tugas: Prospecting call block, 10.00–11.30' })).toBeInTheDocument();
  });

  it('P18.10-T3 AC-5 heads the month Sen … Min, Monday first, and names its lines and days in Indonesian', async () => {
    showIn({ [MONTH_READ]: { body: monthRead() } });
    await screen.findByRole('region', { name: 'Kalender, 28 Sep – 4 Okt 2026' });
    await userEvent.click(screen.getByRole('button', { name: 'Month' }));
    expect(await screen.findByText('Sep 2026')).toBeInTheDocument();
    const headings = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((name) => screen.getByText(name));
    // In that order: Monday's first, Sunday's last.
    for (const [i, heading] of headings.slice(1).entries()) {
      expect(headings[i].compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    for (const name of ['Mon', 'Sun']) expect(screen.queryByText(name)).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^(Senin|Selasa|Rabu|Kamis|Jumat|Sabtu|Minggu), \d{1,2} \S+ 2026$/ })).toHaveLength(35);
  });
});

/**
 * **UI V1, 2026-10-30 — UI-104, Calendar** (the owner's brief; `functional/calendar.md`, *UI V1*): each *Done when*,
 * named with the ticket. Today is Monday 28 Sep 2026 in these doubles; a lead's next action and a coaching action item
 * are due that day, an event joined on Wednesday 13:00–15:00.
 */
describe('UI-104 — Calendar: auto items, Tugas, 3 Hari, the coaching button, travel', () => {
  const COACH = makeMe({ ...AGUS, permissions: [...AGUS.permissions, 'coaching_session:create'] });
  const onPhone = () => atWidth(375);
  const tasks = [coachingTask(), leadTask()];
  const agendaWith = () => agendaRead({ tasks, events: [joinedEvent()] });
  const region = () => screen.findByRole('region', { name: `Calendar, ${RANGE}` });
  const today = (r: HTMLElement) => r.querySelector<HTMLElement>('[data-day="2026-09-28"]')!;

  it('UI-104 #1 lead next actions, open coaching items and joined events appear for the reader, read-only, each with its source icon', async () => {
    onPhone();
    show({ [AGENDA_READ]: { body: agendaWith() } });
    const list = within(today(await region())).getByRole('region', { name: 'Tasks' });
    // Coaching first — *Dari: NAME* — then the lead, NAME in caps, the note in grey under it.
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'From: WILSON TANOTOSiapkan daftar 20 prospek baru', 'IBU WIWIK SETYANINGSIHInvite BOP',
    ]);
    expect(within(list).getByRole('img', { name: 'Coaching' })).toBeInTheDocument();
    expect(within(list).getByRole('img', { name: 'Lead' })).toBeInTheDocument();
    // A coaching row opens the 1:1 it came from; nothing on a task edits it here.
    expect(within(list).getByRole('link', { name: 'Open the 1:1 with Wilson Tanoto' })).toHaveAttribute('href', '/coaching/me?session=sess-1');
    // The event joined, at its time, in its own tone with the event icon, opening its page.
    const wednesday = (await region()).querySelector<HTMLElement>('[data-day="2026-09-30"]')!;
    const event = within(wednesday).getByRole('link', { name: 'Event: BOP Surabaya (Business Opportunity Presentation), 13:00–15:00' });
    expect(event).toHaveAttribute('href', '/events/ev-bop');
    expect(within(event).getByRole('img', { name: 'Event' })).toBeInTheDocument();
  });

  it('UI-104 #2 items with a date and no time show only as Tugas: the Week’s count row, never on the grid, never All day', async () => {
    show({ [WEEK_READ]: { body: weekRead({ tasks, events: [joinedEvent()] }) } });
    const grid2 = await grid();
    const row = document.querySelector<HTMLElement>('[data-task-row]')!;
    expect(row).toHaveTextContent('Tasks');
    expect(within(row).getByRole('button', { name: 'Tasks on Mon, 28 Sep: 2' })).toHaveTextContent('2');
    // A day with none draws a grey dot, not a button.
    expect(within(row).getAllByRole('button')).toHaveLength(1);
    expect(within(grid2).queryByText('Invite BOP')).not.toBeInTheDocument();
    expect(screen.queryByText(/all day/i)).not.toBeInTheDocument();
    // The event joined is on the grid at its time.
    expect(within(grid2).getByRole('link', { name: /^Event: BOP Surabaya/ })).toBeInTheDocument();
  });

  it('UI-104 #2, P19.1-T3 AC-6 the Month carries a blue ✓ count badge on a date with Tugas, which opens that day in the Agenda', async () => {
    const stub = show({
      [MONTH_READ]: { body: monthRead({ tasks }) },
      [`${AGENDA_READ}&date=2026-09-28`]: { body: agendaWith() },
    }, AGUS, { view: 'month' });
    await screen.findByText('Sep 2026');
    const badge = screen.getByRole('button', { name: 'Tasks on Mon, 28 Sep: 2' });
    // UI-154: *Tugas* blue at every size (*Decisions* 6), a ✓ before the count — never amber, never green.
    expect(badge.className).toContain('bg-tugas');
    expect(badge.className).toContain('text-tugas-ink');
    expect(badge.className).not.toMatch(/bg-amber|success|green/);
    expect(badge.querySelector('svg')).not.toBeNull();
    await userEvent.click(badge);
    await waitFor(() => expect(calls(stub, `${AGENDA_READ}&date=2026-09-28`)).toHaveLength(1));
    expect(screen.getByRole('button', { name: 'Agenda' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('UI-104 #3 a count pill opens a centred popup — Tasks · day (n), the rows, ✕ — and ✕ closes it', async () => {
    show({ [WEEK_READ]: { body: weekRead({ tasks }) } });
    await grid();
    await userEvent.click(screen.getByRole('button', { name: 'Tasks on Mon, 28 Sep: 2' }));
    const popup = await screen.findByRole('dialog', { name: 'Tasks · Mon, 28 Sep (2)' });
    expect(within(popup).getAllByRole('checkbox')).toHaveLength(2);
    expect(within(popup).getAllByRole('link', { name: /^Send a WhatsApp message to/ })).toHaveLength(2);
    await userEvent.click(within(popup).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('UI-104 #4 ticking a coaching item completes it at its source, strikes it, says Done · Undo and lowers the count at once; Undo restores it', async () => {
    const stub = show({
      [WEEK_READ]: { body: weekRead({ tasks }) },
      'PUT /coaching/sessions/sess-1/action-items/item-1/done': [{ body: { sessionId: 'sess-1', itemId: 'item-1', done: true } }, { body: { done: false } }],
    });
    await grid();
    await userEvent.click(screen.getByRole('button', { name: 'Tasks on Mon, 28 Sep: 2' }));
    const popup = await screen.findByRole('dialog', { name: 'Tasks · Mon, 28 Sep (2)' });
    await userEvent.click(within(popup).getByRole('checkbox', { name: 'Done: From: Wilson Tanoto' }));
    await waitFor(() => expect(calls(stub, '/action-items/item-1/done', 'PUT')).toHaveLength(1));
    expect(bodyOf(calls(stub, '/action-items/item-1/done', 'PUT')[0])).toEqual({ done: true });
    // Still open, the row struck and checked, the count down to 1 in the title and the row.
    expect(await screen.findByRole('dialog', { name: 'Tasks · Mon, 28 Sep (1)' })).toBeInTheDocument();
    expect(popup.querySelector('[data-task="coaching:sess-1:item-1"]')).toHaveAttribute('data-done');
    expect(within(popup).getByText('From: WILSON TANOTO').className).toContain('line-through');
    expect(screen.getByRole('button', { name: 'Tasks on Mon, 28 Sep: 1' })).toBeInTheDocument();
    expect(screen.getAllByRole('status').some((el) => /^Done/.test(el.textContent ?? ''))).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(calls(stub, '/action-items/item-1/done', 'PUT')).toHaveLength(2));
    expect(bodyOf(calls(stub, '/action-items/item-1/done', 'PUT')[1])).toEqual({ done: false });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Tasks on Mon, 28 Sep: 2' })).toBeInTheDocument());
  });

  it('UI-104 #4 ticking a lead pins its version, and its row’s › opens the lead’s details', async () => {
    onPhone();
    const stub = show({
      [AGENDA_READ]: { body: agendaWith() },
      'PUT /leads/lead-wiwik/next-action/done': { body: { id: 'lead-wiwik', version: 4, nextActionDate: null, nextActionNote: null } },
      // The whole lead, as `GET /leads/:id` answers: the sheet the › opens draws its form from it, and a bare
      // `{ id, name }` threw there once the test had finished (an unhandled error that fails the run).
      '/leads/lead-wiwik': {
        body: {
          id: 'lead-wiwik', ownerMembershipId: 'mem-agus', type: 'sales', name: 'Ibu Wiwik Setyaningsih',
          contact: { phone: '+6281234567890', email: null }, statusCode: null, thisMonth: false, remarks: null,
          nextActionDate: null, nextActionNote: null, outcome: null, source: null,
          dateRegistered: '2026-09-04T03:00:00.000Z', version: 4, flags: [], overdueDays: null, committedMonths: [],
          lastEditedBy: null, history: [],
        },
      },
    });
    const list = within(today(await region())).getByRole('region', { name: 'Tasks' });
    await userEvent.click(within(list).getByRole('checkbox', { name: 'Done: Ibu Wiwik Setyaningsih' }));
    await waitFor(() => expect(calls(stub, '/next-action/done', 'PUT')).toHaveLength(1));
    expect(bodyOf(calls(stub, '/next-action/done', 'PUT')[0])).toEqual({ done: true, version: 3 });
    expect(within(list).getByText('Tasks · 1')).toBeInTheDocument();
    await userEvent.click(within(list).getByRole('button', { name: 'Open Ibu Wiwik Setyaningsih' }));
    await waitFor(() => expect(calls(stub, '/leads/lead-wiwik').filter((c) => !c.url.includes('next-action'))).toHaveLength(1));
  });

  /*
   * The staging review of 2026-10-31: a lead's task can be removed. *Hapus tugas* sits in the lead sheet's foot — the
   * sheet the row opens — in *Delete*'s place, for the reader's own open lead; it clears the next action and keeps the lead.
   */
  describe('Delete task — the reader’s own lead’s next action (staging review 2026-10-31)', () => {
    const LEADER = makeMe({ ...AGUS, permissions: [...AGUS.permissions, 'lead:read', 'lead:update'] });
    const wiwik = (over: Record<string, unknown> = {}) => ({
      id: 'lead-wiwik', ownerMembershipId: 'mem-agus', type: 'sales', name: 'Ibu Wiwik Setyaningsih',
      contact: { phone: '+6281234567890', email: null }, statusCode: null, thisMonth: false, remarks: null,
      nextActionDate: '2026-09-28', nextActionNote: 'Invite BOP', outcome: null, source: null,
      dateRegistered: '2026-09-04T03:00:00.000Z', version: 3, flags: [], overdueDays: null, committedMonths: [],
      lastEditedBy: null, history: [], ...over,
    });
    const openWiwik = async () => {
      const list = within(today(await region())).getByRole('region', { name: 'Tasks' });
      await userEvent.click(within(list).getByRole('button', { name: 'Open Ibu Wiwik Setyaningsih' }));
      return screen.findByRole('dialog', { name: 'Ibu Wiwik Setyaningsih' });
    };

    it('asks first, clears the next action pinned to its version through PATCH /leads/:id, says so, and the task leaves', async () => {
      onPhone();
      const stub = show({
        [AGENDA_READ]: [{ body: agendaWith() }, { body: agendaRead({ tasks: [coachingTask()], events: [joinedEvent()] }) }],
        'GET /leads/lead-wiwik': { body: wiwik() },
        'PATCH /leads/lead-wiwik': { body: wiwik({ nextActionDate: null, nextActionNote: null, version: 4 }) },
      }, LEADER);
      const sheet = await openWiwik();
      // In *Delete*'s place, which the calendar never offers.
      expect(within(sheet).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
      await userEvent.click(within(sheet).getByRole('button', { name: 'Delete task' }));
      const question = await screen.findByRole('dialog', {
        name: 'Delete the task for Ibu Wiwik Setyaningsih? The lead stays; only its next action is cleared.',
      });
      expect(calls(stub, '/leads/lead-wiwik', 'PATCH')).toHaveLength(0);
      await userEvent.click(within(question).getByRole('button', { name: 'Delete task' }));
      await waitFor(() => expect(calls(stub, '/leads/lead-wiwik', 'PATCH')).toHaveLength(1));
      expect(bodyOf(calls(stub, '/leads/lead-wiwik', 'PATCH')[0])).toEqual({ nextActionDate: null, nextActionNote: null, version: 3 });
      // The sheet closes (its *Task deleted* toast is the shell's, which this page renders without).
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      await waitFor(() => expect(calls(stub, AGENDA_READ)).toHaveLength(2));
      await waitFor(() => expect(document.querySelector('[data-task="lead:lead-wiwik"]')).not.toBeInTheDocument());
      // Nothing else was written: the lead stays, its next-action tick untouched.
      expect(calls(stub, '/next-action/done', 'PUT')).toHaveLength(0);
      expect(calls(stub, '/leads/lead-wiwik', 'DELETE')).toHaveLength(0);
    });

    it('clears the task alone: anything else typed in the sheet stays typed, and the sheet stays open to save it', async () => {
      onPhone();
      const stub = show({
        [AGENDA_READ]: { body: agendaWith() },
        'GET /leads/lead-wiwik': { body: wiwik() },
        'PATCH /leads/lead-wiwik': { body: wiwik({ nextActionDate: null, nextActionNote: null, version: 4 }) },
      }, LEADER);
      const sheet = await openWiwik();
      await userEvent.type(within(sheet).getByLabelText('Remarks'), 'Two kids.');
      await userEvent.click(within(sheet).getByRole('button', { name: 'Delete task' }));
      await userEvent.click(within(await screen.findByRole('dialog', { name: /^Delete the task for/ })).getByRole('button', { name: 'Delete task' }));
      await waitFor(() => expect(calls(stub, '/leads/lead-wiwik', 'PATCH')).toHaveLength(1));
      expect(bodyOf(calls(stub, '/leads/lead-wiwik', 'PATCH')[0])).toEqual({ nextActionDate: null, nextActionNote: null, version: 3 });
      expect(screen.getByRole('dialog', { name: 'Ibu Wiwik Setyaningsih' })).toBeInTheDocument();
      expect(within(sheet).getByLabelText('Remarks')).toHaveValue('Two kids.');
      expect(within(sheet).getByLabelText('Next action note')).toHaveValue('');
      // The task is gone, so nothing is left to delete.
      expect(within(sheet).queryByRole('button', { name: 'Delete task' })).not.toBeInTheDocument();
    });

    it('cancelled, nothing is written; a stale version is read again and said', async () => {
      onPhone();
      const stub = show({
        [AGENDA_READ]: { body: agendaWith() },
        'GET /leads/lead-wiwik': [{ body: wiwik() }, { body: wiwik() }, { body: wiwik({ version: 5 }) }],
        'PATCH /leads/lead-wiwik': refusal(409, 'VERSION_CONFLICT'),
      }, LEADER);
      const sheet = await openWiwik();
      await userEvent.click(within(sheet).getByRole('button', { name: 'Delete task' }));
      await userEvent.click(within(await screen.findByRole('dialog', { name: /^Delete the task for/ })).getByRole('button', { name: 'Cancel' }));
      expect(calls(stub, '/leads/lead-wiwik', 'PATCH')).toHaveLength(0);
      await userEvent.click(within(sheet).getByRole('button', { name: 'Delete task' }));
      await userEvent.click(within(await screen.findByRole('dialog', { name: /^Delete the task for/ })).getByRole('button', { name: 'Delete task' }));
      expect(await within(sheet).findByText('Refused: VERSION_CONFLICT')).toBeInTheDocument();
    });

    it.each([
      ['somebody else’s lead', { ownerMembershipId: 'mem-indah' }, true],
      ['a lead with no next action', { nextActionDate: null, nextActionNote: null }, true],
      ['a closed lead', { outcome: 'won' }, true],
      ['a reader without lead:update', {}, false],
    ] as [string, Record<string, unknown>, boolean][])('is not offered on %s', async (_name, over, updates) => {
      onPhone();
      show({ [AGENDA_READ]: { body: agendaWith() }, 'GET /leads/lead-wiwik': { body: wiwik(over) } }, updates ? LEADER : AGUS);
      const sheet = await openWiwik();
      expect(within(sheet).queryByRole('button', { name: 'Delete task' })).not.toBeInTheDocument();
    });

    it('a coaching item stays tick-only: its row opens the 1:1, and offers no Delete task', async () => {
      onPhone();
      show({ [AGENDA_READ]: { body: agendaWith() } }, LEADER);
      const list = within(today(await region())).getByRole('region', { name: 'Tasks' });
      const coaching = list.querySelector<HTMLElement>('[data-task^="coaching:"]')!;
      expect(within(coaching).getByRole('link', { name: 'Open the 1:1 with Wilson Tanoto' })).toBeInTheDocument();
      expect(within(coaching).queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Delete task/ })).not.toBeInTheDocument();
    });

    it('a read-only support session is offered no Delete task', async () => {
      onPhone();
      const support = makeMe({ ...LEADER, isImpersonating: true, impersonationReadOnly: true, impersonatedBy: 'u-admin' });
      show({ [AGENDA_READ]: { body: agendaWith() }, 'GET /leads/lead-wiwik': { body: wiwik() } }, support);
      expect(within(await openWiwik()).queryByRole('button', { name: 'Delete task' })).not.toBeInTheDocument();
    });

    it('N1 a read-only support session reads the lead in the sheet and is offered no Save, and no field it could type in', async () => {
      onPhone();
      const support = makeMe({ ...LEADER, isImpersonating: true, impersonationReadOnly: true, impersonatedBy: 'u-admin' });
      const stub = show({ [AGENDA_READ]: { body: agendaWith() }, 'GET /leads/lead-wiwik': { body: wiwik() } }, support);
      const sheet = await openWiwik();
      expect(within(sheet).queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
      expect(within(sheet).getByRole('textbox', { name: 'Next action note' })).toBeDisabled();
      expect(calls(stub, '/leads/lead-wiwik', 'PATCH')).toHaveLength(0);
    });

    it('N1 the same sheet outside a support session offers Save', async () => {
      onPhone();
      show({ [AGENDA_READ]: { body: agendaWith() }, 'GET /leads/lead-wiwik': { body: wiwik() } }, LEADER);
      expect(within(await openWiwik()).getByRole('button', { name: 'Save' })).toBeInTheDocument();
    });

    it('in Indonesian: Hapus tugas and its question', async () => {
      onPhone();
      stubFetch({
        [AGENDA_READ]: { body: agendaWith() }, [SETTINGS]: { body: { hideDetails: false } }, [WEEK_READ]: { body: weekRead() },
        'GET /leads/lead-wiwik': { body: wiwik() },
        'PATCH /leads/lead-wiwik': { body: wiwik({ nextActionDate: null, nextActionNote: null, version: 4 }) },
      });
      renderWithSession(<InLanguage language="id"><CalendarPage /></InLanguage>, { me: LEADER });
      const list = await screen.findByRole('region', { name: 'Tugas' });
      await userEvent.click(within(list).getByRole('button', { name: 'Buka Ibu Wiwik Setyaningsih' }));
      const sheet = await screen.findByRole('dialog', { name: 'Ibu Wiwik Setyaningsih' });
      await userEvent.click(within(sheet).getByRole('button', { name: 'Hapus tugas' }));
      const question = await screen.findByRole('dialog', {
        name: 'Hapus tugas untuk Ibu Wiwik Setyaningsih? Lead-nya tetap ada; hanya tindakan berikutnya yang dikosongkan.',
      });
      await userEvent.click(within(question).getByRole('button', { name: 'Hapus tugas' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });
  });

  it('UI-104 #4 a read-only support session draws no checkbox: the server would refuse the tick', async () => {
    onPhone();
    const support = makeMe({ ...AGUS, isImpersonating: true, impersonationReadOnly: true, impersonatedBy: 'u-admin' });
    show({ [AGENDA_READ]: { body: agendaWith() } }, support);
    const list = within(today(await region())).getByRole('region', { name: 'Tasks' });
    expect(within(list).queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('UI-104 #4 an elevated support session ticks a lead but never a coaching item: that is the coachee’s own word (T16)', async () => {
    onPhone();
    const support = makeMe({ ...AGUS, isImpersonating: true, impersonationReadOnly: false, impersonatedBy: 'u-admin' });
    show({ [AGENDA_READ]: { body: agendaWith() } }, support);
    const list = within(today(await region())).getByRole('region', { name: 'Tasks' });
    expect(within(list).getByRole('checkbox', { name: 'Done: Ibu Wiwik Setyaningsih' })).toBeInTheDocument();
    expect(within(list).queryByRole('checkbox', { name: /^Done: From:/ })).not.toBeInTheDocument();
  });

  it('UI-104 #10 a coaching item from a coach with no number on file offers no WhatsApp: a coachee cannot fill it in (T16)', async () => {
    onPhone();
    show({ [AGENDA_READ]: { body: agendaRead({ tasks: tasks.map((task) => (task.coaching ? { ...task, phone: null } : task)) }) } });
    const list = within(today(await region())).getByRole('region', { name: 'Tasks' });
    const coaching = list.querySelector<HTMLElement>('[data-task^="coaching:"]')!;
    expect(within(coaching).queryByRole('link', { name: /WhatsApp/ })).not.toBeInTheDocument();
    expect(within(coaching).queryByRole('button', { name: /WhatsApp/ })).not.toBeInTheDocument();
  });

  it('UI-104 #5 #10 Agenda is the phone’s default and opens on today with no past day; every task row has a checkbox and a WhatsApp', async () => {
    onPhone();
    const stub = show({ [AGENDA_READ]: { body: agendaWith() } });
    const r = await region();
    expect(viewButton()).toHaveAccessibleName('View Agenda');
    expect(calls(stub, '/calendar/entries')[0].url).toMatch(/\?view=agenda$/);
    expect(within(r).getAllByRole('heading', { level: 2 })[0]).toHaveTextContent('Monday, 28 Sep 2026 · Today');
    for (const row of r.querySelectorAll('[data-task]')) {
      expect(within(row as HTMLElement).getByRole('checkbox')).toBeInTheDocument();
      expect(within(row as HTMLElement).getByRole('link', { name: /^Send a WhatsApp message to/ })).toBeInTheDocument();
    }
    // ‹ goes back a week when needed.
    await userEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    await waitFor(() => expect(calls(stub, `${AGENDA_READ}&date=2026-09-21`)).toHaveLength(1));
  });

  it('UI-104 #6, P19.1-T3 AC-5 3 Hari: three columns from today, today shaded on a phone, full-bleed, a swipe pages exactly three days', async () => {
    onPhone();
    const stub = show({
      [`${THREE_READ}&date=2026-09-28`]: { body: threeDayRead({ tasks }) },
      [`${THREE_READ}&date=2026-10-01`]: { body: threeDayRead({ from: '2026-10-01', to: '2026-10-03', days: WEEK.slice(3, 6).map((date) => ({ date, inPeriod: true })) }) },
    });
    await region();
    await chooseView('three_days');
    await waitFor(() => expect(calls(stub, `${THREE_READ}&date=2026-09-28`)).toHaveLength(1));
    const view = await waitFor(() => document.querySelector<HTMLElement>('[data-three-days]')!);
    expect(view.className).toContain('max-md:-mx-4');
    // UI-154 (OD-252): on a phone today's date is today's ink on the shade, no circle; from 768px the amber circle.
    const date = view.querySelector('[aria-current="date"]')!;
    expect(wears(date, 375).split(' ')).toContain('text-today-ink');
    expect(wears(date, 375)).not.toContain('bg-primary');
    expect(wears(date, 768).split(' ')).toContain('bg-primary');
    expect(within(view).getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual([
      'Monday, 28 Sep 2026', 'Tuesday, 29 Sep 2026', 'Wednesday, 30 Sep 2026',
    ]);
    // The heads, the Tugas row in them — since UI-144 no ‹ ›, range or second picker of their own — and, since P19.8-T3
    // AC-2 (MOB UI-172), above the grid's own scroll box rather than pinned over a scrolling page.
    const header = view.querySelector<HTMLElement>('[data-grid-head]')!;
    expect(header.className).not.toContain('sticky');
    expect(header.nextElementSibling).toHaveAttribute('data-time-grid', 'box');
    expect(within(header).queryByRole('button', { name: /^View / })).not.toBeInTheDocument();
    expect(within(header).queryByRole('button', { name: /^(Previous|Next)/ })).not.toBeInTheDocument();
    expect(within(header).getByRole('button', { name: 'Tasks on Mon, 28 Sep: 2' })).toBeInTheDocument();
    // A swipe left, past the line: exactly three days on — the server's `next`.
    fireEvent.touchStart(view, { touches: [{ clientX: 300, clientY: 400 }] });
    fireEvent.touchMove(view, { touches: [{ clientX: 120, clientY: 404 }] });
    fireEvent.touchEnd(view, { changedTouches: [{ clientX: 120, clientY: 404 }] });
    await waitFor(() => expect(calls(stub, `${THREE_READ}&date=2026-10-01`)).toHaveLength(1));
    // A short one springs back and asks for nothing.
    fireEvent.touchStart(view, { touches: [{ clientX: 300, clientY: 400 }] });
    fireEvent.touchMove(view, { touches: [{ clientX: 280, clientY: 400 }] });
    fireEvent.touchEnd(view, { changedTouches: [{ clientX: 280, clientY: 400 }] });
    await act(async () => {});
    expect(calls(stub, THREE_READ)).toHaveLength(2);
  });

  it('UI-104 #7 the creating leader’s 1:1 offers Start coaching session for the one person they coach, and only to them', async () => {
    const oneToOne = entry({
      entryId: 'e-11', type: 'coaching', title: '1:1 coaching — Indah',
      invitees: [{ membershipId: 'mem-indah', name: 'Indah Permata', placed: false, answer: 'accepted', readerCoaches: true }],
    });
    show({ [WEEK_READ]: { body: weekRead({ entries: [oneToOne] }) } }, COACH);
    await grid();
    await userEvent.click(screen.getByRole('button', { name: /^1:1 coaching: 1:1 coaching — Indah/ }));
    const dialog = await screen.findByRole('dialog', { name: '1:1 coaching — Indah' });
    expect(within(dialog).getByRole('link', { name: 'Start coaching session' })).toHaveAttribute('href', '/coaching/mem-indah/session');
    cleanup();
    // An invitee — the agent — sees the entry without it; and so does a leader without the coaching grant.
    show({ [WEEK_READ]: { body: weekRead({ entries: [{ ...oneToOne, readerIs: 'invitee', myAnswer: 'accepted' }] }) } }, COACH);
    await grid();
    await userEvent.click(screen.getByRole('button', { name: /^1:1 coaching: 1:1 coaching — Indah/ }));
    expect(within(screen.getByRole('dialog')).queryByRole('link', { name: 'Start coaching session' })).not.toBeInTheDocument();
    cleanup();
    show({ [WEEK_READ]: { body: weekRead({ entries: [oneToOne] }) } }, AGUS);
    await grid();
    await userEvent.click(screen.getByRole('button', { name: /^1:1 coaching: 1:1 coaching — Indah/ }));
    expect(within(screen.getByRole('dialog')).queryByRole('link', { name: 'Start coaching session' })).not.toBeInTheDocument();
  });

  it('UI-104 #7 several coachees: one Coach <name> each, nobody the server says they do not coach; nobody invited: Pick who to coach', async () => {
    const several = entry({
      entryId: 'e-12', type: 'coaching', title: 'Group 1:1',
      invitees: [
        { membershipId: 'mem-indah', name: 'Indah Permata', placed: false, answer: 'accepted', readerCoaches: true },
        { membershipId: 'mem-siti', name: 'Siti Rahmawati', placed: false, answer: 'pending', readerCoaches: true },
        { membershipId: 'mem-peer', name: 'Peer Agent', placed: false, answer: 'pending', readerCoaches: false },
      ],
    });
    const nobody = entry({ entryId: 'e-13', type: 'coaching', title: 'Open 1:1', date: '2026-09-29', invitees: [] });
    show({ [WEEK_READ]: { body: weekRead({ entries: [several, nobody] }) } }, COACH);
    await grid();
    await userEvent.click(screen.getByRole('button', { name: /^1:1 coaching: Group 1:1/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Group 1:1' });
    expect(within(dialog).getAllByRole('link', { name: /^Coach / }).map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Coach Indah', '/coaching/mem-indah/session'], ['Coach Siti', '/coaching/mem-siti/session'],
    ]);
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: /^1:1 coaching: Open 1:1/ }));
    expect(within(await screen.findByRole('dialog', { name: 'Open 1:1' })).getByRole('button', { name: 'Pick who to coach' })).toBeInTheDocument();
  });

  it('P19.9-T6 AC-2 an Agent who leads coaches from their 1:1 — Coach <name> for whom the server says they coach — and is offered no picker that would find nobody (ADR-0234)', async () => {
    const AGENT_COACH = makeMe({
      ...COACH,
      membership: { ...COACH.membership!, orgLevelCode: 'AGENT', hierarchyRole: 'agent', directCount: 1 },
    });
    const theirs = entry({
      entryId: 'e-14', type: 'coaching', title: '1:1 coaching — Tari',
      invitees: [{ membershipId: 'mem-tari', name: 'Tari Anggraini', placed: false, answer: 'accepted', readerCoaches: true }],
    });
    const nobody = entry({ entryId: 'e-15', type: 'coaching', title: 'Open 1:1', date: '2026-09-29', invitees: [] });
    show({ [WEEK_READ]: { body: weekRead({ entries: [theirs, nobody] }) } }, AGENT_COACH);
    await grid();
    await userEvent.click(screen.getByRole('button', { name: /^1:1 coaching: 1:1 coaching — Tari/ }));
    expect(within(await screen.findByRole('dialog', { name: '1:1 coaching — Tari' })).getByRole('link', { name: 'Start coaching session' }))
      .toHaveAttribute('href', '/coaching/mem-tari/session');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: /^1:1 coaching: Open 1:1/ }));
    expect(within(await screen.findByRole('dialog', { name: 'Open 1:1' })).queryByRole('button', { name: 'Pick who to coach' })).not.toBeInTheDocument();
  });

  it('UI-104 #8 Travel’s Sepanjang hari is on by default; off, it takes a start and an end date and time, and saves allDay false', async () => {
    const stub = show({ 'POST /calendar/entries': { status: 201, body: trip({ allDay: false }) } });
    await grid();
    await userEvent.click(screen.getByRole('button', { name: '+ New event' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Travel' }));
    const allDay = within(dialog).getByRole('switch', { name: 'All day' });
    expect(allDay).toBeChecked();
    expect(within(dialog).getByLabelText('Departure date')).toBeInTheDocument();
    await userEvent.click(allDay);
    for (const label of ['Start date', 'Start', 'End date', 'End']) expect(within(dialog).getByLabelText(label)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Start'), { target: { value: '07:30' } });
    fireEvent.change(within(dialog).getByLabelText('End'), { target: { value: '18:00' } });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save event' }));
    await waitFor(() => expect(calls(stub, '/calendar/entries', 'POST')).toHaveLength(1));
    expect(bodyOf(calls(stub, '/calendar/entries', 'POST')[0])).toMatchObject({
      type: 'travel', allDay: false, startsOn: '2026-09-28', start: '07:30', endsOn: '2026-09-29', end: '18:00',
    });
  });

  it('UI-104 #8 an all-day trip is a Trip-row bar with the plane line icon in Week, and a Hari x/y line in the Agenda; no emoji', async () => {
    show();
    await grid();
    const tripRow = document.querySelector<HTMLElement>('[data-trip-row]')!;
    expect(within(tripRow).getByRole('button', { name: 'Travel: Client trip — Surabaya' }).querySelector('svg')).not.toBeNull();
    expect(document.body.textContent).not.toMatch(/✈/);
    cleanup();
    onPhone();
    show();
    const r = await region();
    expect(within(today(r)).getByRole('button', { name: 'Travel: Client trip — Surabaya' })).toHaveTextContent('Day 1/2');
    expect(within(r.querySelector<HTMLElement>('[data-day="2026-09-29"]')!).getByRole('button', { name: 'Travel: Client trip — Surabaya' }))
      .toHaveTextContent('Day 2/2');
  });

  it('UI-104 #8 the Trip row is drawn only when a trip falls in the visible days', async () => {
    show({ [WEEK_READ]: { body: weekRead({ entries: [entry()] }) } });
    await grid();
    expect(document.querySelector('[data-trip-row]')).toBeNull();
  });

  it('UI-104 #9 unticking a type hides it at once in every view, auto items included: Task takes the Tugas, Event the events joined', async () => {
    // A laptop's row under the toolbar, shown until hidden: a phone's *Filter* holds *Melihat* alone since P19.8-T3 AC-6.
    show({ [AGENDA_READ]: { body: agendaWith() } }, AGUS, { view: 'agenda' });
    const r = await region();
    const chips = screen.getByRole('group', { name: 'Type' });
    await userEvent.click(within(chips).getByRole('button', { name: 'Task' }));
    expect(within(chips).getByRole('button', { name: 'Task' })).toHaveAttribute('aria-pressed', 'false');
    expect(within(r).queryByRole('region', { name: 'Tasks' })).not.toBeInTheDocument();
    expect(within(r).queryByRole('button', { name: /^Task: Prospecting call block/ })).not.toBeInTheDocument();
    await userEvent.click(within(chips).getByRole('button', { name: 'Event' }));
    expect(within(r).queryByRole('link', { name: /^Event: BOP Surabaya/ })).not.toBeInTheDocument();
    await userEvent.click(within(chips).getByRole('button', { name: 'Task' }));
    expect(within(r).getByRole('region', { name: 'Tasks' })).toBeInTheDocument();
  });

  it('UI-104 #1 #2 #9 the Agenda with Tugas, a joined event and the chips, 3 Hari, and the popup pass axe (WCAG 2.1 AA)', async () => {
    onPhone();
    show({ [AGENDA_READ]: { body: agendaWith() }, [`${THREE_READ}&date=2026-09-28`]: { body: threeDayRead({ tasks, events: [joinedEvent()] }) } });
    await region();
    const clean = async (state: string) => {
      const results = await axe(document.body, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
      expect([state, (results.violations ?? []).map((v) => v.id)]).toEqual([state, []]);
    };
    await clean('agenda with Tugas');
    await chooseView('three_days');
    await waitFor(() => expect(document.querySelector('[data-three-days]')).not.toBeNull());
    await clean('3 Hari');
    await userEvent.click(screen.getByRole('button', { name: 'Tasks on Mon, 28 Sep: 2' }));
    await clean('Tugas popup');
  });
});

/**
 * **Phase 19.1 — P19.1-T3, Calendar** (UI-117 to UI-120, UI-144; the 6 Nov handover's UI-154 and UI-156;
 * `functional/calendar.md`, *November 2026*): one toolbar in every view and at every size, one time grid for 3 Hari and
 * Week, *Tugas* blue, today shaded on a phone and circled from 768px (OD-252), the default view by size and the last
 * one remembered, the merged empty days, and *+ Event baru*'s layout. jsdom is a laptop unless `atWidth` says otherwise.
 * Today is Monday 28 Sep 2026, 09:45 in the office, in these doubles.
 */
describe('P19.1-T3 — Calendar: one toolbar, one time grid, Tugas blue, today', () => {
  const tasks = [coachingTask(), leadTask()];
  const ALL_VIEWS = {
    [AGENDA_READ]: { body: agendaRead({ tasks }) },
    [THREE_READ]: { body: threeDayRead({ tasks }) },
    [MONTH_READ]: { body: monthRead({ tasks }) },
    [WEEK_READ]: { body: weekRead({ tasks }) },
  };
  const toolbar = () => document.querySelector<HTMLElement>('[data-toolbar]')!;
  /** What a row of controls holds, each by its name or its words — the range by a placeholder, since it is the period's. */
  const controlsOf = (row: Element) => [...row.querySelectorAll('button, select, [aria-live]')]
    .filter((el) => !el.closest('[role="group"]') || el.getAttribute('role') === 'group')
    .map((el) => (el.hasAttribute('aria-live') ? '{range}' : el.getAttribute('aria-label') ?? el.textContent));
  const groupOf = () => screen.getByRole('group', { name: 'View' });
  const pick = async (view: string) => userEvent.click(within(groupOf()).getByRole('button', { name: view }));

  it('P19.1-T3 AC-1 a laptop: one row — Today ‹ › range · Agenda | 3 Days | Week | Month · Filters · + New event — the same in every view', async () => {
    show(ALL_VIEWS);
    await grid();
    const row = toolbar();
    const drawn = () => [...toolbar().children].map((el) => (el.getAttribute('role') === 'group'
      ? `[${[...el.querySelectorAll('button')].map((b) => b.textContent).join(' | ')}]`
      : el.hasAttribute('aria-live') ? '{range}' : el.getAttribute('aria-label') ?? el.textContent));
    const expected = ['Today', 'Previous week', 'Next week', '{range}', '', '[Agenda | 3 Days | Week | Month]', 'Filters', '+ New event'];
    expect(drawn()).toEqual(expected);
    expect(row.className).toContain('flex-nowrap');
    // No navigation inside the grid's card, and no second picker, in any view.
    for (const view of ['Agenda', '3 Days', 'Month', 'Week']) {
      await pick(view);
      await waitFor(() => expect(within(groupOf()).getByRole('button', { name: view })).toHaveAttribute('aria-pressed', 'true'));
      expect(toolbar()).toBe(row);
      expect(drawn().map((d) => d.replace(/^(Previous|Next) (week|month|3 days)$/, '$1'))).toEqual(
        expected.map((d) => d.replace(/^(Previous|Next) week$/, '$1')),
      );
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    }
  });

  it('P19.1-T3 AC-1 a tablet: Today ‹ › range … Filters, then the switcher across and + New event — the same in every view', async () => {
    atWidth(768);
    show(ALL_VIEWS);
    await screen.findByRole('region', { name: 'Calendar, 28 – 30 Sep 2026' });
    const first = toolbar();
    const second = first.nextElementSibling as HTMLElement;
    expect(controlsOf(first)).toEqual(['Today', 'Previous 3 days', 'Next 3 days', '{range}', 'Filters']);
    expect(within(second).getByRole('group', { name: 'View' }).className).toContain('flex-1');
    expect(within(second).getByRole('button', { name: '+ New event' })).toBeInTheDocument();
    for (const view of ['Agenda', 'Week', 'Month', '3 Days']) {
      await pick(view);
      await waitFor(() => expect(within(groupOf()).getByRole('button', { name: view })).toHaveAttribute('aria-pressed', 'true'));
      expect(toolbar()).toBe(first);
      expect(first.nextElementSibling).toBe(second);
      expect(controlsOf(first).length).toBe(5);
    }
  });

  it('P19.1-T3 AC-2 a phone keeps its toolbar in all four views — no second picker, the range whole (2 – 4 Nov style)', async () => {
    atWidth(360);
    show({ ...ALL_VIEWS, [`${THREE_READ}&date=2026-09-28`]: { body: threeDayRead({ tasks }) } });
    await screen.findByRole('region', { name: `Calendar, ${RANGE}` });
    const row = toolbar();
    for (const view of ['three_days', 'week', 'month', 'agenda']) {
      await chooseView(view);
      await waitFor(() => expect(viewButton()).toHaveAccessibleName(`View ${VIEW_WORDS[view]}`));
      expect(toolbar()).toBe(row);
      expect(buttonsOf(row).map((b) => b.replace(/^(Previous|Next) .*$/, '$1'))).toEqual(['Today', 'Previous', 'Next', `View ${VIEW_WORDS[view]}`, 'Filters']);
      // One picker, and no native select (P19.8-T3 AC-1).
      expect(document.querySelectorAll('[data-picker-button]')).toHaveLength(1);
      expect(document.querySelector('select')).toBeNull();
      const range = row.nextElementSibling!.querySelector('[aria-live]')!;
      expect(range.className).toContain('whitespace-nowrap');
      expect(range.className).not.toContain('truncate');
    }
    // 3 Hari's range: the month said once.
    await chooseView('three_days');
    expect(await screen.findByText('28 – 30 Sep 2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous 3 days' })).toBeInTheDocument();
  });

  it.each([[360], [375], [768], [1280]])('P19.8-T1 AC-7, P19.8-T3 AC-1 MOB UI-171 at %ipx every toolbar control is 13px / 600 / 44px — no 16px / 48px, no native select', async (width) => {
    atWidth(width);
    show(ALL_VIEWS);
    await waitFor(() => expect(toolbar()).not.toBeNull());
    await screen.findAllByRole('region');
    const rows = [toolbar(), ...(width < 1024 ? [toolbar().nextElementSibling!] : [])];
    const controls = rows.flatMap((row) => [...row.querySelectorAll<HTMLElement>('button')]);
    expect(controls.length).toBeGreaterThan(4);
    // Each 44px itself, or a segment of the switcher's 44px track, or a half of ‹ ›'s 44px pill.
    for (const control of controls) expectHeaderSize(control, width);
    // ‹ › at the same weight as their neighbours (UI-156: they were 400).
    expect(screen.getByRole('button', { name: /^Previous/ }).className).toContain('font-semibold');
    expect(document.querySelector('select')).toBeNull();
    if (width < 768) {
      // The picker takes the row's free width, so *Agenda* is whole at 360px; its neighbours keep theirs, 10px either side.
      const picker = viewButton();
      expect(picker.className.split(' ')).toEqual(expect.arrayContaining(['flex-1', 'min-w-0']));
      for (const name of ['Today', 'Filters']) expect(wears(screen.getByRole('button', { name }), width).split(' ')).toEqual(expect.arrayContaining(['shrink-0', 'px-2.5']));
      expect(picker).toHaveTextContent('Agenda');
    }
  });

  it('P19.1-T3 AC-4 3 Hari and Week are one time grid: hours 07:00 at the top of their row, opened an hour before now, an orange now-line', async () => {
    atWidth(768);
    show(ALL_VIEWS);
    const three = await screen.findByRole('region', { name: 'Calendar, 28 – 30 Sep 2026' });
    const look = (region: HTMLElement) => {
      const label = within(region).getByText('07:00');
      return {
        grid: region.getAttribute('data-time-grid'),
        label: label.className,
        gutter: label.parentElement!.className,
        scrollTop: region.scrollTop,
        now: region.querySelector('[data-now]')!.className,
      };
    };
    const threeLook = look(three);
    await pick('Week');
    const week = await grid();
    expect(look(week)).toEqual(threeLook);
    // 09:45 less an hour: 08:00; top-aligned, never shifted up under the Tugas row; the line orange.
    expect(threeLook.scrollTop).toBe(8 * HOUR_PX);
    expect(threeLook.label).toContain('pt-0.5');
    expect(threeLook.label).not.toMatch(/translate/);
    expect(threeLook.now).toContain('border-primary');
    // The day heads and the Tugas row stay above the hours' scroll box.
    expect(week.previousElementSibling!.querySelector('[data-task-row]')).not.toBeNull();
  });

  it('P19.1-T3 AC-4 on another week the grid opens at 07:00', async () => {
    show({ [WEEK_READ]: { body: weekRead({ today: '2026-10-07' }) } });
    expect((await grid()).scrollTop).toBe(7 * HOUR_PX);
  });

  it('P19.1-T3 AC-5 a phone: today’s whole column shaded in 3 Hari — head, Tugas cell, hours — its date in today’s ink with no circle', async () => {
    atWidth(375);
    show({ ...ALL_VIEWS, [`${THREE_READ}&date=2026-09-28`]: { body: threeDayRead({ tasks }) } });
    await screen.findByRole('region', { name: `Calendar, ${RANGE}` });
    await chooseView('three_days');
    const view = await waitFor(() => document.querySelector<HTMLElement>('[data-three-days]')!);
    const date = view.querySelector<HTMLElement>('[aria-current="date"]')!;
    const head = date.parentElement!;
    const pill = within(view).getByRole('button', { name: 'Tasks on Mon, 28 Sep: 2' });
    const column = within(view).getByRole('group', { name: 'Monday, 28 Sep 2026' });
    for (const cell of [head, pill.parentElement!, column]) expect(wears(cell, 375).split(' ')).toContain('bg-today');
    for (const cell of [head, pill.parentElement!, column]) expect(wears(cell, 768)).not.toContain('bg-today');
    expect(wears(date, 375)).not.toMatch(/bg-amber|rounded-full.*bg-/);
    // The Agenda keeps its *Hari ini* band, in today's shade and ink.
    await chooseView('agenda');
    const band = await screen.findByRole('heading', { level: 2, name: 'Monday, 28 Sep 2026 · Today' });
    expect(band.className).toEqual(expect.stringContaining('bg-today'));
    expect(band.className).toContain('text-today-ink');
  });

  it('P19.1-T3 AC-5, AC-7 a phone’s Month: today’s cell shaded, no circle; a grey count pill and a blue ✓ Tugas pill under the day; no dots', async () => {
    atWidth(375);
    show({ [MONTH_READ]: { body: monthRead({ tasks }) } }, AGUS, { view: 'month' });
    await screen.findByText('Sep 2026');
    const today = document.querySelector<HTMLElement>('[data-date="2026-09-28"]')!;
    expect(today.className).toContain('bg-today');
    const number = today.querySelector('span > span')!;
    expect(number.className).toContain('text-today-ink');
    expect(number.className).not.toContain('bg-primary');
    const events = today.querySelector<HTMLElement>('[data-event-count]')!;
    expect(events).toHaveTextContent('2');
    expect(events.className).toContain('bg-pill-grey');
    const tugas = today.querySelector<HTMLElement>('[data-task-badge]')!;
    expect(tugas).toHaveTextContent('2');
    expect(tugas.className).toContain('bg-tugas');
    expect(tugas.querySelector('svg')).not.toBeNull();
    // Under the day, not beside it; no dot anywhere (D-27).
    expect(number.compareDocumentPosition(events) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.querySelector('[data-date] .rounded-full.h-1\\.5')).toBeNull();
    // Another month's day is grey.
    expect(document.querySelector('[data-date="2026-08-31"]')!.className).toContain('bg-hover-row');
  });

  it('P19.1-T3 AC-6 a phone: every Tugas piece blue — the checklist’s dashed border and heading, a ticked box, the count pill — and none green', async () => {
    atWidth(375);
    const stub = show({
      ...ALL_VIEWS,
      'PUT /coaching/sessions/sess-1/action-items/item-1/done': { body: { sessionId: 'sess-1', itemId: 'item-1', done: true } },
    });
    const region = await screen.findByRole('region', { name: `Calendar, ${RANGE}` });
    const list = within(region).getByRole('region', { name: 'Tasks' });
    expect(list.className).toContain('border-tugas-edge');
    expect(list.firstElementChild!.className).toContain('text-tugas-ink');
    const box = within(list).getByRole('checkbox', { name: 'Done: From: Wilson Tanoto' });
    expect(box.nextElementSibling!.className).toContain('border-tugas-ink');
    await userEvent.click(box);
    await waitFor(() => expect(calls(stub, '/action-items/item-1/done', 'PUT')).toHaveLength(1));
    await waitFor(() => expect(box.nextElementSibling!.className).toContain('bg-tugas-ink'));
    expect(list.outerHTML).not.toMatch(/success|green/);
    // 3 Hari's and Week's count pill.
    await chooseView('week');
    const pill = await screen.findByRole('button', { name: 'Tasks on Mon, 28 Sep: 1' });
    expect(pill.firstElementChild!.className.split(' ')).toEqual(expect.arrayContaining(['bg-tugas', 'text-tugas-ink']));
    expect(pill.outerHTML).not.toMatch(/amber|success|green/);
    // *Tugas* in the 46px gutter, one line, right-aligned 4px from the line (P19.8-T3 AC-4; MOB UI-174).
    const label = document.querySelector<HTMLElement>('[data-task-row]')!.firstElementChild!;
    expect(label).toHaveTextContent('Tasks');
    expect(wears(label, 375).split(' ')).toEqual(expect.arrayContaining(['whitespace-nowrap', 'w-[46px]', 'text-xs', 'justify-end', 'pr-1']));
  });

  it('P19.1-T3 AC-6 the Tugas blue reaches the tablet and the laptop too (Decisions 6), and a compared person’s group is blue', async () => {
    show(ALL_VIEWS);
    await grid();
    const pill = screen.getByRole('button', { name: 'Tasks on Mon, 28 Sep: 2' });
    expect(pill.firstElementChild!.className).toContain('bg-tugas');
    await pick('Agenda');
    const list = await screen.findByRole('region', { name: 'Tasks' });
    expect(list.className).toContain('border-tugas-edge');
  });

  it('P19.9-T5 AC-1 an empty week in the Agenda is seven bands, each day its own with No events (was two, P19.1-T3 AC-7)', async () => {
    atWidth(375);
    show({ [AGENDA_READ]: { body: agendaRead({ entries: [] }) } });
    const region = await screen.findByRole('region', { name: `Calendar, ${RANGE}` });
    expect(within(region).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Monday, 28 Sep 2026 · Today', 'Tuesday, 29 Sep 2026', 'Wednesday, 30 Sep 2026', 'Thursday, 1 Oct 2026',
      'Friday, 2 Oct 2026', 'Saturday, 3 Oct 2026', 'Sunday, 4 Oct 2026',
    ]);
    expect(within(region).getAllByText('No events')).toHaveLength(7);
  });

  it('P19.1-T3 AC-8 a laptop: Viewing and the type chips share one row under the toolbar, which Filters hides and shows', async () => {
    show({ ...ALL_VIEWS, '/calendar/downline': { body: DOWNLINE } });
    await grid();
    const row = document.querySelector<HTMLElement>('[data-filter-row]')!;
    expect(row).toBeVisible();
    const line = row.firstElementChild as HTMLElement;
    expect(within(line).getByText('Viewing:').closest('[data-compare-bar]')!.parentElement).toBe(line);
    expect(within(line).getByRole('group', { name: 'Type' }).parentElement).toBe(line);
    // Not a card of its own any more: no frame, no margin of its own.
    expect(line.querySelector('[data-compare-bar]')!.className).not.toMatch(/\bborder\b|\bmb-4\b/);
    // The chips are 32px targets on a laptop, 44px below it.
    const chip = within(line).getByRole('button', { name: 'Task' });
    expect(wears(chip, 1280).split(' ')).toContain('min-h-8');
    expect(wears(chip, 768).split(' ')).toContain('min-h-11');
    const filters = screen.getByRole('button', { name: 'Filters' });
    await userEvent.click(filters);
    expect(filters).toHaveAttribute('aria-expanded', 'false');
    expect(row).not.toBeVisible();
    await userEvent.click(filters);
    expect(row).toBeVisible();
  });

  it('P19.1-T3 AC-8 a tablet: Viewing and Jenis live in the Filter panel, the button navy while it is open, every control 44px or more', async () => {
    atWidth(768);
    show({ ...ALL_VIEWS, '/calendar/downline': { body: DOWNLINE } });
    await screen.findByRole('region', { name: 'Calendar, 28 – 30 Sep 2026' });
    const filters = screen.getByRole('button', { name: 'Filters' });
    expect(filters).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('group', { name: 'Type' })).not.toBeInTheDocument();
    await userEvent.click(filters);
    expect(filters.className).toContain('bg-secondary');
    const panel = document.getElementById(filters.getAttribute('aria-controls')!)!;
    expect(within(panel).getByText('Viewing:')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: '+ Compare with downline' })).toBeInTheDocument();
    for (const chip of within(within(panel).getByRole('group', { name: 'Type' })).getAllByRole('button')) {
      expect(wears(chip, 768).split(' ')).toContain('min-h-11');
    }
    // The Tugas row's pill is a 44px target on a tablet.
    const pill = screen.getByRole('button', { name: 'Tasks on Mon, 28 Sep: 2' });
    expect(wears(pill, 768).split(' ')).toContain('h-11');
    await userEvent.click(filters);
    expect(filters.className).not.toContain('bg-secondary');
  });

  it('P19.1-T3 AC-9 a tablet opens on 3 Hari, a laptop on Week, a phone on the Agenda', async () => {
    atWidth(768);
    let stub = show(ALL_VIEWS);
    await waitFor(() => expect(calls(stub, '/calendar/entries')[0]?.url).toMatch(/\?view=three_days$/));
    cleanup();
    vi.unstubAllGlobals();
    atWidth(1280);
    stub = show(ALL_VIEWS);
    await waitFor(() => expect(calls(stub, '/calendar/entries')[0]?.url).toMatch(/\?view=week$/));
    cleanup();
    vi.unstubAllGlobals();
    atWidth(375);
    stub = show(ALL_VIEWS);
    await waitFor(() => expect(calls(stub, '/calendar/entries')[0]?.url).toMatch(/\?view=agenda$/));
  });

  it('P19.1-T3 AC-9 remembers the last view chosen on the device from 768px, and a refused storage falls back to the default', async () => {
    const stub = show(ALL_VIEWS);
    await grid();
    await pick('Month');
    await screen.findByText('Sep 2026');
    expect(window.localStorage.getItem('ab.calendar.view')).toBe('month');
    cleanup();
    const again = show(ALL_VIEWS);
    await screen.findByText('Sep 2026');
    expect(calls(again, '/calendar/entries')[0].url).toMatch(/\?view=month$/);
    expect(calls(stub, '/calendar/entries').length).toBeGreaterThan(0);
    cleanup();
    // A phone opens on the Agenda whatever was kept, and keeps nothing it chooses.
    atWidth(375);
    show(ALL_VIEWS);
    await screen.findByRole('region', { name: `Calendar, ${RANGE}` });
    expect(viewButton()).toHaveAccessibleName('View Agenda');
    await chooseView('week');
    expect(window.localStorage.getItem('ab.calendar.view')).toBe('month');
    cleanup();
    vi.unstubAllGlobals();
    // Storage refused: the size's default, and nothing breaks.
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('SecurityError'); });
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('SecurityError'); });
    try {
      const refused = show(ALL_VIEWS);
      await grid();
      expect(calls(refused, '/calendar/entries')[0].url).toMatch(/\?view=week$/);
      await pick('Agenda');
      await waitFor(() => expect(within(groupOf()).getByRole('button', { name: 'Agenda' })).toHaveAttribute('aria-pressed', 'true'));
    } finally {
      getItem.mockRestore();
      setItem.mockRestore();
    }
  });

  it('P19.1-T3 AC-9 a laptop’s Month: an event line reads its title first, the days of the months either side grey', async () => {
    show(ALL_VIEWS, AGUS, { view: 'month' });
    await screen.findByText('Sep 2026');
    const line = screen.getByRole('button', { name: 'Internal meeting: Weekly unit standup, 9-9:30' });
    expect(line.firstElementChild).toHaveTextContent('Weekly unit standup');
    expect(document.querySelector('[data-date="2026-10-01"]')!.className).toContain('bg-hover-row');
  });

  it('P19.1-T3 AC-10 + New event from 768px: no sub-line, Date on its own row, Start | End half and half, the type chips one line each', async () => {
    show();
    await grid();
    await userEvent.click(screen.getByRole('button', { name: '+ New event' }));
    const dialog = await screen.findByRole('dialog', { name: 'New event' });
    expect(dialog).not.toHaveAccessibleDescription();
    const timing = dialog.querySelector<HTMLElement>('[data-timing]')!;
    const [date, start, end] = [...timing.children] as HTMLElement[];
    expect(within(date).getByLabelText('Date')).toBeInTheDocument();
    expect(wears(date, 768).split(' ')).toContain('basis-full');
    expect(wears(date, 375)).not.toContain('basis-full');
    for (const half of [start, end]) expect(half.className).toContain('flex-1');
    for (const chip of within(within(dialog).getByRole('group', { name: 'Type' })).getAllByRole('button')) {
      expect(wears(chip, 1280).split(' ')).toEqual(expect.arrayContaining(['flex-none', 'whitespace-nowrap']));
      expect(wears(chip, 768).split(' ')).toContain('min-h-11');
      expect(wears(chip, 375).split(' ')).toContain('flex-[1_1_30%]');
    }
    // The footer is pinned, Cancel then Save event.
    expect(within(dialog).getAllByRole('button').slice(-2).map((b) => b.textContent)).toEqual(['Cancel', 'Save event']);
  });

  it('P19.1-T3 AC-10 a phone keeps the sub-line under New event', async () => {
    atWidth(375);
    show();
    await screen.findByRole('region', { name: `Calendar, ${RANGE}` });
    await userEvent.click(screen.getByRole('button', { name: '+ New event' }));
    const dialog = await screen.findByRole('dialog', { name: 'New event' });
    await waitFor(() => expect(dialog).toHaveAccessibleDescription('Add a meeting, task, or coaching session to your calendar.'));
  });

  it('P19.1-T3 AC-11 keeps the type colours — the Task entry its green, a Travel bar its teal — and the 3px coloured left border', async () => {
    show();
    await grid();
    const task = screen.getByRole('button', { name: 'Task: Prospecting call block, 10:00–11:30' });
    expect(task.className.split(' ')).toEqual(expect.arrayContaining(['border-l-[3px]', 'border-success']));
    expect(screen.getByRole('button', { name: 'Travel: Client trip — Surabaya' }).className).toContain('bg-teal/[0.14]');
    const swatch = within(screen.getByRole('group', { name: 'Type' })).getByRole('button', { name: 'Task' }).firstElementChild!;
    expect(swatch.className).toContain('bg-success');
  });

  it('P19.1-T3 AC-1 to AC-10 a tablet’s 3 Hari with the Filter open, and a phone’s Month, pass axe (WCAG 2.1 AA)', async () => {
    const clean = async (state: string) => {
      const results = await axe(document.body, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
      expect([state, (results.violations ?? []).map((v) => v.id)]).toEqual([state, []]);
    };
    atWidth(768);
    show({ ...ALL_VIEWS, '/calendar/downline': { body: DOWNLINE } });
    await screen.findByRole('region', { name: 'Calendar, 28 – 30 Sep 2026' });
    await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
    await clean('tablet 3 Hari, Filter open');
    cleanup();
    vi.unstubAllGlobals();
    atWidth(375);
    show({ [MONTH_READ]: { body: monthRead({ tasks }) } }, AGUS, { view: 'month' });
    await screen.findByText('Sep 2026');
    await clean('phone Month with its pills');
  });
});

/**
 * **P19.8-T3 — the Calendar on a phone, as the owner approved it on 7 November** (`revisions/2026-11-09/`, the brief's
 * *Calendar*, MOB UI-171 to UI-175, `calendar-mobile-stopmotion-2026-11-07.html`; ADR-0226, ADR-0227). Each AC at 375px
 * and 360px, the two widths the review walked.
 */
describe('P19.8-T3 — Calendar: the header controls, 3 Hari at the top, today one stripe, the 46px column, one way to compare', () => {
  const tasks = [coachingTask(), leadTask()];
  const VIEWS = {
    [AGENDA_READ]: { body: agendaRead({ tasks }) },
    [THREE_READ]: { body: threeDayRead({ tasks }) },
    [`${THREE_READ}&date=2026-09-28`]: { body: threeDayRead({ tasks }) },
    [MONTH_READ]: { body: monthRead({ tasks }) },
    [WEEK_READ]: { body: weekRead({ tasks }) },
  };
  const toolbar = () => document.querySelector<HTMLElement>('[data-toolbar]')!;
  const agenda = () => screen.findByRole('region', { name: `Calendar, ${RANGE}` });
  const three = () => screen.findByRole('region', { name: 'Calendar, 28 – 30 Sep 2026' });
  /** The page's own scroll: never moved by a view (MOB UI-172). */
  const pageTop = () => (document.scrollingElement ?? document.documentElement).scrollTop;

  describe.each([[375], [360]])('at %ipx', (width) => {
    it(`P19.8-T3 AC-1 MOB UI-171 at ${width}px: Hari ini · ‹ › · the view picker · Filter, then the range and + Event baru; the picker a menu under its button`, async () => {
      atWidth(width);
      show(VIEWS);
      await agenda();
      const row = toolbar();
      expect(buttonsOf(row)).toEqual(['Today', 'Previous week', 'Next week', 'View Agenda', 'Filters']);
      for (const control of row.querySelectorAll<HTMLElement>('button')) expectHeaderSize(control, width);
      const second = row.nextElementSibling as HTMLElement;
      expect(second.querySelector('[aria-live]')!.className.split(' ')).toEqual(expect.arrayContaining(['text-lg', 'font-bold', 'whitespace-nowrap']));
      const create = within(second).getByRole('button', { name: '+ New event' });
      expectHeaderSize(create, width);
      expect(create.className.split(' ')).toEqual(expect.arrayContaining(['rounded-pill', 'bg-primary']));
      // *Agenda* whole: the picker takes the free width and its words are never cut by a fixed box.
      expect(viewButton()).toHaveTextContent('Agenda');
      expect(viewButton().className).not.toMatch(/\bw-\[|\bmax-w-/);
      expect(document.querySelector('select')).toBeNull();
      // The menu under the button: the four views, the chosen one ticked; a choice closes it, the focus on the button.
      await userEvent.click(viewButton());
      expect(viewButton()).toHaveAttribute('aria-expanded', 'true');
      const menu = screen.getByRole('listbox', { name: 'View' });
      expect(within(menu).getAllByRole('option').map((o) => [o.textContent, o.getAttribute('aria-selected')])).toEqual([
        ['Agenda', 'true'], ['3 Days', 'false'], ['Week', 'false'], ['Month', 'false'],
      ]);
      expect(within(menu).getByRole('option', { name: 'Agenda' }).querySelector('svg')).not.toBeNull();
      await userEvent.click(within(menu).getByRole('option', { name: '3 Days' }));
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      expect(viewButton()).toHaveFocus();
      expect(await three()).toBeInTheDocument();
      expect(viewButton()).toHaveAccessibleName('View 3 Days');
      // Escape closes it, nothing chosen.
      await userEvent.click(viewButton());
      await userEvent.keyboard('{Escape}');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      expect(viewButton()).toHaveAccessibleName('View 3 Days');
    });

    it(`P19.8-T3 AC-2 MOB UI-172 at ${width}px: 3 Hari opens at the top — the page still, the grid its own box from 07:00 to the screen’s foot; Week the same`, async () => {
      atWidth(width);
      const scrollTo = vi.fn();
      vi.stubGlobal('scrollTo', scrollTo);
      show(VIEWS);
      await agenda();
      await chooseView('three_days');
      const box = await three();
      expect(pageTop()).toBe(0);
      expect(scrollTo).not.toHaveBeenCalled();
      expect(box).toHaveAttribute('data-time-grid', 'box');
      expect(box).toHaveAttribute('data-fill', 'true');
      // To the foot of the screen (jsdom's window is 768px tall and the box starts at its top), never the 620px cap.
      expect(box.style.height).toBe(`${window.innerHeight}px`);
      expect(box.className).not.toContain('max-h-[620px]');
      // 07:00 at its top although it is 09:45 — an hour before now would be 08:00 — and 00:00–07:00 above it.
      expect(box.scrollTop).toBe(7 * HOUR_PX);
      expect(within(box).getByText('00:00')).toBeInTheDocument();
      // The day heads and the Tugas row stand above the box; the now-line where it falls, in today's column.
      expect(box.previousElementSibling!.querySelector('[data-task-row]')).not.toBeNull();
      expect(within(box).getByRole('group', { name: 'Monday, 28 Sep 2026' }).querySelector('[data-now]')).toHaveStyle({ top: `${(585 / 60) * HOUR_PX}px` });
      // Full-bleed, down over the page's foot room to the screen's foot, behind the tab bar.
      const pane = box.closest<HTMLElement>('[data-three-days]')!;
      expect(wears(pane, width).split(' ')).toEqual(expect.arrayContaining(['-mx-4', '-mb-[calc(var(--tab-bar-space)+1.5rem)]', 'rounded-t-row']));
      // Week behaves the same; switching leaves the page at the top.
      await chooseView('week');
      const week = await grid();
      expect(pageTop()).toBe(0);
      expect(scrollTo).not.toHaveBeenCalled();
      expect(week).toHaveAttribute('data-fill', 'true');
      expect(week.scrollTop).toBe(7 * HOUR_PX);
      // *Hari ini* takes the grid back to 07:00, not to an hour before now.
      week.scrollTop = 900;
      await userEvent.click(screen.getByRole('button', { name: 'Today' }));
      expect(week.scrollTop).toBe(7 * HOUR_PX);
    });

    it(`P19.8-T3 AC-3 MOB UI-173 at ${width}px: today one unbroken stripe — its head, its Tugas cell and every hour — in 3 Hari and Week`, async () => {
      atWidth(width);
      show(VIEWS);
      await agenda();
      for (const view of ['three_days', 'week']) {
        await chooseView(view);
        const region = view === 'week' ? await grid() : await three();
        const head = region.previousElementSibling as HTMLElement;
        const date = head.querySelector<HTMLElement>('[aria-current="date"]')!;
        const taskCell = within(head).getByRole('button', { name: /^Tasks on Mon, 28 Sep/ }).parentElement!;
        const column = within(region).getByRole('group', { name: 'Monday, 28 Sep 2026' });
        for (const cell of [date.parentElement!, taskCell, column]) expect(wears(cell, width).split(' ')).toContain('bg-today');
        // Today's cell alone: every other day's is the card's white.
        const cells = [...head.querySelector('[data-task-row]')!.querySelectorAll<HTMLElement>('.place-items-center')];
        expect(cells.length).toBeGreaterThan(2);
        expect(cells.filter((cell) => wears(cell, width).split(' ').includes('bg-today'))).toEqual([taskCell]);
      }
    });

    it(`P19.8-T3 AC-4 MOB UI-174 at ${width}px: a 46px time column, Tugas and the hours right-aligned 4px from the line; Week’s seven days fit`, async () => {
      atWidth(width);
      show(VIEWS);
      await agenda();
      await chooseView('week');
      const region = await grid();
      const label = region.previousElementSibling!.querySelector('[data-task-row]')!.firstElementChild!;
      expect(label).toHaveTextContent('Tasks');
      expect(wears(label, width).split(' ')).toEqual(expect.arrayContaining(['w-[46px]', 'justify-end', 'pr-1', 'whitespace-nowrap']));
      const hour = within(region).getByText('07:00');
      expect(wears(hour, width).split(' ')).toEqual(expect.arrayContaining(['text-right', 'pr-1']));
      expect(wears(hour.parentElement!, width).split(' ')).toContain('w-[46px]');
      // From 768px the 56px gutter, as before.
      expect(wears(hour.parentElement!, 768).split(' ')).toContain('w-14');
      // Seven columns, no minimum width, nothing scrolling sideways; the grid the screen's full width.
      expect(within(region).getAllByRole('group')).toHaveLength(7);
      expect(region.closest('section')!.innerHTML).not.toMatch(/min-w-\[388px\]|overflow-x-auto/);
      expect(wears(region.closest('section')!, width).split(' ')).toContain('-mx-4');
    });

    it(`P19.8-T3 AC-6 the brief’s Calendar 3 at ${width}px: Filter opens Melihat alone — My Calendar · Compare with downline, 44px chips — navy while open`, async () => {
      atWidth(width);
      show({ ...VIEWS, '/calendar/downline': { body: DOWNLINE } });
      await agenda();
      const filters = screen.getByRole('button', { name: 'Filters' });
      await userEvent.click(filters);
      expect(filters.className.split(' ')).toEqual(expect.arrayContaining(['bg-secondary', 'text-secondary-contrast']));
      const panel = document.getElementById(filters.getAttribute('aria-controls')!)!;
      expect(panel).toHaveAttribute('data-filter-panel');
      expect(within(panel).getByText('Viewing')).toHaveClass('uppercase');
      const mine = within(panel).getByText('My Calendar');
      const compare = within(panel).getByRole('button', { name: 'Compare with downline' });
      for (const chip of [mine, compare]) expect(chip.className.split(' ')).toEqual(expect.arrayContaining(['min-h-11', 'text-base', 'font-semibold', 'rounded-pill']));
      expect(mine.querySelector('svg')).not.toBeNull();
      expect(within(panel).queryByRole('group', { name: 'Type' })).not.toBeInTheDocument();
      // The chip opens the same list as before.
      await userEvent.click(compare);
      expect(await screen.findByRole('textbox', { name: 'Search your downline…' })).toBeInTheDocument();
    });
  });

  it('P19.8-T3 AC-2 a tablet is checked the same way: 3 Hari in its own 620px box, the page still, opened an hour before now as before', async () => {
    atWidth(768);
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    show(VIEWS);
    const box = await three();
    expect(pageTop()).toBe(0);
    expect(scrollTo).not.toHaveBeenCalled();
    expect(box).toHaveAttribute('data-time-grid', 'box');
    expect(box).not.toHaveAttribute('data-fill');
    expect(box.className).toContain('max-h-[620px]');
    expect(box.style.height).toBe('');
    expect(box.scrollTop).toBe(8 * HOUR_PX);
  });

  it('P19.8-T3 AC-5 MOB UI-175 no person row on My Calendar in 3 Hari or Week; compared, both draw a person row above each person’s grid', async () => {
    const indahThree = threeDayRead({
      subject: { membershipId: 'mem-indah', name: 'Indah Permata', rung: { code: 'AGENT', label: 'Agent' }, phone: null },
      entries: [entry({ entryId: 'i-1', type: 'task', title: 'Prospecting', organiser: { membershipId: 'mem-indah', name: 'Indah Permata' }, readerIs: 'ancestor', date: '2026-09-29' })],
    });
    const stub = show({
      ...VIEWS,
      '/calendar/downline': { body: DOWNLINE },
      [`${THREE_READ}&date=2026-09-28&for=mem-indah`]: { body: indahThree },
      [`${WEEK_READ}&date=2026-09-28&for=mem-indah`]: { body: weekRead({ subject: indahThree.subject, entries: indahThree.entries }) },
    });
    await grid();
    const groupOf = () => screen.getByRole('group', { name: 'View' });
    // My Calendar: no *Agus Santoso · AB · You* above either grid.
    expect(screen.queryByText('AB · You')).not.toBeInTheDocument();
    await userEvent.click(within(groupOf()).getByRole('button', { name: '3 Days' }));
    await three();
    expect(screen.queryByText('AB · You')).not.toBeInTheDocument();
    // Compared: a pane each, a person row above each grid — in 3 Hari as in Week.
    await userEvent.click(screen.getByRole('button', { name: '+ Compare with downline' }));
    await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
    await userEvent.keyboard('{Escape}');
    for (const view of ['3 Days', 'Week']) {
      if (view === 'Week') await userEvent.click(within(groupOf()).getByRole('button', { name: 'Week' }));
      const range = view === 'Week' ? RANGE : '28 – 30 Sep 2026';
      const mine = await screen.findByRole('region', { name: 'Agus Santoso' });
      expect(within(mine).getByText('AB · You')).toBeInTheDocument();
      expect(within(mine).getByRole('region', { name: `Calendar, ${range}` })).toBeInTheDocument();
      const theirs = await screen.findByRole('region', { name: 'Indah Permata' });
      expect(within(theirs).getByText('Agent')).toBeInTheDocument();
      const grid2 = await within(theirs).findByRole('region', { name: `Calendar, Indah Permata, ${range}` });
      expect(within(grid2).getByRole('button', { name: 'Task: Prospecting, 09:00–09:30' })).toBeInTheDocument();
      // Their things are theirs: none joins the reader's own columns with an avatar any more.
      expect(within(mine).queryByRole('button', { name: /Prospecting, 09:00/ })).not.toBeInTheDocument();
    }
    expect(calls(stub, `${THREE_READ}&date=2026-09-28&for=mem-indah`)).toHaveLength(1);
  });

  it('P19.8-T3 AC-5 a phone with somebody compared: the panes stack, each its own 620px box opened at 07:00, the page holding them all', async () => {
    atWidth(375);
    show({
      ...VIEWS,
      '/calendar/downline': { body: DOWNLINE },
      [`${AGENDA_READ}&date=2026-09-28&for=mem-indah`]: { body: agendaRead({ subject: { membershipId: 'mem-indah', name: 'Indah Permata', rung: { code: 'AGENT', label: 'Agent' }, phone: null }, entries: [] }) },
      [`${THREE_READ}&date=2026-09-28&for=mem-indah`]: { body: threeDayRead({ subject: { membershipId: 'mem-indah', name: 'Indah Permata', rung: { code: 'AGENT', label: 'Agent' }, phone: null }, entries: [] }) },
    });
    await agenda();
    await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
    await userEvent.click(screen.getByRole('button', { name: 'Compare with downline' }));
    await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
    await userEvent.keyboard('{Escape}');
    await chooseView('three_days');
    const mine = await three();
    const theirs = await screen.findByRole('region', { name: 'Calendar, Indah Permata, 28 – 30 Sep 2026' });
    for (const box of [mine, theirs]) {
      expect(box).not.toHaveAttribute('data-fill');
      expect(box.className).toContain('max-h-[620px]');
      expect(box.scrollTop).toBe(7 * HOUR_PX);
    }
    expect(screen.getByRole('region', { name: 'Agus Santoso' })).toHaveTextContent('AB · You');
  });

  it('P19.8-T3 AC-6 a tablet keeps Melihat and Jenis in its Filter panel until its mockup (ADR-0226 §4)', async () => {
    atWidth(768);
    show({ ...VIEWS, '/calendar/downline': { body: DOWNLINE } });
    await three();
    await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const panel = document.getElementById(screen.getByRole('button', { name: 'Filters' }).getAttribute('aria-controls')!)!;
    expect(within(panel).getByText('Viewing:')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: '+ Compare with downline' })).toBeInTheDocument();
    expect(within(panel).getByRole('group', { name: 'Type' })).toBeInTheDocument();
  });

  describe('P19.8-T3 AC-7 MOB UI-169 the detail: red-outline Delete · white Edit · orange Close; Delete asks first', () => {
    it('P19.8-T3 AC-7 the organiser’s buttons, in the mockup’s order and look', async () => {
      atWidth(375);
      show(VIEWS, AGUS, { view: 'week' });
      await grid();
      await userEvent.click(standup());
      const dialog = await screen.findByRole('dialog', { name: 'Weekly unit standup' });
      const actions = dialog.querySelector<HTMLElement>('[data-detail-actions]')!;
      const [del, edit, close] = within(actions).getAllByRole('button');
      expect([del, edit, close].map((b) => b.textContent)).toEqual(['Delete', 'Edit', 'Close']);
      expect(del.className.split(' ')).toEqual(expect.arrayContaining(['border-alert', 'text-alert', 'bg-transparent']));
      expect(edit.className.split(' ')).toEqual(expect.arrayContaining(['bg-card', 'text-navy']));
      expect(close.className.split(' ')).toEqual(expect.arrayContaining(['bg-primary', 'text-primary-contrast']));
    });

    it('P19.8-T3 AC-7 Delete asks “Delete this event?” over the title and day; Cancel goes back to the detail; Delete, filled red, deletes pinned', async () => {
      atWidth(360);
      const stub = show({ ...VIEWS, 'DELETE /calendar/entries/e-standup': { body: { entryId: 'e-standup', deletedAt: '2026-09-28T03:00:00.000Z' } } }, AGUS, { view: 'week' });
      await grid();
      await userEvent.click(standup());
      await userEvent.click(within(await screen.findByRole('dialog', { name: 'Weekly unit standup' })).getByRole('button', { name: 'Delete' }));
      const question = await screen.findByRole('dialog', { name: 'Delete this event?' });
      expect(question).toHaveAccessibleDescription('Weekly unit standup · Monday, 28 Sep 2026');
      expect(within(question).getByText('Delete this event?').className).toContain('font-bold');
      const [cancel, confirm] = within(question).getAllByRole('button');
      expect([cancel.textContent, confirm.textContent]).toEqual(['Cancel', 'Delete']);
      for (const b of [cancel, confirm]) expect(b.className).toContain('flex-1');
      expect(confirm.className.split(' ')).toEqual(expect.arrayContaining(['bg-alert', 'text-white']));
      await userEvent.click(cancel);
      expect(screen.queryByRole('dialog', { name: 'Delete this event?' })).not.toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: 'Weekly unit standup' })).toBeInTheDocument();
      expect(calls(stub, '/calendar/entries/e-standup', 'DELETE')).toHaveLength(0);
      await userEvent.click(within(screen.getByRole('dialog', { name: 'Weekly unit standup' })).getByRole('button', { name: 'Delete' }));
      await userEvent.click(within(await screen.findByRole('dialog', { name: 'Delete this event?' })).getByRole('button', { name: 'Delete' }));
      await waitFor(() => expect(calls(stub, '/calendar/entries/e-standup?version=1', 'DELETE')).toHaveLength(1));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('P19.8-T3 AC-7 Edit event’s Delete asks the same question', async () => {
      show(VIEWS, AGUS, { view: 'week' });
      await grid();
      await userEvent.click(standup());
      await userEvent.click(within(await screen.findByRole('dialog', { name: 'Weekly unit standup' })).getByRole('button', { name: 'Edit' }));
      const edit = await screen.findByRole('dialog', { name: 'Edit event' });
      await userEvent.click(within(edit).getByRole('button', { name: 'Delete' }));
      const question = await screen.findByRole('dialog', { name: 'Delete this event?' });
      expect(question).toHaveAccessibleDescription('Weekly unit standup · Monday, 28 Sep 2026');
    });

    it('P19.8-T3 AC-7 nothing to write — a read-only support session, an ancestor — leaves Close alone, orange', async () => {
      show({ ...VIEWS, [WEEK_READ]: { body: weekRead({ entries: [entry({ readerIs: 'ancestor' })] }) } }, AGUS, { view: 'week' });
      await grid();
      await userEvent.click(standup());
      const actions = (await screen.findByRole('dialog', { name: 'Weekly unit standup' })).querySelector<HTMLElement>('[data-detail-actions]')!;
      const buttons = within(actions).getAllByRole('button');
      expect(buttons.map((b) => b.textContent)).toEqual(['Close']);
      expect(buttons[0].className).toContain('bg-primary');
    });
  });

  it('P19.8-T3 AC-8 D-30, D-32 kept on a phone: the Agenda’s grey day bands and today’s orange band, the Tugas checklist, the type colours', async () => {
    atWidth(360);
    show(VIEWS);
    const region = await agenda();
    const [today, ...rest] = within(region).getAllByRole('heading', { level: 2 });
    expect(today.className.split(' ')).toEqual(expect.arrayContaining(['bg-today', 'text-today-ink']));
    for (const band of rest) expect(band.className).toContain('bg-base');
    expect(within(region).getByRole('region', { name: 'Tasks' }).className).toContain('border-tugas-edge');
    expect(within(region).getByRole('button', { name: /^Internal meeting: Weekly unit standup/ }).className).toContain('border-navy-soft');
    // Month changes only in its header controls (the owner's *Still to do*): the toolbar above it is the same row.
    const row = toolbar();
    await chooseView('month');
    await screen.findByText('Sep 2026');
    expect(toolbar()).toBe(row);
    expect(buttonsOf(row)).toEqual(['Today', 'Previous month', 'Next month', 'View Month', 'Filters']);
  });

  it.each([[375], [360]])('P19.8-T3 AC-10 the mockup’s frames at %ipx — the fixed Agenda, the view menu, 3 Hari at the top, Week, Filter, the event’s detail — pass axe', async (width) => {
    atWidth(width);
    show({ ...VIEWS, '/calendar/downline': { body: DOWNLINE } });
    const clean = async (state: string) => {
      const results = await axe(document.body, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
      expect([state, (results.violations ?? []).map((v) => v.id)]).toEqual([state, []]);
    };
    await agenda();
    await clean('the fixed Agenda');
    await userEvent.click(viewButton());
    await screen.findByRole('listbox', { name: 'View' });
    await clean('the view menu open');
    await userEvent.click(screen.getByRole('option', { name: '3 Days' }));
    const box = await three();
    expect(box.scrollTop).toBe(7 * HOUR_PX);
    expect(pageTop()).toBe(0);
    await clean('3 Hari at the top');
    await chooseView('week');
    await grid();
    expect(screen.queryByText('AB · You')).not.toBeInTheDocument();
    await clean('Week');
    await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
    await clean('Filter open, Melihat alone');
    await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
    await chooseView('agenda');
    const region = await agenda();
    await userEvent.click(within(region).getByRole('button', { name: /^Internal meeting: Weekly unit standup/ }));
    await screen.findByRole('dialog', { name: 'Weekly unit standup' });
    await clean('the event’s detail');
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await screen.findByRole('dialog', { name: 'Delete this event?' });
    await clean('Delete asks first');
  });
});

/**
 * **P19.9-T5 — the owner's requests of 6 November for the Calendar** (R11, R12; ADR-0235, OD-290; parity I-919, I-920):
 * the Agenda lists every day under its own band, never a merged range; 3 Hari's *Tugas* row is one row whose cells fill
 * it — today's orange unbroken and no white band — also when none of the three days has a task (the owner's screenshot).
 * The row's heights are measured in a real browser, `time-grid.browser.spec.ts`; here, what the markup says.
 */
describe('P19.9-T5 — Calendar: each Agenda day its own band, 3 Hari’s Tugas row filled', () => {
  const three = () => screen.findByRole('region', { name: 'Calendar, 28 – 30 Sep 2026' });

  it.each([[375], [768], [1280]])('P19.9-T5 AC-1 at %ipx the Agenda heads each day with its own date — no range band anywhere', async (width) => {
    atWidth(width);
    show({ [AGENDA_READ]: { body: agendaRead({ entries: [] }) } }, AGUS, { view: 'agenda' });
    const region = await screen.findByRole('region', { name: `Calendar, ${RANGE}` });
    const headings = within(region).getAllByRole('heading', { level: 2 });
    expect(headings).toHaveLength(7);
    for (const heading of headings) expect(heading.textContent).not.toContain('–');
    // Each band its day, each empty day its own *No events*; today's band today's shade.
    expect([...region.querySelectorAll('[data-day]')].map((d) => d.getAttribute('data-day'))).toEqual([
      '2026-09-28', '2026-09-29', '2026-09-30', '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04',
    ]);
    expect(headings[0]).toHaveAttribute('aria-current', 'date');
    expect(headings[0]).toHaveClass('bg-today');
  });

  it.each([[375], [360]])('P19.9-T5 AC-2 at %ipx 3 Hari with no task on any of its three days: the strip fills the Tugas row, today’s cell shaded, a · in each', async (width) => {
    atWidth(width);
    show({ [AGENDA_READ]: { body: agendaRead() }, [THREE_READ]: { body: threeDayRead({ tasks: [] }) } });
    await screen.findByRole('region', { name: `Calendar, ${RANGE}` });
    await chooseView('three_days');
    const head = (await three()).previousElementSibling as HTMLElement;
    const row = head.querySelector<HTMLElement>('[data-task-row]')!;
    expect(wears(row, width).split(' ')).toEqual(expect.arrayContaining(['flex', 'h-11']));
    // The cause (I-920): the paged strip was as tall as its ·; it fills the row now, its transform untouched.
    const strip = row.querySelector<HTMLElement>('[data-pager-strip]')!;
    expect(wears(strip, width).split(' ')).toEqual(expect.arrayContaining(['flex', 'h-full', 'w-[300%]']));
    expect(strip.style.transform).toMatch(/^translateX\(calc\(-100% \/ 3/);
    const shown = strip.children[1] as HTMLElement;
    const cells = [...shown.querySelectorAll<HTMLElement>('.place-items-center')];
    expect(cells).toHaveLength(3);
    // No task anywhere: no count pill, a · in each, and today's cell — the first — shaded all the same.
    expect(within(row).queryAllByRole('button')).toEqual([]);
    for (const cell of cells) expect(cell).toHaveTextContent('·');
    expect(cells.filter((cell) => wears(cell, width).split(' ').includes('bg-today'))).toEqual([cells[0]]);
  });
});

/**
 * **P19.11-T1 — a ticked task stays, in one completed style, and every *Tugas* counter counts open tasks** (UX-1; UXQ8).
 * Today is Monday 28 Sep 2026 in these doubles: Wilson's coaching item open, Ibu Wiwik's next action read back ticked.
 */
describe('P19.11-T1 AC-1 AC-2 a ticked task stays on its day, completed, and counts are of open tasks', () => {
  const ticked = () => [coachingTask(), leadTask({ done: true, lead: { leadId: 'lead-wiwik', version: 4 } })];
  const region = () => screen.findByRole('region', { name: `Calendar, ${RANGE}` });
  const checklist = async () => within((await region()).querySelector<HTMLElement>('[data-day="2026-09-28"]')!).getByRole('region', { name: 'Tasks' });
  const rowOf = (scope: HTMLElement, taskId: string) => scope.querySelector<HTMLElement>(`[data-task="${taskId}"]`)!;
  /** The one completed style: checked, struck in grey, WhatsApp and › faded — WhatsApp still a link (UXQ8). */
  const completed = (row: HTMLElement, title: string) => {
    expect(row).toHaveAttribute('data-done');
    expect(within(row).getByRole('checkbox')).toBeChecked();
    expect(within(row).getByText(title).className.split(' ')).toEqual(expect.arrayContaining(['text-line', 'line-through']));
    expect(within(row).getByRole('link', { name: /WhatsApp/ }).closest('.opacity-40')).not.toBeNull();
  };

  it('P19.11-T1 AC-1 AC-2 a task read ticked is drawn completed on its day — Tugas · 1 beside it — and unticking pins its version, restores it and counts it', async () => {
    atWidth(375);
    const stub = show({
      [AGENDA_READ]: { body: agendaRead({ tasks: ticked() }) },
      'PUT /leads/lead-wiwik/next-action/done': { body: { id: 'lead-wiwik', version: 5, nextActionDate: '2026-09-28', nextActionNote: 'Invite BOP' } },
    });
    const list = await checklist();
    expect(within(list).getByText('Tasks · 1')).toBeInTheDocument();
    const wiwik = rowOf(list, 'lead:lead-wiwik');
    completed(wiwik, 'IBU WIWIK SETYANINGSIH');
    expect(within(wiwik).getByText('Invite BOP').className).toContain('line-through');
    expect(wiwik.querySelector('[data-chevron]')!.className).toContain('opacity-40');
    await userEvent.click(within(wiwik).getByRole('checkbox', { name: 'Done: Ibu Wiwik Setyaningsih' }));
    await waitFor(() => expect(rowOf(list, 'lead:lead-wiwik')).not.toHaveAttribute('data-done'));
    expect(bodyOf(calls(stub, '/next-action/done', 'PUT')[0])).toEqual({ done: false, version: 4 });
    expect(within(rowOf(list, 'lead:lead-wiwik')).getByText('IBU WIWIK SETYANINGSIH').className).not.toContain('line-through');
    expect(rowOf(list, 'lead:lead-wiwik').querySelector('[data-chevron]')!.className).not.toContain('opacity-40');
    expect(within(list).getByText('Tasks · 2')).toBeInTheDocument();
  });

  it('P19.11-T1 AC-1 a fresh tap draws the same completed style as a loaded tick', async () => {
    atWidth(375);
    show({
      [AGENDA_READ]: { body: agendaRead({ tasks: ticked() }) },
      'PUT /coaching/sessions/sess-1/action-items/item-1/done': { body: { sessionId: 'sess-1', itemId: 'item-1', done: true } },
    });
    const list = await checklist();
    await userEvent.click(within(list).getByRole('checkbox', { name: 'Done: From: Wilson Tanoto' }));
    await waitFor(() => expect(rowOf(list, 'coaching:sess-1:item-1')).toHaveAttribute('data-done'));
    completed(rowOf(list, 'coaching:sess-1:item-1'), 'From: WILSON TANOTO');
    const classesOf = (taskId: string) => [...rowOf(list, taskId).querySelectorAll('span')].map((el) => el.className).filter((c) => /line-through|opacity-40/.test(c));
    expect(classesOf('coaching:sess-1:item-1').slice(0, 3)).toEqual(classesOf('lead:lead-wiwik').slice(0, 3));
    expect(within(list).getByText('Tasks · 0')).toBeInTheDocument();
  });

  it('P19.11-T1 AC-1 AC-2 the Week’s count row and its popup count open tasks, and the popup draws the loaded tick completed', async () => {
    show({ [WEEK_READ]: { body: weekRead({ tasks: ticked() }) } });
    await grid();
    await userEvent.click(screen.getByRole('button', { name: 'Tasks on Mon, 28 Sep: 1' }));
    const popup = await screen.findByRole('dialog', { name: 'Tasks · Mon, 28 Sep (1)' });
    completed(rowOf(popup, 'lead:lead-wiwik'), 'IBU WIWIK SETYANINGSIH');
    expect(within(rowOf(popup, 'coaching:sess-1:item-1')).getByRole('checkbox')).not.toBeChecked();
  });

  it('P19.11-T1 AC-2 3 Hari’s count row and the Month’s badge count open tasks alone', async () => {
    show({ [THREE_READ]: { body: threeDayRead({ tasks: ticked() }) } }, AGUS, { view: 'three_days' });
    expect(await screen.findByRole('button', { name: 'Tasks on Mon, 28 Sep: 1' })).toBeInTheDocument();
    cleanup();
    show({ [MONTH_READ]: { body: monthRead({ tasks: ticked() }) } }, AGUS, { view: 'month' });
    expect(await screen.findByRole('button', { name: 'Tasks on Mon, 28 Sep: 1' })).toBeInTheDocument();
  });

  it('P19.11-T1 AC-2 a compared person’s group counts their open tasks, and draws their ticked one completed with no checkbox, said in words', async () => {
    atWidth(375);
    const COMPARED = `${AGENDA_READ}&date=2026-09-28&for=`;
    show({
      '/calendar/downline': { body: DOWNLINE },
      [`${COMPARED}mem-indah`]: {
        body: agendaRead({
          subject: { membershipId: 'mem-indah', name: 'Indah Permata', rung: { code: 'AGENT', label: 'Agent' }, phone: null },
          tasks: [
            leadTask({ taskId: 'lead:melati', name: 'Ibu Melati', ownerMembershipId: 'mem-indah', lead: { leadId: 'melati', version: 1 } }),
            leadTask({ taskId: 'lead:done', name: 'Pak Done', ownerMembershipId: 'mem-indah', lead: { leadId: 'done', version: 2 }, done: true }),
          ],
        }),
      },
    }, AGUS);
    await region();
    await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
    await userEvent.click(screen.getByRole('button', { name: 'Compare with downline' }));
    await userEvent.click(await screen.findByRole('button', { name: /^Indah Permata/ }));
    await userEvent.keyboard('{Escape}');
    const group = await waitFor(() => {
      const el = document.querySelector<HTMLElement>('[data-person-tasks="mem-indah"]');
      expect(el).not.toBeNull();
      return el!;
    });
    expect(group).toHaveTextContent('INDAH PERMATA · Tasks 1');
    const done = rowOf(group, 'lead:done');
    expect(done).toHaveAttribute('data-done');
    expect(within(done).queryByRole('checkbox')).toBeNull();
    expect(within(done).getByText('PAK DONE').className).toContain('line-through');
    expect(done).toHaveTextContent(/, Done$/);
  });
});

/**
 * **P19.11-T1 AC-1 — a day whose tasks are all ticked is still a tap away** (UX-1): its count stays the open count, 0
 * (UXQ8), drawn as a muted ✓ where the number goes, which opens the same popup — or, in the Month, the day in the Agenda.
 */
describe('P19.11-T1 AC-1 a day with every task ticked keeps a muted ✓ that opens them', () => {
  const allTicked = () => [coachingTask({ done: true }), leadTask({ done: true })];
  const NAME = 'All tasks done (2), Mon, 28 Sep';
  /** The ✓: the status grey, never *Tugas* blue, and no number on it. */
  const muted = (button: HTMLElement) => {
    expect(button).toHaveAttribute('data-all-done');
    const pill = button.querySelector('span')!;
    expect(pill.className.split(' ')).toEqual(expect.arrayContaining(['bg-pill-grey', 'text-signal-grey']));
    expect(pill.className).not.toMatch(/bg-tugas|text-tugas-ink/);
    expect(button).toHaveTextContent(/^$/);
  };
  /** The popup it opens: the day's tasks, both drawn completed, its count the open one. */
  const popupDrawsBoth = async () => {
    const popup = await screen.findByRole('dialog', { name: 'Tasks · Mon, 28 Sep (0)' });
    for (const id of ['coaching:sess-1:item-1', 'lead:lead-wiwik']) {
      const row = popup.querySelector<HTMLElement>(`[data-task="${id}"]`)!;
      expect(row).toHaveAttribute('data-done');
      expect(within(row).getByRole('checkbox')).toBeChecked();
    }
  };

  it.each([375, 1280])('P19.11-T1 AC-1 at %ipx the Week’s count row draws the muted ✓, named, which opens the day’s popup', async (px) => {
    atWidth(px);
    show({ [WEEK_READ]: { body: weekRead({ tasks: allTicked() }) } }, AGUS, { view: 'week' });
    const check = await screen.findByRole('button', { name: NAME });
    muted(check);
    expect(screen.queryByRole('button', { name: /^Tasks on Mon, 28 Sep/ })).not.toBeInTheDocument();
    await userEvent.click(check);
    await popupDrawsBoth();
  });

  it.each([375, 1280])('P19.11-T1 AC-1 at %ipx 3 Hari’s count row draws the muted ✓, which opens the day’s popup', async (px) => {
    atWidth(px);
    show({ [THREE_READ]: { body: threeDayRead({ tasks: allTicked() }) } }, AGUS, { view: 'three_days' });
    const check = await screen.findByRole('button', { name: NAME });
    muted(check);
    await userEvent.click(check);
    await popupDrawsBoth();
  });

  it.each([375, 1280])('P19.11-T1 AC-1 at %ipx a day with one task open shows its count, not the ✓', async (px) => {
    atWidth(px);
    show({ [WEEK_READ]: { body: weekRead({ tasks: [coachingTask(), leadTask({ done: true })] }) } }, AGUS, { view: 'week' });
    expect(await screen.findByRole('button', { name: 'Tasks on Mon, 28 Sep: 1' })).not.toHaveAttribute('data-all-done');
    expect(screen.queryByRole('button', { name: /^All tasks done/ })).not.toBeInTheDocument();
  });

  it('P19.11-T1 AC-1 at 1280px the Month draws the muted ✓ badge, which opens that day in the Agenda', async () => {
    atWidth(1280);
    const stub = show({
      [MONTH_READ]: { body: monthRead({ tasks: allTicked() }) },
      [`${AGENDA_READ}&date=2026-09-28`]: { body: agendaRead({ tasks: allTicked() }) },
    }, AGUS, { view: 'month' });
    const badge = await screen.findByRole('button', { name: NAME });
    expect(badge.className.split(' ')).toEqual(expect.arrayContaining(['bg-pill-grey', 'text-signal-grey']));
    expect(badge).toHaveTextContent(/^$/);
    await userEvent.click(badge);
    await waitFor(() => expect(calls(stub, `${AGENDA_READ}&date=2026-09-28`)).toHaveLength(1));
  });

  it('P19.11-T1 AC-1 at 375px the Month cell draws the muted ✓ and says it in its name; the cell opens the day in the Agenda', async () => {
    atWidth(375);
    show({ [MONTH_READ]: { body: monthRead({ tasks: allTicked() }) } }, AGUS, { view: 'month' });
    const cell = await screen.findByRole('button', { name: /^Monday, 28 Sep 2026, .*All tasks done \(2\), Mon, 28 Sep$/ });
    const check = cell.parentElement!.querySelector<HTMLElement>('[data-all-done]')!;
    expect(check).toHaveAttribute('aria-hidden', 'true');
    expect(check.className.split(' ')).toEqual(expect.arrayContaining(['bg-pill-grey', 'text-signal-grey']));
  });

  it.each([375, 1280])('P19.11-T1 AC-1 at %ipx the muted ✓ passes axe', async (px) => {
    atWidth(px);
    show({ [WEEK_READ]: { body: weekRead({ tasks: allTicked() }) } }, AGUS, { view: 'week' });
    await screen.findByRole('button', { name: NAME });
    const rules = { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } };
    expect((await axe(document.body, rules)).violations).toEqual([]);
  });
});

