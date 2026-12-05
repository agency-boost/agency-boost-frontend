'use client';

import { AchievementsScreen } from '@/components/gamification/achievements-screen';
import { NotForStaffAdmin } from '@/components/not-for-staff-admin';
import { Page } from '@/components/page';
import { useMessages } from '@/i18n/language-provider';
import { gamificationMessages } from '@/i18n/messages/gamification';

/**
 * **`/achievements` — *Pencapaian*** (P19.35-T2; UI-241 (24 Nov); ADR-0294): *Lainnya › Saya › Pencapaian*, and where
 * Home's Poin card leads. The Poin card and the streak strip, then *Riwayat · Tier · Cara*. Gated by `gamification:read`,
 * everybody with a membership; the API answers the reader's own.
 *
 * **Not a KPM's staff admin's** (OD-600; ADR-0291 §4): they are not an agent and earn no points — every list already leaves
 * them out — so one who opens it is taken to their landing, the KPM Overview, and nothing of it is read (`NotForStaffAdmin`).
 * *Leaderboard* stays theirs to read.
 */
export default function AchievementsPage() {
  const t = useMessages(gamificationMessages);
  return (
    <NotForStaffAdmin>
      <Page title={t.achievements} permission="gamification:read">
        <AchievementsScreen />
      </Page>
    </NotForStaffAdmin>
  );
}
