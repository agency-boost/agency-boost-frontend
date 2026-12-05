'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { PlanIcon } from '@/components/plan/plan-icons';
import { Button, ErrorBanner } from '@/components/ui/field';
import { TAP_AREA } from '@/components/ui/phone';
import { Skeleton, SkeletonBar, SkeletonText } from '@/components/ui/skeleton';
import { useFigureLanguage, useLanguage, useMessages } from '@/i18n/language-provider';
import { eventsMessages } from '@/i18n/messages/events';
import { ApiRequestError, toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import {
  audienceLine, cancelledToast, cancelRsvp, canJoin, dayOf, goingToast, isGoing, isOnline, pastBlockOf,
  readEvent, refusalOf, rsvpEvent, timeOf, type EventsMeta, type GuestEvent,
} from '@/lib/events';
import type { CheckInResult } from '@/lib/event-check-in';
import { useScrollLock } from '@/lib/use-scroll-lock';
import { EventLocation, EventPosterFrame, EventStatePill, EventTagLabel } from './event-card';
import { drawsPastBlock, PastEventBlock } from './event-feedback';
import { useEventsHost } from './events-screen';
import { DeclineDialog } from './decline-dialog';
import { EventCheckInBlock } from './event-check-in-block';
import { checkInToast } from './check-in-toast';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * **One event, over the list** (`/events/[eventId]`; `:8594-8652`, overlay `:4707-4709`; P18.2-T5 AC-5): the
 * poster, the tag and the audience, the title, *{date} · {time}* and *{place}* (each behind its line icon, where the
 * prototype drew 📅 and 📍), the description, and
 * then what the reader can do — *Join event*, or *You're going* and *Cancel RSVP*, while the event has not
 * wrapped up; and once it has, the feedback form, the didn't-join block or the thanks (T6).
 *
 * **A dialog, where the prototype's is a `div`** (contradiction 26): named by the event, the focus moved
 * into it and held there, returned to the card's *View event* when it closes; ✕ is a button named *Close*,
 * and Escape, the scrim and Back close it too. It has an address of its own, so a link opens it.
 *
 * **What the reader may do is the server's to say** (`can`): a write answers the event as it now is, and the
 * modal and the card behind it both draw that answer. A refusal — the event ended while the modal was open
 * — is said beside the button, and the event read again. **A read-only support session draws no write
 * control** (roles §3.13): `can` is all false, so the state reads as it is with nothing to change it.
 *
 * Its own states are Fills (L-01): a skeleton, an error with a retry, and the not-found state for an event
 * the reader is not invited to, an archived one, or none at all — one answer for all three, as the server
 * gives one (404).
 *
 * **Never taller than the screen** (P18.8-T1 AC-1; the client's findings, UI-043): from 640px the box is at most
 * the dynamic viewport less its margins and scrolls inside itself, the poster with its ✕ held at the top and
 * *Submit feedback* at the foot; below 640px it is the whole screen, `100dvh`, the same way. While the feedback
 * form shows, the poster is the card's size, not the 190px banner. The page behind does not scroll while it is
 * open. Where it fits, it is drawn as before.
 */
export function EventModal({ id }: { id: string }) {
  const t = useMessages(eventsMessages);
  const language = useLanguage();
  const figures = useFigureLanguage();
  const { meta, metaError, reload, close, toast, replace } = useEventsHost();
  const [event, setEvent] = useState<GuestEvent | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [writeError, setWriteError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  /** *Tidak ikut* is asking why (ADR-0281 §2). */
  const [declining, setDeclining] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();

  // The list behind holds still while the event is open (P18.8-T1 AC-1).
  useScrollLock(true);

  useEffect(() => {
    let live = true;
    setMissing(false);
    setError(null);
    readEvent(id)
      .then((next) => {
        if (!live) return;
        setEvent(next);
        // The card behind takes the same answer: after a refusal it would otherwise keep the old state.
        replace(next);
      })
      .catch((err) => {
        if (!live) return;
        if (err instanceof ApiRequestError && err.status === 404) setMissing(true);
        else setError(toDisplayError(err));
      });
    return () => { live = false; };
  }, [id, attempt, replace]);

  // Into the dialog as it opens, and back to the event's *View event* as it closes — or wherever the focus was.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => {
      const card = document.querySelector<HTMLElement>(`[data-open-event="${id.replace(/["\\]/g, '\\$&')}"]`);
      (card ?? before)?.focus?.();
    };
  }, [id]);

  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
      return;
    }
    if (e.key !== 'Tab' || !box.current) return;
    const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (items.length === 0) return;
    const [first, last] = [items[0], items[items.length - 1]];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) {
      last.focus();
      e.preventDefault();
    } else if (!e.shiftKey && document.activeElement === last) {
      first.focus();
      e.preventDefault();
    }
  };

  /** The event as a write answered it: drawn here and on the card behind, and said in the toast. */
  const answered = (next: GuestEvent, message: string) => {
    setEvent(next);
    replace(next);
    toast(message);
  };

  /** A refusal said beside the control; a 409 means the event moved on, so it is read again. */
  const refused = (err: unknown) => {
    setWriteError(refusalOf(err, language));
    if (err instanceof ApiRequestError && err.status === 409) setAttempt((n) => n + 1);
  };

  const rsvp = async (call: (id: string) => Promise<GuestEvent>, said: (title: string, words: typeof language) => string) => {
    if (busy || !event) return;
    setBusy(true);
    setWriteError(null);
    try {
      const next = await call(event.id);
      answered(next, said(next.title, language));
    } catch (err) {
      refused(err);
    } finally {
      setBusy(false);
    }
  };

  const failed = error ?? (event ? metaError : null);
  const ready = event && meta;
  // The feedback form is the tall block: while it shows, the poster gives it the room (UI-043).
  const form = Boolean(event && meta && event.ended && pastBlockOf(event) === 'form' && drawsPastBlock(event, meta));

  return (
    <>
      <div aria-hidden="true" className="fixed inset-0 z-40 bg-navy/35" onClick={close} data-scrim />
      {/*
        * Below the top inset, never under a Home Screen app's clock (staging review, 2026-10-31): the whole screen less
        * the inset below 640px, the band above it the card's white; from 640px the inset where it is more than 20px.
        */}
      <div className="pointer-events-none fixed inset-0 z-50 flex items-start justify-center pt-[env(safe-area-inset-top)] max-sm:bg-card sm:items-center sm:p-5 sm:pt-[max(1.25rem,env(safe-area-inset-top))]">
        <div
          ref={box}
          role="dialog"
          aria-modal="true"
          aria-labelledby={ready ? titleId : undefined}
          aria-label={ready ? undefined : t.title}
          tabIndex={-1}
          onKeyDown={keys}
          /*
            * **The box scrolls, never the page** (UI-043): the whole screen below 640px, and from 640px at most the
            * dynamic viewport less the 1.25rem margins, so its top can no longer be centred off the screen. The
            * poster and *Submit feedback* are sticky inside it; a field tabbed to stops clear of both.
            */
          className={cn(
            'pointer-events-auto relative h-[calc(100dvh-env(safe-area-inset-top))] w-full overflow-y-auto overscroll-contain bg-card shadow-modal',
            'sm:h-auto sm:max-h-[calc(100dvh-1.25rem-max(1.25rem,env(safe-area-inset-top)))] sm:max-w-[560px] sm:rounded-lg',
            form ? 'scroll-pb-24 scroll-pt-[126px]' : 'scroll-pt-[206px]',
          )}
        >
          {!ready && <CloseButton onClose={close} onPoster={false} />}

          {!ready && !missing && !failed && (
            <Skeleton label={t.loadingEvent}>
              <div className="h-[190px] bg-hairline" />
              <div className="px-5 pb-6 pt-5 sm:px-[26px]">
                <SkeletonBar className="w-20" />
                <SkeletonBar className="mt-3 h-5 w-2/3" />
                <SkeletonText lines={3} className="mt-4" />
              </div>
            </Skeleton>
          )}
          {failed && !missing && !ready && (
            <div className="px-5 pb-6 pt-14 sm:px-[26px]">
              <ErrorBanner {...failed} />
              <Button
                variant="secondary"
                className="mt-3"
                onClick={() => { if (error) setAttempt((n) => n + 1); else reload(); }}
              >
                {t.tryAgain}
              </Button>
            </div>
          )}
          {missing && (
            <div data-state="not-found" className="px-5 pb-6 pt-14 sm:px-[26px]">
              <p className="m-0 text-md font-semibold text-navy">{t.notFound}</p>
              <p className="m-0 mt-1 text-base text-muted">{t.notFoundHint}</p>
              <button type="button" onClick={close} className="mt-3 rounded-sm text-base font-semibold text-primary-ink hover:underline">
                {t.backToEvents}
              </button>
            </div>
          )}

          {ready && (
            <EventDetail
              event={event}
              meta={meta}
              form={form}
              onClose={close}
              titleId={titleId}
              busy={busy}
              writeError={writeError}
              onJoin={() => void rsvp(rsvpEvent, goingToast)}
              // *Tidak ikut* asks why first (P19.25-T1 AC-3; ADR-0281 §2), the reason optional.
              onCancel={() => setDeclining(true)}
              onAnswer={answered}
              onStale={() => setAttempt((n) => n + 1)}
              // P19.34-T2: a check-in reads the event again — its card on the list too — and says so (R9 §1's toast).
              onCheckedIn={(result) => {
                setAttempt((n) => n + 1);
                toast(checkInToast(result, figures));
              }}
            />
          )}
        </div>
      </div>
      {declining && event && (
        <DeclineDialog
          title={event.title}
          busy={busy}
          onClose={() => setDeclining(false)}
          onSend={(reason) => {
            setDeclining(false);
            void rsvp((id) => cancelRsvp(id, reason), cancelledToast);
          }}
        />
      )}
    </>
  );
}

