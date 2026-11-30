'use client';

import { use, useEffect, useState } from 'react';
import { PdfPages, A4Placeholder } from '@/components/proposal/pdf-pages';
import { RoleShell } from '@/components/role-shell';
import { ErrorBanner } from '@/components/ui/field';
import { LineIcon } from '@/components/ui/line-icon';
import { useMessages } from '@/i18n/language-provider';
import { proposalFlowMessages } from '@/i18n/messages/proposal-flow';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { proposalLinkPdf } from '@/lib/proposals';
import { saveFile } from '@/lib/save-file';

/**
 * **The client's short link** (`/p/[token]`; P19.38-T3 AC-2; ADR-0297 §7; R2 *Send*): what *Kirim* puts in a WhatsApp
 * message where the agent's phone cannot share the file itself. **Public** — the client has no account: the PDF the link
 * names (`GET /proposal-links/:token/pdf`), drawn page by page, and ***Unduh PDF***. A link altered, expired, or naming a
 * proposal changed since says so in the server's one sentence.
 */
export default function ProposalLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const t = useMessages(proposalFlowMessages).link;
  const [file, setFile] = useState<Blob | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [unreadable, setUnreadable] = useState(false);

  useEffect(() => {
    let live = true;
    proposalLinkPdf(token)
      .then((blob) => { if (live) setFile(blob); })
      .catch((err) => { if (live) setError(toDisplayError(err)); });
    return () => { live = false; };
  }, [token]);

  return (
    <RoleShell title={t.title} allowSignedOut>
      <div data-proposal-link="" className="mx-auto flex max-w-3xl flex-col gap-3">
        {error && <ErrorBanner {...error} />}
        {!error && !file && <A4Placeholder label={t.loading} />}
        {file && (
          <>
            <button
              type="button"
              onClick={() => saveFile(file, 'Proposal.pdf')}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-pill bg-primary px-5 text-lg font-bold text-primary-contrast"
            >
              <LineIcon name="ti-download" className="h-5 w-5" />
              {t.download}
            </button>
            {!unreadable && <PdfPages file={file} onFailed={() => setUnreadable(true)} />}
          </>
        )}
      </div>
    </RoleShell>
  );
}
