'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button, buttonClass } from '@/components/ui/field';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { Toast, useToast } from '@/components/ui/toast';
import { useLanguage, useMessages } from '@/i18n/language-provider';
import { clockIn, pushMessages } from '@/i18n/messages/push';
import { cn } from '@/lib/cn';
import { APPLE_TOUCH_ICON } from '@/lib/pwa';
import {
  decide, laterFrom, PUSH_ASK, systemBrowserLink, type Decision, type PhoneCard,
} from '@/lib/push';
import { InstallSheet } from './install-sheet';
import { PushIcon } from './push-icons';
import { usePush } from './use-push';

/**
 * ***Home's cards for the phone, and the ask*** (P19.41-T1, T2; ADR-0300 §1; R11, R12; the stop motion's sections A–H;
 * Cases 15–22). **Self-contained**: it reads this device and `GET /notifications/push` itself, and draws nothing until
 * it knows. Home places it (`components/home/home-screen.tsx`); `ready` is Home's own read having answered — R12: *"once,
 * after Home has loaded (never during sign-in/onboarding)"*.
 *
 * - ***Instal aplikasi di HP*** (navy, *Instal*) in a phone's browser tab; ✕ is *Nanti saja*, seven days (R11). On an
 *   iPhone in Safari with push on, the same card asks ***Mau dapat pengingat? · Instal aplikasi di HP dulu*** (Case 17) —
 *   an iPhone is never asked in Safari. Gone when opened from the Home Screen.
 * - ***Buka di Chrome atau Safari*** inside WhatsApp, Instagram or Facebook (Case 15): no install card, never asked.
 * - ***Notifikasi mati · Nyalakan*** (red, ✕) when the browser blocked them, at most once in thirty days (Case 22).
 * - ***Nyalakan notifikasi?*** — the sheet, once, by situation (`decide`, `lib/push.ts`): **07.30**, **20.00**,
 *   **Langsung**; *Izinkan notifikasi* → the browser's prompt → the confirmation push (A, Cases 16, 18); *Nanti saja* →
 *   seven days, three times in all, *Jangan tanya lagi* from the second (C, Case 20); *Jangan tanya lagi* (D); a refusal
 *   in the prompt → *Notifikasi mati · nyalakan di Profil* (E).
 */
