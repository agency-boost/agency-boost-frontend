'use client';

import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import { ErrorBanner } from '@/components/ui/field';
import { LineIcon } from '@/components/ui/line-icon';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { TonePill } from '@/components/ui/tone-pill';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { leadToolsMessages } from '@/i18n/messages/lead-tools';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dayInZone, formatMoneyInFull, formatShortDay, OFFICE_TIME_ZONE } from '@/lib/format';
import { readFnaDraft } from '@/lib/fna-draft';
import { fnaLeadHref, newProposalHref } from '@/lib/hrefs';
import type { Lead } from '@/lib/leads';
import { listProposals, PROPOSAL_HREF, proposalHref, proposalRowHref, type ProposalRow } from '@/lib/proposals';
import { useCan } from '@/lib/session';

/** How many of a lead's proposals the sections list before *Lihat semua (n)* (§4.2 (2 Dec): *"The 3 newest"*). */
export const LEAD_TOOLS_PROPOSALS_SHOWN = 3;

/**
 * **The layer a tangga stands on** (the staircase's three caps, R8 *Staircase*): 1–2 *Foundation*, 3 *Growth*, 4–5 and
 * all five done *Freedom*. The words are the analysis' own; the tangga is the saved result's (`Lead.fna.ladder`).
 */
export function layerOf(focus: number | null): 'foundation' | 'growth' | 'freedom' {
  if (focus === null || focus >= 4) return 'freedom';
  return focus === 3 ? 'growth' : 'foundation';
}

/**
 * **A lead's *Financial Needs Analysis* and *Proposal*** (P19.43-T2 AC-3, AC-4, T3 AC-1; ADR-0303 §3; §4.2, §4.3 (2 Dec);
 * the 2 December leads fna proposal mockup screen 2): the two sections the document icon's sheet draws, and the lead sheet
 * above *Riwayat* — one component, so the two cannot drift.
 *
 * - ***Financial Needs Analysis*** (compass, caps label): the saved analysis as a navy card — *Laporan <date>*, *Tangga n
 *   dari 5 · <layer>* and the staircase, › — opening the saved result; with none, *Belum ada analisa untuk lead ini.*;
 *   always ***+ Analisa baru***, which starts the analysis with this lead chosen, at ② — or, with a draft left (R1, 14 Dec),
 *   *Draft · belum disimpan* and ***Lanjutkan***, at the step it was left.
 * - ***Proposal*** (document, caps label, *Lihat semua (n)* to *Proposal saya* past three): the three newest — products ·
 *   date · premium, *Draf* or *Terkirim* — a draft resuming at its step, a sent one opening its PDF with *Kirim ulang*;
 *   with none, *Belum ada proposal untuk lead ini.*; on a Sales lead ***+ Buat proposal***, at ② with this lead chosen.
 *
 * **The reader's own lead only**: the server answers `fna` and proposals to the owner alone, and the caller draws this
 * on the owner's lead. Each section only where its grant is held; each *+* only where its write is.
 */
