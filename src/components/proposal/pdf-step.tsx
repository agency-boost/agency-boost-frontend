'use client';

import { useEffect, useState } from 'react';
import { Button, ErrorBanner, Switch } from '@/components/ui/field';
import { FLOATING_BAR_ROOM, FloatingBar } from '@/components/ui/floating-bar';
import { useToast } from '@/components/ui/toast';
import { useMessages } from '@/i18n/language-provider';
import { proposalMessages } from '@/i18n/messages/proposal';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { finishProposal, patchProposal, proposalPdf, type Proposal } from '@/lib/proposals';
import { LineIcon } from '@/components/ui/line-icon';
import { proposalFlowMessages } from '@/i18n/messages/proposal-flow';
import { useSendProposal } from './send-proposal';
import { saveFile } from '@/lib/save-file';
import { A4Placeholder, PdfPages } from './pdf-pages';
import { SaveLine } from './proposal-frame';
import type { ProposalEditor } from './use-proposal';


/**
 * **The result: the PDF** (P19.7-T3 AC-1 to AC-3; *since P19.14-T1 AC-1 the result, not a step*, `?step=pdf`; Acc. 15,
 * 19, 20; ADR-0222 §4, §5).
 *
 * - **The pages are the file itself** (AC-1): `GET /proposals/:id/pdf`, fetched with the session and drawn by `pdf.js`.
 *   The step keeps that blob; *Simpan PDF* saves those very bytes and fetches nothing again.
 * - ***Simpan PDF***, the floating pill (AC-2): first `POST …/done` — refused, nothing is saved and the refusal says what
 *   is missing — then the blob saved as the proposal's `fileName`, then the share sheet where the phone has one.
 * - ***Ubah*** goes back to step 2. ***Tampilkan total*** is one switch, off by default: a change is saved first, and
 *   the pages are fetched again. The PDF adds only items of one *Cara bayar* and one currency (ADR-0255 §7).
 * - *Superseded by P19.38-T3 AC-2 (ADR-0297 §7; the 26 Nov package's R2 *Send*):* ***Simpan PDF*** is ***Unduh***, and
 *   the green ***Kirim*** sends it — the share sheet with this file on a phone, else WhatsApp with a short link — the
 *   proposal moving to *Terkirim* (`send-proposal.tsx`); *Kirim ulang* on one sent.
 * - **A view-only session** (the Super Admin's view-as, Acc. 22) draws no page: it says *"Pratinjau PDF tidak tersedia
 *   dalam sesi hanya melihat."*, and *Simpan PDF* is disabled with that reason. The server refuses the file too.
 */
