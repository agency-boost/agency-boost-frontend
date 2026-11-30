'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { Page } from '@/components/page';
import { Button, ErrorBanner } from '@/components/ui/field';
import { NavIcon } from '@/components/ui/nav-icon';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { useMessages } from '@/i18n/language-provider';
import { agencyUpdateMessages } from '@/i18n/messages/agency-update';
import {
  readAgencyUpdate, readAgencyUpdateFile, shareAgencyUpdate, type AgencyUpdateView,
} from '@/lib/agency-updates';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { saveFile } from '@/lib/save-file';

/** `pdf.js` loads with the viewer and nowhere else. */
const PdfViewer = dynamic(() => import('./pdf-viewer').then((m) => m.PdfViewer), { ssr: false });

/**
 * **One post, opened** (P19.40-T1 AC-2; R9: *"Tap a post = the PDF opens in the in-app viewer with Unduh and WhatsApp
 * share"*; the stop motion's `viewer`): the post's title, *PDF · n halaman*, ***Unduh*** — the very bytes drawn, saved
 * under the file's own name — and ***Kirim ke WhatsApp*** — the phone's share sheet with the PDF where it can carry one,
 * else WhatsApp with the title and the post's link (AgencyBoost sends nothing; OD-359) — then the pages themselves.
 *
 * The post and its file are the API's (`GET /agency-updates/:id`, `/:id/file`): another KPM's, or one deleted, is `404`,
 * said in the reader's words. A file the viewer cannot draw says so and keeps *Unduh*.
 */
export function AgencyUpdateViewer({ updateId }: { updateId: string }) {
  const t = useMessages(agencyUpdateMessages);
  const [view, setView] = useState<AgencyUpdateView | null>(null);
  const [file, setFile] = useState<Blob | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [fileError, setFileError] = useState<ApiError | null>(null);
  const [pages, setPages] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    readAgencyUpdate(updateId)
      .then((next) => { if (live) setView(next); })
      .catch((err) => { if (live) setError(toDisplayError(err)); });
    readAgencyUpdateFile(updateId)
      .then((blob) => { if (live) setFile(blob); })
      .catch((err) => { if (live) setFileError(toDisplayError(err)); });
    return () => { live = false; };
  }, [updateId]);

  const link = typeof window === 'undefined' ? `/agency-update/${updateId}` : `${window.location.origin}/agency-update/${encodeURIComponent(updateId)}`;

  return (
    // ‹ to the list on a phone (stop motion `3-agency-update`'s viewer; the walk of 19.32–19.41, finding 11).
    <Page title={view?.title ?? t.title} back={{ href: '/agency-update', label: t.back }}>
      {error && <ErrorBanner {...error} />}
      {!view && !error && (
        <Skeleton label={t.pdfLoading}>
          <SkeletonBar className="h-4 w-1/3" />
        </Skeleton>
      )}
      {view && (
        <div className="flex flex-col gap-3" data-agency-update-viewer={view.updateId}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-auto text-md text-muted">{pages !== null ? t.pages({ n: pages }) : 'PDF'}</span>
            <Button
              variant="secondary"
              disabled={!file}
              onClick={() => file && saveFile(file, view.file.name)}
              className="min-h-11 gap-1.5"
            >
              <NavIcon name="ti-download" className="h-5 w-5" />
              {t.download}
            </Button>
            <Button
              variant="secondary"
              onClick={() => void shareAgencyUpdate(file, view.title, view.file.name, link)}
              className="min-h-11 gap-1.5"
            >
              <NavIcon name="ti-brand-whatsapp" className="h-5 w-5" />
              {t.share}
            </Button>
          </div>
          {fileError && <ErrorBanner {...fileError} />}
          {failed && <p role="status" className="rounded-lg bg-card p-4 text-md text-muted">{t.pdfFailed}</p>}
          <div className="rounded-lg bg-pill-grey p-3 md:p-4">
            {file && !failed && <PdfViewer file={file} onPages={setPages} onFailed={() => setFailed(true)} />}
            {!file && !fileError && (
              <Skeleton label={t.pdfLoading}>
                <div className="aspect-[210/297] w-full rounded-md bg-card" />
              </Skeleton>
            )}
          </div>
        </div>
      )}
    </Page>
  );
}
