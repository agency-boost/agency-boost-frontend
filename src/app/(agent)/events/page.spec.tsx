import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AgentLayout from '@/app/(agent)/layout';
import { atWidth, renderInLayout, routeParams, stubFetch, type StubReply } from '@test/harness';
import {
  BOOTCAMP, CAN_NONE, conflict, eventList, guestEvent, KICKOFF, notFound, PRODUCT_REFRESH, PRULINK, READ_ONLY_RINA,
  RINA_EVENTS, RINA_ME, serverError, SHELL_STUBS, TOWN_HALL,
} from '@test/events-fixtures';
import type { GuestEvent } from '@/lib/events';
import EventsLayout from './layout';
import EventsPage from './page';
import EventModalPage from './[eventId]/page';

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), pathname: '/events' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace, back: nav.back }),
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

type Routes = Record<string, StubReply | StubReply[]>;

/** The list alone, at `/events`. */
function list(routes: Routes = {}, me = RINA_ME) {
  nav.pathname = '/events';
  const stub = stubFetch({ ...SHELL_STUBS, 'GET /events': { body: eventList() }, ...routes });
  renderInLayout(AgentLayout, <EventsLayout><EventsPage /></EventsLayout>, { me });
  return stub;
}

/** The modal over the list, at `/events/{id}`. */
function modal(event: GuestEvent, routes: Routes = {}, me = RINA_ME) {
  nav.pathname = `/events/${event.id}`;
  const stub = stubFetch({
    ...SHELL_STUBS,
    'GET /events': { body: eventList() },
    [`GET /events/${event.id}`]: { body: event },
    ...routes,
  });
  renderInLayout(AgentLayout, <EventsLayout><EventModalPage params={routeParams({ eventId: event.id })} /></EventsLayout>, { me });
  return stub;
}

const listReady = () => screen.findByRole('heading', { level: 3, name: 'Kickoff 2026' });
const dialog = (name: string) => screen.findByRole('dialog', { name });
const section = (name: string) => screen.getByRole('region', { name });
const titlesIn = (name: string) => within(section(name)).queryAllByRole('heading', { level: 3 }).map((h) => h.textContent);
// P19.33-T5 (UI-233): the card is one fixed height, its refusal said under it in the card's slot.
const card = (title: string) => screen.getByRole('heading', { level: 3, name: title }).closest<HTMLElement>('[data-event-slot]')!;
const bodyOf = (call: { init: RequestInit }) => JSON.parse(String(call.init.body));

