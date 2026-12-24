'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarTasksContext, openCount } from '@/components/calendar/calendar-tasks';
import { useTaskTicks } from '@/components/calendar/task-ticks';
import { Page } from '@/components/page';
import { ErrorBanner } from '@/components/ui/field';
import { Skeleton, SkeletonBar, SkeletonCards } from '@/components/ui/skeleton';
import { Toast, useToast } from '@/components/ui/toast';
import { useMessages } from '@/i18n/language-provider';
import { calendarMessages } from '@/i18n/messages/calendar';
import { homeMessages } from '@/i18n/messages/home';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { readEntry, type CalendarEntry, type CalendarTask } from '@/lib/calendar';
import { minuteInZone, OFFICE_TIME_ZONE } from '@/lib/format';
import { dayPartOf, firstNameOf, readHome, type HomeView } from '@/lib/home';
import type { Lead } from '@/lib/leads';
import { useCan, useSession } from '@/lib/session';
import type { TeamView } from '@/lib/team-views';
import { useOfficeMinute } from '@/lib/use-office-minute';
import { HomeActions } from './home-actions';
import { HomeButtons } from './home-buttons';
import { HomeChart } from './home-chart';
import { HomeQuoteCard } from './home-quote';
import { HomeTiles } from './home-tiles';
import { AgencyUpdateCard } from '@/components/agency-update/agency-update-card';
import { useTour } from '@/components/tour/tour-state';
import { HomeLeaderboard, HomePoints, HomeRecognitions } from './home-game';

/** The Calendar's own detail and edit dialogs, loaded when a row asks for them: most visits open neither. */
const DetailDialog = dynamic(() => import('@/components/calendar/detail-dialog').then((m) => m.DetailDialog), { ssr: false });
const EntryDialog = dynamic(() => import('@/components/calendar/entry-dialog').then((m) => m.EntryDialog), { ssr: false });
/** The lead a task row's › opens (P19.11-T1 AC-3), as the Calendar opens it: loaded when a lead is opened. */
const LeadSheet = dynamic(() => import('@/components/lead-sheet').then((m) => m.LeadSheet), { ssr: false });
/**
 * 19.41's cards for the phone and the ask (`PhoneAppCards`): self-contained, drawing nothing until it has read the device
 * and the server, so it is fetched with Home's first answer rather than with Home (the bundle, 2026-11-30).
 */
const PhoneAppCards = dynamic(() => import('@/components/push/phone-app-cards').then((m) => m.PhoneAppCards), { ssr: false });
/**
 * **What Home draws only for some readers, some days, is fetched with Home's first answer** (the bundle, 2026-11-30): the
 * welcome tour's popup and strip (a new member's first days), *SURVEI MENUNGGU* (a survey open), the event-now card (a
 * check-in open now) — each drawing nothing until it knows, as before — and a leader's *Laporan aktivitas tim*, with the
 * team views' words, which no agent ever loads now.
 */
const TourResume = dynamic(() => import('@/components/tour/tour-parts').then((m) => m.TourResume), { ssr: false });
const TourWelcome = dynamic(() => import('@/components/tour/tour-welcome').then((m) => m.TourWelcome), { ssr: false });
const SurveyWaitingCard = dynamic(() => import('@/components/surveys/survey-waiting-card').then((m) => m.SurveyWaitingCard), { ssr: false });
const EventNowCard = dynamic(() => import('./event-now-card').then((m) => m.EventNowCard), { ssr: false });
// feat-tutorial-video: the guide card draws nothing until this device's progress is read, so it loads after Home too.
const TutorialCard = dynamic(() => import('@/components/tutorials/tutorial-card').then((m) => m.TutorialCard), { ssr: false });
const HomeTeam = dynamic(() => import('./home-team').then((m) => m.HomeTeam), { ssr: false, loading: () => <SkeletonCards count={1} /> });

