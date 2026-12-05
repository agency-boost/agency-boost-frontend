'use client';

import Link from 'next/link';
import { useState } from 'react';
import { LineIcon } from '@/components/ui/line-icon';
import { useToast } from '@/components/ui/toast';
import { useMessages } from '@/i18n/language-provider';
import { pushMessages } from '@/i18n/messages/push';
import { cn } from '@/lib/cn';
import { InstallSheet } from './install-sheet';
import { PushIcon } from './push-icons';
import { usePush } from './use-push';

/**
 * ***Profil*'s two rows for the phone** (P19.41-T1, T2; R11: *"Also always in Profil › 'Instal aplikasi di HP'"*; UI-262's
 * routes *Profil › Instal aplikasi di HP, Profil › Notifikasi*): a card of its own under *Pengaturan*.
 *
 * - ***Instal aplikasi di HP*** › — the same two-row sheet as Home's card; opened from the Home Screen it reads *Sudah
 *   terinstal di HP ini* and opens nothing.
 * - ***Notifikasi*** › — `/profile/notifications`, its line where this device stands: *Aktif*, *Belum aktif*,
 *   *Diblokir*.
 *
 * Drawn only for somebody in a KPM: notifications are about one.
 */
export function ProfilePhoneRows() {
  const t = useMessages(pushMessages);
  const { show } = useToast();
  const push = usePush();
  const [installOpen, setInstallOpen] = useState(false);
  if (!push.device || !push.state?.member) return null;
  const installed = push.device.standalone;
  const status = push.state.push === 'on' && push.permission === 'granted'
    ? t.profile.statusOn
    : push.permission === 'denied' ? t.profile.statusBlocked : t.profile.statusOff;
  const row = 'flex min-h-[52px] w-full items-center gap-2.5 px-3.5 py-1.5 text-left';

  return (
    <div className="mt-2 overflow-hidden rounded-lg bg-card" data-profile-phone="">
      <button
        type="button"
        disabled={installed}
        onClick={() => setInstallOpen(true)}
        className={cn(row, 'lg:hover:bg-hover-row disabled:cursor-default lg:disabled:hover:bg-transparent')}
        data-profile-install=""
      >
        <PushIcon name="download" className="text-pill-grey-ink" />
        <span className="min-w-0 flex-1">
          <span className="block text-md text-ink">{t.install.profileRow}</span>
          {installed && <span className="mt-0.5 block text-sm text-muted">{t.install.profileInstalled}</span>}
        </span>
        {!installed && <LineIcon name="chevronRight" className="h-[18px] w-[18px] shrink-0 text-signal-grey" />}
      </button>
      <Link href="/profile/notifications" className={cn(row, 'border-t border-divider lg:hover:bg-hover-row')} data-profile-notifications-row="">
        <PushIcon name="bell" className="text-pill-grey-ink" />
        <span className="min-w-0 flex-1 text-md text-ink">{t.profile.notifications}</span>
        <span className="text-md text-muted">{status}</span>
        <LineIcon name="chevronRight" className="h-[18px] w-[18px] shrink-0 text-signal-grey" />
      </Link>
      <InstallSheet open={installOpen} onClose={() => setInstallOpen(false)} onToast={show} />
    </div>
  );
}
