'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  askBrowser, browserPermission, endThisDevice, readDeviceMemory, readPushState, readThisDevice, rememberOnDevice, subscribeThisDevice,
  type DeviceMemory, type Permission, type PushState, type ThisDevice,
} from '@/lib/push';
import { useSession } from '@/lib/session';

/** What *Izinkan* came to: on, refused in the system prompt, the prompt closed, or an error on the way. */
export type TurnOnOutcome = 'on' | 'denied' | 'default' | 'failed';

/**
 * Push as off, where the API could not be read: nothing is asked on a guess, and no quiet hours are invented. Their times
 * are the API's (`PUSH_RULES.QUIET_FROM` / `QUIET_UNTIL`, metrics §B.57; invariant §7), so unread, the row prints none.
 */
const UNREAD: PushState = {
  push: 'off', publicKey: null, member: false, switches: [], quietHours: { on: true, from: '', until: '' }, device: null,
};

/**
 * **This device and push, for a screen** (P19.41-T2): what the device is and what its browser's permission says — read
 * after mount, never on the server, so the first paint matches the prerender — what it remembers, and the API's state
 * for it (`GET /notifications/push?device=`). The permission is read again when the page comes back into view and when
 * the browser says it changed, so *Profil › Notifikasi* turns green by itself once allowed in the phone's settings
 * (R12 E).
 *
 * `turnOn` asks the browser, then subscribes and tells the API, with the confirmation push (R12). A support session is
 * never offered it: the operator's browser is not the member's.
 */
export function usePush() {
  const { me } = useSession();
  const [device, setDevice] = useState<ThisDevice | null>(null);
  const [memory, setMemory] = useState<DeviceMemory | null>(null);
  const [state, setState] = useState<PushState | null>(null);
  const [permission, setPermission] = useState<Permission>('default');
  const supportSession = me?.isImpersonating === true;
  const signedIn = me !== null && me !== undefined;

  useEffect(() => {
    if (!signedIn) return undefined;
    let live = true;
    const here = readThisDevice();
    const remembered = readDeviceMemory();
    setDevice(here);
    setPermission(here.permission);
    setMemory(remembered);
    readPushState(remembered.deviceId)
      .then((answer) => { if (live) setState(answer); })
      .catch(() => { if (live) setState(UNREAD); });
    return () => { live = false; };
  }, [signedIn]);

  // The permission, read again: back from the phone's settings, or told by the browser (R12 E: "turns green by itself").
  useEffect(() => {
    const again = () => setPermission(browserPermission());
    document.addEventListener('visibilitychange', again);
    window.addEventListener('focus', again);
    let status: PermissionStatus | null = null;
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions.query({ name: 'notifications' as PermissionName })
        .then((answer) => { status = answer; answer.onchange = again; })
        .catch(() => undefined);
    }
    return () => {
      document.removeEventListener('visibilitychange', again);
      window.removeEventListener('focus', again);
      if (status) status.onchange = null;
    };
  }, []);

  // Allowed once, not any more (turned off in the phone's settings) while the server still holds this device: ended
  // there too (`turned_off`), so nothing is sent to a device that will not show it.
  const revoked = permission !== 'granted' && permission !== 'unsupported' && state?.device?.subscribed === true && !supportSession;
  useEffect(() => {
    if (!revoked) return;
    void endThisDevice().then(() => setState((current) => (current?.device ? { ...current, device: { ...current.device, subscribed: false } } : current)));
  }, [revoked]);

  const remember = useCallback((change: Partial<DeviceMemory>) => {
    setMemory(rememberOnDevice(change));
  }, []);

  /** Subscribe without asking — the permission is granted already (situation B, a device the server lost). */
  const resubscribe = useCallback(async (confirm: boolean): Promise<boolean> => {
    if (!state?.publicKey || !device || supportSession) return false;
    try {
      const saved = await subscribeThisDevice({
        publicKey: state.publicKey, device: device.device, standalone: device.standalone, memory: readDeviceMemory(), confirm,
      });
      setState((current) => (current ? { ...current, device: saved } : current));
      return true;
    } catch {
      return false;
    }
  }, [state?.publicKey, device, supportSession]);

  const turnOn = useCallback(async (): Promise<TurnOnOutcome> => {
    if (supportSession) return 'failed';
    const answer = await askBrowser().catch(() => 'default' as const);
    setPermission(answer);
    if (answer === 'denied') return 'denied';
    if (answer !== 'granted') return answer === 'unsupported' ? 'failed' : 'default';
    return (await resubscribe(true)) ? 'on' : 'failed';
  }, [supportSession, resubscribe]);

  return { device, memory, state, setState, permission, supportSession, remember, turnOn, resubscribe };
}