/**
 * **Home** (UI V1, 2026-10-30, Phase 18.11 T11; UI-100, UI-101; P19.8-T2, ADR-0228; `home-mobile-stopmotion`): the page
 * every field member lands on — **the reader's day, in one order at every size** (MOB UI-164, D-39):
 *
 * the title row (*Pagi, AGUS*, the bell, the avatar) → the quote (a tap turns to the next) → *SURVEI MENUNGGU* and the
 * newest Agency Update (26 Nov) → the ***Poin {year}*** card → the **streak strip** → the event-now card → ***Buat
 * proposal*** (orange) | *Tambah user* → **the tiles by role** → ***Aksi hari ini*** → ***Aktivitas 7 hari terakhir*** →
 * (a leader) ***Laporan aktivitas tim*** → ***Leaderboard · Bulan ini*** → ***Bintang KPM*** and ***Naik tier***
 * (P19.36-T1 AC-1; UI-240, UI-243, UI-244 (24 Nov); ADR-0295).
 *
 * - **A phone**: one column, 8px between blocks.
 * - **A tablet** (section R): the phone's order with its bottom bar; the Poin card and the streak side by side, an agent's
 *   tiles four in a row, *Bintang KPM* six in a row.
 * - **A laptop** (section R): two columns — the quote, the Poin card, the streak, the event, the buttons, the tiles three in
 *   a row, *Aksi hari ini* and the chart on the left; *Laporan aktivitas tim*, the leaderboard, *Bintang KPM* and *Naik
 *   tier* on the right.
 * - ***Tim saya* is gone** (MOB UI-163, ADR-0228 §2): its *Coaching minggu ini* showed *Coaching 7 hari* a second time;
 *   a leader's team tools are the tiles, which the role decides.
 * - **An entry in *Aksi hari ini* opens the Calendar's own detail over Home** (MOB UI-169, ADR-0228 §5): read fresh
 *   (`GET /calendar/entries/:id`), with what the reader may do — *Hapus*, which asks first, *Ubah*, which opens the
 *   Calendar's edit dialog over Home, *Tutup*; none of the writes in a read-only support session. **After any write Home
 *   reads itself again**, so a deleted entry leaves the list.
 * - **One read**, `GET /home`; every figure is the server's. An empty section is hidden, never a sentence (D-08) — but
 *   *Aksi hari ini*, which says when today holds nothing (P19.11-T1 AC-4).
 * - ***Aksi hari ini*** **is the Calendar's own rows** (P19.11-T1 AC-3): a task's checkbox ticks it at its source with
 *   the Calendar's hook (`useTaskTicks`) — the row drawn completed, *Selesai* with *Urungkan*, and *Jadwal hari ini*'s
 *   *Tugas* chip counting open tasks alone (AC-2) — and its › opens the lead's sheet over Home, as in the Calendar.
 * - **Home reads itself again after the office's midnight** (P19.11-T1 AC-5): the read's clock moved on each minute, as
 *   the Calendar's (`useOfficeMinute`), so a page left open overnight shows the new day's list, never yesterday's.
 * - **The KPM Owner and an Admin read the whole office** (P19.18-T4; ADR-0271 §7): *Laporan aktivitas tim*'s *Semua
 *   downline ⌄* narrows the team parts — Home reads itself again over the view chosen (`GET /home?scope=`), the page kept
 *   on screen until it answers. The view lasts as long as the visit.
 */
