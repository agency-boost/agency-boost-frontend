'use client';

import { use, useEffect, useState } from 'react';
import { AgencyUpdateForm } from '@/components/agency-update/agency-update-form';
import { Page } from '@/components/page';
import { ErrorBanner } from '@/components/ui/field';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { useMessages } from '@/i18n/language-provider';
import { agencyUpdateMessages } from '@/i18n/messages/agency-update';
import { readAgencyUpdate, type AgencyUpdateView } from '@/lib/agency-updates';
import { toDisplayError, type ApiError } from '@/lib/api-client';

/**
 * **`/agency-update/[updateId]/edit`** (P19.40-T1 AC-2; R9 *"own posts have ⋯ → "Ganti judul atau PDF""*): the author's own
 * post, its title and its PDF. Somebody else's is the API's `404` on save; the ⋯ that leads here is the author's alone.
 */
export default function EditAgencyUpdatePage({ params }: { params: Promise<{ updateId: string }> }) {
  const { updateId } = use(params);
  const t = useMessages(agencyUpdateMessages);
  const [update, setUpdate] = useState<AgencyUpdateView | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    let live = true;
    readAgencyUpdate(decodeURIComponent(updateId))
      .then((view) => { if (live) setUpdate(view); })
      .catch((err) => { if (live) setError(toDisplayError(err)); });
    return () => { live = false; };
  }, [updateId]);

  return (
    <Page title={t.editTitle} permission="agency_update:post">
      {error && <ErrorBanner {...error} />}
      {!update && !error && (
        <Skeleton label={t.loading}>
          <SkeletonBar className="h-10 w-full" />
        </Skeleton>
      )}
      {update && !update.canEdit && <ErrorBanner code="NOT_FOUND" message={t.notYours} />}
      {update?.canEdit && <AgencyUpdateForm update={update} />}
    </Page>
  );
}
