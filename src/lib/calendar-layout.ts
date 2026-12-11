import { clockMinutes, endMinutes } from './format';
import { daysInclusive, hhmm, isBusy, type CalendarItem } from './calendar';

/**
 * Where the calendar's things go on the page — pure arithmetic on what the read served, so each rule
 * is pinned by a unit test rather than by eye.
 *
 * The grid is the prototype's (the Calendar prototype at `:452-458`): 56px an hour, the whole 24 hours,
 * opened scrolled to 7 AM. Its two layout defects are fixed here (contradiction 7): entries that
 * overlap shared one full-width box and drew one over the other (`left:3px;right:3px`, `:136`), and
 * every travel bar sat at `top:3px` (`:122`). Now overlapping entries share their column side by side,
 * and overlapping bars stack, the all-day row growing to hold them (P12-T2 AC-6).
 */

/** `HOUR_H` (`:452`). */
export const HOUR_PX = 56;
/** The whole day, 24 × 56 (`:338`). */
export const DAY_PX = 24 * HOUR_PX;
/** `DEFAULT_SCROLL_HOUR` (`:455`). */
export const OPEN_AT_HOUR = 7;
/** An entry is never drawn shorter than this (`:610`). */
export const MIN_ENTRY_PX = 20;

/*
 * **What an entry has room for** (P13.1-T8 AC-1). The prototype's `.event` (`:136-138`) is top-aligned,
 * padded 4px above and below, its two lines at a leading of 1.25: the title at 11px, the time below it.
 * Each number is the class `EntryBlock` draws with (`week-pane.tsx`), so the threshold below is the
 * height those two lines and their padding take, worked out rather than guessed.
 */
/** `py-1`: the prototype's `padding:4px 6px`. */
export const ENTRY_PAD_Y_PX = 4;
/** `leading-tight`: the prototype's `line-height:1.25`, on both lines. */
export const ENTRY_LEADING = 1.25;
/** `text-xs`: the title, at the prototype's 11px. */
export const ENTRY_TITLE_PX = 11;
/** `text-2xs`: the time, the prototype's 9.5px raised to the product's smallest (H-19). */
export const ENTRY_TIME_PX = 10;
/**
 * **The shortest entry that shows its title and its time whole**, 34.25px: about 39 minutes. Anything
 * shorter — a 30-minute entry is 26px — draws its title alone, so no line is cut through; the time stays
 * in its name and its tooltip.
 */
export const ENTRY_WITH_TIME_PX = 2 * ENTRY_PAD_Y_PX + (ENTRY_TITLE_PX + ENTRY_TIME_PX) * ENTRY_LEADING;

/** Whether an entry this tall draws its time under its title. */
export function showsTime(height: number): boolean {
  return height >= ENTRY_WITH_TIME_PX;
}

/** The most lines a block's title wraps to (P19.11-T1 AC-6; UX-6: *tall blocks may wrap to 2–3 lines*). */
export const ENTRY_TITLE_LINES_MAX = 3;

/**
 * **How many lines a block's title takes** (P19.11-T1 AC-6; UX-6): as many whole 11px lines as its height holds under
 * its padding — and under its time, where the time is drawn (`showsTime`) — at least one and at most
 * `ENTRY_TITLE_LINES_MAX`. A short block's title is one line, cut with an ellipsis; a 1-hour block's two, with its time;
 * a 2-hour block's three. **A narrow block** (a phone's Week, ~45px a day) keeps one line whatever its height.
 */
export function titleLines(height: number, withTime: boolean, narrow = false): 1 | 2 | 3 {
  if (narrow) return 1;
  const room = height - 2 * ENTRY_PAD_Y_PX - (withTime ? ENTRY_TIME_PX * ENTRY_LEADING : 0);
  const lines = Math.floor(room / (ENTRY_TITLE_PX * ENTRY_LEADING));
  return Math.min(Math.max(lines, 1), ENTRY_TITLE_LINES_MAX) as 1 | 2 | 3;
}
/** A drag snaps to a quarter hour (`snap`, `:623`). */
export const SNAP_MINUTES = 15;
/** A click or a tap is half an hour (`:660-661`). */
export const CLICK_SLOT_MINUTES = 30;
/** A selection shorter than this is a click (`:660`). */
export const CLICK_PX = 10;
/** One stacked travel bar: 22px high, 3px apart (`:122`). */
export const BAR_PX = 22;
export const BAR_GAP_PX = 3;
/** The all-day row is never shorter than the prototype's (`:118`). */
export const ALLDAY_MIN_PX = 28;

const LAST_START = 24 * 60 - SNAP_MINUTES;

