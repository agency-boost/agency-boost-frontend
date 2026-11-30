'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Button, buttonClass, ErrorBanner } from '@/components/ui/field';
import { EmptyState } from '@/components/ui/empty-state';
import { Modal } from '@/components/ui/modal';
import { NavIcon } from '@/components/ui/nav-icon';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { Toast, useToast } from '@/components/ui/toast';
import { useMessages } from '@/i18n/language-provider';
import { agencyUpdateMessages } from '@/i18n/messages/agency-update';
import { deleteAgencyUpdate, readAgencyUpdates, type AgencyUpdateRow } from '@/lib/agency-updates';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { PdfTile } from './agency-update-card';

/** Where a new post is written (UI-259 (26 Nov): *"new /agency-update, /agency-update/new"*). */
export const AGENCY_UPDATE_NEW = '/agency-update/new';

/**
 * ***Agency Update*'s list** (P19.40-T1 AC-2; ADR-0299 §2; R9; the stop motion's `list` and `moreSheet`): the KPM's posts,
 * newest first, each **a PDF tile, its title and *Baru* while it is new — no author, role label or date** (*"owner,
 * 26 Nov"*). The whole row opens the post in the viewer.
 *
 * - **Authors' *+*** (`agency_update:post`, the Owner, an Admin, a core leader): an orange round button over the page's
 *   corner on a phone and a tablet (the stop motion's `.fab`), the title row's button from 1024px. Nobody else has one —
 *   UI-259's *Done when* — and the server refuses them too.
 * - **⋯ on a post the reader may change or delete** (the server says which: `canEdit`, `canDelete`): a sheet with *Ganti
 *   judul atau PDF* (the author's own) and *Hapus* (the author's own, or any for the Owner and an Admin), which asks first.
 * - Its states: a skeleton shaped like the rows, the refusal in the reader's words, and Boost with one line when there is
 *   nothing yet — with *+* for an author.
 */
export function AgencyUpdateList({ canPost }: { canPost: boolean }) {
  const t = useMessages(agencyUpdateMessages);
  const { toast, show } = useToast();
  const [rows, setRows] = useState<AgencyUpdateRow[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [menu, setMenu] = useState<AgencyUpdateRow | null>(null);
  const [confirming, setConfirming] = useState<AgencyUpdateRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<ApiError | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let live = true;
    readAgencyUpdates()
      .then((next) => { if (live) { setRows(next); setError(null); } })
      .catch((err) => { if (live) setError(toDisplayError(err)); });
    return () => { live = false; };
  }, [reload]);

  const remove = useCallback(async () => {
    if (!confirming) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAgencyUpdate(confirming.updateId);
      setConfirming(null);
      show(t.deleted);
      setReload((n) => n + 1);
    } catch (err) {
      setDeleteError(toDisplayError(err));
    } finally {
      setDeleting(false);
    }
  }, [confirming, show, t.deleted]);

  return (
    <div data-agency-update-list="">
      {error && <ErrorBanner {...error} />}
      {!rows && !error && (
        <Skeleton label={t.loading}>
          <div className="rounded-lg bg-card px-3.5 py-1">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3 py-3">
                <div className="h-10 w-10 rounded-xl bg-pill-grey" />
                <SkeletonBar className="h-4 w-1/2" />
              </div>
            ))}
          </div>
        </Skeleton>
      )}
      {rows && rows.length === 0 && (
        <EmptyState
          title={t.empty}
          boost="thinking"
          action={canPost ? <Link href={AGENCY_UPDATE_NEW} className={buttonClass('primary')}>{t.add}</Link> : undefined}
        />
      )}
      {rows && rows.length > 0 && (
        <ul className="divide-y divide-line rounded-lg bg-card px-3.5">
          {rows.map((row) => (
            <li key={row.updateId} data-agency-update={row.updateId} className="flex items-center gap-2">
              <Link
                href={`/agency-update/${encodeURIComponent(row.updateId)}`}
                className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-3"
              >
                <PdfTile size="sm" />
                <span className="min-w-0 flex-1 text-md font-semibold text-ink">
                  <span className="line-clamp-2">{row.title}</span>
                </span>
                {row.isNew && (
                  <span className="shrink-0 rounded-pill bg-primary-50 px-2 py-0.5 text-xs font-bold text-primary-ink">{t.isNew}</span>
                )}
              </Link>
              {(row.canEdit || row.canDelete) ? (
                <button
                  type="button"
                  aria-label={t.more({ title: row.title })}
                  onClick={() => setMenu(row)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-hover-row"
                >
                  <NavIcon name="ti-dots" className="h-5 w-5" />
                </button>
              ) : (
                <NavIcon name="ti-arrow-right" className="h-5 w-5 shrink-0 text-muted" />
              )}
            </li>
          ))}
        </ul>
      )}

      {canPost && rows && rows.length > 0 && (
        <Link
          href={AGENCY_UPDATE_NEW}
          aria-label={t.add}
          data-agency-update-add=""
          className={cn(
            'fixed right-4 z-[9] flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-contrast shadow-modal',
            'bottom-[max(calc(var(--tab-bar-space)+1rem),calc(env(safe-area-inset-bottom)+1rem))] hover:bg-primary-hover lg:hidden',
          )}
        >
          <NavIcon name="ti-plus" className="h-6 w-6" />
        </Link>
      )}

      {menu && (
        <Modal open title={menu.title} onClose={() => setMenu(null)} placement="responsive" handle closeLabel={t.close}>
          <ul className="flex flex-col">
            {menu.canEdit && (
              <li>
                <Link
                  href={`/agency-update/${encodeURIComponent(menu.updateId)}/edit`}
                  className="flex min-h-12 items-center rounded-row px-2 text-md font-semibold text-ink hover:bg-hover-row"
                >
                  {t.change}
                </Link>
              </li>
            )}
            {menu.canDelete && (
              <li>
                <button
                  type="button"
                  onClick={() => { setConfirming(menu); setMenu(null); setDeleteError(null); }}
                  className="flex min-h-12 w-full items-center rounded-row px-2 text-left text-md font-semibold text-pill-red-ink hover:bg-hover-row"
                >
                  {t.delete}
                </button>
              </li>
            )}
          </ul>
        </Modal>
      )}

      {confirming && (
        <Modal
          open
          title={t.deleteTitle}
          description={t.deleteBody({ title: confirming.title })}
          onClose={() => setConfirming(null)}
          placement="popup"
          footer={(
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirming(null)} disabled={deleting}>{t.cancel}</Button>
              <Button variant="danger" onClick={() => void remove()} disabled={deleting} aria-busy={deleting || undefined}>
                {t.deleteConfirm}
              </Button>
            </div>
          )}
        >
          {deleteError ? <ErrorBanner {...deleteError} /> : <span />}
        </Modal>
      )}
      <Toast toast={toast} />
    </div>
  );
}
