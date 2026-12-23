import { api } from './api-client';

/**
 * **Install on the phone and notifications** (P19.41; ADR-0300; the 26 Nov report's R11, R12; UI-262 (26 Nov);
 * *Push*). The server owns what is sent, when and to whom; this file owns what one
 * browser knows about itself — what kind of device it is, whether it runs from the Home Screen, what the browser's
 * permission says, and how many times it has been asked — and the API calls that keep its subscription.
 */

/** The switches in *Profil › Notifikasi* (`PUSH_SWITCHES`), in the server's order. */
export type PushSwitch =
  | 'morning' | 'evening' | 'schedule' | 'agency_update' | 'requests' | 'contest'
  | 'team' | 'coaching' | 'survey' | 'premium_table' | 'data_upload';

export interface PushSwitchView {
  code: PushSwitch;
  on: boolean;
  /** The office time it is sent, `HH:MM`. */
  at: string | null;
  dayOfMonth: number | null;
  minutesBefore: number | null;
}

export interface PushDeviceView {
  subscribed: boolean;
  askedCount: number;
  nextAskAt: string | null;
  neverAsk: boolean;
}

/** `GET /notifications/push`. */
export interface PushState {
  push: 'on' | 'off';
  publicKey: string | null;
  member: boolean;
  switches: PushSwitchView[];
  quietHours: { on: boolean; from: string; until: string };
  device: PushDeviceView | null;
}

/**
 * **The ask's numbers, mirrored** — `PUSH_ASK` in the backend's `domain/constants/push.ts` (metrics §B.57), which
 * `push.spec.ts` reads from disk and fails the day the two differ (invariant §7). Mirrored because the install card and
 * the ask are decided on the device before, or without, any answer from the API.
 */
export const PUSH_ASK = {
  LATER_DAYS: 7,
  MAX_ASKS: 3,
  BLOCKED_CARD_DAYS: 30,
  INSTALL_LATER_DAYS: 7,
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;

// --- The API -------------------------------------------------------------------------------------------------------

export function readPushState(deviceId?: string | null): Promise<PushState> {
  return api<PushState>(`/notifications/push${deviceId ? `?device=${encodeURIComponent(deviceId)}` : ''}`);
}

export function savePushSettings(body: { switches?: Partial<Record<PushSwitch, boolean>>; quietHours?: boolean }): Promise<PushState> {
  return api<PushState>('/notifications/push/settings', { method: 'PUT', body });
}

export interface SubscribeBody {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  platform: DeviceKind;
  standalone: boolean;
  askedCount: number;
  nextAskAt: string | null;
  neverAsk: boolean;
  confirm: boolean;
}

/**
 * **This device stopped** — `DELETE /notifications/push/devices/:deviceId` (`turned_off`): the browser's permission is no
 * longer *Izinkan* while the server still holds the device, or the person signs out (a shared phone must not keep
 * receiving the last person's notices). The browser's own subscription is dropped too. Never fails its caller: a device
 * that cannot reach the API is ended by the push service's next *gone*.
 */
export async function endThisDevice(): Promise<void> {
  if (typeof window === 'undefined') return;
  // Started before anything is awaited, so it carries the session's token even when a sign-out clears it next.
  const { deviceId } = readDeviceMemory();
  const ended = api<PushDeviceView>(`/notifications/push/devices/${encodeURIComponent(deviceId)}`, { method: 'DELETE' })
    .catch(() => undefined);
  try {
    const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('/') : undefined;
    const subscription = await registration?.pushManager?.getSubscription();
    await subscription?.unsubscribe();
  } catch {
    // The browser's half is best effort; the server's is what stops the sending.
  }
  await ended;
}

const OPENED_KEY = 'ab.push.opened';

/**
 * **The app started on this device** — `PUT /notifications/push/devices/:deviceId/opened`: from the Home Screen icon or a
 * tab, and what stands between it and notifications. What *Home screen* and *Notifikasi* on the KPM Overview count. Told
 * once per membership and office day, and again when any of it changes; a failure is forgotten and told the next time.
 */
export async function tellOpened(membershipId: string, now = new Date()): Promise<void> {
  if (typeof window === 'undefined') return;
  const { deviceId, askedCount, neverAsk } = readDeviceMemory();
  const body = {
    platform: deviceKindOf(navigator.userAgent, navigator.maxTouchPoints), standalone: isStandalone(),
    permission: browserPermission(), askedCount: Math.min(askedCount, PUSH_ASK.MAX_ASKS), neverAsk,
  };
  const told = JSON.stringify([membershipId, deviceId, now.toISOString().slice(0, 10), body]);
  try {
    if (window.localStorage.getItem(OPENED_KEY) === told) return;
  } catch {
    // Storage that cannot be read: told again, which changes nothing but the time.
  }
  try {
    await api<void>(`/notifications/push/devices/${encodeURIComponent(deviceId)}/opened`, { method: 'PUT', body });
    window.localStorage.setItem(OPENED_KEY, told);
  } catch {
    // Never the reader's to see: the next opening tells it.
  }
}

// --- The device ----------------------------------------------------------------------------------------------------

/** R12's device table: Android, iPhone/iPad, a laptop, or something else. */
export type DeviceKind = 'android' | 'ios' | 'desktop' | 'other';

/**
 * **What kind of device this is**, from the browser's own description. An iPad on iPadOS 13+ says *Macintosh* and is
 * told apart by its touch points.
 */
export function deviceKindOf(userAgent: string, maxTouchPoints = 0): DeviceKind {
  if (/iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(userAgent)) return 'android';
  if (/Windows|Macintosh|X11|CrOS|Linux/i.test(userAgent)) return 'desktop';
  return 'other';
}

/** An iPad: the Share button is at the top on an iPad, at the bottom on an iPhone. */
export function isIpad(userAgent: string, maxTouchPoints = 0): boolean {
  return /iPad/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);
}