export function PhoneAppCards({ ready, className }: { ready: boolean; className?: string }) {
  const t = useMessages(pushMessages);
  const language = useLanguage();
  const { toast, show } = useToast();
  const push = usePush();
  const [decision, setDecision] = useState<Decision | null>(null);
  const [hidden, setHidden] = useState<PhoneCard[]>([]);
  const [installOpen, setInstallOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const asked = useRef(false);

  // **Decided once**, when the device, its memory and the API's answer are all in: what this visit shows does not move
  // under the reader as the device remembers what it showed.
  useEffect(() => {
    if (decision || !push.device || !push.memory || !push.state) return;
    setDecision(decide({
      pushOn: push.state.push === 'on' && push.state.member,
      supported: push.device.supported,
      permission: push.permission,
      device: push.device.device,
      standalone: push.device.standalone,
      inApp: push.device.inApp,
      supportSession: push.supportSession,
      memory: push.memory,
      now: new Date(),
    }));
  }, [decision, push.device, push.memory, push.state, push.permission, push.supportSession]);

  // E: the red card is remembered as shown the moment it is drawn, so it comes back no sooner than thirty days.
  const blocked = decision?.cards.includes('blocked') === true;
  const { remember } = push;
  useEffect(() => {
    if (blocked) remember({ blockedHiddenUntil: laterFrom(new Date(), PUSH_ASK.BLOCKED_CARD_DAYS) });
  }, [blocked, remember]);

  // B: allowed, and the server holds no subscription for this device (it was gone, or the storage cleared) — kept again
  // without asking anything.
  const lost = decision?.situation === 'B' && push.state?.device?.subscribed === false;
  const { resubscribe } = push;
  useEffect(() => {
    if (lost) void resubscribe(false);
  }, [lost, resubscribe]);

  // Installed while this page is open: the install cards go.
  useEffect(() => {
    const gone = () => setHidden((now) => [...now, 'install', 'ios-install-first']);
    window.addEventListener('ab-installed', gone);
    return () => window.removeEventListener('ab-installed', gone);
  }, []);

  // The sheet: once, after Home has loaded; shown counts as asked (R12's `asked_count`).
  useEffect(() => {
    if (!ready || !decision?.sheet || asked.current || !push.memory) return;
    asked.current = true;
    remember({ askedCount: push.memory.askedCount + 1 });
    setAsking(true);
  }, [ready, decision, push.memory, remember]);

  if (!decision) return null;
  const cards = decision.cards.filter((card) => !hidden.includes(card));
  const hide = (card: PhoneCard) => setHidden((now) => [...now, card]);

  const later = () => {
    setAsking(false);
    const shown = push.memory?.askedCount ?? PUSH_ASK.MAX_ASKS;
    if (shown >= PUSH_ASK.MAX_ASKS) {
      show(t.ask.neverToast);
      return;
    }
    remember({ nextAskAt: laterFrom(new Date(), PUSH_ASK.LATER_DAYS) });
    show(t.ask.laterToast({ days: PUSH_ASK.LATER_DAYS }));
  };
  const never = () => {
    setAsking(false);
    remember({ neverAsk: true });
    show(t.ask.neverToast);
  };
  const allow = async () => {
    setBusy(true);
    const outcome = await push.turnOn();
    setBusy(false);
    if (outcome === 'default') {
      later();
      return;
    }
    setAsking(false);
    if (outcome === 'on') show(t.ask.onToast);
    else if (outcome === 'denied') {
      remember({ blockedHiddenUntil: laterFrom(new Date(), PUSH_ASK.BLOCKED_CARD_DAYS) });
      show(t.ask.deniedToast);
    } else show(t.ask.failed);
  };
  const laterOnInstall = (card: PhoneCard) => {
    remember({ installHiddenUntil: laterFrom(new Date(), PUSH_ASK.INSTALL_LATER_DAYS) });
    hide(card);
  };

  const times = {
    morning: push.state?.switches.find((s) => s.code === 'morning')?.at ?? null,
    evening: push.state?.switches.find((s) => s.code === 'evening')?.at ?? null,
  };

  return (
    <>
      {cards.length > 0 && (
        <div className={cn('flex flex-col gap-3.5', className)} data-phone-cards="">
          {cards.map((card) => {
            if (card === 'install' || card === 'ios-install-first') {
              const ios = card === 'ios-install-first';
              return (
                <section
                  key={card}
                  aria-label={ios ? t.install.iosCardTitle : t.install.cardTitle}
                  data-phone-card={card}
                  className="flex items-center gap-3 rounded-lg bg-secondary py-3 pl-3.5 pr-1.5 text-secondary-contrast"
                >
                  {ios ? (
                    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-contrast">
                      <PushIcon name="bell" />
                    </span>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element -- the app's own icon, a static file
                    <img src={APPLE_TOUCH_ICON} alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-md" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-md font-bold">{ios ? t.install.iosCardTitle : t.install.cardTitle}</span>
                    <span className="block text-sm text-on-navy-muted">{ios ? t.install.iosCardLine : t.install.cardLine}</span>
                  </span>
                  <Button className="min-h-11 shrink-0 px-4" onClick={() => setInstallOpen(true)}>{t.install.cardButton}</Button>
                  <button
                    type="button"
                    aria-label={t.install.later}
                    title={t.install.later}
                    onClick={() => laterOnInstall(card)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-on-navy-muted"
                  >
                    <PushIcon name="x" className="h-4 w-4" />
                  </button>
                </section>
              );
            }
            if (card === 'open-in-browser') {
              const href = typeof window === 'undefined' ? null : systemBrowserLink(window.location.href, push.device?.device ?? 'other');
              return (
                <section key={card} data-phone-card={card} aria-label={t.install.openInBrowserTitle} className="rounded-lg bg-card px-4 py-5 text-center">
                  <h2 className="text-xl font-extrabold text-navy">{t.install.openInBrowserTitle}</h2>
                  <p className="mb-4 mt-2 text-md text-muted">{t.install.openInBrowserLine}</p>
                  {href && <a href={href} className={buttonClass('primary', 'min-h-[52px] w-full')}>{t.install.openInBrowserButton}</a>}
                  <p className="mt-3 text-sm text-muted">{t.install.openInBrowserManual}</p>
                </section>
              );
            }
            return (
              <section key={card} data-phone-card={card} aria-label={t.blocked.card} className="flex items-center gap-3 rounded-lg bg-pill-red py-2 pl-3.5 pr-1.5">
                <PushIcon name="bell" className="text-pill-red-ink" />
                <span className="min-w-0 flex-1 text-md font-bold text-pill-red-ink">{t.blocked.card}</span>
                <Link href="/profile/notifications" className="flex min-h-11 items-center px-2 text-sm font-bold text-navy underline">
                  {t.blocked.turnOn}
                </Link>
                <button
                  type="button"
                  aria-label={t.blocked.hide({ days: PUSH_ASK.BLOCKED_CARD_DAYS })}
                  title={t.blocked.hide({ days: PUSH_ASK.BLOCKED_CARD_DAYS })}
                  onClick={() => hide(card)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-pill-red-ink"
                >
                  <PushIcon name="x" className="h-4 w-4" />
                </button>
              </section>
            );
          })}
        </div>
      )}
      <InstallSheet open={installOpen} onClose={() => setInstallOpen(false)} onToast={show} />
      <AskSheet
        open={asking}
        offerNever={decision.sheet?.offerNever ?? false}
        morning={times.morning ? clockIn(times.morning, language) : null}
        evening={times.evening ? clockIn(times.evening, language) : null}
        busy={busy}
        onAllow={() => void allow()}
        onLater={later}
        onNever={never}
      />
      <Toast toast={toast} />
    </>
  );
}

/**
 * ***Nyalakan notifikasi?*** (R12; the stop motion's sections A, C, G): what will be sent with its time in bold —
 * **07.30** *Jadwal & aksi hari ini* · **20.00** *Isi aktivitas, jika belum* · **Langsung** *Agency Update* — then
 * *Izinkan notifikasi* (orange) and *Nanti saja*; *Jangan tanya lagi* from the second time. A sheet over Home on a phone,
 * a centred popup on a laptop. Closing it is *Nanti saja*.
 */
export function AskSheet({
  open, offerNever, morning, evening, busy, onAllow, onLater, onNever,
}: {
  open: boolean;
  offerNever: boolean;
  morning: string | null;
  evening: string | null;
  busy: boolean;
  onAllow: () => void;
  onLater: () => void;
  onNever: () => void;
}) {
  const t = useMessages(pushMessages).ask;
  const rows: Array<[string, string]> = [
    ...(morning ? [[morning, t.morning] as [string, string]] : []),
    ...(evening ? [[evening, t.evening] as [string, string]] : []),
    [t.now, t.agencyUpdate],
  ];
  return (
    <ResponsiveSheet
      open={open}
      title={t.title}
      onClose={onLater}
      footer={(
        <div className="flex flex-col gap-2 md:flex-row-reverse" data-ask-actions="">
          <Button className="min-h-[52px] w-full md:flex-1" onClick={onAllow} disabled={busy}>{t.allow}</Button>
          <Button variant="secondary" className="min-h-[52px] w-full md:flex-1" onClick={onLater} disabled={busy}>{t.later}</Button>
        </div>
      )}
    >
      <div data-ask-sheet="">
        <span aria-hidden="true" className="mb-3.5 flex h-14 w-14 items-center justify-center rounded-lg bg-pill-amber text-pill-amber-ink">
          <PushIcon name="bell" className="h-7 w-7" />
        </span>
        <dl className="flex flex-col">
          {rows.map(([when, what]) => (
            <div key={what} className="flex min-h-11 items-center justify-between gap-3 border-t border-divider py-2 text-lg first:border-t-0">
              <dt className="font-bold text-ink">{when}</dt>
              <dd className="text-right text-ink">{what}</dd>
            </div>
          ))}
        </dl>
        {offerNever && (
          <div className="mt-3 text-center">
            <button type="button" onClick={onNever} disabled={busy} className="min-h-11 px-3 text-md text-muted underline" data-ask-never="">
              {t.never}
            </button>
          </div>
        )}
      </div>
    </ResponsiveSheet>
  );
}
