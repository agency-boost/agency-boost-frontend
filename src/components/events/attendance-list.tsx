'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Modal } from '@/components/ui/modal';
import { Button, ErrorBanner } from '@/components/ui/field';
import { LineIcon } from '@/components/ui/line-icon';
import { TAP_AREA } from '@/components/ui/phone';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { checkInMessages } from '@/i18n/messages/check-in';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { initialsOf } from '@/lib/calendar';
import { cn } from '@/lib/cn';
import {
  ATTENDANCE_TABS, attendanceRows, attendanceTabOf, checkInByHand, type AttendanceTab,
} from '@/lib/event-check-in';
import { readRollCall, type RollCall, type RollCallRow } from '@/lib/events-admin';
import { formatOfficeTime, formatShortDay, OFFICE_TIME_ZONE } from '@/lib/format';
import { useScrollLock } from '@/lib/use-scroll-lock';

/**
 * ***Daftar hadir*** (P19.34-T2 AC-4; ADR-0293 §4; the 24 Nov brief R9; stop motion L, `qrList`): the organiser's list —
 * the event and its day, the tabs **Check-in · Tidak datang · Tidak ikut** with their counts, a row per person (initials,
 * name, and on the right the check-in's time — *· oleh admin* for one made by hand — or *Tolak* / *Belum menjawab*), and
 * ***Check-in manual*** for somebody without a phone.
 *
 * - **The roll call's own read** (`GET /kpm/settings/events/:id/attendance`, `event_attendance:confirm`): the audience as
 *   at the start, each answer and check-in; the tabs are `attendanceTabOf`'s (*Tidak datang* = said *Hadir*, no check-in;
 *   *Tidak ikut* = *Tolak* or no answer, no check-in — OD-523).
 * - ***Check-in manual*** opens the people not checked in, searchable, each with *Check-in*; the server checks them in
 *   now (`POST …/check-ins`) and answers the list as it stands. Offered from when check-in opens (`can.checkIn`); never
 *   the reader's own row (nobody checks themselves in by hand).
 * - The whole screen, ✕ and Escape to close; its loading, error and empty states are ours (L-01).
 */
export function AttendanceList({ eventId, title, onClose }: { eventId: string; title: string; onClose: () => void }) {
  const t = useMessages(checkInMessages);
  const figures = useFigureLanguage();
  const [call, setCall] = useState<RollCall | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [tab, setTab] = useState<AttendanceTab>('checkIn');
  const [picking, setPicking] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useScrollLock(true);

  useEffect(() => {
    let live = true;
    readRollCall(eventId)
      .then((next) => { if (live) { setCall(next); setError(null); } })
      .catch((err) => { if (live) setError(toDisplayError(err)); });
    return () => { live = false; };
  }, [eventId, attempt]);
  useEffect(() => { box.current?.focus(); }, []);

  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !picking) {
      e.stopPropagation();
      onClose();
    }
  };

  const counts = useMemo(() => {
    const out: Record<AttendanceTab, number> = { checkIn: 0, noShow: 0, notComing: 0 };
    for (const row of call?.people ?? []) out[attendanceTabOf(row)] += 1;
    return out;
  }, [call]);

  return (
    <div
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={keys}
      data-attendance-list=""
      className="fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-base pt-[env(safe-area-inset-top)] outline-none"
    >
      <div className="mx-auto w-full max-w-[640px] px-4 pb-8 pt-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="m-0 text-2xl font-extrabold text-navy">{t.attendanceList}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className={cn('relative flex h-11 w-11 items-center justify-center rounded-full text-navy hover:bg-hover-row', TAP_AREA)}
          >
            <LineIcon name="close" className="h-5 w-5" />
          </button>
        </div>
        <p className="m-0 mt-1 text-md text-navy">
          <strong>{call?.title ?? title}</strong>
          {call && <span className="text-muted"> · {formatShortDay(call.startsOn, {}, figures)}</span>}
        </p>

        {error && !call && (
          <div className="mt-4">
            <ErrorBanner {...error} />
            <Button variant="secondary" className="mt-3" onClick={() => setAttempt((n) => n + 1)}>{t.tryAgain}</Button>
          </div>
        )}
        {!call && !error && (
          <Skeleton label={t.loading}>
            <SkeletonBar className="mt-4 h-11 w-full" />
            <SkeletonBar className="mt-3 h-40 w-full" />
          </Skeleton>
        )}
        {call && (
          <>
            <Segmented
              className="mt-3"
              label={t.attendanceList}
              tabs={ATTENDANCE_TABS.map((id) => ({ id, label: t.tabName({ tab: t.tabs[id], n: counts[id] }) }))}
              active={tab}
              onSelect={(id) => setTab(id as AttendanceTab)}
            >
              {(active) => <Rows rows={attendanceRows(call.people, active as AttendanceTab)} tab={active as AttendanceTab} />}
            </Segmented>
            {call.can.checkIn ? (
              <Button variant="secondary" className="mt-4 h-12 w-full" onClick={() => setPicking(true)}>{t.manual}</Button>
            ) : (
              <p className="mt-4 text-sm text-muted">{call.ended ? null : t.manualNotYet}</p>
            )}
          </>
        )}
      </div>
      {picking && call && (
        <ManualCheckIn
          eventId={eventId}
          people={call.people.filter((row) => !row.checkedInAt && !row.self)}
          onClose={() => setPicking(false)}
          onChecked={(next) => { setCall(next); setTab('checkIn'); }}
        />
      )}
    </div>
  );
}

