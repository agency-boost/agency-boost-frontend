'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ActionMenu, type ActionMenuItem } from '@/components/ui/action-menu';
import { Dialog } from '@/components/ui/dialog';
import { Button, ErrorBanner } from '@/components/ui/field';
import { FlowActionBar, FlowBarButton } from '@/components/flow/flow-action-bar';
import { FLOATING_BAR_ROOM } from '@/components/ui/floating-bar';
import { LineIcon } from '@/components/ui/line-icon';
import { PlanIcon } from '@/components/plan/plan-icons';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { proposalMessages } from '@/i18n/messages/proposal';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatCalendarDay } from '@/lib/format';
import {
  deleteProposal, duplicateProposal, listProposals, newProposalHref, proposalHref, proposalPdf, proposalRowHref, readProposal,
  type ProposalBox, type ProposalRow,
} from '@/lib/proposals';
import { proposalFlowMessages } from '@/i18n/messages/proposal-flow';
import { Avatar } from '@/components/ui/avatar';
import { useSendProposal } from './send-proposal';
import { saveFile } from '@/lib/save-file';
import { useCan, useSession } from '@/lib/session';
import { useDebounced } from '@/lib/use-debounced';
import { ProposalStatusPill } from './proposal-frame';

/** How many lines one read brings; *Tampilkan lagi* asks for the next. The server caps a page at 50. */
const PAGE_SIZE = 20;

/**
 * ***Proposal saya*** (`/proposal`; *since P19.38-T3 AC-1, ADR-0297 §8; UI-254 (26 Nov), R4*): tabs ***Draf n ·
 * Terkirim n***, each row *NAME · product · date*, newest first, and ***+ Proposal baru*** pinned. A draft opens at the step
 * it was left on; a sent one at its PDF, with *Kirim ulang*; a *Terkirim* row has the green WhatsApp button to send it
 * again (the short link's way, `send-proposal.tsx`). Kept from *Riwayat* (earlier requests): the search, *Duplikat*,
 * *Hapus* and *Unduh lagi* under ⋮.
 *
 * *Before P19.38, ***Proposal → Riwayat*** (`/proposal`; AC-1, AC-10; ADR-0221 §5, §8): the reader's own proposals, the last changed
 * first, each with its client, its date, its products with their plan and its status — *Draf* grey, *Selesai* green —
 * and a search box over the client's name and the products'.
 *
 * - **A line opens the proposal**: a draft on its products, a finished one on its PDF.
 * - **⋮ downloads a *Selesai* one again** (*Unduh lagi*, P19.7-T3; ADR-0222 §2): the file built now, with the KPM's
 *   branding as it shows today, saved under the proposal's file name — not offered in a view-only session, which the
 *   server refuses the file. **It duplicates it** (a new draft for the same lead, the products no longer offered left
 *   out) **or deletes it** — a soft delete, asked first, that takes it off the lead's pill and section too. A proposal
 *   whose lead was deleted stays here under the client's name, and cannot be duplicated.
 * - **With nothing saved**, one large button, *Buat proposal pertama*, and never an error (D-37).
 */