export function HomeScreen() {
  const t = useMessages(homeMessages);
  const { me } = useSession();
  const [view, setView] = useState<HomeView | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [reload, setReload] = useState(0);
  const [detail, setDetail] = useState<CalendarEntry | null>(null);
  const [editing, setEditing] = useState<CalendarEntry | null>(null);
  const [entryError, setEntryError] = useState<ApiError | null>(null);
  const [sheetLead, setSheetLead] = useState<Lead | null>(null);
  /** *Semua downline ⌄*'s choice (P19.18-T4 AC-2): `null` is the server's default, the whole office. */
  const [scope, setScope] = useState<TeamView | null>(null);
  const { toast, show } = useToast();
  const taskWords = useMessages(calendarMessages);

  // The Calendar's own rights (`calendar-screen.tsx`): what the API would refuse is never offered.
  const readOnly = !!me?.isImpersonating && !!me.impersonationReadOnly;
  const may = {
    edit: useCan('calendar_entry:update') && !readOnly,
    delete: useCan('calendar_entry:delete') && !readOnly,
    answer: useCan('calendar_entry:answer') && !readOnly,
  };

  useEffect(() => {
    let live = true;
    readHome(scope)
      .then((next) => { if (live) { setView(next); setError(null); } })
      .catch((err) => { if (live) setError(toDisplayError(err)); });
    return () => { live = false; };
  }, [reload, scope]);

  const again = useCallback(() => setReload((n) => n + 1), []);
  // The Calendar's own ticks (P19.11-T1 AC-3): its rights, and never a coaching item in a support session (T16, L3).
  const ticks = useTaskTicks({
    canTick: may.edit, canTickCoaching: may.edit && !me?.isImpersonating, show, onChanged: again, onLead: setSheetLead,
  });
  // A new day at the office's midnight: read again, and the server says what today is (AC-5, invariant §9).
  useOfficeMinute(view?.now, again);
  // *Tugas n* on the tile: the server's open count, with this visit's taps on the rows shown laid over it (AC-2).
  const shown = useMemo(() => (view?.actions ?? []).flatMap((a) => (a.kind === 'task' ? [a.task] : [])), [view]);
  const served = (task: CalendarTask) => task.done;
  const tiles = view
    ? { ...view, schedule: { ...view.schedule, tasks: view.schedule.tasks + openCount(shown, ticks.value.isDone) - openCount(shown, served) } }
    : null;
  const openEntry = useCallback((entryId: string) => {
    setEntryError(null);
    readEntry(entryId)
      .then(setDetail)
      .catch((err) => {
        // Gone since Home was read — deleted, or no longer the reader's: say so, and read Home again.
        setEntryError(toDisplayError(err));
        again();
      });
  }, [again]);

  /*
   * **19.41's ask waits for Home and for the welcome** (R12: *"once, after Home has loaded (never during sign-in/
   * onboarding)"*): Home's read has answered, the tour's has too, and no welcome popup is up — so *Nyalakan notifikasi?*
   * never opens over *Selamat datang di tim …*. After *Mulai* or *Nanti* it may ask.
   */
  const tour = useTour();
  const welcoming = tour?.view?.state === 'offered' && me?.user.emailVerified !== false;
  const phoneReady = view !== null && (tour === null || tour.settled) && !welcoming;

  const name = firstNameOf(me?.user.fullName ?? '').toUpperCase();
  const title = t.greeting[dayPartOf(view?.now.minute ?? minuteInZone(OFFICE_TIME_ZONE, new Date()))]({ name });
  const leader = view?.leader ?? null;

  return (
    <Page title={title} bell>
      {/*
        * *Changed 2026-11-30 (P19.36-T1 AC-1, AC-4; UI-240, UI-243, UI-244 (24 Nov), section R; ADR-0295 §1):* **one order,
        * 8px apart** — the phone's, and the tablet's with its bottom bar — and **from 1024px two columns**: the reader's day on
        * the left, the team and the KPM on the right. The 26 Nov cards (survey, Agency Update) stay under the quote, where
        * their stop motion draws them (ADR-0290 §2; OD-547). *Since 2026-11-30 (CI's browser walk):* **the two columns fill
        * the D-40 frame** (UI-240's *"Laptop (sidebar, D-40 frame)"*; UI-192, ADR-0252 §1) — a 1040px cap left them 216px
        * short of the title row's avatar at 1920, where every other page ends on it.
        */}
      <div data-home="" className="max-w-[1200px] lg:max-w-none">
        {error && <ErrorBanner {...error} />}
        {!view && !error && <HomeSkeleton label={t.loading} />}
        {view && (
          <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start lg:gap-5">
            {/* Left from 1024px — the reader's own day. Below it, in the page's one column, first. */}
            <div data-home-column="me" className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-2">
              {/* P19.36-T2 AC-1 (UI-237: *"Nanti reopens it from Home"*): the tour's strip after *Nanti*, or while it runs. */}
              <TourResume />
              {/*
                * P19.41 (ADR-0300; the 26 Nov stop motion 4; OD-547): *Instal aplikasi di HP*, *Mau dapat pengingat?*,
                * *Buka di Chrome atau Safari* and *Notifikasi mati* stand here, under the greeting and above the quote —
                * self-contained, nothing drawn until it knows — and the *Nyalakan notifikasi?* sheet once Home is ready.
                */}
              <PhoneAppCards ready={phoneReady} />
              <HomeQuoteCard quote={view.quote} quotes={view.quotes} />
              {/* P19.40-T2, T1 (R9; ADR-0299 §2, §4): *SURVEI MENUNGGU*, then the newest Agency Update — under the quote (OD-547). */}
              <SurveyWaitingCard />
              <AgencyUpdateCard />
              {/* feat-tutorial-video (the prototype *kartu Home*): the next guide video, under the survey and the update. */}
              <TutorialCard />
              {/* UI-240: the *Poin {year}* card, then the streak strip — side by side on a tablet. */}
              <HomePoints />
              {/* P19.34-T2 AC-3 (R9 §1): the event whose check-in is open now, under the streak and above the buttons. */}
              <EventNowCard onToast={show} />
              <HomeButtons />
              <HomeTiles view={tiles ?? view} />
              {entryError && <ErrorBanner {...entryError} />}
              {ticks.error && <ErrorBanner code={ticks.error.code} message={taskWords.taskFailed} requestId={ticks.error.requestId} />}
              <CalendarTasksContext.Provider value={ticks.value}>
                <HomeActions actions={view.actions} today={view.today} onOpenEntry={openEntry} className="mt-2" />
              </CalendarTasksContext.Provider>
              <HomeChart activity={view.activity} className="mt-2" />
            </div>
            {/* Right from 1024px — the team and the KPM. Below it, after the reader's day. */}
            <div data-home-column="team" className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-2">
              {/* Every leader by role (P19.8-T2 AC-9): with nobody, its one line *Tambah agent pertama →*. */}
              {leader && (
                <HomeTeam
                  team={leader.team}
                  office={leader.office ?? null}
                  onScope={setScope}
                  leaderName={me?.user.fullName ?? ''}
                  className="mt-2 lg:mt-0"
                />
              )}
              <HomeLeaderboard className="mt-2 lg:mt-0" />
              <HomeRecognitions className="mt-2" />
            </div>
          </div>
        )}
      </div>
      {/* P19.36-T2 AC-1 (R10): the welcome popup, once Home has drawn — after verification, never over the first sign-in's steps. */}
      {view && <TourWelcome />}

      {detail && (
        <DetailDialog
          key={detail.entryId}
          entry={detail}
          may={may}
          onClose={() => setDetail(null)}
          onEdit={(entry) => {
            setDetail(null);
            setEditing(entry);
          }}
          onDeleted={() => {
            setDetail(null);
            again();
          }}
          onAnswered={() => {
            setDetail(null);
            again();
          }}
        />
      )}
      {editing && (
        <EntryDialog
          key={editing.entryId}
          state={{ mode: 'edit', entry: editing }}
          canDelete={may.delete}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            again();
          }}
          onDeleted={() => {
            setEditing(null);
            again();
          }}
        />
      )}
      {sheetLead && (
        <LeadSheet
          open
          lead={sheetLead}
          offerDelete={false}
          // As the Calendar's (`calendar-screen.tsx`): a read-only support session reads the lead and writes nothing.
          readOnly={readOnly}
          offerClearTask={!readOnly}
          onClose={() => setSheetLead(null)}
          onSaved={() => again()}
          onClosedLead={() => { setSheetLead(null); again(); }}
        />
      )}
      <Toast toast={toast} />
    </Page>
  );
}

/** Shaped like what is coming: the quote, the tiles two by two, a list. */
function HomeSkeleton({ label }: { label: string }) {
  return (
    <Skeleton label={label}>
      {/* From 1024px the grid's left column, 2/3 of the frame (P19.13-T4 AC-2). */}
      <div className="space-y-3 lg:max-w-[66%]">
        <div className="h-[5.3rem] rounded-lg bg-card" />
        <div className="grid grid-cols-2 gap-2">
          {[0, 1].map((i) => (
            <div key={i} className="rounded-lg bg-card px-3 py-2.5">
              <SkeletonBar className="h-3 w-1/2" />
              <SkeletonBar className="mt-3 h-6 w-1/3" />
            </div>
          ))}
        </div>
        <div className="rounded-lg bg-card p-4">
          <SkeletonBar className="h-4 w-1/3" />
          <SkeletonBar className="mt-3 w-2/3" />
        </div>
      </div>
    </Skeleton>
  );
}
