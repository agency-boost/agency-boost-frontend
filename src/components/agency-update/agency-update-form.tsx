'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { Button, ErrorBanner, Field, TextInput } from '@/components/ui/field';
import { NavIcon } from '@/components/ui/nav-icon';
import { useHostToast } from '@/components/ui/toast';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { agencyUpdateMessages } from '@/i18n/messages/agency-update';
import {
  AGENCY_UPDATE_PDF, changeAgencyUpdate, isPdfFile, postAgencyUpdate, readAgencyUpdateAudience, signAgencyUpdatePdf,
  type AgencyUpdateAudience, type AgencyUpdateView,
} from '@/lib/agency-updates';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { formatNumber } from '@/lib/format';
import { formatFileSize, PDF_MAX_BYTES } from '@/lib/recruitment-pitch';
import { signedUploadForm } from '@/lib/signed-upload';
import { PdfTile } from './agency-update-card';

/** The title's bound, the server's (`AGENCY_UPDATE.TITLE_MAX_LENGTH`), for the input's own limit; the server refuses past it. */
export const AGENCY_UPDATE_TITLE_MAX = 120;

const refusal = (code: string, message: string): ApiError => ({ code, message, requestId: '' });

/**
 * ***Agency Update baru*** and ***Ganti judul atau PDF*** (P19.40-T1 AC-1, AC-2; ADR-0299 §1; R9: *"One post = a title +
 * exactly 1 PDF. No text body, image or link"*; the stop motion's `compose`): **Judul**, **File PDF** — *Pilih PDF*, then
 * the file's tile, its name and size, and ✕ — the line *Ke seluruh <KPM> · n orang · tampil di Home 7 hari* (the KPM's
 * name, never its code; the server's count), and ***Kirim***, orange once both are there.
 *
 * - **A PDF and nothing else**, at most 25 MB: refused here before anything is sent, in the reader's words, and by the
 *   server twice (ADR-0040). The bytes go straight to storage on *Kirim* (sign → send → post), so a form left half-done
 *   leaves nothing behind.
 * - ***Kirim*** posts to the whole KPM — every member told (N4) — and returns to the list with *Terkirim ke n orang*.
 * - **Changing** (`update` given): the title as it is, and the PDF kept unless another is chosen; *Simpan*. The post keeps
 *   its day and nobody is told again.
 */
export function AgencyUpdateForm({ update }: { update?: AgencyUpdateView }) {
  const t = useMessages(agencyUpdateMessages);
  const figures = useFigureLanguage();
  const router = useRouter();
  const toast = useHostToast();
  const titleId = useId();
  const fileId = useId();
  const picker = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(update?.title ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [audience, setAudience] = useState<AgencyUpdateAudience | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (update) return;
    let live = true;
    readAgencyUpdateAudience().then((a) => { if (live) setAudience(a); }).catch(() => undefined);
    return () => { live = false; };
  }, [update]);

  const choose = (picked: File | undefined) => {
    if (picker.current) picker.current.value = '';
    if (!picked) return;
    setError(null);
    if (!isPdfFile(picked)) {
      setError(refusal('ASSET_TYPE_NOT_ALLOWED', t.notPdf({ name: picked.name })));
      return;
    }
    if (picked.size > PDF_MAX_BYTES) {
      setError(refusal('ASSET_TOO_LARGE', t.tooLarge({ name: picked.name, max: formatNumber(PDF_MAX_BYTES / 1024 / 1024, {}, figures) })));
      return;
    }
    setFile(picked);
  };

  const ready = title.trim() !== '' && (file !== null || update !== undefined);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      let storageKey: string | undefined;
      if (file) {
        const signed = await signAgencyUpdatePdf({ filename: file.name, mimeType: AGENCY_UPDATE_PDF, bytes: file.size });
        let sent: Response;
        try {
          sent = await fetch(signed.uploadUrl, { method: 'POST', body: signedUploadForm(signed, file) });
        } catch {
          sent = { ok: false } as Response;
        }
        if (!sent.ok) {
          setError(refusal('UPLOAD_FAILED', t.sendFailed({ name: file.name })));
          return;
        }
        storageKey = signed.storageKey;
      }
      if (update) {
        await changeAgencyUpdate(update.updateId, { title: title.trim(), ...(storageKey ? { storageKey } : {}) });
        toast?.(t.saved);
      } else {
        const posted = await postAgencyUpdate({ title: title.trim(), storageKey: storageKey as string });
        toast?.(t.sent({ n: posted.recipientCount }));
      }
      router.push('/agency-update');
    } catch (err) {
      setError(toDisplayError(err));
    } finally {
      setBusy(false);
    }
  };

  const titleMissing = tried && title.trim() === '';
  const fileMissing = tried && !file && !update;

  return (
    <form onSubmit={(e) => void submit(e)} noValidate data-agency-update-form="" className="flex max-w-xl flex-col gap-4">
      <div className="flex flex-col gap-4 rounded-lg bg-card p-4">
        <Field label={t.titleLabel} htmlFor={titleId} error={titleMissing ? t.titleRequired : undefined}>
          <TextInput
            id={titleId}
            value={title}
            maxLength={AGENCY_UPDATE_TITLE_MAX}
            placeholder={t.titlePlaceholder}
            invalid={titleMissing}
            onChange={(e) => setTitle(e.target.value)}
            className="h-12 text-lg"
          />
        </Field>
        <Field label={t.fileLabel} htmlFor={fileId} error={fileMissing ? t.fileRequired : undefined}>
          <div>
            <input
              ref={picker}
              id={fileId}
              type="file"
              accept={`${AGENCY_UPDATE_PDF},.pdf`}
              className="sr-only"
              onChange={(e) => choose(e.target.files?.[0])}
            />
            {file ? (
              <div className="flex min-h-16 items-center gap-3 rounded-lg border-[1.5px] border-line px-3 py-2" data-agency-update-file="">
                <PdfTile size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-md font-semibold text-ink">{file.name}</span>
                  <span className="block text-xs text-muted">{formatFileSize(file.size, figures)}</span>
                </span>
                <button
                  type="button"
                  aria-label={t.removeFile({ name: file.name })}
                  onClick={() => setFile(null)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-hover-row"
                >
                  <NavIcon name="ti-x" className="h-5 w-5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => picker.current?.click()}
                data-agency-update-pick=""
                className="flex h-24 w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-line text-md font-semibold text-secondary-ink hover:bg-hover-row"
              >
                <NavIcon name="ti-upload" className="h-6 w-6" />
                {update ? t.replace : t.pick}
              </button>
            )}
            {update && !file && <p className="mt-2 text-xs text-muted">{t.keepsFile({ name: update.file.name })}</p>}
          </div>
        </Field>
      </div>
      {audience && (
        <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted" data-agency-update-audience="">
          <NavIcon name="ti-users" className="h-4 w-4" />
          {t.audience({ kpm: audience.kpmName, n: audience.recipients })}
        </p>
      )}
      {error && <ErrorBanner {...error} />}
      <Button
        type="submit"
        variant="primary"
        disabled={busy}
        aria-busy={busy || undefined}
        aria-disabled={!ready || undefined}
        className={`min-h-[52px] w-full justify-center text-lg ${ready ? '' : 'opacity-60'}`}
      >
        {busy ? (update ? t.saving : t.sending) : (update ? t.save : t.send)}
      </Button>
    </form>
  );
}
