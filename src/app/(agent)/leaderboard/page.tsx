'use client';

import { LeaderboardScreen } from '@/components/gamification/leaderboard-screen';
import { Page } from '@/components/page';
import { useMessages } from '@/i18n/language-provider';
import { gamificationMessages } from '@/i18n/messages/gamification';

/**
 * **`/leaderboard`** (P19.35-T3 AC-1; UI-242 (24 Nov); ADR-0294): *Lainnya › Saya › Leaderboard*, never in the bottom
 * bar. The KPM's points this month or this week, the podium and the list from #4, the reader's row highlighted. Gated by
 * `gamification:read`.
 */
export default function LeaderboardPage() {
  const t = useMessages(gamificationMessages);
  return (
    <Page title={t.leaderboard} permission="gamification:read">
      <LeaderboardScreen />
    </Page>
  );
}
