'use client';

import { usePathname, useRouter } from 'next/navigation';
import { ErrorBanner } from '@/components/ui/field';
import { Toast, useToast } from '@/components/ui/toast';
import { useMessages } from '@/i18n/language-provider';
import { tourMessages, tourWhere } from '@/i18n/messages/tour';
import { cn } from '@/lib/cn';
import { firstNameOf, TOUR_HREF, type TourStep, type TourView } from '@/lib/home';
import { useTour, type TourValue } from './tour-context';

/** The leader as the popup and the last toast name them: the first name, in capitals (R1's *STEFAN*). */
export const leaderOf = (view: TourView) => firstNameOf(view.leaderName ?? '').toUpperCase();

/** The step a page is: the step whose page the address is under. */
function stepAt(pathname: string | null, view: TourView | null): number | null {
  if (!pathname || !view || view.state !== 'running' || view.step === null) return null;
  const step = view.steps[view.step - 1];
  if (!step) return null;
  const href = TOUR_HREF[step];
  return pathname === href || pathname.startsWith(`${href}/`) ? view.step : null;
}

/**
 * **The thin navy guide bar** (P19.36-T2 AC-1; R10; UI-237 (24 Nov); stop motion B): on top of each real page of the
 * tour — *Langkah n dari 5 · {where the page lives}*, the steps as segments, ***Lewati*** and ***Lanjut ›*** (*Selesai*
 * on the last). It is drawn by `Page`, under the title row, **only on the page of the step the tour is on**, so a member
 * who wanders off meets the page as it always is.
 *
 * - ***Lanjut ›*** moves the server's tour on and opens the next step's page; after the last it ends the tour and opens
 *   Home with *Selesai! {leader} bisa melihat progres Anda.*
 * - ***Lewati*** ends the tour where it is; the bar goes.
 * - **Where the page lives** is the phone's menus below 1024px (*Lainnya › Goal Setting*, *Menu bawah › Activity*) and
 *   the sidebar's from 1024px (OD-544). **The count is the member's own** — four or five (OD-543).
 */
export function TourGuideBar() {
  const tour = useTour();
  // Outside the field application nothing at all — no hook of the router's is even asked (most pages' specs mock none).
  return tour ? <GuideBar tour={tour} /> : null;
}

function GuideBar({ tour }: { tour: TourValue }) {
  const pathname = usePathname();
  const router = useRouter();
  const t = useMessages(tourMessages);
  // The shell's toast where there is one (it outlives the page the bar is on); its own region anywhere else.
  const { toast, show } = useToast();
  const view = tour.view;
  const step = stepAt(pathname, view);
  if (!view || step === null) return <Toast toast={toast} />;
  const code: TourStep = view.steps[step - 1];
  const total = view.steps.length;
  const last = step >= total;

  const next = async () => {
    const answer = await tour.act('next');
    if (!answer) return;
    if (answer.state === 'running' && answer.step !== null) {
      router.push(TOUR_HREF[answer.steps[answer.step - 1]]);
    } else if (answer.state === 'done') {
      show(t.done({ leader: leaderOf(answer) }));
      router.push('/home');
    }
  };

  return (
    <div className="mb-3">
      <nav
        aria-label={t.guide}
        data-tour-guide={code}
        className="flex items-center gap-2.5 rounded-[14px] bg-secondary py-1.5 pl-3 pr-2 text-sm text-secondary-contrast"
      >
        <span className="min-w-0 flex-1">
          <span className="block leading-snug">
            <b data-tour-step="">{t.step({ n: step, total })}</b>
            {' · '}
            <span data-where="phone" className="lg:hidden">{tourWhere(t.wherePhone, code)}</span>
            <span data-where="laptop" className="max-lg:hidden">{tourWhere(t.whereLaptop, code)}</span>
          </span>
          <span aria-hidden="true" className="mt-1.5 flex gap-1">
            {view.steps.map((s, i) => (
              <i key={s} className={cn('block h-1 flex-1 rounded-sm', i < step ? 'bg-on-secondary-accent' : 'bg-secondary-contrast/20')} />
            ))}
          </span>
        </span>
        <button
          type="button"
          data-tour-skip=""
          disabled={tour.busy}
          onClick={() => void tour.act('skip')}
          className="min-h-11 shrink-0 px-2 text-sm font-semibold text-secondary-muted hover:text-secondary-contrast disabled:opacity-60"
        >
          {t.skip}
        </button>
        <button
          type="button"
          data-tour-next=""
          disabled={tour.busy}
          onClick={() => void next()}
          className="flex min-h-11 shrink-0 items-center rounded-pill bg-action-on-secondary px-3.5 text-md font-bold text-action-on-secondary-contrast hover:bg-action-on-secondary-hover disabled:opacity-60"
        >
          {last ? t.finish : t.next}
        </button>
      </nav>
      {tour.error && <div className="mt-2"><ErrorBanner {...tour.error} /></div>}
    </div>
  );
}

/**
 * **Home's way back into the tour** (P19.36-T2 AC-1; UI-237 (24 Nov): *"Nanti reopens it from Home"*): the guide bar's
 * own thin navy strip, at the top of Home — after *Nanti*, *Siapkan 5 hal, ±5 menit* with ***Mulai ›***; while it runs,
 * the step it is on with ***Lanjut ›***, which opens that step's page. Nothing once it is skipped or done.
 */
export function TourResume({ className }: { className?: string }) {
  const tour = useTour();
  const router = useRouter();
  const t = useMessages(tourMessages);
  const view = tour?.view ?? null;
  if (!tour || !view || (view.state !== 'later' && view.state !== 'running')) return null;
  const running = view.state === 'running' && view.step !== null;
  const code = running ? view.steps[view.step! - 1] : null;

  const go = async () => {
    if (running && code) {
      router.push(TOUR_HREF[code]);
      return;
    }
    const answer = await tour.act('start');
    if (answer?.state === 'running' && answer.step !== null) router.push(TOUR_HREF[answer.steps[answer.step - 1]]);
  };

  return (
    <div className={className}>
      <div
        data-tour-resume={view.state}
        className="flex items-center gap-2.5 rounded-[14px] bg-secondary py-1.5 pl-3 pr-2 text-sm text-secondary-contrast"
      >
        <span className="min-w-0 flex-1 leading-snug">
          {running && code ? (
            <>
              <b>{t.step({ n: view.step!, total: view.steps.length })}</b>
              {' · '}
              <span className="lg:hidden">{tourWhere(t.wherePhone, code)}</span>
              <span className="max-lg:hidden">{tourWhere(t.whereLaptop, code)}</span>
            </>
          ) : (
            <b>{t.resume({ n: view.steps.length })}</b>
          )}
        </span>
        <button
          type="button"
          data-tour-go=""
          disabled={tour.busy}
          onClick={() => void go()}
          className="flex min-h-11 shrink-0 items-center gap-0.5 rounded-pill bg-action-on-secondary px-3.5 text-md font-bold text-action-on-secondary-contrast hover:bg-action-on-secondary-hover disabled:opacity-60"
        >
          {running ? t.next : t.resumeStart}
        </button>
      </div>
      {tour.error && <div className="mt-2"><ErrorBanner {...tour.error} /></div>}
    </div>
  );
}