describe('/events, KPM Events (P18.2-T5, T6)', () => {
  beforeEach(() => {
    nav.push.mockReset();
    nav.replace.mockReset();
    nav.back.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  /*
   * **The list as a desktop reads it** — jsdom answers no width, so these draw the laptop's list. *Changed 2026-11-05
   * (P19.1-T5 AC-4, AC-5; UI-123: "Card content as UI-108"):* a tablet and a laptop draw the phone's two groups and
   * compact cards, so the prototype's *Going · Upcoming · Past* in small capitals, the empty *Going*, the type's icon,
   * the blurb, the pill with a dot, *Join* and *View event* are gone from here; the tests that pinned them now pin what
   * replaced each. The grid's columns are pinned at their widths in `events-wide.spec.tsx`.
   */
  describe('the list, verbatim (T5 AC-4)', () => {
    const answers = (title: string) => within(card(title)).queryByRole('group', { name: `Your answer for ${title}` });
    const pressed = (title: string) => within(answers(title)!).getAllByRole('button')
      .filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);

    it('P18.2-T5 AC-4 Event list is live in the nav, no pill, and current', async () => {
      list();
      await listReady();
      // The field shell's sidebar since UI V1 (UI-004): *Event*, under *Program*.
      const item = within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Event' });
      expect(item).toHaveAttribute('href', '/events');
      expect(item).not.toHaveAttribute('aria-disabled');
      expect(item).toHaveAttribute('aria-current', 'page');
      expect(within(item).queryByText('Upcoming')).not.toBeInTheDocument();
    });

    it('P18.2-T5 AC-4 is titled and sub-titled as drawn, and reads the list once', async () => {
      const { calls } = list();
      await listReady();
      // P18.7-T9 AC-2, P19.13-T4 AC-1 (UI-197): the nav item's words, *Event*, where the prototype titled it *KPM Events*.
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Event$/);
      expect(screen.getByText('Browse upcoming and past events from your KPM — join, and share feedback once they wrap up.'))
        .toBeInTheDocument();
      expect(calls.filter((c) => /\/events$/.test(c.url))).toHaveLength(1);
    });

    it('P18.2-T5 AC-4, P19.1-T5 AC-4 the filter All · Upcoming · Past, one segmented control, the one on pressed and navy', async () => {
      list();
      await listReady();
      const group = screen.getByRole('group', { name: 'Show events' });
      const buttons = within(group).getAllByRole('button');
      expect(buttons.map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
        ['All', 'true'], ['Upcoming', 'false'], ['Past', 'false'],
      ]);
      expect(buttons[0]).toHaveClass('bg-secondary', 'text-secondary-contrast', 'rounded-pill');
      expect(buttons[0]).not.toHaveClass('bg-primary');
      expect(group).toHaveClass('rounded-pill', 'bg-card');
    });

    it('P18.2-T5 AC-4, P19.1-T5 AC-4 Upcoming and Past in their orders, each in sentence case with its count', async () => {
      const later = guestEvent({ id: 'ev-later', title: 'Later one', startsAt: '2026-11-02T02:00:00.000Z', startsOn: '2026-11-02' });
      list({ 'GET /events': { body: eventList([later, ...RINA_EVENTS]) } });
      await listReady();
      expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Upcoming3', 'Past3']);
      for (const h of screen.getAllByRole('heading', { level: 2 })) expect(h).not.toHaveClass('uppercase');
      // A joined event stays with the upcoming ones, its *Join* filled (UI-108): there is no *Going* group to be empty.
      expect(titlesIn('Upcoming')).toEqual(['Product refresh briefing', 'Kickoff 2026', 'Later one']);
      expect(titlesIn('Past')).toEqual(['PRULink briefing', 'August Town Hall', 'New Agent Bootcamp']);
      expect(screen.queryByRole('region', { name: 'Going' })).not.toBeInTheDocument();
    });

    it('P18.2-T5 AC-4 a running event sits with the upcoming ones (F-42)', async () => {
      const huddle = guestEvent({ id: 'ev-huddle', title: "Leaders' huddle", phase: 'running', me: { rsvp: 'going', claimed: false, feedback: null } });
      list({ 'GET /events': { body: eventList([huddle, KICKOFF]) } });
      await listReady();
      expect(titlesIn('Upcoming')).toEqual(["Leaders' huddle", 'Kickoff 2026']);
      expect(pressed("Leaders' huddle")).toEqual(['Join']);
    });

    it('P18.2-T5 AC-4 Upcoming shows the open events, Past only the past', async () => {
      list();
      await listReady();
      await userEvent.click(screen.getByRole('button', { name: 'Upcoming' }));
      expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Upcoming2']);
      expect(screen.getByRole('button', { name: 'Upcoming' })).toHaveAttribute('aria-pressed', 'true');
      await userEvent.click(screen.getByRole('button', { name: 'Past' }));
      expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Past3']);
    });

    it('P18.2-T5 AC-4, P19.1-T5 AC-5 an empty group is hidden; with nothing to show, one line, verbatim', async () => {
      list({ 'GET /events': { body: eventList([]) } });
      expect(await screen.findByText('No upcoming events right now.')).toBeInTheDocument();
      // D-08 (UI-123): never *"You haven't joined any upcoming events yet."* under an empty heading.
      expect(screen.queryByText("You haven't joined any upcoming events yet.")).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Past' }));
      expect(screen.getByText('No past events yet.')).toBeInTheDocument();
    });

    it('P18.2-T5 AC-4, P19.1-T5 AC-4 each card: the audience line in plain grey, the title, the date block, start – end, the place', async () => {
      list();
      await listReady();
      const refresh = card('Product refresh briefing');
      const audience = refresh.querySelector('[data-audience]')!;
      expect(audience).toHaveTextContent(/^Prudential Event \| All agents$/);
      expect(audience).toHaveClass('text-muted');
      expect(audience).not.toHaveClass('uppercase');
      expect(refresh).toHaveTextContent('15Oct');
      expect(refresh).toHaveTextContent('14:00 – 16:00');
      expect(refresh).toHaveTextContent('Online — Zoom');
      // The audience is said once, on its line: the time line names no scope a second time.
      expect(card('New Agent Bootcamp').querySelector('[data-audience]')).toHaveTextContent('KPM | Select agents');
      expect(card('New Agent Bootcamp')).not.toHaveTextContent('· Select agents');
      expect(card('Kickoff 2026').querySelector('[data-audience]')).toHaveTextContent('KPM | All agents');
      // UI-108: the description is the event's own page; *View event* is the whole card.
      expect(within(refresh).queryByText("ev-refresh's line.")).not.toBeInTheDocument();
      expect(within(refresh).queryByRole('button', { name: 'View event' })).not.toBeInTheDocument();
    });

    it('P18.2-T5 AC-4, T6 AC-4, P19.1-T5 AC-5 where the reader stands: the answer on an upcoming card, a tinted pill on a past one, no dot', async () => {
      list();
      await listReady();
      expect(pressed('Product refresh briefing')).toEqual(['Join']);
      expect(pressed('Kickoff 2026')).toEqual([]);
      expect(within(card('PRULink briefing')).getByText('Feedback pending')).toHaveAttribute('data-tone', 'amber');
      expect(within(card('August Town Hall')).getByText("Didn't join")).toHaveAttribute('data-tone', 'grey');
      expect(within(card('New Agent Bootcamp')).getByText('Feedback sent')).toHaveAttribute('data-tone', 'green');
      // D-27: never a dot — the prototype's *• Going* and *• Not joined* are gone with their pill.
      expect(document.querySelector('[data-event] .rounded-full.h-1\\.5')).toBeNull();
      expect(document.querySelector('[data-pill]')).toBeNull();
    });

    it('P18.7-T10 AC-1 one status per card, in words, and no poster tag saying it again', async () => {
      list();
      await listReady();
      for (const title of ['PRULink briefing', 'August Town Hall', 'New Agent Bootcamp']) {
        expect(card(title).querySelectorAll('[data-tone]')).toHaveLength(1);
        expect(card(title).querySelector('[data-tag]')).toBeNull();
        expect(answers(title)).toBeNull();
      }
      for (const title of ['Product refresh briefing', 'Kickoff 2026']) {
        expect(card(title).querySelector('[data-tone]')).toBeNull();
        expect(answers(title)).not.toBeNull();
      }
    });

    it('P19.1-T5 AC-4 the date block where the type’s icon was: the day and the month, and no emoji', async () => {
      list();
      await listReady();
      const kickoff = card('Kickoff 2026');
      expect(kickoff.textContent).not.toMatch(/\p{Emoji_Presentation}/u);
      expect(kickoff.querySelector('[style]')).toBeNull();
      expect(kickoff).toHaveTextContent(/^24Oct/);
    });

    it('P18.2-T5 AC-4, P19.1-T5 AC-4 the grid: columns of at least 340px, never wider than the page', async () => {
      list();
      await listReady();
      const grid = within(section('Upcoming')).getByRole('list');
      expect(grid).toHaveClass('grid', 'grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))]');
    });

    it('P18.2-T5 AC-3 the reader is never sent an invitee list, and the screen asks for none', async () => {
      const { calls } = list();
      await listReady();
      expect(calls.some((c) => c.url.includes('/kpm/settings/events'))).toBe(false);
    });

    it('P18.2-T5 AC-4 the whole card opens the modal at its own address', async () => {
      list();
      await listReady();
      await userEvent.click(within(card('Kickoff 2026')).getByRole('button', { name: 'Kickoff 2026' }));
      expect(nav.push).toHaveBeenCalledWith('/events/ev-kickoff', { scroll: false });
      await userEvent.click(within(card('August Town Hall')).getByRole('button', { name: 'August Town Hall' }));
      expect(nav.push).toHaveBeenLastCalledWith('/events/ev-townhall', { scroll: false });
    });

    it('P18.2-T5 contradiction 25: authored words are text, never markup', async () => {
      const evil = guestEvent({ id: 'ev-x', title: '<script>alert(1)</script>', location: '<img src=x onerror=alert(1)>' });
      list({ 'GET /events': { body: eventList([evil]) } });
      expect(await screen.findByRole('heading', { level: 3, name: '<script>alert(1)</script>' })).toBeInTheDocument();
      expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
      expect(document.querySelector('script, img[src="x"]')).toBeNull();
    });
  });

  describe('the list’s states (Fills, L-01)', () => {
    it('P18.2-T5 AC-4 a skeleton shaped like the cards while it loads', async () => {
      list({ 'GET /events': { body: eventList() } });
      expect((await screen.findByText('Loading events…')).closest('[role="status"]')).not.toBeNull();
      await listReady();
    });

    it('P18.2-T5 AC-4 an error with a retry that reads again', async () => {
      const { calls } = list({ 'GET /events': [serverError, { body: eventList() }] });
      expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.');
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await listReady();
      expect(calls.filter((c) => /\/events$/.test(c.url))).toHaveLength(2);
    });

    it('P18.2-T5 AC-1 a reader without event:read_list is not shown the list', async () => {
      const { calls } = list({}, { ...RINA_ME, permissions: [] });
      await waitFor(() => expect(screen.queryByRole('button', { name: 'All' })).not.toBeInTheDocument());
      expect(calls.some((c) => /\/events$/.test(c.url))).toBe(false);
    });
  });

  /*
   * *Changed 2026-11-05 (P19.1-T5 AC-4):* the card's *Join* (P18.7-T10 AC-1) is UI-108's *Ikut* beside *Tidak ikut* on a
   * tablet and a laptop too — the same call, toast and refusal; the phone's undo and change are `UI-108 /events on a
   * phone`'s.
   */
  describe('Join on the card (P18.7-T10 AC-1)', () => {
    const answers = (title: string) => within(card(title)).queryByRole('group', { name: `Your answer for ${title}` });
    const joinOn = (title: string) => (answers(title) ? within(answers(title)!).getByRole('button', { name: /Join/ }) : null);
    const pressed = (title: string) => within(answers(title)!).getAllByRole('button')
      .filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);

    it('P18.7-T10 AC-1 Join is on a card the reader may answer, and on no past one', async () => {
      list();
      await listReady();
      expect(joinOn('Kickoff 2026')).toBeInTheDocument();
      expect(joinOn('Product refresh briefing')).toBeInTheDocument();
      expect(joinOn('PRULink briefing')).toBeNull();
      expect(joinOn('August Town Hall')).toBeNull();
      expect(joinOn('New Agent Bootcamp')).toBeNull();
      expect(joinOn('Kickoff 2026')).toHaveTextContent(/^Join$/);
      expect(within(answers('Kickoff 2026')!).getByRole('button', { name: 'Not going' })).toBeInTheDocument();
    });

    it('P18.7-T10 AC-1 a chosen Join is amber with navy words (ADR-0137)', async () => {
      list();
      await listReady();
      expect(joinOn('Product refresh briefing')).toHaveClass('bg-primary', 'text-primary-contrast');
      expect(joinOn('Kickoff 2026')).toHaveClass('bg-card', 'text-navy');
    });

    it('P18.7-T10 AC-1, P18.7-T1 AC-10 each answer takes a 44px tap through its reach into the card’s padding', async () => {
      list();
      await listReady();
      expect(joinOn('Kickoff 2026')).toHaveClass('h-[2.125rem]', 'after:-top-2');
      expect(within(answers('Kickoff 2026')!).getByRole('button', { name: 'Not going' })).toHaveClass('after:-bottom-2');
    });

    it('P18.7-T10 AC-1 a read-only support session is shown no Join on any card', async () => {
      list({ 'GET /events': { body: eventList(RINA_EVENTS, { can: CAN_NONE }) } }, READ_ONLY_RINA);
      await listReady();
      expect(screen.queryByRole('button', { name: /^Join/ })).not.toBeInTheDocument();
      expect(answers('Kickoff 2026')).toBeNull();
    });

    it('P18.7-T10 AC-1 a running event the reader has not joined can be joined from its card', async () => {
      const huddle = guestEvent({ id: 'ev-huddle', title: "Leaders' huddle", phase: 'running' });
      list({ 'GET /events': { body: eventList([huddle, KICKOFF]) } });
      await listReady();
      expect(joinOn("Leaders' huddle")).toBeInTheDocument();
    });

    it('P18.7-T10 AC-1, P18.7-T1 AC-6 Join is the modal’s call: POST …/rsvp, "Joined ✓ — you\'re going to {title}", Join filled', async () => {
      const going = { ...KICKOFF, me: { ...KICKOFF.me, rsvp: 'going' as const } };
      const { calls } = list({ 'POST /events/ev-kickoff/rsvp': { status: 201, body: going } });
      await listReady();
      await userEvent.click(joinOn('Kickoff 2026')!);
      expect(await screen.findByText("Joined ✓ — you're going to Kickoff 2026")).toBeInTheDocument();
      const post = calls.find((c) => c.url.endsWith('/events/ev-kickoff/rsvp'))!;
      expect(post.init.method).toBe('POST');
      expect(bodyOf(post)).toEqual({});
      await waitFor(() => expect(pressed('Kickoff 2026')).toEqual(['Join']));
      expect(titlesIn('Upcoming')).toContain('Kickoff 2026');
      // A press on Join is not a press on the card: the modal stays shut.
      expect(nav.push).not.toHaveBeenCalled();
    });

    it('P18.7-T10 AC-1 a refusal is said under the card in the spec’s words, and the list read again: the card moves to Past', async () => {
      const ended = { ...KICKOFF, phase: 'past' as const, ended: true };
      const { calls } = list({
        'GET /events': [{ body: eventList() }, { body: eventList([PRODUCT_REFRESH, ended, PRULINK, TOWN_HALL, BOOTCAMP]) }],
        'POST /events/ev-kickoff/rsvp': conflict('EVENT_RSVP_CLOSED', 'This event has ended, so its RSVP is closed.'),
      });
      await listReady();
      await userEvent.click(joinOn('Kickoff 2026')!);
      const alert = await within(card('Kickoff 2026')).findByRole('alert');
      expect(alert).toHaveTextContent('This event has already ended.');
      // P19.32-T1 AC-3 (UI-220): the code is on the alert for support, never drawn.
      expect(alert).toHaveAttribute('data-error-code', 'EVENT_RSVP_CLOSED');
      await waitFor(() => expect(titlesIn('Past')).toContain('Kickoff 2026'));
      expect(calls.filter((c) => /\/events$/.test(c.url))).toHaveLength(2);
      expect(within(card('Kickoff 2026')).getByText("Didn't join")).toBeInTheDocument();
      expect(joinOn('Kickoff 2026')).toBeNull();
      expect(screen.queryByText(/^Joined ✓/)).not.toBeInTheDocument();
      expect(nav.push).not.toHaveBeenCalled();
    });

    it('P18.7-T10 AC-1 another refusal is said and the list is not read again', async () => {
      const { calls } = list({ 'POST /events/ev-kickoff/rsvp': serverError });
      await listReady();
      await userEvent.click(joinOn('Kickoff 2026')!);
      expect(await within(card('Kickoff 2026')).findByRole('alert')).toHaveTextContent('Something went wrong.');
      expect(calls.filter((c) => /\/events$/.test(c.url))).toHaveLength(1);
      expect(joinOn('Kickoff 2026')).toBeInTheDocument();
    });
  });

  describe('the modal (T5 AC-5)', () => {
    it('P18.2-T5 AC-5 opens over the list at its address, named by the event, with the tag, audience, date, place and description', async () => {
      modal(KICKOFF);
      const box = await dialog('Kickoff 2026');
      expect(within(box).getByText('Not Joined')).toBeInTheDocument();
      expect(within(box).getByText('KPM | All agents')).toBeInTheDocument();
      expect(within(box).getByText('24 Oct 2026', { selector: 'strong' })).toBeInTheDocument();
      expect(within(box).getByText(/, 18:00/)).toBeInTheDocument();
      expect(within(box).getByText('BSD City Branch')).toBeInTheDocument();
      expect(within(box).getByText('About ev-kickoff.')).toBeInTheDocument();
      expect(box).toHaveAttribute('aria-modal', 'true');
    });

    /*
     * The walk of Phases 19.32–19.41, finding 7 (the 24 Nov brief: *"No emoji in the UI (line icons only)"*): the sheet
     * drew 📚 as its poster and 📅 📍 before the date and the place. Line icons now, the layout as it was.
     */
    it('draws no emoji: the poster, the date and the place are line icons', async () => {
      modal(KICKOFF);
      const box = await dialog('Kickoff 2026');
      expect(box.textContent).not.toMatch(/\p{Emoji_Presentation}/u);
      // Kickoff 2026 is a *Recognition*: its poster is the trophy; a Training's the school, a type an office added the calendar's.
      expect(box.querySelector('[data-poster-glyph]')).toHaveAttribute('data-poster-glyph', 'ti-trophy');
      expect(box.querySelector('[data-poster-glyph] svg')).toHaveAttribute('aria-hidden', 'true');
      const date = within(box).getByText('24 Oct 2026', { selector: 'strong' }).closest('span.flex')!;
      expect(date.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
      const place = within(box).getByText('BSD City Branch').closest('span.flex')!;
      expect(place.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    });

    it('an online event’s place takes the video glyph, as the list’s card does', async () => {
      modal({ ...KICKOFF, location: 'Online — Zoom', locationUrl: 'https://zoom.us/j/1' });
      const box = await dialog('Kickoff 2026');
      expect(box.textContent).not.toMatch(/\p{Emoji_Presentation}/u);
      expect(within(box).getByRole('link', { name: /Online — Zoom/ }).closest('span.flex')!.querySelector('svg')).not.toBeNull();
    });

    it('P18.2-T5 AC-5 the ✕ is named Close; Close, Escape and the scrim each close it', async () => {
      modal(KICKOFF);
      const box = await dialog('Kickoff 2026');
      await userEvent.click(within(box).getByRole('button', { name: 'Close' }));
      expect(nav.replace).toHaveBeenCalledWith('/events', { scroll: false });
      box.focus();
      await userEvent.keyboard('{Escape}');
      expect(nav.replace).toHaveBeenCalledTimes(2);
      await userEvent.click(document.querySelector<HTMLElement>('[data-scrim]')!);
      expect(nav.replace).toHaveBeenCalledTimes(3);
    });

    it('P18.2-T5 AC-5 the focus moves into the dialog and Tab stays inside it', async () => {
      modal(KICKOFF);
      const box = await dialog('Kickoff 2026');
      await waitFor(() => expect(box).toHaveFocus());
      const close = within(box).getByRole('button', { name: 'Close' });
      const join = within(box).getByRole('button', { name: 'Join event' });
      join.focus();
      await userEvent.tab();
      expect(close).toHaveFocus();
      await userEvent.tab({ shift: true });
      expect(join).toHaveFocus();
    });

    it('P18.2-T5 AC-5 the list behind the open modal takes no focus and no click', async () => {
      modal(KICKOFF);
      await dialog('Kickoff 2026');
      const behind = document.querySelector('[inert]');
      expect(behind).not.toBeNull();
      expect(behind).toContainElement(screen.getByRole('group', { name: 'Show events', hidden: true }));
    });

    it('P18.2-T5 AC-5, P18.7-T1 AC-6 Join event → "Joined ✓ — you\'re going to {title}", the card behind says Join', async () => {
      const going = { ...KICKOFF, me: { ...KICKOFF.me, rsvp: 'going' as const } };
      const { calls } = modal(KICKOFF, { 'POST /events/ev-kickoff/rsvp': { status: 201, body: going } });
      const box = await dialog('Kickoff 2026');
      await userEvent.click(within(box).getByRole('button', { name: 'Join event' }));
      expect(await screen.findByText("Joined ✓ — you're going to Kickoff 2026")).toBeInTheDocument();
      expect(within(box).getByText("You're going")).toBeInTheDocument();
      expect(within(box).getByRole('button', { name: 'Cancel RSVP' })).toBeInTheDocument();
      expect(within(box).queryByRole('button', { name: 'Join event' })).not.toBeInTheDocument();
      expect(calls.find((c) => c.url.endsWith('/events/ev-kickoff/rsvp'))!.init.method).toBe('POST');
      // The card behind takes the answer: since P19.1-T5 its *Join* filled under *Upcoming*, where it moved to *Going*.
      await waitFor(() => expect(within(card('Kickoff 2026')).getByRole('button', { name: /Join/, hidden: true })).toHaveAttribute('aria-pressed', 'true'));
    });

    it('P18.2-T5 AC-5 Join event is the action button: amber, navy words (ADR-0137)', async () => {
      modal(KICKOFF);
      const join = within(await dialog('Kickoff 2026')).getByRole('button', { name: 'Join event' });
      expect(join).toHaveClass('bg-primary', 'text-primary-contrast');
    });

    it('P18.2-T5 AC-5 You\'re going + Cancel RSVP → "RSVP cancelled for {title}"', async () => {
      const cancelled = { ...PRODUCT_REFRESH, me: { ...PRODUCT_REFRESH.me, rsvp: 'cancelled' as const } };
      modal(PRODUCT_REFRESH, { 'POST /events/ev-refresh/rsvp/cancel': { status: 201, body: cancelled } });
      const box = await dialog('Product refresh briefing');
      expect(within(box).getByText("You're going")).toBeInTheDocument();
      await userEvent.click(within(box).getByRole('button', { name: 'Cancel RSVP' }));
      // P19.25-T1 AC-3 (ADR-0281 §2): Tidak ikut asks why first — optional — and sends what was typed.
      const ask = await screen.findByRole('dialog', { name: 'Not coming to Product refresh briefing?' });
      await userEvent.type(within(ask).getByLabelText('Reason'), '  A client meeting ');
      await userEvent.click(within(ask).getByRole('button', { name: 'Send' }));
      expect(await screen.findByText('RSVP cancelled for Product refresh briefing')).toBeInTheDocument();
      expect(within(box).getByRole('button', { name: 'Join event' })).toBeInTheDocument();
    });

    it('P18.2-T5 AC-5 a refusal from endsAt is said in the spec’s words beside the button, and the event read again', async () => {
      const ended = { ...KICKOFF, phase: 'past' as const, ended: true };
      const { calls } = modal(KICKOFF, {
        [`GET /events/${KICKOFF.id}`]: [{ body: KICKOFF }, { body: ended }],
        'POST /events/ev-kickoff/rsvp': conflict('EVENT_RSVP_CLOSED', 'This event has ended, so its RSVP is closed.'),
      });
      const box = await dialog('Kickoff 2026');
      await userEvent.click(within(box).getByRole('button', { name: 'Join event' }));
      const alert = await within(box).findByRole('alert');
      expect(alert).toHaveTextContent('This event has already ended.');
      // P19.32-T1 AC-3 (UI-220): the code is on the alert for support, never drawn.
      expect(alert).toHaveAttribute('data-error-code', 'EVENT_RSVP_CLOSED');
      expect(alert).not.toHaveTextContent('its RSVP is closed');
      await within(box).findByText("You didn't join this event");
      expect(calls.filter((c) => c.url.endsWith('/events/ev-kickoff'))).toHaveLength(2);
    });

    it('P18.2-T5 AC-5 after a refusal the card behind takes the re-read: it moves to Past', async () => {
      const ended = { ...KICKOFF, phase: 'past' as const, ended: true };
      modal(KICKOFF, {
        [`GET /events/${KICKOFF.id}`]: [{ body: KICKOFF }, { body: ended }],
        'POST /events/ev-kickoff/rsvp': conflict('EVENT_RSVP_CLOSED', 'Closed.'),
      });
      const box = await dialog('Kickoff 2026');
      await screen.findByRole('heading', { level: 3, name: 'Kickoff 2026', hidden: true });
      await userEvent.click(within(box).getByRole('button', { name: 'Join event' }));
      await within(box).findByText("You didn't join this event");
      const pastTitles = () => within(screen.getByRole('region', { name: 'Past', hidden: true }))
        .queryAllByRole('heading', { level: 3, hidden: true }).map((h) => h.textContent);
      await waitFor(() => expect(pastTitles()).toContain('Kickoff 2026'));
      const behind = screen.getByRole('heading', { level: 3, name: 'Kickoff 2026', hidden: true }).closest('[data-event]')!;
      expect(within(behind as HTMLElement).getByText("Didn't join")).toBeInTheDocument();
    });

    it('P18.2-T5 AC-5 at 360px the toast is in front of the full-screen modal', async () => {
      const width = window.innerWidth;
      window.innerWidth = 360;
      window.dispatchEvent(new Event('resize'));
      try {
        const going = { ...KICKOFF, me: { ...KICKOFF.me, rsvp: 'going' as const } };
        modal(KICKOFF, { 'POST /events/ev-kickoff/rsvp': { status: 201, body: going } });
        const box = await dialog('Kickoff 2026');
        await userEvent.click(within(box).getByRole('button', { name: 'Join event' }));
        const toast = await screen.findByText("Joined ✓ — you're going to Kickoff 2026");
        const z = (el: Element | null) => Number(/(?:^|\s)z-(?:\[)?(\d+)/.exec(el?.className ?? '')?.[1] ?? 0);
        const toastLayer = toast.closest('[data-layer="toast"]');
        const modalLayer = box.closest('.fixed');
        expect(toastLayer).not.toBeNull();
        expect(box).not.toContainElement(toast);
        expect(z(toastLayer)).toBeGreaterThan(z(modalLayer));
        expect(z(toastLayer)).toBeGreaterThan(z(document.querySelector('[data-scrim]')));
        // Not under the list's `inert` either: it is announced and seen while the modal is open.
        expect(toast.closest('[inert]')).toBeNull();
      } finally {
        window.innerWidth = width;
      }
    });

    it('P18.2-T5 AC-5 not found: an event outside the reader’s audience, archived, or none', async () => {
      modal(KICKOFF, { [`GET /events/${KICKOFF.id}`]: notFound });
      expect(await screen.findByText('This event isn’t one you can open.')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Back to events' }));
      expect(nav.replace).toHaveBeenCalledWith('/events', { scroll: false });
    });

    it('P18.2-T5 AC-5 an error reading the event, with a retry', async () => {
      modal(KICKOFF, { [`GET /events/${KICKOFF.id}`]: [serverError, { body: KICKOFF }] });
      const box = await screen.findByRole('dialog', { name: 'Event' });
      expect(await within(box).findByRole('alert')).toHaveTextContent('Something went wrong.');
      await userEvent.click(within(box).getByRole('button', { name: 'Try again' }));
      expect(await dialog('Kickoff 2026')).toBeInTheDocument();
    });

    it('P18.2-T5 AC-1 a read-only support session reads the event and draws no write control', async () => {
      modal(PRODUCT_REFRESH, { 'GET /events': { body: eventList(RINA_EVENTS, { can: CAN_NONE }) } }, READ_ONLY_RINA);
      const box = await dialog('Product refresh briefing');
      expect(within(box).getByText("You're going")).toBeInTheDocument();
      expect(within(box).queryByRole('button', { name: 'Cancel RSVP' })).not.toBeInTheDocument();
      expect(within(box).queryByRole('button', { name: 'Join event' })).not.toBeInTheDocument();
    });
  });

  /*
   * **The findings' UI-043**: at 1000×620 the box, centred and taller than the window, had its top pushed off the
   * screen with ✕ in it, and *Submit feedback* below the foot; `overflow-hidden` and no height cap meant nothing
   * scrolled to either. jsdom lays nothing out, so these pin the classes that do; the walk measured them.
   */
  describe('a short window (P18.8-T1 AC-1)', () => {
    afterEach(() => {
      document.body.style.overflow = '';
    });

    it('P18.8-T1 AC-1 the box is capped at the dynamic viewport and scrolls inside itself, never pushed off the screen', async () => {
      modal(PRULINK);
      const box = await dialog('PRULink briefing');
      // From 640px: at most the screen less its 1.25rem margins; below it, the whole screen, the same way. Either way
      // below the top inset, never under a Home Screen app's clock (staging review, 2026-10-31).
      expect(box).toHaveClass(
        'sm:max-h-[calc(100dvh-1.25rem-max(1.25rem,env(safe-area-inset-top)))]', 'h-[calc(100dvh-env(safe-area-inset-top))]',
        'sm:h-auto', 'sm:max-w-[560px]',
      );
      expect(box.parentElement).toHaveClass('pt-[env(safe-area-inset-top)]', 'max-sm:bg-card', 'sm:pt-[max(1.25rem,env(safe-area-inset-top))]');
      expect(box).toHaveClass('overflow-y-auto', 'overscroll-contain');
      expect(box).not.toHaveClass('overflow-hidden');
      expect(box).not.toHaveClass('min-h-full');
      // Nothing outside it scrolls: the box is what scrolls.
      expect(box.parentElement).not.toHaveClass('overflow-y-auto');
    });

    it('P18.8-T1 AC-1 ✕ rides on the poster, held at the top; Submit feedback is held at the foot', async () => {
      modal(PRULINK);
      const box = await dialog('PRULink briefing');
      const close = within(box).getByRole('button', { name: 'Close' });
      const poster = close.parentElement!;
      expect(poster).toHaveClass('sticky', 'top-0');
      expect(poster.parentElement).toBe(box);

      const submit = within(box).getByRole('button', { name: 'Submit feedback' });
      const foot = submit.closest<HTMLElement>('[data-sticky-submit]')!;
      expect(foot).toHaveClass('sticky', 'bottom-0', 'bg-card');
      // Held against the whole body, not the form's own block (which draws no box, `contents`), so it is at the
      // foot from the moment the dialog opens rather than only once the form is scrolled to.
      const block = foot.parentElement!;
      expect(block).toHaveAttribute('data-block', 'form');
      expect(block).toHaveClass('contents');
      expect(block.parentElement).toContainElement(screen.getByRole('heading', { level: 2, name: 'PRULink briefing' }));
    });

    it('P18.8-T1 AC-1 the 190px banner shrinks to the card’s 110px while the feedback form shows, and only then', async () => {
      modal(PRULINK);
      const withForm = await dialog('PRULink briefing');
      const posterOf = (box: HTMLElement) => within(box).getByRole('button', { name: 'Close' }).parentElement!;
      expect(posterOf(withForm)).toHaveClass('h-[110px]');
      expect(posterOf(withForm)).not.toHaveClass('h-[190px]');
      cleanup();

      modal(KICKOFF);
      expect(posterOf(await dialog('Kickoff 2026'))).toHaveClass('h-[190px]');
    });

    it('P18.8-T1 AC-1 the page behind does not scroll while it is open, and gets its scroll back when it closes', async () => {
      document.body.style.overflow = 'auto';
      modal(PRULINK);
      await dialog('PRULink briefing');
      expect(document.body.style.overflow).toBe('hidden');
      cleanup();
      expect(document.body.style.overflow).toBe('auto');
    });

    it('P18.8-T1 AC-1 Submit feedback still submits from the held foot, and a refusal shows beside it', async () => {
      const { calls } = modal(PRULINK, { 'POST /events/ev-prulink/feedback': serverError });
      const box = await dialog('PRULink briefing');
      await userEvent.click(within(box).getByRole('radio', { name: '9' }));
      await userEvent.click(within(box).getByRole('button', { name: 'Submit feedback' }));
      expect(calls.some((c) => c.url.endsWith('/feedback'))).toBe(true);
      const foot = within(box).getByRole('button', { name: 'Submit feedback' }).closest<HTMLElement>('[data-sticky-submit]')!;
      expect(await within(foot).findByRole('alert')).toBeInTheDocument();
    });
  });

  describe('a past event: the claim (T5 AC-6)', () => {
    it('P18.2-T5 AC-6 for a past event the reader did not join: the block, its sub-line, and the claim', async () => {
      modal(TOWN_HALL);
      const box = await dialog('August Town Hall');
      expect(within(box).getByText("You didn't join this event")).toBeInTheDocument();
      expect(within(box).getByText("Feedback is only collected from agents who attended, so there's nothing to fill out here."))
        .toBeInTheDocument();
      expect(within(box).queryByRole('button', { name: 'Join event' })).not.toBeInTheDocument();
    });

    it('P18.2-T5 AC-6 I actually attended this event writes the claim only, says so, and opens the form', async () => {
      const claimed = { ...TOWN_HALL, me: { ...TOWN_HALL.me, claimed: true } };
      const { calls } = modal(TOWN_HALL, { 'POST /events/ev-townhall/attendance/claim': { status: 201, body: claimed } });
      const box = await dialog('August Town Hall');
      await userEvent.click(within(box).getByRole('button', { name: 'I actually attended this event' }));
      expect(await screen.findByText('Marked as attended — you can now leave feedback')).toBeInTheDocument();
      expect(within(box).getByRole('heading', { name: 'How likely are you to recommend this event to your colleagues?' }))
        .toBeInTheDocument();
      const claim = calls.find((c) => c.url.endsWith('/attendance/claim'))!;
      expect(claim.init.method).toBe('POST');
      expect(bodyOf(claim)).toEqual({});
      // Nothing the reader sees says whether anybody confirmed them (OD-31, D-status).
      expect(box).not.toHaveTextContent(/confirm/i);
    });

    it('P18.2-T5 AC-6 a claim before the end (409 EVENT_NOT_ENDED) is said in the spec’s words, and the event read again', async () => {
      const { calls } = modal(TOWN_HALL, {
        'POST /events/ev-townhall/attendance/claim': conflict('EVENT_NOT_ENDED', 'This event has not ended yet.'),
      });
      const box = await dialog('August Town Hall');
      await userEvent.click(within(box).getByRole('button', { name: 'I actually attended this event' }));
      expect(await within(box).findByRole('alert')).toHaveTextContent('This event hasn’t ended yet.');
      await waitFor(() => expect(calls.filter((c) => c.url.endsWith('/events/ev-townhall'))).toHaveLength(2));
    });

    it('P18.2-T5 AC-1 a read-only support session reads the block with no claim', async () => {
      modal(TOWN_HALL, { 'GET /events': { body: eventList(RINA_EVENTS, { can: CAN_NONE }) } }, READ_ONLY_RINA);
      const box = await dialog('August Town Hall');
      expect(within(box).getByText("You didn't join this event")).toBeInTheDocument();
      expect(within(box).queryByRole('button', { name: 'I actually attended this event' })).not.toBeInTheDocument();
    });
  });

  describe('a past event: feedback (T6)', () => {
    it('P18.2-T6 AC-2 the form verbatim: question, hint, eleven scores as a radio group, ends, two labelled fields', async () => {
      modal(PRULINK);
      const box = await dialog('PRULink briefing');
      expect(within(box).getByText('This is the last step for this event — your feedback helps shape future ones.')).toBeInTheDocument();
      const group = within(box).getByRole('radiogroup', { name: 'How likely are you to recommend this event to your colleagues?' });
      expect(within(group).getAllByRole('radio').map((r) => r.getAttribute('value'))).toEqual(
        ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
      );
      expect(group).toHaveAccessibleDescription('0 — Not at all likely 10 — Extremely likely');
      const why = within(box).getByLabelText('Why? (optional)');
      expect(why).toHaveAttribute('placeholder', 'What stood out, good or bad?');
      expect(why).toHaveAttribute('maxLength', '1000');
      expect(within(box).getByLabelText('How can we improve? (optional)')).toHaveAttribute('placeholder', 'Any suggestions for next time?');
      expect(within(box).getByRole('button', { name: 'Submit feedback' })).toHaveClass('bg-primary');
    });

    it('P18.2-T6 AC-2 the chosen score is checked and navy', async () => {
      modal(PRULINK);
      const box = await dialog('PRULink briefing');
      await userEvent.click(within(box).getByRole('radio', { name: '8' }));
      expect(within(box).getByRole('radio', { name: '8' })).toBeChecked();
      expect(within(box).getByText('8', { selector: 'span' })).toHaveClass('bg-secondary', 'text-secondary-contrast');
      expect(within(box).getByText('7', { selector: 'span' })).not.toHaveClass('bg-secondary');
    });

    it('P18.2-T6 AC-2 without a score: "Pick a score from 0–10 first", and nothing is sent', async () => {
      const { calls } = modal(PRULINK);
      const box = await dialog('PRULink briefing');
      await userEvent.click(within(box).getByRole('button', { name: 'Submit feedback' }));
      expect(await screen.findByText('Pick a score from 0–10 first')).toBeInTheDocument();
      expect(calls.some((c) => c.url.endsWith('/feedback'))).toBe(false);
    });

    it('P18.2-T6 AC-2, AC-3 submits the score, the why and the improve; says thanks; the card reads Feedback sent', async () => {
      const answered = {
        ...PRULINK,
        me: { ...PRULINK.me, feedback: { score: 8, why: 'Clear.', improve: 'Shorter.', submittedAt: '2026-10-10T03:00:00.000Z' } },
      };
      const { calls } = modal(PRULINK, { 'POST /events/ev-prulink/feedback': { status: 201, body: answered } });
      const box = await dialog('PRULink briefing');
      await userEvent.click(within(box).getByRole('radio', { name: '8' }));
      await userEvent.type(within(box).getByLabelText('Why? (optional)'), 'Clear.');
      await userEvent.type(within(box).getByLabelText('How can we improve? (optional)'), 'Shorter.');
      await userEvent.click(within(box).getByRole('button', { name: 'Submit feedback' }));
      expect(await screen.findByText('Feedback submitted — thank you!')).toBeInTheDocument();
      expect(bodyOf(calls.find((c) => c.url.endsWith('/feedback'))!)).toEqual({ score: 8, why: 'Clear.', improve: 'Shorter.' });
      expect(within(box).getByText('Thanks for your feedback')).toBeInTheDocument();
      expect(within(box).getByText('You scored this event 8/10 — "Clear."')).toBeInTheDocument();
      await waitFor(() => expect(card('PRULink briefing').querySelector('[data-tone]')).toHaveTextContent('Feedback sent'));
    });

    it('P18.2-T6 AC-3 leaves the optional fields out when empty', async () => {
      const answered = { ...PRULINK, me: { ...PRULINK.me, feedback: { score: 3, why: '', improve: '', submittedAt: '2026-10-10T03:00:00.000Z' } } };
      const { calls } = modal(PRULINK, { 'POST /events/ev-prulink/feedback': { status: 201, body: answered } });
      const box = await dialog('PRULink briefing');
      await userEvent.click(within(box).getByRole('radio', { name: '3' }));
      await userEvent.type(within(box).getByLabelText('Why? (optional)'), '   ');
      await userEvent.click(within(box).getByRole('button', { name: 'Submit feedback' }));
      await within(box).findByText('Thanks for your feedback');
      expect(bodyOf(calls.find((c) => c.url.endsWith('/feedback'))!)).toEqual({ score: 3 });
      expect(within(box).getByText('You scored this event 3/10')).toBeInTheDocument();
    });

    it('P18.2-T6 AC-3 an answer already sent (409) brings back the thanks, read again', async () => {
      const answered = {
        ...PRULINK, me: { ...PRULINK.me, feedback: { score: 7, why: 'Sent from my phone.', improve: '', submittedAt: '2026-10-10T03:00:00.000Z' } },
      };
      const { calls } = modal(PRULINK, {
        [`GET /events/${PRULINK.id}`]: [{ body: PRULINK }, { body: answered }],
        'POST /events/ev-prulink/feedback': conflict('EVENT_FEEDBACK_ALREADY_SUBMITTED', 'You have already given feedback for this event.'),
      });
      const box = await dialog('PRULink briefing');
      await userEvent.click(within(box).getByRole('radio', { name: '9' }));
      await userEvent.click(within(box).getByRole('button', { name: 'Submit feedback' }));
      expect(await within(box).findByText('You scored this event 7/10 — "Sent from my phone."')).toBeInTheDocument();
      expect(calls.filter((c) => c.url.endsWith('/events/ev-prulink'))).toHaveLength(2);
      await waitFor(() => expect(card('PRULink briefing').querySelector('[data-tone]')).toHaveTextContent('Feedback sent'));
    });

    it('P18.2-T6 AC-4 thanks: the stored score and why, as text', async () => {
      const evil = { ...BOOTCAMP, me: { ...BOOTCAMP.me, feedback: { ...BOOTCAMP.me.feedback!, why: '<script>alert(1)</script>' } } };
      modal(evil);
      const box = await dialog('New Agent Bootcamp');
      expect(within(box).getByText('Thanks for your feedback')).toBeInTheDocument();
      expect(within(box).getByText('You scored this event 9/10 — "<script>alert(1)</script>"')).toBeInTheDocument();
      expect(box.querySelector('script')).toBeNull();
      expect(within(box).queryByRole('radiogroup')).not.toBeInTheDocument();
    });

    it('P18.2-T6 AC-2 the scale’s ends and the text bound are the served ones, never written on the screen', async () => {
      modal(PRULINK, {
        'GET /events': { body: eventList(RINA_EVENTS, { limits: { feedbackTextMax: 500, nps: { scaleMin: 0, scaleMax: 5, promoterMin: 5, detractorMax: 3 } } }) },
      });
      const box = await dialog('PRULink briefing');
      expect(within(box).getAllByRole('radio')).toHaveLength(6);
      expect(within(box).getByText('5 — Extremely likely')).toBeInTheDocument();
      expect(within(box).getByLabelText('Why? (optional)')).toHaveAttribute('maxLength', '500');
    });

    it('P18.2-T6 AC-2 a read-only support session is shown no form at all: no write control', async () => {
      modal(PRULINK, { 'GET /events': { body: eventList(RINA_EVENTS, { can: CAN_NONE }) } }, READ_ONLY_RINA);
      const box = await dialog('PRULink briefing');
      expect(within(box).getByText('About ev-prulink.')).toBeInTheDocument();
      expect(within(box).queryByRole('radiogroup')).not.toBeInTheDocument();
      expect(within(box).queryByRole('textbox')).not.toBeInTheDocument();
      expect(within(box).queryByRole('button', { name: 'Submit feedback' })).not.toBeInTheDocument();
      expect(box.querySelector('hr')).toBeNull();
      expect(within(box).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Close']);
    });

    it('P18.2-T6 AC-4 a read-only support session still reads the thanks', async () => {
      modal(BOOTCAMP, { 'GET /events': { body: eventList(RINA_EVENTS, { can: CAN_NONE }) } }, READ_ONLY_RINA);
      const box = await dialog('New Agent Bootcamp');
      expect(within(box).getByText('You scored this event 9/10 — "Clear and practical."')).toBeInTheDocument();
    });
  });
});

/**
 * **UI V1 on a phone** (UI-108; `campaign-event-mobile` 2): *All | Upcoming | Past* as one segmented control, two groups
 * with counts, empty ones hidden; a card with its date block, *start – end*, the place's glyph and the audience only where
 * it limits; **Join and Not going both on an upcoming card**, the chosen one filled, the other changing it and the
 * chosen one undoing it; a past card's standing as a tinted pill. 375px.
 */
describe('UI-108 /events on a phone', () => {
  beforeEach(() => {
    nav.push.mockReset();
    nav.replace.mockReset();
    nav.back.mockReset();
    atWidth(375);
  });
  afterEach(() => vi.unstubAllGlobals());

  const answers = (title: string) => screen.getByRole('group', { name: `Your answer for ${title}` });
  const pressed = (title: string) => within(answers(title)).getAllByRole('button')
    .filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);

  it('UI-108 two groups with their counts, soonest and latest first; start – end, the place’s glyph, the limiting audience', async () => {
    list();
    await listReady();
    await waitFor(() => expect(document.querySelector('[data-group="upcoming"]')).not.toBeNull());
    expect(within(section('Upcoming')).getAllByRole('heading', { level: 3 }).map((h) => h.textContent))
      .toEqual(['Product refresh briefing', 'Kickoff 2026']);
    expect(section('Upcoming')).toHaveTextContent(/^Upcoming2/);
    expect(within(section('Past')).getAllByRole('heading', { level: 3 }).map((h) => h.textContent))
      .toEqual(['PRULink briefing', 'August Town Hall', 'New Agent Bootcamp']);
    const refresh = card('Product refresh briefing');
    // Start – end, spaces around the dash, the end from `endsAt` in the office's zone (English figures here); online.
    expect(refresh).toHaveTextContent('15Oct');
    expect(refresh).toHaveTextContent('14:00 – 16:00');
    expect(refresh).toHaveTextContent('Online — Zoom');
    // The audience only where it limits who can come.
    expect(card('New Agent Bootcamp')).toHaveTextContent('· Select agents');
    expect(refresh).not.toHaveTextContent('All agents');
    // No emoji on a phone's card (UI-108, UI-102).
    expect(within(section('Upcoming')).queryByText('🚀')).not.toBeInTheDocument();
  });

  it('UI-108 Join and Not going both on an upcoming card: the other changes it, the chosen one again undoes it', async () => {
    const { calls } = list({
      'POST /events/ev-kickoff/rsvp/cancel': { body: { ...KICKOFF, me: { rsvp: 'cancelled', claimed: false, feedback: null } } },
      'POST /events/ev-kickoff/rsvp/withdraw': { body: { ...KICKOFF, me: { rsvp: null, claimed: false, feedback: null } } },
      'POST /events/ev-refresh/rsvp/withdraw': { body: { ...PRODUCT_REFRESH, me: { rsvp: null, claimed: false, feedback: null } } },
    });
    await listReady();
    await waitFor(() => expect(answers('Kickoff 2026')).toBeInTheDocument());
    expect(pressed('Product refresh briefing')).toEqual(['Join']);
    expect(pressed('Kickoff 2026')).toEqual([]);
    await userEvent.click(within(answers('Kickoff 2026')).getByRole('button', { name: 'Not going' }));
    // P19.25-T1 AC-3 (ADR-0281 §2): the reason is asked first; Send with the field empty declines without one.
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Not coming to Kickoff 2026?' })).getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(pressed('Kickoff 2026')).toEqual(['Not going']));
    expect(await screen.findByText('You’re not going to Kickoff 2026'.replace('’', "'"))).toBeInTheDocument();
    await userEvent.click(within(answers('Kickoff 2026')).getByRole('button', { name: 'Not going' }));
    await waitFor(() => expect(pressed('Kickoff 2026')).toEqual([]));
    await userEvent.click(within(answers('Product refresh briefing')).getByRole('button', { name: /Join/ }));
    await waitFor(() => expect(pressed('Product refresh briefing')).toEqual([]));
    expect(calls.filter((c) => c.init.method === 'POST').map((c) => c.url.replace('http://api.test/api/v1', ''))).toEqual([
      '/events/ev-kickoff/rsvp/cancel', '/events/ev-kickoff/rsvp/withdraw', '/events/ev-refresh/rsvp/withdraw',
    ]);
    expect(JSON.parse(String(calls.find((c) => c.url.endsWith('/rsvp/cancel'))!.init.body))).toEqual({});
  });

  it('P19.25-T1 AC-3 Not going asks why: the reason typed is sent trimmed; Cancel leaves the answer as it was', async () => {
    const { calls } = list({
      'POST /events/ev-kickoff/rsvp/cancel': { body: { ...KICKOFF, me: { rsvp: 'cancelled', declineReason: 'Out of town', claimed: false, feedback: null } } },
    });
    await waitFor(() => expect(answers('Kickoff 2026')).toBeInTheDocument());
    await userEvent.click(within(answers('Kickoff 2026')).getByRole('button', { name: 'Not going' }));
    let ask = await screen.findByRole('dialog', { name: 'Not coming to Kickoff 2026?' });
    await userEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    expect(calls.filter((c) => c.init.method === 'POST')).toEqual([]);
    await userEvent.click(within(answers('Kickoff 2026')).getByRole('button', { name: 'Not going' }));
    ask = await screen.findByRole('dialog', { name: 'Not coming to Kickoff 2026?' });
    await userEvent.type(within(ask).getByLabelText('Reason'), ' Out of town ');
    await userEvent.click(within(ask).getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(calls.some((c) => c.url.endsWith('/rsvp/cancel'))).toBe(true));
    expect(JSON.parse(String(calls.find((c) => c.url.endsWith('/rsvp/cancel'))!.init.body))).toEqual({ reason: 'Out of town' });
  });

  it('UI-108 a past card says where the reader stands as a tinted pill; the card opens the event', async () => {
    list();
    await listReady();
    await waitFor(() => expect(document.querySelector('[data-group="past"]')).not.toBeNull());
    expect(within(card('PRULink briefing')).getByText('Feedback pending')).toHaveAttribute('data-tone', 'amber');
    expect(within(card('New Agent Bootcamp')).getByText('Feedback sent')).toHaveAttribute('data-tone', 'green');
    expect(within(card('August Town Hall')).getByText('Didn’t join'.replace('’', "'"))).toHaveAttribute('data-tone', 'grey');
    expect(within(card('PRULink briefing')).queryByRole('group')).not.toBeInTheDocument();
    await userEvent.click(within(card('PRULink briefing')).getByRole('button', { name: 'PRULink briefing' }));
    expect(nav.push).toHaveBeenCalledWith('/events/ev-prulink', { scroll: false });
  });

  it('UI-108 the filter is one segmented control; Past shows the past group alone', async () => {
    list();
    await listReady();
    const filter = screen.getByRole('group', { name: 'Show events' });
    expect(filter).toHaveClass('max-md:w-full', 'max-md:rounded-pill');
    await userEvent.click(within(filter).getByRole('button', { name: 'Past' }));
    await waitFor(() => expect(document.querySelector('[data-group="upcoming"]')).toBeNull());
    expect(document.querySelector('[data-group="past"]')).not.toBeNull();
  });

  it('UI-108 a read-only support session reads the cards without Join or Not going', async () => {
    list({ 'GET /events': { body: eventList(RINA_EVENTS, { can: CAN_NONE }) } }, READ_ONLY_RINA);
    await listReady();
    await waitFor(() => expect(document.querySelector('[data-group="upcoming"]')).not.toBeNull());
    expect(screen.queryByRole('group', { name: 'Your answer for Kickoff 2026' })).not.toBeInTheDocument();
  });
});