/** A pixel offset down the grid, snapped to the nearest quarter hour. */
export function snapMinutes(px: number): number {
  const minutes = (px / HOUR_PX) * 60;
  return Math.round(minutes / SNAP_MINUTES) * SNAP_MINUTES;
}

/**
 * The slot a selection asks for: snapped to 15 minutes, a click half an hour (`:651-664`). **An end
 * past midnight is midnight**, `00:00` at the end of the date, never the prototype's `24:00` or
 * `24:15`, which no time input holds (contradiction 5; P12-T2 AC-5).
 */
export function slotFromSelection(top: number, height: number): { start: string; end: string } {
  const start = Math.min(Math.max(snapMinutes(top), 0), LAST_START);
  let end = height < CLICK_PX ? start + CLICK_SLOT_MINUTES : snapMinutes(top + height);
  if (end <= start) end = start + CLICK_SLOT_MINUTES;
  return { start: hhmm(start), end: hhmm(Math.min(end, 24 * 60)) };
}

/**
 * The *"Drag to block"* pill's slot (D-block-key): the next half hour of the office's today, or 23:30
 * to midnight once that has passed. `minute` is the read's, never the browser's clock.
 */
export function nextHalfHour(minute: number): { start: string; end: string } {
  const start = Math.min(Math.floor(minute / 30) * 30 + 30, 24 * 60 - 30);
  return { start: hhmm(start), end: hhmm(start + 30) };
}

/** A timed item's minutes on its date: an end of `00:00` is the end of the day. */
export function minutesOf(item: { start?: string | null; end?: string | null }): { start: number; end: number } {
  const start = clockMinutes(item.start ?? '') ?? 0;
  const end = endMinutes(item.end ?? '') ?? start + CLICK_SLOT_MINUTES;
  return { start, end: Math.max(end, start) };
}

export interface PlacedEntry<T> {
  item: T;
  top: number;
  height: number;
  /** Which of `lanes` side-by-side places it takes, from 0. */
  lane: number;
  lanes: number;
}

/**
 * One day column's timed items, side by side where they overlap. A cluster of items that overlap one
 * another, directly or through a third, shares one set of lanes; each item takes the first lane free
 * when it starts. Ordered by start, the longer first, as the read orders them by `startsAt`.
 */
export function layoutDay<T extends { start?: string | null; end?: string | null }>(
  items: readonly T[], hourPx: number = HOUR_PX,
): PlacedEntry<T>[] {
  const timed = items
    .map((item) => ({ item, ...minutesOf(item) }))
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const out: PlacedEntry<T>[] = [];
  let cluster: PlacedEntry<T>[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;

  const close = () => {
    for (const placed of cluster) placed.lanes = laneEnds.length;
    cluster = [];
    laneEnds = [];
  };

  for (const { item, start, end } of timed) {
    if (start >= clusterEnd) close();
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(end);
    } else {
      laneEnds[lane] = end;
    }
    clusterEnd = Math.max(clusterEnd, end);
    const placed: PlacedEntry<T> = {
      item,
      top: (start / 60) * hourPx,
      height: Math.max(((end - start) / 60) * hourPx - 2, MIN_ENTRY_PX),
      lane,
      lanes: 1,
    };
    cluster.push(placed);
    out.push(placed);
  }
  close();
  return out;
}

/**
 * The columns an all-day item covers in a period, **clipped at its edges** (contradiction 6): a trip
 * that began last week starts in Monday's column, and one that runs on ends in Sunday's. `null` when
 * it covers none of them. Dates compare as text, which `YYYY-MM-DD` allows.
 */
export function columnSpan(startsOn: string, endsOn: string, days: readonly string[]): { first: number; last: number } | null {
  if (days.length === 0 || endsOn < days[0] || startsOn > days[days.length - 1]) return null;
  const first = days.findIndex((day) => day >= startsOn);
  let last = days.length - 1;
  while (last > 0 && days[last] > endsOn) last -= 1;
  return { first, last };
}

export interface PlacedBar<T> {
  item: T;
  first: number;
  last: number;
  lane: number;
}

/** All-day bars, stacked where they overlap (contradiction 7), and how many rows they need. */
export function stackBars<T extends { startsOn?: string | null; endsOn?: string | null }>(
  items: readonly T[],
  days: readonly string[],
): { bars: PlacedBar<T>[]; lanes: number } {
  const spans = items
    .map((item) => ({ item, span: columnSpan(item.startsOn ?? '', item.endsOn ?? '', days) }))
    .filter((x): x is { item: T; span: { first: number; last: number } } => x.span !== null)
    .sort((a, b) => a.span.first - b.span.first || b.span.last - a.span.last);
  const laneEnds: number[] = [];
  const bars = spans.map(({ item, span }) => {
    let lane = laneEnds.findIndex((end) => end < span.first);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(span.last);
    } else {
      laneEnds[lane] = span.last;
    }
    return { item, first: span.first, last: span.last, lane };
  });
  return { bars, lanes: laneEnds.length };
}

