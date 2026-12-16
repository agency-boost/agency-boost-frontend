'use client';

import Link from 'next/link';
import { buttonClass } from '@/components/ui/field';
import { NavIcon } from '@/components/ui/nav-icon';
import { cn } from '@/lib/cn';
import { useSurveyPending } from '@/lib/survey-pending';
import { useSurveyWords } from './survey-words';

/**
 * ***SURVEI MENUNGGU* on Home** (P19.40-T2 AC-1; ADR-0299 §4; R9, the owner, 27 Nov: *"when the user has a survey to fill
 * … Home shows a navy "SURVEI MENUNGGU" card with title, "±2 menit · sampai <date>" and an orange "Isi" button, at the very
 * top (above Agency Update). It disappears once submitted or after the deadline. Replaces the current pop-up."*; the stop
 * motion's `survey`).
 *
 * - **The shell's one read of what waits** (`useSurveyPending`, `GET /surveys/pending`): a run open today and not sent —
 *   the *Lainnya* dot and the sheet's cards read the same answer, so they never disagree. The first that waits is shown;
 *   with several, the card names the first and the sheet lists them all.
 * - **Gone once sent or past its last day**: the server answers it no longer, and *Kirim* reads the store again.
 * - ***Isi*** opens the form where the member stopped (C-R6) — *Lanjutkan* reads the same.
 * - **It replaces the popup** (ADR-0216's C-R3 to C-R7 on Home): Home draws no popup since P19.40.
 * - Nothing while the store is empty or the read fails; a view-as session reads its member's, as the sheet does.
 */
export function SurveyWaitingCard({ className }: { className?: string }) {
  const pending = useSurveyPending();
  const { t, name, day } = useSurveyWords();
  const run = pending?.open[0];
  if (!run) return null;
  const title = name(run.kind, run.periodKey);
  return (
    <section
      aria-label={title}
      data-survey-waiting={run.runId}
      className={cn('flex items-center gap-3 rounded-lg bg-secondary px-3.5 py-3 text-secondary-contrast', className)}
    >
      <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-action-on-secondary text-action-on-secondary-contrast">
        <NavIcon name="ti-check" className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-bold text-on-secondary-accent">{t.waitingCard.eyebrow}</span>
        <span className="block text-md font-bold">{title}</span>
        <span className="block text-xs text-secondary-muted">{t.waitingCard.facts({ m: run.minutes, date: day(run.closesOn) })}</span>
      </span>
      <Link
        href={`/surveys/${encodeURIComponent(run.runId)}`}
        aria-label={t.waitingCard.fillNamed({ title })}
        className={buttonClass('primary', 'min-h-10 shrink-0 px-4 bg-action-on-secondary text-action-on-secondary-contrast hover:bg-action-on-secondary-hover')}
      >
        {t.waitingCard.fill}
      </Link>
    </section>
  );
}