/** **An app's own browser** (R11, R12; Case 15): WhatsApp, Instagram, Facebook, LINE, TikTok — where nothing installs. */
export function inAppBrowserOf(userAgent: string): 'whatsapp' | 'instagram' | 'facebook' | 'line' | 'tiktok' | null {
  if (/WhatsApp/i.test(userAgent)) return 'whatsapp';
  if (/Instagram/i.test(userAgent)) return 'instagram';
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(userAgent)) return 'facebook';
  if (/\bLine\//i.test(userAgent)) return 'line';
  if (/musical_ly|BytedanceWebview|TikTok/i.test(userAgent)) return 'tiktok';
  return null;
}

/** Opened from the Home Screen icon: no browser bars (R11: *"hidden when already running standalone"*). */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const media = typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
  return media || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Whether this browser can receive a push at all: a service worker, the Push API and the Notification API. */
export function pushSupported(): boolean {
  return typeof window !== 'undefined'
    && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export type Permission = 'default' | 'granted' | 'denied' | 'unsupported';

/** The browser's permission, read first, always (R12). */
export function browserPermission(): Permission {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission as Permission;
}

/**
 * **The link that opens this page in the system browser** (R11: *"a button that opens the system browser where
 * possible"*): Chrome's intent on Android, Safari's scheme on an iPhone; `null` where there is none — the card's second
 * line says how by hand.
 */
export function systemBrowserLink(href: string, device: DeviceKind): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  const rest = `${url.host}${url.pathname}${url.search}`;
  if (device === 'android') return `intent://${rest}#Intent;scheme=https;package=com.android.chrome;end`;
  if (device === 'ios') return `x-safari-https://${rest}`;
  return null;
}

// --- What this device remembers ------------------------------------------------------------------------------------

/** R12: *"Store per device: asked_count, next_ask_at, never_ask"*. */
export interface AskState {
  askedCount: number;
  nextAskAt: string | null;
  neverAsk: boolean;
}

/** Everything one browser keeps, in its own storage. */
export interface DeviceMemory extends AskState {
  /** This device's id, made once: the subscription's key on the server. */
  deviceId: string;
  /** The red *Notifikasi mati* card stays away until then (R12 E: once in 30 days). */
  blockedHiddenUntil: string | null;
  /** *Nanti saja* on *Instal aplikasi di HP* (R11: 7 days). */
  installHiddenUntil: string | null;
  /**
   * **The install sheet that opened by itself on opening** (P19.45-T1 AC-1; ADR-0305): not again by itself until then —
   * seven days from when it was shown, the card's own wait (`INSTALL_LATER_DAYS`). The card and *Profil*'s row stay.
   */
  installPopupUntil: string | null;
}

