'use client';

import { AgencyUpdateForm } from '@/components/agency-update/agency-update-form';
import { Page } from '@/components/page';
import { useMessages } from '@/i18n/language-provider';
import { agencyUpdateMessages } from '@/i18n/messages/agency-update';

/**
 * **`/agency-update/new`** (P19.40-T1 AC-1; R9; UI-259 (26 Nov): *"/agency-update/new"*): *Agency Update baru* — the KPM's
 * Owner, an Admin or a core leader (`agency_update:post`). Anybody else is told who sends one, and the API refuses them.
 */
export default function NewAgencyUpdatePage() {
  const t = useMessages(agencyUpdateMessages);
  return (
    <Page title={t.newTitle} permission="agency_update:post">
      <AgencyUpdateForm />
    </Page>
  );
}