export function ProposalHistory() {
  const t = useMessages(proposalMessages);
  const f = useMessages(proposalFlowMessages).mine;
  const [box, setBox] = useState<ProposalBox>('draft');
  const [counts, setCounts] = useState<{ draft: number; sent: number } | null>(null);
  const language = useFigureLanguage();
  const router = useRouter();
  const { show } = useToast();
  const { me } = useSession();
  const readOnly = !!me?.impersonationReadOnly;
  const canCreate = useCan('proposal:create') && !readOnly;
  const canDelete = useCan('proposal:delete') && !readOnly;
  const canDownload = useCan('proposal:download') && !readOnly;
  const [term, setTerm] = useState('');
  const search = useDebounced(term.trim());
  const [rows, setRows] = useState<ProposalRow[] | null>(null);
  const [total, setTotal] = useState(0);
  /** The search and the page asked for, together: a new search starts from the first page in the same read. */
  const [query, setQuery] = useState({ search: '', page: 1 });
  const [error, setError] = useState<ApiError | null>(null);
  const [deleting, setDeleting] = useState<ProposalRow | null>(null);
  const [generation, setGeneration] = useState(0);

  useEffect(() => { setQuery((q) => (q.search === search ? q : { search, page: 1 })); }, [search]);

  // *Draf n · Terkirim n* (R4): each tab's count, read again after any change.
  useEffect(() => {
    let live = true;
    void Promise.all([listProposals({ box: 'draft', pageSize: 1 }), listProposals({ box: 'sent', pageSize: 1 })])
      .then(([draft, sent]) => { if (live) setCounts({ draft: draft.total, sent: sent.total }); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [generation]);

  useEffect(() => {
    let live = true;
    setError(null);
    listProposals({ box, search: query.search || undefined, page: query.page, pageSize: PAGE_SIZE })
      .then((answer) => {
        if (!live) return;
        setRows((held) => (query.page === 1 ? answer.rows : [...(held ?? []), ...answer.rows]));
        setTotal(answer.total);
      })
      .catch((err) => { if (live) setError(toDisplayError(err)); });
    return () => { live = false; };
  }, [query, generation, box]);

  /** A *Terkirim* row's WhatsApp button: the proposal read, then sent again the short link's way (no file in the tap). */
  const held = useRef<number | null>(null);
  const sender = useSendProposal(async (run) => {
    if (held.current === null) return null;
    try {
      return await run(held.current);
    } catch (err) {
      setError(toDisplayError(err));
      return null;
    }
  });
  const [resending, setResending] = useState<string | null>(null);
  const resend = async (row: ProposalRow) => {
    setResending(row.id);
    const proposal = await readProposal(row.id).catch(() => null);
    held.current = proposal?.version ?? null;
    if (proposal) await sender.send(proposal, null);
    setResending(null);
    setGeneration((g) => g + 1);
  };

  const again = () => { setQuery((q) => ({ ...q, page: 1 })); setGeneration((g) => g + 1); };

  const duplicate = async (row: ProposalRow) => {
    try {
      const copy = await duplicateProposal(row.id);
      show(copy.droppedProductIds.length > 0 ? t.history.dropped({ n: copy.droppedProductIds.length }) : t.history.duplicated);
      router.push(proposalHref(copy.id, 'produk'));
    } catch (err) {
      setError(toDisplayError(err));
    }
  };

  /** *Unduh lagi*: the file built now — rebuilt from the data, today's branding — and saved under its name. */
  const download = async (row: ProposalRow) => {
    try {
      saveFile(await proposalPdf(row.id), row.fileName);
      show(t.history.downloaded);
    } catch (err) {
      setError(toDisplayError(err));
    }
  };

  const remove = async (row: ProposalRow) => {
    setDeleting(null);
    try {
      await deleteProposal(row.id, row.version);
      setRows((held) => held?.filter((r) => r.id !== row.id) ?? null);
      setTotal((n) => Math.max(0, n - 1));
      show(t.history.deleted);
    } catch (err) {
      setError(toDisplayError(err));
      again();
    }
  };

  const empty = counts !== null && counts.draft + counts.sent === 0 && rows !== null && rows.length === 0 && !query.search;
  return (
    <div data-proposal-history="" className={cn(!empty && canCreate && FLOATING_BAR_ROOM)}>
      {error && <div className="mb-3"><ErrorBanner {...error} /></div>}

      {rows === null && !error && (
        <Skeleton label={t.history.loading}>
          <div className="flex flex-col gap-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="rounded-lg bg-card p-4"><SkeletonBar className="w-1/3" /><SkeletonBar className="mt-2 w-2/3" /></div>
            ))}
          </div>
        </Skeleton>
      )}

      {empty && (
        <div data-proposal-empty="" className="flex flex-col items-center gap-4 rounded-lg bg-card px-5 py-10 text-center">
          <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary/[0.06] text-navy">
            <PlanIcon name="file" className="h-7 w-7" />
          </span>
          {canCreate ? (
            <Link
              href={newProposalHref()}
              className="flex min-h-14 w-full max-w-sm items-center justify-center rounded-pill bg-primary px-6 text-lg font-bold text-primary-contrast hover:bg-primary-hover"
            >
              {t.history.firstProposal}
            </Link>
          ) : (
            <p className="text-md text-muted">{t.history.firstProposal}</p>
          )}
        </div>
      )}

      {rows !== null && !empty && (
        <>
          <h2 className="sr-only">{f.title}</h2>
          <div role="tablist" aria-label={f.tabs} className="mb-3 grid grid-cols-2 gap-1 rounded-pill bg-card p-1">
            {(['draft', 'sent'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={box === tab}
                data-proposal-box={tab}
                onClick={() => { if (box !== tab) { setBox(tab); setRows(null); setQuery((q) => ({ ...q, page: 1 })); } }}
                className={cn('min-h-12 rounded-pill text-md font-bold', box === tab ? 'bg-secondary text-secondary-contrast' : 'text-muted')}
              >
                {tab === 'draft' ? f.draft({ n: counts?.draft ?? 0 }) : f.sent({ n: counts?.sent ?? 0 })}
              </button>
            ))}
          </div>
          <div className="relative mb-3">
            <LineIcon name="search" className="pointer-events-none absolute left-4 top-1/2 h-[1.125rem] w-[1.125rem] -translate-y-1/2 text-signal-grey" />
            <input
              type="search"
              aria-label={t.history.searchName}
              placeholder={t.history.searchPlaceholder}
              maxLength={120}
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              className="h-12 w-full rounded-pill border-0 bg-card pl-11 pr-4 text-md text-ink md:max-w-md"
            />
          </div>
          {rows.length === 0 && (
            <p className="px-1 py-6 text-center text-md text-muted">
              {query.search ? t.history.noMatch({ term: query.search }) : box === 'draft' ? f.noDrafts : f.noSent}
            </p>
          )}
          {rows.length > 0 && (
            <ul aria-label={t.history.heading} className="flex flex-col gap-2">
              {rows.map((row) => {
                const items: ActionMenuItem[] = [
                  { label: t.history.open, onSelect: () => router.push(proposalRowHref(row)) },
                  ...(canDownload && row.status === 'done' ? [{ label: t.history.download, onSelect: () => { void download(row); } }] : []),
                  ...(canCreate && !row.leadDeleted ? [{ label: t.history.duplicate, onSelect: () => { void duplicate(row); } }] : []),
                  // P19.42-T3 AC-4 (§1.4 (2 Dec): *"No emoji anywhere"*): *Hapus* in red, its waste-basket glyph gone.
                  ...(canDelete ? [{ label: t.history.delete, tone: 'alert' as const, onSelect: () => setDeleting(row) }] : []),
                ];
                const product = row.products.length > 0 ? row.products.map((p) => p.name).join(', ') : f.noProduct;
                const sent = row.status === 'done' && !!row.sentAt;
                return (
                  <li key={row.id} data-proposal-row={row.id} className="relative flex min-h-[72px] items-center gap-2.5 rounded-lg bg-card py-2 pl-3 pr-2">
                    <Avatar name={row.client.name} seed={row.leadId} size={36} />
                    <Link
                      href={proposalRowHref(row)}
                      aria-label={f.open({ who: row.client.name })}
                      className="min-w-0 flex-1 py-1 after:absolute after:inset-0 after:content-['']"
                    >
                      <span className="flex items-center gap-2">
                        <span className="truncate text-md font-bold uppercase text-ink">{row.client.name}</span>
                        {!sent && <ProposalStatusPill status={row.status} sentAt={row.sentAt ?? null} />}
                      </span>
                      <span className="mt-0.5 block truncate text-md text-muted">
                        {f.row({ product, date: formatCalendarDay(row.date, language) })}
                      </span>
                    </Link>
                    {sent && canCreate && !row.leadDeleted && (
                      <button
                        type="button"
                        data-proposal-resend={row.id}
                        aria-label={f.resend({ who: row.client.name })}
                        disabled={resending !== null}
                        onClick={() => { void resend(row); }}
                        className="relative z-[1] flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                      >
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-whatsapp text-white">
                          <LineIcon name="whatsapp" className="h-[18px] w-[18px]" />
                        </span>
                      </button>
                    )}
                    <div className="relative z-[1]">
                      <ActionMenu label={t.history.actions({ client: row.client.name })} items={items} triggerClassName="h-12 w-12" />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {rows.length < total && (
            <div className="mt-3 flex justify-center">
              <Button variant="secondary" className="min-h-12 rounded-pill px-5" onClick={() => setQuery((q) => ({ ...q, page: q.page + 1 }))}>
                {t.history.loadMore}
              </Button>
            </div>
          )}
          {canCreate && (
            /*
             * P19.43-T1 AC-9 (§1.3, *Proposal saya*): the compact bar — ***n proposal*** / *n draf · n terkirim* — and
             * ***+ Proposal baru***, never full width.
             */
            <FlowActionBar
              data-proposal-bar="mine"
              status={counts ? f.count({ n: counts.draft + counts.sent }) : undefined}
              sub={counts ? f.split({ drafts: counts.draft, sent: counts.sent }) : undefined}
            >
              <FlowBarButton icon="plus" onClick={() => router.push(newProposalHref())}>{f.newProposal}</FlowBarButton>
            </FlowActionBar>
          )}
        </>
      )}

      <Dialog
        open={deleting !== null}
        tone="danger"
        message={deleting ? t.history.deleteAsk({ client: deleting.client.name }) : ''}
        confirmLabel={t.history.deleteConfirm}
        cancelLabel={t.history.cancel}
        onConfirm={() => { if (deleting) void remove(deleting); }}
        onCancel={() => setDeleting(null)}
      />
      {sender.phoneSheet}
    </div>
  );
}