function Rows({ rows, tab }: { rows: RollCallRow[]; tab: AttendanceTab }) {
  const t = useMessages(checkInMessages);
  const figures = useFigureLanguage();
  if (rows.length === 0) return <p className="m-0 text-md text-muted">{t.emptyTab}</p>;
  return (
    <ul className="m-0 list-none rounded-lg border border-hairline bg-card p-0">
      {rows.map((row) => (
        <li key={row.membershipId} className="flex min-h-[48px] items-center gap-3 border-b border-hairline px-3.5 py-2 last:border-b-0">
          <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-hover-row text-2xs font-bold text-navy">
            {initialsOf(row.name)}
          </span>
          <span className="min-w-0 flex-1 break-words text-md font-semibold text-navy">{row.name}</span>
          <span className="shrink-0 text-sm text-muted">
            {tab === 'checkIn' && row.checkedInAt
              ? `${formatOfficeTime(row.checkedInAt, OFFICE_TIME_ZONE, figures)}${row.checkInMethod === 'manual' ? ` · ${t.byAdmin}` : ''}`
              : tab === 'notComing' ? (row.rsvp === 'cancelled' ? t.declined : t.noAnswer) : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** ***Check-in manual***: the people not checked in, searchable, each with *Check-in*. */
function ManualCheckIn({ eventId, people, onClose, onChecked }: {
  eventId: string;
  people: RollCallRow[];
  onClose: () => void;
  onChecked: (call: RollCall) => void;
}) {
  const t = useMessages(checkInMessages);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const shown = people.filter((row) => row.name.toLowerCase().includes(query.trim().toLowerCase()));

  const check = useCallback(async (row: RollCallRow) => {
    setBusy(row.membershipId);
    setError(null);
    try {
      onChecked(await checkInByHand(eventId, row.membershipId));
      setDone(t.manualDone({ name: row.name }));
      onClose();
    } catch (err) {
      setError(toDisplayError(err));
    } finally {
      setBusy(null);
    }
  }, [eventId, onChecked, onClose, t]);

  return (
    <Modal open title={t.manualTitle} onClose={onClose} className="max-w-[460px]">
      <p className="m-0 text-md text-muted">{t.manualHint}</p>
      <label className="mt-3 block">
        <span className="sr-only">{t.manualSearch}</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.manualSearch}
          className="h-11 w-full rounded-md border border-hairline bg-card px-3 text-base text-navy"
        />
      </label>
      {error && <div className="mt-3"><ErrorBanner {...error} /></div>}
      {done && <p role="status" className="sr-only">{done}</p>}
      <ul className="m-0 mt-3 max-h-[50vh] list-none overflow-y-auto p-0">
        {shown.map((row) => (
          <li key={row.membershipId} className="flex min-h-[48px] items-center gap-3 border-b border-hairline py-1.5 last:border-b-0">
            <span className="min-w-0 flex-1 break-words text-md font-semibold text-navy">{row.name}</span>
            <Button
              variant="secondary"
              className="h-10 px-3.5"
              aria-label={t.manualName({ name: row.name })}
              disabled={busy !== null}
              onClick={() => void check(row)}
            >
              {t.manualOne}
            </Button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
