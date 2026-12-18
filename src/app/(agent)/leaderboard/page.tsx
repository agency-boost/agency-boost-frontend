'use client';

import { Suspense, useState } from 'react';
import { LeaderboardScreen } from '@/components/gamification/leaderboard-screen';
import { Page } from '@/components/page';
import { LineIcon } from '@/components/ui/line-icon';
import { useMessages } from '@/i18n/language-provider';
import { gamificationMessages } from '@/i18n/messages/gamification';
import { useQuery } from '@/lib/use-query';

/**
 * **`/leaderboard`** (P19.35-T3 AC-1; UI-242 (24 Nov); ADR-0294; its history, UI-300 to UI-304): *Lainnya › Saya ›
 * Leaderboard*, and *Lainnya › Program* for the Owner and the Admins. *Unduh* on the title row is the period's, where the
 * server lets this reader have the file. Gated by `gamification:read`.
 */
export default function LeaderboardPage() {
  return <Suspense fallback={null}><LeaderboardRoute /></Suspense>;
}

function LeaderboardRoute() {
  const t = useMessages(gamificationMessages);
  const [downloading, setDownloading] = useState(useQuery().unduh === '1');
  const [canDownload, setCanDownload] = useState(false);
  return (
    <Page
      title={t.leaderboard}
      permission="gamification:read"
      actions={canDownload ? (
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setDownloading(true)}
          className="relative inline-flex h-9 items-center gap-1.5 rounded-pill border border-hairline bg-card px-3 text-base font-bold text-secondary-ink before:absolute before:-inset-1 before:content-[''] hover:bg-hover-row"
        >
          <LineIcon name="download" className="h-4 w-4" />
          {t.history.download}
        </button>
      ) : undefined}
    >
      <LeaderboardScreen downloading={downloading} onDownloading={setDownloading} onCanDownload={setCanDownload} />
    </Page>
  );
}
