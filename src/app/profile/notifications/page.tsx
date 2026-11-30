'use client';

import { BackLink } from '@/components/kpm-template/company-frame';
import { NotificationSettings } from '@/components/push/notification-settings';
import { RoleShell } from '@/components/role-shell';
import { useMessages } from '@/i18n/language-provider';
import { pushMessages } from '@/i18n/messages/push';

/**
 * ***Profil › Notifikasi*** — `/profile/notifications` (P19.41-T2 AC-1; ADR-0300 §3; R12; UI-262 (26 Nov); the stop
 * motion's sections B–E): whether notifications are on on this device, *Nyalakan notifikasi*, the switches by kind and
 * quiet hours, and how to unblock them. Everybody's who is in a KPM, as Profil is; reading it is
 * `notification:read_inbox` (the person's own), changing it the person's own grants, which a support session holds none
 * of. One column, 560px at most from a tablet up, as Profil.
 */
export default function NotificationSettingsPage() {
  const t = useMessages(pushMessages).page;
  return (
    <RoleShell title={t.title} permission="notification:read_inbox">
      <div className="mx-auto flex w-full max-w-[560px] flex-col lg:mx-0 lg:max-w-form" data-profile-notifications="">
        <div className="mb-3"><BackLink href="/profile">{t.back}</BackLink></div>
        <NotificationSettings />
      </div>
    </RoleShell>
  );
}
