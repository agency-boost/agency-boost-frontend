'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { PageSkeleton } from '@/components/ui/skeleton';
import { useMessages } from '@/i18n/language-provider';
import { shellMessages } from '@/i18n/messages/shell';
import { landingFor, sendsStaffAdminAway } from '@/lib/landing';
import { useSession } from '@/lib/session';

/**
 * **A page that is the reader's own day, which a KPM's staff admin has none of** (OD-600; ADR-0291 §4): Home and
 * *Pencapaian* (`NOT_FOR_STAFF_ADMINS`). A staff admin who opens one — typed, or from a push's tap — is taken to their
 * landing, the KPM Overview, with the words the shell's own hand-off uses; nothing of the page mounts, so none of its reads
 * is made. Everybody else gets the page. `canOpen` refuses the same addresses to them, so sign-in never lands there.
 */
export function NotForStaffAdmin({ children }: { children: React.ReactNode }) {
  const { me } = useSession();
  const router = useRouter();
  const pathname = usePathname() ?? '';
  const { takingYouToYourWork } = useMessages(shellMessages);
  const away = sendsStaffAdminAway(pathname, me);

  useEffect(() => {
    if (away) router.replace(landingFor(me));
  }, [away, me, router]);

  if (away) return <PageSkeleton label={takingYouToYourWork} />;
  return <>{children}</>;
}
