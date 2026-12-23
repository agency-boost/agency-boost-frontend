'use client';

import { NotForStaffAdmin } from '@/components/not-for-staff-admin';
import { OfficeGameScreen } from '@/components/office-game/office-game-screen';
import { Page } from '@/components/page';
import { useMessages } from '@/i18n/language-provider';
import { officeGameMessages } from '@/i18n/messages/office-game';

/**
 * **`/office` — *Kantor Agency Saya*** (the office game; owner 24 Dec 2026): *Lainnya › Saya*, Home's card under the
 * streak strip and *Pencapaian*'s card lead here. Gated by `gamification:read`; the API answers the reader's own office.
 * **Not a KPM's staff admin's**: they earn no points, so they have no office (`NotForStaffAdmin`), as with *Pencapaian*.
 */
export default function OfficePage() {
  const t = useMessages(officeGameMessages);
  return (
    <NotForStaffAdmin>
      <Page title={t.title} permission="gamification:read">
        <OfficeGameScreen />
      </Page>
    </NotForStaffAdmin>
  );
}