/** The all-day row's height for `lanes` stacked bars. */
export function allDayHeight(lanes: number): number {
  return Math.max(ALLDAY_MIN_PX, lanes * (BAR_PX + BAR_GAP_PX) + BAR_GAP_PX);
}

/** Anything with a time on the grid: an entry, a busy block, a joined event (UI-104). */
export interface Timed {
  allDay: boolean;
  date: string | null;
  start: string | null;
  end: string | null;
  startsOn: string | null;
  endsOn: string | null;
}

/**
 * **A timed item's part of one date** (UI V1, UI-104 point 8): a one-day item as it is; **one that runs over several
 * days** — a trip with times, a joined event past midnight, which carry `startsOn` and `endsOn` — from its start to
 * midnight on its first day, the whole of each day between, and from midnight to its end on its last. `null` when it is
 * not on that date. A copy, so the item itself is never changed; an end of `00:00` is the end of the day.
 */
export function segmentOn<T extends Timed>(item: T, day: string): T | null {
  if (item.allDay) return null;
  const first = item.startsOn ?? item.date;
  const last = item.endsOn ?? item.date;
  if (!first || !last || day < first || day > last) return null;
  if (first === last) return item;
  return {
    ...item,
    date: day,
    start: day === first ? item.start : '00:00',
    end: day === last ? item.end : '00:00',
  };
}

/** The timed items on one date — each item's part of it — for a day column. */
export function timedOn<T extends Timed>(items: readonly T[], day: string): T[] {
  return items.map((item) => segmentOn(item, day)).filter((item): item is T => item !== null);
}

/** **Which day of a trip a date is** — *Hari 1/2* (UI-104 point 8): from its first day, of how many it lasts. */
export function tripDay(item: { startsOn: string | null; endsOn: string | null }, day: string): { n: number; of: number } {
  const first = item.startsOn ?? day;
  return { n: daysInclusive(first, day), of: daysInclusive(first, item.endsOn ?? first) };
}

/** How many *Tugas* each date holds (UI-104 point 2): the Week's and 3 Hari's count row, and the Month's badge. */
export function tasksPerDay(tasks: readonly { date: string }[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const task of tasks) counts.set(task.date, (counts.get(task.date) ?? 0) + 1);
  return counts;
}

/**
 * What a month cell lists for its date: the entries the week shows for that day, **and Travel on each
 * day it spans** (contradiction 9) — ordered by start, a trip first, since it has no time.
 */
export function itemsOnDay<T extends Timed>(items: readonly T[], day: string): T[] {
  const key = (item: T) => (item.allDay ? -1 : minutesOf(item).start);
  return items
    .map((item) => (item.allDay
      ? ((item.startsOn ?? '') <= day && day <= (item.endsOn ?? '') ? item : null)
      : segmentOn(item, day)))
    .filter((item): item is T => item !== null)
    .sort((a, b) => key(a) - key(b) || idOf(a).localeCompare(idOf(b)));
}

const idOf = (item: Timed) => {
  const keyed = item as Partial<{ entryId: string; eventId: string; busy: boolean }>;
  return keyed.entryId ?? keyed.eventId ?? '';
};

/** Kept for the type's sake: an entry's id where it has one. */
export const entryIdOf = (item: CalendarItem) => (isBusy(item) ? '' : item.entryId);

/** How many lines a month cell shows before *"+{n} more…"* (`:1042-1049`). */
export const MONTH_LINES = 3;

/**
 * **The hour 3 Hari and Week open at** (P19.1-T3 AC-4; UI-117, UI-144): an hour before the office's now when today is
 * in view — *now 10.20 − 1 h* opens at 09.00 — and 07.00 on any other days (`OPEN_AT_HOUR`). Never before midnight.
 * `nowMinute` is the read's, moved on each minute; `null` while it is unknown, which opens at 07.00 too.
 */
export function openingHour(days: readonly string[], today: string, nowMinute: number | null): number {
  if (nowMinute === null || !days.includes(today)) return OPEN_AT_HOUR;
  return Math.max(0, Math.floor((nowMinute - 60) / 60));
}

/** Is an office date a Saturday or a Sunday? Date arithmetic on the date itself, never a clock (invariant §9). */
export function isWeekend(day: string): boolean {
  const [y, m, d] = day.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return weekday === 0 || weekday === 6;
}
