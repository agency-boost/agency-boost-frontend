'use client';

import { use } from 'react';
import { AgencyUpdateViewer } from '@/components/agency-update/agency-update-viewer';

/**
 * **`/agency-update/[updateId]`** (P19.40-T1 AC-2; R9): one post in the in-app viewer, with *Unduh* and the WhatsApp share —
 * where Home's card, the list and N4 open it. Another KPM's post, or one deleted, is the API's `404`.
 */
export default function AgencyUpdateViewerPage({ params }: { params: Promise<{ updateId: string }> }) {
  const { updateId } = use(params);
  return <AgencyUpdateViewer updateId={decodeURIComponent(updateId)} />;
}
