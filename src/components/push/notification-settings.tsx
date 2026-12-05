'use client';

import { useEffect, useId, useState, type ReactNode } from 'react';
import { Button, buttonClass, Switch } from '@/components/ui/field';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { Toast, useToast } from '@/components/ui/toast';
import { useLanguage, useMessages } from '@/i18n/language-provider';
import { clockIn, pushMessages } from '@/i18n/messages/push';
import { cn } from '@/lib/cn';
import { savePushSettings, systemBrowserLink, type PushSwitch, type PushSwitchView } from '@/lib/push';
import { InstallSheet } from './install-sheet';
import { PushIcon } from './push-icons';
import { usePush } from './use-push';

/** The status the page opens on: what the card at the top says and offers. */
export type NotificationStatus = 'loading' | 'on' | 'not-yet' | 'blocked' | 'push-off' | 'ios-install' | 'in-app' | 'unsupported';

/**
 * ***Profil › Notifikasi*** (P19.41-T2 AC-1; R12, *How to change it*; the stop motion's sections B–E): the card that
 * says where this device stands, then one switch per kind of notification this member receives, then *Jam tenang*.
 *
 * - **Notifikasi aktif** (green) — allowed here and kept on the server.
 * - **Notifikasi belum aktif** with ***Nyalakan notifikasi*** — the browser's prompt any time, whatever the sheet was
 *   told (*Nanti saja*, *Jangan tanya lagi*; Case 21). The switches are drawn faint until it is on, as the stop motion
 *   draws them, and still read.
 * - **Notifikasi diblokir** (red) — the steps on the phone: *Android (Chrome): Ketuk 🔒 di atas · Notifikasi · Izinkan*;
 *   *iPhone: Setelan · Notifikasi · AgencyBoost · Nyalakan*. **It turns green by itself** once allowed there: the page
 *   reads the permission again when it comes back into view (Case 19).
 * - An iPhone in Safari: *Instal aplikasi di HP dulu*; inside WhatsApp: *Buka di Chrome atau Safari*; push not switched
 *   on for the deployment (no VAPID keys, OD-499): one line saying so.
 *
 * Each switch saves at once (`PUT /notifications/push/settings`) and says *Tersimpan*. A support session reads it and
 * changes nothing.
 */
export function NotificationSettings() {
  const t = useMessages(pushMessages).page;
  const tAsk = useMessages(pushMessages).ask;
  const language = useLanguage();
  const { toast, show } = useToast();
  const push = usePush();
  const [turning, setTurning] = useState(false);
  const [saving, setSaving] = useState<PushSwitch | 'quiet' | null>(null);
  const [installOpen, setInstallOpen] = useState(false);
  const { state, device, permission, supportSession, resubscribe, setState } = push;

  const status: NotificationStatus = (() => {
    if (!state || !device) return 'loading';
    if (state.push === 'off' || !state.member) return 'push-off';
    if (device.inApp) return 'in-app';
    if (device.device === 'ios' && !device.standalone) return 'ios-install';
    if (!device.supported || permission === 'unsupported') return 'unsupported';
    if (permission === 'denied') return 'blocked';
    if (permission === 'granted') return 'on';
    return 'not-yet';
  })();

  // Allowed in the phone's settings while away, and the server holds nothing for this device: kept now, unasked.
  const lost = status === 'on' && state?.device?.subscribed === false && !supportSession;
  useEffect(() => {
    if (lost) void resubscribe(false);
  }, [lost, resubscribe]);

  const turnOn = async () => {
    setTurning(true);
    const outcome = await push.turnOn();
    setTurning(false);
    if (outcome === 'on') show(tAsk.onToast);
    else if (outcome === 'failed') show(tAsk.failed);
  };

  const save = async (key: PushSwitch | 'quiet', next: boolean) => {
    if (!state) return;
    const before = state;
    setState(key === 'quiet'
      ? { ...state, quietHours: { ...state.quietHours, on: next } }
      : { ...state, switches: state.switches.map((s) => (s.code === key ? { ...s, on: next } : s)) });
    setSaving(key);
    try {
      const saved = await savePushSettings(key === 'quiet' ? { quietHours: next } : { switches: { [key]: next } });
      setState((current) => (current ? { ...saved, device: current.device } : saved));
      show(t.saved);
    } catch {
      setState(before);
      show(t.saveFailed);
    } finally {
      setSaving(null);
    }
  };

  if (status === 'loading' || !state) {
    return (
      <Skeleton label={t.loading}>
        <div className="space-y-3">
          <div className="h-16 rounded-lg bg-card" />
          <div className="rounded-lg bg-card p-4">
            {[0, 1, 2, 3].map((i) => <SkeletonBar key={i} className="mt-3 w-2/3 first:mt-0" />)}
          </div>
        </div>
      </Skeleton>
    );
  }

  const active = status === 'on';
  const locked = supportSession;
  const lineOf = (view: PushSwitchView): string => {
    const time = view.at ? clockIn(view.at, language) : '';
    switch (view.code) {
      case 'morning': case 'team': return t.lines.at({ time });
      case 'evening': return t.lines.evening({ time });
      case 'schedule': return t.lines.before({ n: view.minutesBefore ?? 0 });
      case 'contest': return t.lines.contest;
      case 'coaching': return t.lines.coaching({ time });
      case 'premium_table': return t.lines.premium({ time });
      case 'data_upload': return t.lines.dataUpload({ day: view.dayOfMonth ?? 0, time });
      default: return t.lines.now;
    }
  };

  return (
    <div className="flex flex-col gap-3" data-notification-status={status}>
      <StatusCard
        status={status}
        locked={locked}
        turning={turning}
        onTurnOn={() => void turnOn()}
        onInstall={() => setInstallOpen(true)}
        browserLink={typeof window === 'undefined' ? null : systemBrowserLink(window.location.href, device?.device ?? 'other')}
      />
      {locked && <p className="px-1 text-sm text-muted">{t.readOnly}</p>}
      <section aria-label={t.switchesLabel} className={cn('rounded-lg bg-card px-3.5 py-1', !active && 'opacity-[0.45]')} data-switches="">
        {state.switches.map((view) => (
          <SwitchRow
            key={view.code}
            id={`push-${view.code}`}
            label={t.switches[view.code]}
            line={lineOf(view)}
            checked={view.on}
            disabled={!active || locked || saving !== null}
            onChange={(next) => void save(view.code, next)}
          />
        ))}
      </section>
      <section className={cn('rounded-lg bg-card px-3.5 py-1', !active && 'opacity-[0.45]')} data-quiet-hours="">
        <SwitchRow
          id="push-quiet"
          label={t.quiet}
          line={state.quietHours.from && state.quietHours.until
            ? t.quietLine({ from: clockIn(state.quietHours.from, language), until: clockIn(state.quietHours.until, language) })
            : ''}
          checked={state.quietHours.on}
          disabled={!active || locked || saving !== null}
          onChange={(next) => void save('quiet', next)}
        />
      </section>
      <InstallSheet open={installOpen} onClose={() => setInstallOpen(false)} onToast={show} />
      <Toast toast={toast} />
    </div>
  );
}

