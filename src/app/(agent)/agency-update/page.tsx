'use client';

import Link from 'next/link';
import { AGENCY_UPDATE_NEW, AgencyUpdateList } from '@/components/agency-update/agency-update-list';
import { Page } from '@/components/page';
import { buttonClass } from '@/components/ui/field';
import { useMessages } from '@/i18n/language-provider';
import { agencyUpdateMessages } from '@/i18n/messages/agency-update';
import { useCan } from '@/lib/session';

/**
 * **`/agency-update`** (P19.40-T1 AC-2; R9; UI-259 (26 Nov)): *Lainnya › Program › Agency Update* and the laptop's PROGRAM
 * item — every member's (`agency_update:read`). An author's *+* is the title row's button from 1024px and the round
 * button over the page's corner below it.
 */
export default function AgencyUpdatePage() {
  const t = useMessages(agencyUpdateMessages);
  const canPost = useCan('agency_update:post');
  return (
    <Page
      title={t.title}
      permission="agency_update:read"
      actions={canPost ? (
        <Link href={AGENCY_UPDATE_NEW} className={buttonClass('primary', 'max-lg:hidden')}>{`+ ${t.add}`}</Link>
      ) : undefined}
    >
      <AgencyUpdateList canPost={canPost} />
    </Page>
  );
}