export function PdfStep({
  editor, proposal, viewOnly, readOnly, onEdit,
}: {
  editor: ProposalEditor;
  proposal: Proposal;
  /** A view-only session, or a reader without `proposal:download`: no page, no file. */
  viewOnly: boolean;
  /** No `proposal:update`, or a view-only session: the switch is shown, not changed. */
  readOnly: boolean;
  onEdit: () => void;
}) {
  const t = useMessages(proposalMessages).pdf;
  const words = useMessages(proposalFlowMessages).send;
  const { show } = useToast();
  // P19.38-T3 AC-2 (ADR-0297 §7): *Kirim* — the share sheet with this very file on a phone, else `wa.me` and a short link.
  const sender = useSendProposal((run) => editor.write(run));
  const [file, setFile] = useState<Blob | null>(null);
  /** The file was refused or never arrived (the API's words), or arrived and could not be drawn here (`'draw'`). */
  const [failed, setFailed] = useState<ApiError | 'draw' | null>(null);
  /** Bumped to fetch the pages again: after *Tampilkan total premi* changed, or *Coba lagi*. */
  const [generation, setGeneration] = useState(0);
  const [saving, setSaving] = useState(false);
  const id = proposal.id;

  useEffect(() => {
    if (viewOnly) return;
    let live = true;
    setFile(null);
    setFailed(null);
    proposalPdf(id)
      .then((blob) => { if (live) setFile(blob); })
      .catch((err) => { if (live) setFailed(toDisplayError(err)); });
    return () => { live = false; };
  }, [id, generation, viewOnly]);

  const toggleTotal = async (next: boolean) => {
    const written = await editor.write((version) => patchProposal(id, version, { showTotal: next }));
    if (written) setGeneration((g) => g + 1);
  };

  /**
   * ***Unduh*** (P19.38-T3 AC-2; R2 *Send*: *"PDF screen buttons 'Unduh' + green 'Kirim'"*): *Simpan PDF*'s two halves —
   * the proposal finished (a finished one is not written again), these very bytes saved under its file name. It stays in
   * *Draf* until it is sent (OD-563).
   */
  const save = async () => {
    if (!file || saving) return;
    setSaving(true);
    try {
      const done = proposal.status === 'done' ? proposal : await editor.write((version) => finishProposal(id, version));
      if (!done) return;
      saveFile(file, done.fileName);
      show(words.downloaded);
    } finally {
      setSaving(false);
    }
  };

  const busy = saving || editor.save === 'saving' || sender.state.sending;
  const sent = proposal.status === 'done' && !!proposal.sentAt;
  const pdfFile = file && typeof File !== 'undefined' ? new File([file], proposal.fileName, { type: 'application/pdf' }) : null;
  const totalLabel = t.showTotal;
  return (
    <section data-proposal-pdf={id} aria-labelledby="proposal-pdf" className={FLOATING_BAR_ROOM}>
      {/*
        * The page's own title already says *Proposal* (the 26 Nov stop motion's PDF frame draws it once): the section's name
        * stays for a screen reader only (the browser walk of 19.32–19.41, finding 4).
        */}
      <h2 id="proposal-pdf" className="sr-only">{t.heading}</h2>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-card px-4 py-2">
        <Switch
          id="proposal-show-total"
          label={totalLabel}
          checked={proposal.showTotal}
          disabled={readOnly || busy}
          onChange={(next) => { void toggleTotal(next); }}
          phoneTarget
          tabletTarget
        />
        <Button variant="secondary" className="min-h-12 rounded-pill px-5" onClick={onEdit}>{t.edit}</Button>
      </div>

      {editor.refusal
        ? <div className="mb-3"><ErrorBanner {...editor.refusal} /></div>
        : <SaveLine save={editor.save} conflict={editor.conflict} onRetry={editor.retry} />}

      {viewOnly && (
        <p id="proposal-pdf-view-only" role="status" className="rounded-lg bg-card p-4 text-md text-muted">{t.viewOnly}</p>
      )}
      {!viewOnly && failed && (
        <div className="flex flex-col items-start gap-3">
          {failed === 'draw'
            ? <p role="alert" className="text-md font-semibold text-alert">{t.unreadable}</p>
            : <ErrorBanner {...failed} />}
          <Button variant="secondary" className="min-h-12 rounded-pill px-5" onClick={() => setGeneration((g) => g + 1)}>
            {t.retry}
          </Button>
        </div>
      )}
      {!viewOnly && !failed && !file && <A4Placeholder label={t.loading} />}
      {!viewOnly && !failed && file && (
        <PdfPages file={file} onFailed={() => setFailed('draw')} />
      )}

      {sender.state.error && <div className="mt-3"><ErrorBanner {...sender.state.error} /></div>}
      <FloatingBar wide="pill" pillClassName="justify-end gap-2">
        <button
          type="button"
          data-proposal-download=""
          className="inline-flex min-h-[52px] w-2/5 items-center justify-center gap-2 rounded-pill border border-hairline bg-card px-4 text-lg font-bold text-navy disabled:opacity-50"
          disabled={viewOnly || !file || busy}
          aria-describedby={viewOnly ? 'proposal-pdf-view-only' : undefined}
          onClick={() => { void save(); }}
        >
          <LineIcon name="ti-download" className="h-5 w-5" />
          {saving ? t.saving : words.download}
        </button>
        <button
          type="button"
          data-proposal-send=""
          className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-pill bg-whatsapp px-4 text-lg font-bold text-white disabled:opacity-50"
          disabled={viewOnly || readOnly || !file || busy}
          onClick={() => { void sender.send(proposal, pdfFile); }}
        >
          <LineIcon name="whatsapp" className="h-5 w-5" />
          {sent ? words.resend : words.send}
        </button>
      </FloatingBar>
      {sender.phoneSheet}
    </section>
  );
}