function SwitchRow({
  id, label, line, checked, disabled, onChange,
}: { id: string; label: string; line: string; checked: boolean; disabled: boolean; onChange: (next: boolean) => void }) {
  const lineId = useId();
  return (
    <div className="flex min-h-[52px] items-center gap-2.5 border-t border-divider py-1.5 first:border-t-0" data-switch-row={id}>
      <div className="min-w-0 flex-1">
        <p className="text-md font-semibold text-ink" aria-hidden="true">{label}</p>
        {line && <p id={lineId} className="mt-0.5 text-sm text-muted">{line}</p>}
      </div>
      <Switch
        id={id}
        label={label}
        checked={checked}
        disabled={disabled}
        describedBy={line ? lineId : undefined}
        onChange={onChange}
        phoneTarget
        tabletTarget
        className="[&>label]:sr-only"
      />
    </div>
  );
}

function StatusCard({
  status, locked, turning, onTurnOn, onInstall, browserLink,
}: {
  status: NotificationStatus;
  locked: boolean;
  turning: boolean;
  onTurnOn: () => void;
  onInstall: () => void;
  browserLink: string | null;
}) {
  const t = useMessages(pushMessages).page;
  const tInstall = useMessages(pushMessages).install;
  const lock = <PushIcon name="lock" className="inline h-4 w-4 align-[-3px]" />;
  const steps = (items: ReactNode[]) => (
    <ol className="mt-1 flex flex-wrap gap-x-2 text-md leading-relaxed text-ink">
      {items.map((item, i) => (
        <li key={i}>
          <span className="font-semibold">{i + 1}</span> {item}{i < items.length - 1 && <span aria-hidden="true"> ·</span>}
        </li>
      ))}
    </ol>
  );

  if (status === 'on') {
    return (
      <div role="status" className="flex items-center gap-2 rounded-lg bg-pill-green px-3.5 py-3 text-md font-bold text-pill-green-ink" data-status-card="on">
        <PushIcon name="check" />
        {t.on}
      </div>
    );
  }
  if (status === 'blocked') {
    return (
      <div role="status" className="rounded-lg bg-pill-red px-3.5 py-3" data-status-card="blocked">
        <p className="text-lg font-bold text-pill-red-ink">{t.blocked}</p>
        <p className="mt-2.5 text-sm font-bold text-muted">{t.android}</p>
        {steps([t.androidStep1({ lock }), t.androidStep2({}), t.androidStep3({})])}
        <p className="mt-2.5 text-sm font-bold text-muted">{t.iphone}</p>
        {steps([t.iphoneStep1({}), t.iphoneStep2({}), t.iphoneStep3({}), t.iphoneStep4])}
      </div>
    );
  }
  if (status === 'not-yet') {
    return (
      <div className="rounded-lg bg-card px-3.5 py-3" data-status-card="not-yet">
        <p className="text-lg font-bold text-ink">{t.notYet}</p>
        {!locked && (
          <Button className="mt-3 min-h-[52px] w-full" onClick={onTurnOn} disabled={turning}>
            {turning ? t.turningOn : t.turnOn}
          </Button>
        )}
      </div>
    );
  }
  if (status === 'ios-install') {
    return (
      <div className="rounded-lg bg-card px-3.5 py-3" data-status-card="ios-install">
        <p className="text-lg font-bold text-ink">{t.iosFirst}</p>
        {!locked && <Button className="mt-3 min-h-[52px] w-full" onClick={onInstall}>{tInstall.cardTitle}</Button>}
      </div>
    );
  }
  if (status === 'in-app') {
    return (
      <div className="rounded-lg bg-card px-3.5 py-3 text-center" data-status-card="in-app">
        <p className="text-xl font-extrabold text-navy">{tInstall.openInBrowserTitle}</p>
        {browserLink && (
          <a href={browserLink} className={buttonClass('primary', 'mt-3 min-h-[52px] w-full')}>
            {tInstall.openInBrowserButton}
          </a>
        )}
        <p className="mt-3 text-sm text-muted">{tInstall.openInBrowserManual}</p>
      </div>
    );
  }
  return (
    <div role="status" className="rounded-lg bg-card px-3.5 py-3 text-md font-semibold text-ink" data-status-card={status}>
      {status === 'push-off' ? t.pushOff : t.unsupported}
    </div>
  );
}