const STORAGE_KEY = 'ab.push.device';

function newDeviceId(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * A new device's id, made once per page session: storage that throws (a private window, a full disk) cannot keep it, and
 * a new id on every read would tell the server a new device each time the tab comes back.
 */
let sessionDeviceId: string | null = null;

/**
 * **This device's memory** — in `localStorage`, every read and write in a `try`: a private window or blocked storage
 * reads as a device never asked, and a write that fails is forgotten. A subscription mirrors the ask's three on the
 * server (R12) once one exists.
 */
export function readDeviceMemory(): DeviceMemory {
  sessionDeviceId ??= newDeviceId();
  const fresh: DeviceMemory = {
    deviceId: sessionDeviceId,
    askedCount: 0,
    nextAskAt: null,
    neverAsk: false,
    blockedHiddenUntil: null,
    installHiddenUntil: null,
    installPopupUntil: null,
  };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      writeDeviceMemory(fresh);
      return fresh;
    }
    const stored = JSON.parse(raw) as Partial<DeviceMemory>;
    return {
      deviceId: typeof stored.deviceId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(stored.deviceId) ? stored.deviceId : fresh.deviceId,
      askedCount: Number.isInteger(stored.askedCount) ? Math.max(0, stored.askedCount as number) : 0,
      nextAskAt: typeof stored.nextAskAt === 'string' ? stored.nextAskAt : null,
      neverAsk: stored.neverAsk === true,
      blockedHiddenUntil: typeof stored.blockedHiddenUntil === 'string' ? stored.blockedHiddenUntil : null,
      installHiddenUntil: typeof stored.installHiddenUntil === 'string' ? stored.installHiddenUntil : null,
      installPopupUntil: typeof stored.installPopupUntil === 'string' ? stored.installPopupUntil : null,
    };
  } catch {
    return fresh;
  }
}

export function writeDeviceMemory(memory: DeviceMemory): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(memory));
  } catch {
    // A device that cannot remember is asked again next time, which is the honest fallback.
  }
}

/** Change what this device remembers, and say what it remembers now. */
export function rememberOnDevice(change: Partial<DeviceMemory>): DeviceMemory {
  const next = { ...readDeviceMemory(), ...change };
  writeDeviceMemory(next);
  return next;
}

export const laterFrom = (now: Date, days: number) => new Date(now.getTime() + days * DAY_MS).toISOString();
const passed = (until: string | null, now: Date) => until === null || Date.parse(until) <= now.getTime();

// --- What Home shows (R11, R12 situations A–E) ---------------------------------------------------------------------

/** A card Home may show for this device, besides the sheet. */
export type PhoneCard = 'install' | 'ios-install-first' | 'open-in-browser' | 'blocked';

/** R12's situations, and the states before any: push off, an iPhone in Safari, an app's own browser, no push here. */
export type Situation = 'A' | 'B' | 'C' | 'D' | 'E' | 'ios-safari' | 'in-app' | 'push-off' | 'unsupported' | 'support-session';

export interface Decision {
  situation: Situation;
  /** The sheet *Nyalakan notifikasi?*, and whether it offers *Jangan tanya lagi* (from the second time). */
  sheet: null | { offerNever: boolean };
  cards: PhoneCard[];
}

export interface DecisionInput {
  pushOn: boolean;
  supported: boolean;
  permission: Permission;
  device: DeviceKind;
  standalone: boolean;
  inApp: boolean;
  /** A support session looks and never asks: the operator's browser is not the member's. */
  supportSession: boolean;
  memory: AskState & Pick<DeviceMemory, 'blockedHiddenUntil' | 'installHiddenUntil'>;
  now: Date;
}

/**
 * **What Home shows this device** (R11; R12, *Per situation*; stop motion sections A–H; Cases 15–22) — a pure function,
 * so every situation is a unit test:
 *
 * - **An app's own browser** (Case 15): *Buka di Chrome atau Safari*, never an install card, never asked.
 * - **The install card** in a phone's browser tab, hidden when running from the Home Screen and for seven days after
 *   *Nanti saja*. **An iPhone in Safari is never asked** (impossible there); its card reads *Mau dapat pengingat? ·
 *   Instal aplikasi di HP dulu* (Case 17) while push is on. A laptop gets no install card: *di HP* (OD-590).
 * - **B** — allowed: never asked again. **E** — blocked: the red card, at most once in 30 days.
 * - **D** — *Jangan tanya lagi*: never again. **C** — *Nanti saja*: again after seven days, three times in all, with
 *   *Jangan tanya lagi* from the second. **A** — never asked: the sheet, after Home has loaded.
 */
