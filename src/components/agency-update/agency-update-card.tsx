'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { NavIcon } from '@/components/ui/nav-icon';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { agencyUpdateMessages } from '@/i18n/messages/agency-update';
import { readLatestAgencyUpdate, type AgencyUpdateLatest } from '@/lib/agency-updates';
import { cn } from '@/lib/cn';
import { formatShortDay } from '@/lib/format';

/**
 * ***Agency Update* on Home** (P19.40-T1 AC-2; ADR-0299 §2; R9: *"a post shows as one card under the quote ("AGENCY UPDATE
 * · BARU", title, posting date e.g. "24 Nov 2026") for 7 days after posting … Only the single most recent post is shown"*;
 * the stop motion's `updRow`). A white card ringed in the orange tint: the PDF tile, the orange eyebrow, the title on one
 * line (cut with an ellipsis), the day it was posted, ›. **The whole card opens the post** in the in-app viewer.
 *
 * - **The server decides** whether there is one (`GET /agency-updates/latest`): the newest post while it is new, in the
 *   office's days. Nothing here counts days.
 * - **Self-contained** for Home's order (Phase 19.36 reorders Home and places it; 19.41's push opens the same post): it
 *   reads its own answer and draws nothing while it loads, when there is none, or when the read fails — an addition to
 *   Home, never a reason Home shows an error.
 */
export function AgencyUpdateCard({ className }: { className?: string }) {
  const t = useMessages(agencyUpdateMessages);
  const figures = useFigureLanguage();
  const [latest, setLatest] = useState<AgencyUpdateLatest['update']>(null);

  useEffect(() => {
    let live = true;
    readLatestAgencyUpdate()
      .then((answer) => { if (live) setLatest(answer.update); })
      .catch(() => undefined);
    return () => { live = false; };
  }, []);

  if (!latest) return null;
  return (
    <Link
      href={`/agency-update/${encodeURIComponent(latest.updateId)}`}
      data-agency-update-card=""
      className={cn(
        'flex min-h-16 items-center gap-3 rounded-lg border-2 border-primary-50 bg-card px-3.5 py-3 hover:bg-hover-row',
        className,
      )}
    >
      <PdfTile />
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-bold text-primary-ink">{t.homeEyebrow}</span>
        <span className="block truncate text-md font-bold text-ink">{latest.title}</span>
        <span className="block text-xs text-muted">{formatShortDay(latest.postedOn, { year: true }, figures)}</span>
      </span>
      <NavIcon name="ti-arrow-right" className="h-5 w-5 shrink-0 text-muted" />
    </Link>
  );
}

/** The PDF's tile, as the list and the card draw it (the stop motion's `.fi`): *PDF* in red on its tint. */
export function PdfTile({ size = 'md' }: { size?: 'md' | 'sm' }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-xl bg-pill-red font-extrabold text-pill-red-ink',
        size === 'md' ? 'h-11 w-11 text-xs' : 'h-10 w-10 text-2xs',
      )}
    >
      PDF
    </span>
  );
}
