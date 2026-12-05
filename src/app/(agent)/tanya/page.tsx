'use client';

import { Page } from '@/components/page';
import { TanyaBoostChat } from '@/components/tanya/tanya-boost-chat';
import { useMessages } from '@/i18n/language-provider';
import { tanyaBoostMessages } from '@/i18n/messages/tanya-boost';

/**
 * **`/tanya`** (P19.40-T3 AC-1; R10; UI-261 (26 Nov): *"floating button, new /tanya"*): *Tanya Boost*, opened from the head in
 * every page's title row. A member of the KPM (`tanya_boost:ask`); the Super Admin and a support session are told they
 * have no access, and the API refuses them too.
 */
export default function TanyaBoostPage() {
  const t = useMessages(tanyaBoostMessages);
  return (
    <Page title={t.title} permission="tanya_boost:ask">
      <TanyaBoostChat />
    </Page>
  );
}