export function decide(input: DecisionInput): Decision {
  const { memory, now } = input;
  const phone = input.device === 'android' || input.device === 'ios';
  if (input.inApp) return { situation: 'in-app', sheet: null, cards: ['open-in-browser'] };

  const cards: PhoneCard[] = [];
  const installHidden = !passed(memory.installHiddenUntil, now);
  if (phone && !input.standalone && !installHidden) {
    cards.push(input.device === 'ios' && input.pushOn && !input.supportSession ? 'ios-install-first' : 'install');
  }
  if (input.supportSession) return { situation: 'support-session', sheet: null, cards };
  if (!input.pushOn) return { situation: 'push-off', sheet: null, cards };
  if (input.device === 'ios' && !input.standalone) return { situation: 'ios-safari', sheet: null, cards };
  if (!input.supported || input.permission === 'unsupported') return { situation: 'unsupported', sheet: null, cards };
  if (input.permission === 'granted') return { situation: 'B', sheet: null, cards };
  if (input.permission === 'denied') {
    return { situation: 'E', sheet: null, cards: passed(memory.blockedHiddenUntil, now) ? [...cards, 'blocked'] : cards };
  }
  if (memory.neverAsk) return { situation: 'D', sheet: null, cards };
  if (memory.askedCount >= PUSH_ASK.MAX_ASKS || !passed(memory.nextAskAt, now)) return { situation: 'C', sheet: null, cards };
  return { situation: memory.askedCount === 0 ? 'A' : 'C', sheet: { offerNever: memory.askedCount >= 1 }, cards };
}

// --- On opening (P19.45-T1; ADR-0305; OD-617) ---------------------------------------------------------------------

/**
 * A popup that opens by itself when the app is opened: ***Instal aplikasi di HP*** (the install sheet), its form inside
 * an app's own browser ***Buka di Chrome atau Safari***, and the ask ***Nyalakan notifikasi?***.
 */
export type OpeningPopup = 'install' | 'open-in-browser' | 'ask';

export interface OpeningInput {
  /** `decide`'s answer for this device: the ask is its `sheet`. */
  decision: Decision;
  device: DeviceKind;
  standalone: boolean;
  inApp: boolean;
  supportSession: boolean;
  /**
   * The browser has offered its own install window (`beforeinstallprompt`, kept by `public/install-prompt.js`) — on
   * Android, the sign the app can be installed and is not yet: no offer, no install popup (the card stays).
   */
  installOffered: boolean;
  memory: Pick<DeviceMemory, 'installHiddenUntil' | 'installPopupUntil'>;
  /** A popup already opened by itself in this browser session: the app's opening has had its popups. */
  openedThisSession: boolean;
  now: Date;
}

/**
 * **The popups that open by themselves when the app is opened, in their order** (P19.45-T1; OD-617, ADR-0305) — a pure
 * function, so each device is a unit test. *"Opening"* is the first Home of a browser session that has anything to
 * show; the component shows them **one at a time** — the next only once the one before has closed:
 *
 * 1. **The install sheet**, on a phone where AgencyBoost is not the installed app: an iPhone's or an iPad's browser; an
 *    Android browser that has offered its install window; *Buka di Chrome atau Safari* in WhatsApp, Instagram or Facebook.
 *    Not while the card was put away (*Nanti saja*), nor within seven days of the last time it opened by itself. Never
 *    on a laptop (OD-590), never from the Home Screen, never in a support session.
 * 2. **The ask**, wherever `decide` gives a sheet (situations A and C) — never on an iPhone in Safari, never in an app's
 *    own browser, under 19.41's caps.
 */
export function openingPopups(input: OpeningInput): OpeningPopup[] {
  if (input.openedThisSession || input.supportSession) return [];
  const { memory, now } = input;
  const popups: OpeningPopup[] = [];
  const phone = input.device === 'android' || input.device === 'ios';
  const waiting = !passed(memory.installHiddenUntil, now) || !passed(memory.installPopupUntil, now);
  if (phone && !input.standalone && !waiting) {
    if (input.inApp) popups.push('open-in-browser');
    else if (input.device === 'ios' || input.installOffered) popups.push('install');
  }
  if (input.decision.sheet) popups.push('ask');
  return popups;
}