export function LeadToolsSections({ lead, className }: { lead: Pick<Lead, 'id' | 'type' | 'fna'>; className?: string }) {
  const t = useMessages(leadToolsMessages);
  const figures = useFigureLanguage();
  const uid = useId();
  const canReadFna = useCan('fna:read');
  const canSaveFna = useCan('fna:save');
  const canReadProposals = useCan('proposal:read');
  const canMakeProposal = useCan('proposal:create');
  const [page, setPage] = useState<{ rows: ProposalRow[]; total: number } | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    setPage(null);
    setError(null);
    if (!canReadProposals) return undefined;
    let live = true;
    listProposals({ leadId: lead.id, pageSize: LEAD_TOOLS_PROPOSALS_SHOWN })
      .then((answer) => { if (live) setPage({ rows: answer.rows, total: answer.total }); })
      .catch((err) => { if (live) setError(toDisplayError(err)); });
    return () => { live = false; };
  }, [lead.id, canReadProposals]);

  // R1 (14 Dec): the three states — none, *Draft · belum disimpan*, saved. No answer leaves the section as the lead has it.
  const [draft, setDraft] = useState<{ step: 'pertanyaan' | 'hasil' } | null>(null);
  useEffect(() => {
    setDraft(null);
    if (!canReadFna) return undefined;
    let live = true;
    readFnaDraft(lead.id).then((left) => { if (live) setDraft(left); }).catch(() => undefined);
    return () => { live = false; };
  }, [lead.id, canReadFna]);

  const today = dayInZone(OFFICE_TIME_ZONE, new Date());
  const fna = lead.fna ?? null;
  const focus = fna?.ladder ? fna.ladder.focus : null;
  const layer = t.fna.layers[layerOf(focus)];
  const HEAD = 'mb-1.5 flex min-h-6 items-center gap-1.5 text-sm font-extrabold uppercase tracking-wide text-muted';
  const ADD = 'inline-flex min-h-11 items-center gap-1.5 rounded-pill border-[1.5px] border-primary/60 bg-card px-3.5 text-md font-bold text-primary-ink hover:bg-primary-50';

  return (
    <div data-lead-tools={lead.id} className={cn('flex flex-col gap-4', className)}>
      {canReadFna && (
        <section aria-labelledby={`${uid}-fna`} data-lead-tools-section="fna">
          <h3 id={`${uid}-fna`} className={HEAD}>
            <LineIcon name="ti-compass" className="h-4 w-4 text-primary-ink" />
            {t.fna.heading}
          </h3>
          {fna ? (
            <Link
              href={fnaLeadHref(lead.id, 'hasil')}
              data-lead-tools-fna=""
              className="mb-1.5 flex min-h-14 items-center gap-2.5 rounded-row bg-secondary px-3 py-2.5 text-secondary-contrast hover:opacity-95"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-md font-bold">
                  {t.fna.report({ date: formatShortDay(dayInZone(OFFICE_TIME_ZONE, new Date(fna.savedAt)), { year: true }, figures) })}
                </span>
                {fna.ladder && (
                  <span className="block truncate text-sm opacity-90">
                    {focus === null ? t.fna.allDone({ layer }) : t.fna.step({ n: focus, layer })}
                  </span>
                )}
              </span>
              {fna.ladder && <MiniStairs on={focus ?? 5} />}
              <LineIcon name="chevronRight" className="h-5 w-5 shrink-0" />
            </Link>
          ) : !draft && (
            <p data-lead-tools-empty="fna" className="mb-1.5 text-base text-muted">{t.fna.none}</p>
          )}
          {draft && (
            <div data-lead-tools-draft="" className="flex min-h-14 items-center gap-2.5 rounded-row bg-hover-row px-3 py-1.5">
              <span className="min-w-0 flex-1 text-md font-semibold text-ink">{t.fna.draft}</span>
              <Link href={fnaLeadHref(lead.id, draft.step)} data-lead-tools-resume="" className="inline-flex min-h-11 items-center px-1 text-md font-bold text-primary-ink hover:underline">{t.fna.resume}</Link>
            </div>
          )}
          {canSaveFna && !draft && (
            <Link href={fnaLeadHref(lead.id)} data-lead-tools-add="fna" className={ADD}>
              <LineIcon name="plus" className="h-4 w-4" />
              {t.fna.add}
            </Link>
          )}
        </section>
      )}

      {canReadProposals && (
        <section aria-labelledby={`${uid}-proposals`} data-lead-tools-section="proposals">
          <h3 id={`${uid}-proposals`} className={HEAD}>
            <LineIcon name="document" className="h-4 w-4 text-primary-ink" />
            {t.proposals.heading}
            {page && page.total > LEAD_TOOLS_PROPOSALS_SHOWN && (
              <Link
                href={PROPOSAL_HREF}
                data-lead-tools-all=""
                className="ml-auto inline-flex min-h-11 items-center px-1 text-base font-bold normal-case tracking-normal text-primary-ink hover:underline"
              >
                {t.proposals.seeAll({ n: page.total })}
              </Link>
            )}
          </h3>
          {error ? <ErrorBanner {...error} /> : page === null ? (
            <Skeleton label={t.proposals.loading}>
              <div className="mb-1.5 flex flex-col gap-1.5">
                {[0, 1].map((i) => <div key={i} className="h-12 rounded-row bg-hover-row p-3"><SkeletonBar className="w-1/2" /></div>)}
              </div>
            </Skeleton>
          ) : page.rows.length > 0 ? (
            <ul role="list" className="mb-1.5 flex flex-col gap-1.5">
              {page.rows.map((row) => {
                const sent = row.status === 'done' && !!row.sentAt;
                const premium = row.totals
                  .map((sum) => `${formatMoneyInFull(sum.amountMinor, sum.currency, figures)} / ${t.proposals.per[sum.payFrequency]}`)
                  .join(' · ');
                const day = formatShortDay(row.date, { year: row.date.slice(0, 4) !== today.slice(0, 4) }, figures);
                return (
                  <li key={row.id}>
                    <Link
                      href={sent ? proposalHref(row.id, 'pdf') : proposalRowHref(row)}
                      data-lead-tools-proposal={row.id}
                      className="flex min-h-12 items-center gap-2.5 rounded-row bg-hover-row px-3 py-2 hover:bg-divider"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-md font-bold text-ink">{row.products.map((p) => p.name).join(', ')}</span>
                        <span className="block truncate text-sm text-muted">{premium ? `${day} · ${premium}` : day}</span>
                      </span>
                      <TonePill tone={sent ? 'green' : 'grey'}>{sent ? t.proposals.sent : t.proposals.draft}</TonePill>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p data-lead-tools-empty="proposals" className="mb-1.5 text-base text-muted">{t.proposals.none}</p>
          )}
          {lead.type === 'sales' && canMakeProposal && (
            <Link href={newProposalHref(lead.id)} data-lead-tools-add="proposal" className={ADD}>
              <LineIcon name="plus" className="h-4 w-4" />
              {t.proposals.add}
            </Link>
          )}
        </section>
      )}
    </div>
  );
}

/** **The staircase, small** (§4.2: *"the staircase"*): five steps rising, the first `on` in the accent. Decoration only. */
function MiniStairs({ on }: { on: number }) {
  const heights = ['h-1.5', 'h-2.5', 'h-3.5', 'h-[18px]', 'h-[22px]'];
  return (
    <span aria-hidden="true" data-mini-stairs={on} className="flex shrink-0 items-end gap-0.5">
      {heights.map((h, i) => <i key={h} className={cn('block w-1.5 rounded-sm', h, i < on ? 'bg-primary' : 'bg-secondary-contrast/30')} />)}
    </span>
  );
}

/**
 * **The document icon's sheet** (P19.43-T2 AC-3, AC-4; ADR-0303 §3; §4.2 (2 Dec)): a bottom sheet sized to its content —
 * the NAME in capitals, *stage · Sales* under it, × — holding the two sections. Opened from the card's icon only on a
 * lead that has an analysis or a proposal; loaded on that tap (`next/dynamic`), so no list of cards carries it.
 */
export function LeadToolsSheet({ lead, meta, open, onClose }: {
  lead: Pick<Lead, 'id' | 'name' | 'type' | 'fna'>;
  /** *Not yet approached · Sales*: the card's stage and type, in the office's words. */
  meta: string;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <ResponsiveSheet open={open} title={lead.name} description={meta} onClose={onClose} className="[&_[data-modal-head]_h2]:uppercase">
      <LeadToolsSections lead={lead} className="pb-2" />
    </ResponsiveSheet>
  );
}
