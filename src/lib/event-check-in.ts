import { api } from './api-client';
import type { RollCall, RollCallRow } from './events-admin';

/**
 * **QR check-in** (P19.34-T2; ADR-0293; the 24 Nov brief R9; UI-239): *RSVP = the plan, check-in = actually came*.
 *
 * - *Tampilkan QR check-in* — the KPM Owner and the KPM Admins only: the code of this 30-second window and the live list
 *   (`readCheckInCode`); the screen draws `{origin}/events/check-in?c={code}` as the QR, so a phone camera opens the app
 *   on the check-in.
 * - *Scan QR* — everybody the event is for, whatever they answered (`checkIn`).
 * - *Daftar hadir* and *Check-in manual* — the roll call's (`checkInByHand`).
 * - The Home card — the event whose check-in is open now (`readOpenCheckIn`).
 *
 * **The server decides everything**: whether check-in is open, who may scan, what a stale code gets. The code is signed
 * and never made here; the screen only draws it.
 *
 * Each interface is spelled out with named nested types, so `contract.spec.ts` can read its fields against
 * `backend/openapi.json`.
 */

export type CheckInMethod = 'qr' | 'manual';

export interface CheckInPerson {
  membershipId: string;
  name: string;
  checkedInAt: string;
  method: CheckInMethod;
}

export interface CheckInCounts {
  /** *Akan hadir*: answered *Hadir*. */
  going: number;
  /** *Sudah check-in*. */
  checkedIn: number;
}

export interface CheckInCode {
  eventId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  opensAt: string;
  open: boolean;
  /** The signed code of this window; `null` while check-in is closed. */
  code: string | null;
  /** When to read again: the window ends. */
  expiresAt: string | null;
  rotateSeconds: number;
  /** Newest first. */
  checkIns: CheckInPerson[];
  counts: CheckInCounts;
}

export interface CheckInResult {
  eventId: string;
  title: string;
  checkedInAt: string;
  method: CheckInMethod;
  /** Checked in before: this scan changed nothing. */
  already: boolean;
  /** The Activity row it added one to, as the reader's Log Activity names it; `null` when none. */
  activity: string | null;
  /** Points earned — `null` until Phase 19.35's ledger gives them: the toast says *+n poin* only then. */
  points: number | null;
}

export interface OpenCheckInEvent {
  eventId: string;
  title: string;
  location: string;
  startsAt: string;
  endsAt: string;
  startsOn: string;
  startTime: string;
  endTime: string;
  /** `show`: *Tampilkan QR* (the Owner, an Admin); `scan`: *Scan QR*. */
  role: 'show' | 'scan';
}

export interface OpenCheckIn {
  event: OpenCheckInEvent | null;
}

/*
 * ── The calls ───────────────────────────────────────────────────────────────────────────────────
 */

// Each path written out in its call, where `scripts/check-api-consumers.py` reads it.

export const readCheckInCode = (eventId: string) =>
  api<CheckInCode>(`/kpm/settings/events/${encodeURIComponent(eventId)}/check-in`);

export const checkIn = (code: string) => api<CheckInResult>('/events/check-in', { method: 'POST', body: { code } });

/** *Check-in manual*: answers *Daftar hadir* (the roll call) as it now stands. */
export const checkInByHand = (eventId: string, membershipId: string) =>
  api<RollCall>(`/kpm/settings/events/${encodeURIComponent(eventId)}/check-ins`, { method: 'POST', body: { membershipId } });

export const readOpenCheckIn = () => api<OpenCheckIn>('/events/check-in/open');

/*
 * ── What the screens derive, and nothing more ───────────────────────────────────────────────────
 */

/** The address the QR carries: the app's own check-in page, so a phone camera opens the app on it. */
export function checkInUrl(code: string, origin: string): string {
  return `${origin}/events/check-in?c=${encodeURIComponent(code)}`;
}

/**
 * **The code in what a camera read**: the app's check-in address (`?c=`), or the bare code. Anything else — another
 * site's QR, a word — is `null`, and is never sent.
 */
export function codeFromScan(text: string): string | null {
  const raw = text.trim();
  if (/^c1\.[0-9a-f]{24}\.[0-9a-z]+\.[A-Za-z0-9_-]+$/i.test(raw)) return raw;
  try {
    const url = new URL(raw);
    if (!url.pathname.endsWith('/events/check-in')) return null;
    const code = url.searchParams.get('c');
    return code && codeFromScan(code) === code ? code : null;
  } catch {
    return null;
  }
}

/** *Daftar hadir*'s three tabs (R9): checked in · said *Hadir* and did not come · *Tolak* or no answer. */
export type AttendanceTab = 'checkIn' | 'noShow' | 'notComing';
export const ATTENDANCE_TABS: readonly AttendanceTab[] = ['checkIn', 'noShow', 'notComing'];

/**
 * **Which tab a person is on** (ADR-0293 §4; OD-523): checked in → *Check-in*, whatever they answered; said *Hadir* and
 * not checked in → *Tidak datang*; *Tolak* or no answer and not checked in → *Tidak ikut*.
 */
export function attendanceTabOf(row: Pick<RollCallRow, 'checkedInAt' | 'rsvp'>): AttendanceTab {
  if (row.checkedInAt) return 'checkIn';
  return row.rsvp === 'going' ? 'noShow' : 'notComing';
}

/** The rows of a tab: *Check-in* newest first; the others by name. */
export function attendanceRows(people: readonly RollCallRow[], tab: AttendanceTab): RollCallRow[] {
  const rows = people.filter((row) => attendanceTabOf(row) === tab);
  return tab === 'checkIn'
    ? rows.sort((a, b) => (b.checkedInAt ?? '').localeCompare(a.checkedInAt ?? '') || a.name.localeCompare(b.name))
    : rows.sort((a, b) => a.name.localeCompare(b.name));
}

/** The key a closed Home card is remembered under, per event: a per-device convenience, never state. */
export const dismissedKey = (eventId: string) => `ab.checkIn.dismissed.${eventId}`;