const OPENING_KEY = 'ab.push.opening';

/** Whether this browser session's opening has had its popups: `sessionStorage`, so a new tab or a new launch is a new opening. */
export function openedThisSession(): boolean {
  try {
    return window.sessionStorage.getItem(OPENING_KEY) === '1';
  } catch {
    return false;
  }
}

/** This session's opening has shown a popup: none opens by itself again until the app is opened anew. */
export function markOpened(): void {
  try {
    window.sessionStorage.setItem(OPENING_KEY, '1');
  } catch {
    // A browser that cannot remember asks within the caps of each popup, which is the honest fallback.
  }
}

// --- Subscribing ---------------------------------------------------------------------------------------------------

/** The service worker that shows a push and opens its page on a tap (`public/sw.js`). */
export const SERVICE_WORKER_URL = '/sw.js';

/** base64url → the bytes `applicationServerKey` takes. */
export function keyBytes(base64url: string): Uint8Array {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64url.length / 4) * 4, '=');
  const raw = atob(base64);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function base64url(buffer: ArrayBuffer | null): string {
  if (!buffer) return '';
  let raw = '';
  for (const byte of new Uint8Array(buffer)) raw += String.fromCharCode(byte);
  return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export interface SubscribeOptions {
  publicKey: string;
  device: DeviceKind;
  standalone: boolean;
  memory: DeviceMemory;
  /** Send the confirmation push (R12) — after the system prompt was answered *Izinkan*. */
  confirm: boolean;
}

/**
 * **Subscribe this device and keep it on the server**: the service worker registered, the browser's subscription made
 * with the API's key (or the one it has), then `PUT /notifications/push/devices/:deviceId`. Needs permission granted.
 */
export async function subscribeThisDevice(options: SubscribeOptions): Promise<PushDeviceView> {
  const registration = await navigator.serviceWorker.register(SERVICE_WORKER_URL, { scope: '/' });
  await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription()
    ?? await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(options.publicKey) as BufferSource,
    });
  const body: SubscribeBody = {
    endpoint: subscription.endpoint,
    keys: { p256dh: base64url(subscription.getKey('p256dh')), auth: base64url(subscription.getKey('auth')) },
    platform: options.device,
    standalone: options.standalone,
    askedCount: Math.min(options.memory.askedCount, PUSH_ASK.MAX_ASKS),
    nextAskAt: options.memory.nextAskAt,
    neverAsk: options.memory.neverAsk,
    confirm: options.confirm,
  };
  return api<PushDeviceView>(`/notifications/push/devices/${encodeURIComponent(options.memory.deviceId)}`, { method: 'PUT', body });
}

/** **Ask the browser** — its own prompt — and say what it answered. */
export async function askBrowser(): Promise<Permission> {
  if (!('Notification' in window)) return 'unsupported';
  return (await Notification.requestPermission()) as Permission;
}

/** This device, as the screens need it: read once per mount. */
export interface ThisDevice {
  device: DeviceKind;
  ipad: boolean;
  standalone: boolean;
  inApp: boolean;
  supported: boolean;
  permission: Permission;
}

export function readThisDevice(): ThisDevice {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const touch = typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints ?? 0;
  return {
    device: deviceKindOf(ua, touch),
    ipad: isIpad(ua, touch),
    standalone: isStandalone(),
    inApp: inAppBrowserOf(ua) !== null,
    supported: pushSupported(),
    permission: browserPermission(),
  };
}

// --- The install prompt (R11, Android and laptops) -----------------------------------------------------------------

/** What `beforeinstallprompt` hands over: the browser's own install window, kept for *Instal*. */
export interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** The offer `public/install-prompt.js` kept, or `null` where the browser made none. */
export function installPrompt(): InstallPrompt | null {
  if (typeof window === 'undefined') return null;
  return (window as Window & { __abInstallPrompt?: InstallPrompt | null }).__abInstallPrompt ?? null;
}

export function forgetInstallPrompt(): void {
  if (typeof window !== 'undefined') (window as Window & { __abInstallPrompt?: InstallPrompt | null }).__abInstallPrompt = null;
}