function EventDetail({ event, meta, form, onClose, titleId, busy, writeError, onJoin, onCancel, onAnswer, onStale, onCheckedIn }: {
  event: GuestEvent;
  meta: EventsMeta;
  /** The feedback form shows: the poster at the card's size. */
  form: boolean;
  onClose: () => void;
  titleId: string;
  busy: boolean;
  writeError: ApiError | null;
  onJoin: () => void;
  onCancel: () => void;
  onAnswer: (next: GuestEvent, message: string) => void;
  onStale: () => void;
  onCheckedIn: (result: CheckInResult) => void;
}) {
  const t = useMessages(eventsMessages);
  const language = useLanguage();
  const figures = useFigureLanguage();
  return (
    <>
      {/*
        * The head: held at the top of the box as the rest scrolls, its ✕ with it (UI-043). 190px as drawn
        * (`:2112`); while the form shows, the card's 110px and 36px glyph (`:2067-2068`), so the form has the room.
        */}
      <EventPosterFrame
        event={event}
        past={false}
        className={cn('sticky top-0 z-10 shrink-0', form ? 'h-[110px] text-[36px]' : 'h-[190px] text-[58px]')}
      >
        <CloseButton onClose={onClose} onPoster />
      </EventPosterFrame>
      <div className="px-5 pb-[26px] pt-[22px] sm:px-[26px]">
        <div className="mb-2"><EventTagLabel event={event} /></div>
        <p className="mb-1 text-2xs font-semibold uppercase tracking-wide text-muted">{audienceLine(event.audience, meta.companyName, language)}</p>
        <h2 id={titleId} className="mb-1.5 break-words text-2xl font-extrabold text-navy">{event.title}</h2>
        <div className="mb-3.5 flex flex-col gap-[3px] text-md text-muted">
          {/* One date and time, written as every screen writes one: *24 Okt 2026, 18.00* (ADR-0167 §1). */}
          {/* The line icons the list's cards draw, where the prototype had 📅 and 📍 (the brief: no emoji in the UI). */}
          <span className="flex items-start gap-1.5">
            <PlanIcon name="ti-calendar" className="mt-[3px] h-3.5 w-3.5" />
            <span><strong className="text-navy">{dayOf(event, figures)}</strong>, {timeOf(event, figures)}</span>
          </span>
          <span className="flex items-start gap-1.5">
            <PlanIcon name={isOnline(event) ? 'video' : 'pin'} className="mt-[3px] h-3.5 w-3.5" />
            <span className="min-w-0 break-words"><EventLocation event={event} /></span>
          </span>
        </div>
        {event.description && (
          <p className="mb-5 whitespace-pre-line break-words text-md leading-relaxed text-navy">{event.description}</p>
        )}

        {!event.ended && (
          <div className="mb-5 flex flex-wrap items-center gap-2.5" data-block="rsvp">
            {isGoing(event) ? (
              <>
                <EventStatePill pill="going" label={t.youreGoing} />
                {meta.can.cancelRsvp && (
                  <Button variant="secondary" className="h-8 px-3.5 text-base" aria-disabled={busy || undefined} onClick={onCancel}>
                    {t.cancelRsvp}
                  </Button>
                )}
              </>
            ) : (
              // One rule for the modal's *Join event* and the card's *Join* (P18.7-T10 AC-1).
              canJoin(event, meta.can) && (
                <Button aria-disabled={busy || undefined} onClick={onJoin}>{t.joinEvent}</Button>
              )
            )}
          </div>
        )}
        {writeError && <div className="mb-4"><ErrorBanner {...writeError} /></div>}

        {/* P19.34-T2 AC-3: the QR for the Owner and an Admin, the scan for everybody the event is for (R9). */}
        <EventCheckInBlock event={event} can={meta.can} onCheckedIn={onCheckedIn} />

        {event.ended && drawsPastBlock(event, meta) && (
          <>
            <hr className="my-5 border-0 border-t border-hairline" />
            <PastEventBlock
              key={`${event.id}-${pastBlockOf(event)}`}
              event={event}
              meta={meta}
              onAnswer={onAnswer}
              onStale={onStale}
            />
          </>
        )}
      </div>
    </>
  );
}

/** The poster's ✕ (`.event-modal-close`, `:2113-2117`), named *Close* — the prototype's has no name. */
function CloseButton({ onClose, onPoster }: { onClose: () => void; onPoster: boolean }) {
  const t = useMessages(eventsMessages);
  return (
    <button
      type="button"
      aria-label={t.closeModal}
      onClick={onClose}
      className={cn(
        onPoster
          ? 'absolute right-3 top-3 z-10 flex h-[30px] w-[30px] items-center justify-center rounded-full bg-navy/[0.28] text-lg text-white hover:bg-navy/[0.42]'
          : 'absolute right-3 top-3 z-10 flex h-[30px] w-[30px] items-center justify-center rounded-full border border-hairline bg-base text-lg text-navy',
        // A 44px square on a phone, the 30px circle as drawn (ADR-0167; UI-029).
        TAP_AREA,
      )}
    >
      <span aria-hidden="true">✕</span>
    </button>
  );
}
