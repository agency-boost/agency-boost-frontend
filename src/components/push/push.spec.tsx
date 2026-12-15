import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { InLanguage, makeMe, renderWithSession, stubFetch } from '@test/harness';
import NotificationSettingsPage from '@/app/profile/notifications/page';
import { readDeviceMemory, rememberOnDevice, type PushState } from '@/lib/push';
import { useSignOut } from '@/lib/use-sign-out';
import { InstallSheet } from './install-sheet';
import { PhoneAppCards } from './phone-app-cards';
import { ProfilePhoneRows } from './profile-rows';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/profile/notifications',
  useSearchParams: () => new URLSearchParams(),
}));

/** axe, as the other specs run it: jsdom computes no colour, so contrast is the token spec's (`a11y.spec.tsx`). */
const violations = async (node: Element) =>
  (await axe(node, { rules: { 'color-contrast': { enabled: false } } })).violations.map((v) => v.id);

const UA = {
  android: 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  whatsapp: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 WhatsApp/2.24',
};
const KEY = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';

const sw = (code: string, on = true, extra: Record<string, unknown> = {}) => ({ code, on, at: null, dayOfMonth: null, minutesBefore: null, ...extra });
const STATE = (over: Partial<PushState> = {}): PushState => ({
  push: 'on',
  publicKey: KEY,
  member: true,
  switches: [
    sw('morning', true, { at: '07:30' }), sw('evening', true, { at: '20:00' }), sw('schedule', true, { minutesBefore: 30 }),
    sw('agency_update'), sw('requests'), sw('contest', false, { at: '10:00' }), sw('coaching', true, { at: '08:00' }),
    sw('survey'), sw('premium_table', true, { at: '08:00' }),
  ] as PushState['switches'],
  quietHours: { on: true, from: '21:00', until: '07:00' },
  device: { subscribed: false, askedCount: 0, nextAskAt: null, neverAsk: false },
  ...over,
});

/** A browser: its description, its permission, and whether it runs from the Home Screen. */
function browser(ua: string, permission: NotificationPermission | 'none' = 'default', standalone = false) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua);
  Object.defineProperty(navigator, 'standalone', { value: standalone, configurable: true });
  const subscription = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
    getKey: (name: string) => new Uint8Array(name === 'p256dh' ? 65 : 16).fill(4).buffer,
  };
  const registration = { pushManager: { getSubscription: vi.fn(async () => null), subscribe: vi.fn(async () => subscription) } };
  Object.defineProperty(navigator, 'serviceWorker', {
    value: { register: vi.fn(async () => registration), ready: Promise.resolve(registration) }, configurable: true,
  });
  if (permission === 'none') {
    vi.stubGlobal('Notification', undefined);
    Reflect.deleteProperty(window, 'Notification');
  } else {
    const fake = { permission, requestPermission: vi.fn(async () => fake.answer), answer: 'granted' as NotificationPermission };
    vi.stubGlobal('Notification', fake);
    vi.stubGlobal('PushManager', function PushManager() {});
    return { notification: fake, registration };
  }
  return { notification: null, registration };
}

const asAgent = makeMe({ permissions: ['notification:read_inbox', 'notification_preference:manage', 'push_subscription:manage', 'profile:read_self'] });

function home(ready = true) {
  return renderWithSession(<InLanguage language="id"><PhoneAppCards ready={ready} /></InLanguage>, { me: asAgent });
}

/** The browser offered its install window (`public/install-prompt.js` keeps it), answered as `outcome` when shown. */
function offerInstall(outcome: 'accepted' | 'dismissed' = 'dismissed') {
  const prompt = vi.fn(async () => undefined);
  (window as unknown as { __abInstallPrompt: unknown }).__abInstallPrompt = { prompt, userChoice: Promise.resolve({ outcome }) };
  return prompt;
}

describe('P19.41 Home’s phone cards and the ask (R11, R12; Cases 15–22)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    (window as unknown as { __abInstallPrompt: unknown }).__abInstallPrompt = null;
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('A — Android in Chrome: the install card, and once Home has loaded the sheet: 07.30 · 20.00 · Langsung (Case 16)', async () => {
    browser(UA.android);
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home();
    expect(await screen.findByRole('region', { name: 'Instal aplikasi di HP' })).toHaveTextContent('Buka lebih cepat');
    const sheet = await screen.findByRole('dialog', { name: 'Nyalakan notifikasi?' });
    expect(within(sheet).getByText('07.30')).toBeInTheDocument();
    expect(within(sheet).getByText('Jadwal & aksi hari ini')).toBeInTheDocument();
    expect(within(sheet).getByText('20.00')).toBeInTheDocument();
    expect(within(sheet).getByText('Langsung')).toBeInTheDocument();
    expect(within(sheet).getByText('Agency Update')).toBeInTheDocument();
    expect(within(sheet).queryByText('Jangan tanya lagi')).not.toBeInTheDocument();
    expect(readDeviceMemory().askedCount).toBe(1);
  });

  it('never asks before Home has loaded', async () => {
    browser(UA.android);
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home(false);
    await screen.findByRole('region', { name: 'Instal aplikasi di HP' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('A → Izinkan → the browser’s prompt → subscribed, with the confirmation push asked for (R12)', async () => {
    const { notification } = browser(UA.android);
    const fetch = stubFetch({
      'GET /notifications/push': { body: STATE() },
      'PUT /notifications/push/devices/': { body: { subscribed: true, askedCount: 1, nextAskAt: null, neverAsk: false } },
    });
    home();
    fireEvent.click(await screen.findByRole('button', { name: 'Izinkan notifikasi' }));
    expect(await screen.findByText('Notifikasi aktif')).toBeInTheDocument();
    expect(notification!.requestPermission).toHaveBeenCalledOnce();
    const put = fetch.calls.find((c) => c.init.method === 'PUT')!;
    expect(put.url).toContain(`/notifications/push/devices/${readDeviceMemory().deviceId}`);
    expect(JSON.parse(String(put.init.body))).toMatchObject({
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc', platform: 'android', standalone: false, confirm: true, askedCount: 1,
    });
  });

  it('C — Nanti saja: “Oke, kami tanya lagi 7 hari lagi”, and nothing for seven days', async () => {
    browser(UA.android);
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home();
    const sheet = await screen.findByRole('dialog', { name: 'Nyalakan notifikasi?' });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Nanti saja' }));
    expect(await screen.findByText('Oke, kami tanya lagi 7 hari lagi')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // The install card is another Nanti saja, and stays.
    expect(screen.getByRole('region', { name: 'Instal aplikasi di HP' })).toBeInTheDocument();
    const memory = readDeviceMemory();
    expect(Date.parse(memory.nextAskAt!) - Date.now()).toBeGreaterThan(6.9 * 24 * 3600 * 1000);
  });

  it('C — the second time the sheet offers Jangan tanya lagi; D — tapped, never again (Case 20)', async () => {
    browser(UA.android);
    rememberOnDevice({ askedCount: 1, nextAskAt: new Date(Date.now() - 1000).toISOString() });
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home();
    fireEvent.click(await screen.findByRole('button', { name: 'Jangan tanya lagi' }));
    expect(await screen.findByText('Tidak akan ditanya lagi · bisa nyalakan di Profil')).toBeInTheDocument();
    expect(readDeviceMemory()).toMatchObject({ neverAsk: true, askedCount: 2 });
  });

  it('E — refused in the browser’s prompt: “Notifikasi mati · nyalakan di Profil”', async () => {
    const { notification } = browser(UA.android);
    notification!.answer = 'denied';
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home();
    fireEvent.click(await screen.findByRole('button', { name: 'Izinkan notifikasi' }));
    expect(await screen.findByText('Notifikasi mati · nyalakan di Profil')).toBeInTheDocument();
    expect(readDeviceMemory().blockedHiddenUntil).not.toBeNull();
  });

  it('E — blocked earlier: the red card, ✕ hides it, and it is remembered for thirty days (Case 22)', async () => {
    browser(UA.android, 'denied', true);
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home();
    const card = await screen.findByRole('region', { name: 'Notifikasi mati' });
    expect(within(card).getByRole('link', { name: 'Nyalakan' })).toHaveAttribute('href', '/profile/notifications');
    await waitFor(() => expect(readDeviceMemory().blockedHiddenUntil).not.toBeNull());
    fireEvent.click(within(card).getByRole('button', { name: 'Sembunyikan 30 hari' }));
    expect(screen.queryByRole('region', { name: 'Notifikasi mati' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('B — allowed, and the server lost this device: kept again without asking (Case 19)', async () => {
    const { notification } = browser(UA.android, 'granted', true);
    const fetch = stubFetch({
      'GET /notifications/push': { body: STATE() },
      'PUT /notifications/push/devices/': { body: { subscribed: true, askedCount: 0, nextAskAt: null, neverAsk: false } },
    });
    home();
    await waitFor(() => expect(fetch.calls.some((c) => c.init.method === 'PUT')).toBe(true));
    expect(JSON.parse(String(fetch.calls.find((c) => c.init.method === 'PUT')!.init.body)).confirm).toBe(false);
    expect(notification!.requestPermission).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('allowed once, turned off in the phone’s settings since: the device is ended on the server too (turned_off)', async () => {
    browser(UA.android, 'denied', true);
    const fetch = stubFetch({
      'GET /notifications/push': { body: STATE({ device: { subscribed: true, askedCount: 1, nextAskAt: null, neverAsk: false } }) },
      'DELETE /notifications/push/devices/': { body: { subscribed: false, askedCount: 0, nextAskAt: null, neverAsk: false } },
    });
    home();
    await waitFor(() => expect(fetch.calls.some((c) => c.init.method === 'DELETE')).toBe(true));
    expect(fetch.calls.find((c) => c.init.method === 'DELETE')!.url).toContain(`/notifications/push/devices/${readDeviceMemory().deviceId}`);
  });

  it('Case 17 — iPhone in Safari: never asked; “Mau dapat pengingat? · Instal aplikasi di HP dulu”; Instal → Mulai → the hint at Share', async () => {
    browser(UA.iphone, 'none');
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home();
    const card = await screen.findByRole('region', { name: 'Mau dapat pengingat?' });
    expect(card).toHaveTextContent('Instal aplikasi di HP dulu');
    // fix-brand-colors: the card is the KPM's secondary, so Instal is the action colour — the primary vanished on a red one.
    expect(within(card).getByRole('button', { name: 'Instal' })).toHaveClass('bg-action-on-secondary', 'text-action-on-secondary-contrast');
    // P19.45: the install sheet has opened by itself; closed, it is Nanti saja, and the ask never follows in Safari.
    const opened = await screen.findByRole('dialog', { name: 'Instal aplikasi di HP' });
    fireEvent.click(within(opened).getByRole('button', { name: 'Tutup' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('dialog', { name: 'Nyalakan notifikasi?' })).not.toBeInTheDocument();
    fireEvent.click(within(card).getByRole('button', { name: 'Instal' }));
    const sheet = await screen.findByRole('dialog', { name: 'Instal aplikasi di HP' });
    const rows = within(sheet).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Ketuk Bagikan di bawah');
    expect(rows[1]).toHaveTextContent('Ketuk Tambahkan ke Layar Utama › Tambah');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Mulai' }));
    await waitFor(() => expect(document.querySelector('[data-share-hint="bottom"]')).toHaveTextContent('Ketuk Bagikan'));
  });

  it('Case 15 — inside WhatsApp: Buka di Chrome atau Safari with Chrome’s intent; no install card, never asked', async () => {
    browser(UA.whatsapp);
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home();
    const card = await screen.findByRole('region', { name: 'Buka di Chrome atau Safari' });
    expect(within(card).getByRole('link', { name: 'Buka di browser' }).getAttribute('href')).toMatch(/^intent:\/\/.*package=com\.android\.chrome;end$/);
    expect(card).toHaveTextContent('Atau ⋮ › Buka di browser');
    expect(screen.queryByRole('region', { name: 'Instal aplikasi di HP' })).not.toBeInTheDocument();
    // P19.45-T1 AC-1: on opening, the install popup's form there — the same words and link — and never the ask.
    const popup = await screen.findByRole('dialog', { name: 'Buka di Chrome atau Safari' });
    expect(popup).toHaveTextContent('untuk instal aplikasi di HP');
    expect(within(popup).getByRole('link', { name: 'Buka di browser' }).getAttribute('href')).toMatch(/^intent:\/\//);
    fireEvent.click(within(popup).getByRole('button', { name: 'Tutup' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(readDeviceMemory().installPopupUntil).not.toBeNull();
    expect(readDeviceMemory().askedCount).toBe(0);
  });

  it('R11 — Nanti saja on the install card hides it seven days', async () => {
    browser(UA.android, 'granted');
    stubFetch({ 'GET /notifications/push': { body: STATE({ device: { subscribed: true, askedCount: 0, nextAskAt: null, neverAsk: false } }) } });
    home();
    const card = await screen.findByRole('region', { name: 'Instal aplikasi di HP' });
    fireEvent.click(within(card).getByRole('button', { name: 'Nanti saja' }));
    expect(screen.queryByRole('region', { name: 'Instal aplikasi di HP' })).not.toBeInTheDocument();
    expect(readDeviceMemory().installHiddenUntil).not.toBeNull();
  });

  it('OD-499 — push off: the install card alone, nothing asked; a support session is never asked', async () => {
    browser(UA.android);
    stubFetch({ 'GET /notifications/push': { body: STATE({ push: 'off', publicKey: null }) } });
    home();
    await screen.findByRole('region', { name: 'Instal aplikasi di HP' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    cleanup();
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    renderWithSession(<PhoneAppCards ready />, { me: makeMe({ isImpersonating: true, impersonationReadOnly: true }) });
    await screen.findByRole('region', { name: 'Install the app on your phone' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('the install sheet on Android: Instal opens the browser’s own install window; with none kept, says where its menu does it', async () => {
    browser(UA.android);
    const prompt = vi.fn(async () => undefined);
    (window as unknown as { __abInstallPrompt: unknown }).__abInstallPrompt = { prompt, userChoice: Promise.resolve({ outcome: 'accepted' }) };
    const onToast = vi.fn();
    const onClose = vi.fn();
    renderWithSession(<InLanguage language="id"><InstallSheet open onClose={onClose} onToast={onToast} /></InLanguage>, { me: asAgent });
    const sheet = await screen.findByRole('dialog', { name: 'Instal aplikasi di HP' });
    expect(within(sheet).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['1Ketuk Instal di bawah', '2Ketuk Instal lagi di jendela HP']);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Instal' }));
    await waitFor(() => expect(onToast).toHaveBeenCalledWith('Terinstal. Buka dari ikon di layar utama HP.'));
    expect(prompt).toHaveBeenCalledOnce();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Instal' }));
    await waitFor(() => expect(onToast).toHaveBeenLastCalledWith('Buka menu browser ⋮ lalu ketuk Instal aplikasi.'));
  });

  it('signing out ends this device’s subscription first — a shared phone stops getting the last person’s notices', async () => {
    browser(UA.android, 'granted', true);
    const fetch = stubFetch({ 'DELETE /notifications/push/devices/': { body: { subscribed: false, askedCount: 0, nextAskAt: null, neverAsk: false } } });
    function Probe() {
      const { signOut } = useSignOut();
      return <button type="button" onClick={() => void signOut()}>Keluar</button>;
    }
    const { session } = renderWithSession(<Probe />, { me: asAgent });
    fireEvent.click(screen.getByRole('button', { name: 'Keluar' }));
    await waitFor(() => expect(session.signOut).toHaveBeenCalledOnce());
    expect(fetch.calls.find((c) => c.init.method === 'DELETE')!.url).toContain(`/notifications/push/devices/${readDeviceMemory().deviceId}`);
  });

  it('axe: the cards and the sheet', async () => {
    browser(UA.android);
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    const { container } = home();
    await screen.findByRole('dialog', { name: 'Nyalakan notifikasi?' });
    expect(await violations(container)).toEqual([]);
    expect(await violations(document.body)).toEqual([]);
  });
});

const UA_LAPTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0';

/**
 * **The two popups when the app opens** (P19.45-T1 AC-1 to AC-4; OD-617; ADR-0305; the owner, 1 Dec 08.29; stop motion
 * 4, *"Pertama buka aplikasi … setelah Home terbuka"*): install first, then the ask, never both on screen, each under its
 * own caps — per device.
 */
describe('P19.45 the two popups when the app opens (OD-617)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    (window as unknown as { __abInstallPrompt: unknown }).__abInstallPrompt = null;
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.querySelectorAll('[data-other-dialog]').forEach((node) => node.remove());
  });

  it('Android in Chrome: Instal aplikasi di HP first, alone; closed, then Nyalakan notifikasi? — never both at once (AC-3)', async () => {
    browser(UA.android);
    offerInstall();
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home();
    const install = await screen.findByRole('dialog', { name: 'Instal aplikasi di HP' });
    expect(within(install).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['1Ketuk Instal di bawah', '2Ketuk Instal lagi di jendela HP']);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(readDeviceMemory()).toMatchObject({ askedCount: 0 });
    expect(Date.parse(readDeviceMemory().installPopupUntil!) - Date.now()).toBeGreaterThan(6.9 * 24 * 3600 * 1000);
    // The Home card stays behind it: the way back (AC-1).
    expect(screen.getByRole('region', { name: 'Instal aplikasi di HP' })).toBeInTheDocument();
    fireEvent.click(within(install).getByRole('button', { name: 'Tutup' }));
    const ask = await screen.findByRole('dialog', { name: 'Nyalakan notifikasi?' });
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(within(ask).getByText('07.30')).toBeInTheDocument();
    expect(readDeviceMemory().askedCount).toBe(1);
  });

  it('Android: Instal in the popup → the browser’s window → installed — the ask waits for the installed app (stop motion F → A)', async () => {
    browser(UA.android);
    const prompt = offerInstall('accepted');
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home();
    const install = await screen.findByRole('dialog', { name: 'Instal aplikasi di HP' });
    fireEvent.click(within(install).getByRole('button', { name: 'Instal' }));
    expect(await screen.findByText('Terinstal. Buka dari ikon di layar utama HP.')).toBeInTheDocument();
    expect(prompt).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(readDeviceMemory().askedCount).toBe(0);
  });

  it('Android: the browser’s window dismissed — the ask follows, as after Nanti saja', async () => {
    browser(UA.android);
    offerInstall('dismissed');
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home();
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Instal aplikasi di HP' })).getByRole('button', { name: 'Instal' }));
    expect(await screen.findByRole('dialog', { name: 'Nyalakan notifikasi?' })).toBeInTheDocument();
  });

  it('the iPhone opened from its icon: no install sheet, and asked — situation A (AC-3)', async () => {
    browser(UA.iphone, 'default', true);
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home();
    expect(await screen.findByRole('dialog', { name: 'Nyalakan notifikasi?' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Instal aplikasi di HP' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Mau dapat pengingat?' })).not.toBeInTheDocument();
    expect(readDeviceMemory().installPopupUntil).toBeNull();
  });

  it('a laptop: no install sheet and no card (OD-590); the ask, a centred popup, once (AC-3)', async () => {
    browser(UA_LAPTOP);
    offerInstall();
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home();
    const ask = await screen.findByRole('dialog', { name: 'Nyalakan notifikasi?' });
    expect(within(ask).getByRole('button', { name: 'Izinkan notifikasi' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Instal aplikasi di HP' })).not.toBeInTheDocument();
    expect(document.querySelector('[data-phone-card]')).toBeNull();
  });

  it('waits while another dialog is up — the welcome tour, the tier celebration — and opens once it has gone', async () => {
    browser(UA.android);
    offerInstall();
    const other = document.createElement('div');
    other.setAttribute('role', 'dialog');
    other.setAttribute('aria-modal', 'true');
    other.setAttribute('data-other-dialog', '');
    document.body.appendChild(other);
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home();
    await screen.findByRole('region', { name: 'Instal aplikasi di HP' });
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    expect(screen.queryByRole('dialog', { name: 'Instal aplikasi di HP' })).not.toBeInTheDocument();
    expect(readDeviceMemory().installPopupUntil).toBeNull();
    other.remove();
    expect(await screen.findByRole('dialog', { name: 'Instal aplikasi di HP' })).toBeInTheDocument();
  });

  it('once a session: Home again in the same session opens nothing by itself; the card still offers it', async () => {
    browser(UA.android);
    offerInstall();
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home();
    await screen.findByRole('dialog', { name: 'Instal aplikasi di HP' });
    cleanup();
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home();
    const card = await screen.findByRole('region', { name: 'Instal aplikasi di HP' });
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(within(card).getByRole('button', { name: 'Instal' }));
    expect(await screen.findByRole('dialog', { name: 'Instal aplikasi di HP' })).toBeInTheDocument();
  });

  it('the next opening within seven days: no install sheet by itself — the ask, under its own caps (AC-1, AC-2)', async () => {
    browser(UA.android);
    offerInstall();
    rememberOnDevice({ installPopupUntil: new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString() });
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home();
    expect(await screen.findByRole('dialog', { name: 'Nyalakan notifikasi?' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Instal aplikasi di HP' })).not.toBeInTheDocument();
  });

  it('never before Home has loaded, nor while the welcome popup is up (ready false)', async () => {
    browser(UA.iphone, 'none');
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home(false);
    await screen.findByRole('region', { name: 'Mau dapat pengingat?' });
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem('ab.push.opening')).toBeNull();
  });

  it('English: Install the app on your phone, then Turn on notifications?', async () => {
    browser(UA.android);
    offerInstall();
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    renderWithSession(<InLanguage language="en"><PhoneAppCards ready /></InLanguage>, { me: asAgent });
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Install the app on your phone' })).getByRole('button', { name: 'Close' }));
    expect(await screen.findByRole('dialog', { name: 'Turn on notifications?' })).toBeInTheDocument();
  });

  it('axe: the install popup, and Buka di Chrome atau Safari', async () => {
    browser(UA.android);
    offerInstall();
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home();
    await screen.findByRole('dialog', { name: 'Instal aplikasi di HP' });
    expect(await violations(document.body)).toEqual([]);
    cleanup();
    window.sessionStorage.clear();
    window.localStorage.clear();
    browser(UA.whatsapp);
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    home();
    await screen.findByRole('dialog', { name: 'Buka di Chrome atau Safari' });
    expect(await violations(document.body)).toEqual([]);
  });
});

describe('P19.41 Profil › Notifikasi (R12; Cases 19, 21)', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const page = (me = asAgent) => renderWithSession(<InLanguage language="id"><NotificationSettingsPage /></InLanguage>, { me });

  it('B — Notifikasi aktif; each switch with its time; a switch saves at once (Tersimpan)', async () => {
    browser(UA.android, 'granted', true);
    const fetch = stubFetch({
      'GET /notifications/push': { body: STATE({ device: { subscribed: true, askedCount: 0, nextAskAt: null, neverAsk: false } }) },
      'PUT /notifications/push/settings': ({ body }) => ({ body: STATE({ switches: STATE().switches.map((s) => (s.code === 'evening' ? { ...s, on: (body as { switches: { evening: boolean } }).switches.evening } : s)) }) }),
    });
    page();
    expect(await screen.findByText('Notifikasi aktif')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Ringkasan pagi' })).toBeChecked();
    expect(screen.getByText('20.00 · jika belum isi')).toBeInTheDocument();
    expect(screen.getByText('30 menit sebelum')).toBeInTheDocument();
    expect(screen.getByText('Maks. 1× sehari')).toBeInTheDocument();
    expect(screen.getByText('21.00 – 07.00')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Kontes & streak' })).not.toBeChecked();
    fireEvent.click(screen.getByRole('switch', { name: 'Isi aktivitas' }));
    expect(await screen.findByText('Tersimpan')).toBeInTheDocument();
    const put = fetch.calls.find((c) => c.url.includes('/settings'))!;
    expect(JSON.parse(String(put.init.body))).toEqual({ switches: { evening: false } });
    expect(screen.getByRole('switch', { name: 'Isi aktivitas' })).not.toBeChecked();
  });

  it('Case 21 — Notifikasi belum aktif → Nyalakan notifikasi → the prompt → Notifikasi aktif, whatever the sheet was told', async () => {
    browser(UA.android, 'default', true);
    rememberOnDevice({ neverAsk: true });
    stubFetch({
      'GET /notifications/push': { body: STATE() },
      'PUT /notifications/push/devices/': { body: { subscribed: true, askedCount: 0, nextAskAt: null, neverAsk: true } },
    });
    page();
    expect(await screen.findByText('Notifikasi belum aktif')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Ringkasan pagi' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Nyalakan notifikasi' }));
    expect(await screen.findByText('Notifikasi aktif')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Ringkasan pagi' })).toBeEnabled());
  });

  it('E — blocked: the steps on Android and iPhone; allowed in the phone’s settings, it turns green by itself (Case 19)', async () => {
    const { notification } = browser(UA.android, 'denied', true);
    const fetch = stubFetch({
      'GET /notifications/push': { body: STATE() },
      'PUT /notifications/push/devices/': { body: { subscribed: true, askedCount: 0, nextAskAt: null, neverAsk: false } },
    });
    page();
    const card = await screen.findByText('Notifikasi diblokir');
    const box = card.closest('[data-status-card]') as HTMLElement;
    expect(box).toHaveTextContent('Android (Chrome)');
    expect(box).toHaveTextContent('1 Ketuk di atas ·2 Notifikasi ·3 Izinkan');
    expect(box).toHaveTextContent('1 Setelan ·2 Notifikasi ·3 AgencyBoost ·4 Nyalakan');
    expect(within(box).getAllByRole('listitem')).toHaveLength(7);
    notification!.permission = 'granted';
    fireEvent(document, new Event('visibilitychange'));
    expect(await screen.findByText('Notifikasi aktif')).toBeInTheDocument();
    await waitFor(() => expect(fetch.calls.some((c) => c.init.method === 'PUT')).toBe(true));
  });

  /*
   * *Changed 2026-11-30 (the walk of Phases 19.32–19.41, finding 10):* the line read *"Notifikasi belum dinyalakan untuk
   * aplikasi ini."* — as if the reader had to switch something on, with nothing to tap. It says now that phone
   * notifications are not available yet and that the app's own still arrive: nothing for them to do.
   */
  it('OD-499 — push not switched on: one line saying there is nothing to do, the switches read and do not move', async () => {
    browser(UA.android, 'default', true);
    stubFetch({ 'GET /notifications/push': { body: STATE({ push: 'off', publicKey: null }) } });
    page();
    const line = await screen.findByText('Notifikasi ke HP belum tersedia. Notifikasi di dalam aplikasi tetap masuk seperti biasa.');
    expect(line).toHaveAttribute('role', 'status');
    expect(screen.queryByText(/belum dinyalakan/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nyalakan notifikasi' })).not.toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Isi aktivitas' })).toBeDisabled();
  });

  it('the API unread: push reads as off, and the quiet hours print no times of their own (invariant §7)', async () => {
    browser(UA.android, 'default', true);
    stubFetch({
      'GET /notifications/push': {
        status: 500, body: { error: { code: 'INTERNAL_ERROR', message: 'Terjadi kesalahan.', requestId: 'r-1' } },
      },
    });
    page();
    expect(await screen.findByText('Notifikasi ke HP belum tersedia. Notifikasi di dalam aplikasi tetap masuk seperti biasa.')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Jam tenang' })).toBeDisabled();
    expect(screen.queryByText(/21\.00/)).not.toBeInTheDocument();
  });

  it('a leader’s Tim belum lapor and the Owner’s Data bulanan are the server’s to list', async () => {
    browser(UA.android, 'granted', true);
    stubFetch({ 'GET /notifications/push': { body: STATE({
      switches: [sw('team', true, { at: '20:30' }), sw('data_upload', true, { at: '09:00', dayOfMonth: 5 })] as PushState['switches'],
      device: { subscribed: true, askedCount: 0, nextAskAt: null, neverAsk: false },
    }) } });
    page();
    expect(await screen.findByRole('switch', { name: 'Tim belum lapor' })).toBeInTheDocument();
    expect(screen.getByText('20.30')).toBeInTheDocument();
    expect(screen.getByText('Tgl 5, 09.00')).toBeInTheDocument();
  });

  it('a support session reads it and changes nothing', async () => {
    browser(UA.android, 'default', true);
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    page(makeMe({ isImpersonating: true, impersonationReadOnly: true, permissions: ['notification:read_inbox'] }));
    expect(await screen.findByText('Notifikasi belum aktif')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nyalakan notifikasi' })).not.toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Survei' })).toBeDisabled();
  });

  it('Profil’s two rows: Instal aplikasi di HP, and Notifikasi with where this device stands', async () => {
    browser(UA.android, 'denied');
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    renderWithSession(<InLanguage language="id"><ProfilePhoneRows /></InLanguage>, { me: asAgent });
    expect(await screen.findByRole('button', { name: 'Instal aplikasi di HP' })).toBeEnabled();
    expect(screen.getByRole('link', { name: /Notifikasi/ })).toHaveAttribute('href', '/profile/notifications');
    expect(screen.getByRole('link', { name: /Notifikasi/ })).toHaveTextContent('Diblokir');
  });

  it('a KPM’s staff admin (ADR-0291 §4): Profil’s two rows, and the three switches the server lists, which save', async () => {
    // The permission review of Phases 19.32–19.41, finding 3: the API grants a staff admin both writes and lists N4, N5, N10.
    browser(UA.android, 'granted', true);
    const staff = makeMe({
      membership: {
        membershipId: 'mem-staff', kpmId: 'kpm-1', orgLevelCode: 'AGENT', hierarchyRole: 'agent', isKpmOwner: false,
        isKpmAdmin: true, status: 'active', directCount: 0, isStaff: true,
      },
      permissions: ['notification:read_inbox', 'notification_preference:manage', 'push_subscription:manage', 'profile:read_self'],
    });
    const three = STATE({
      switches: [sw('agency_update'), sw('requests'), sw('data_upload', true, { at: '09:00', dayOfMonth: 5 })] as PushState['switches'],
      device: { subscribed: true, askedCount: 0, nextAskAt: null, neverAsk: false },
    });
    const fetch = stubFetch({
      'GET /notifications/push': { body: three },
      'PUT /notifications/push/settings': { body: STATE({ ...three, switches: three.switches.map((s) => (s.code === 'requests' ? { ...s, on: false } : s)) }) },
    });
    renderWithSession(<InLanguage language="id"><ProfilePhoneRows /></InLanguage>, { me: staff });
    expect(await screen.findByRole('button', { name: /Instal aplikasi di HP/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Notifikasi/ })).toHaveAttribute('href', '/profile/notifications');
    expect(screen.getByRole('link', { name: /Notifikasi/ })).toHaveTextContent('Aktif');
    cleanup();

    page(staff);
    expect(await screen.findByText('Notifikasi aktif')).toBeInTheDocument();
    for (const name of ['Agency Update', 'Permintaan', 'Data bulanan']) expect(screen.getByRole('switch', { name })).toBeEnabled();
    expect(screen.queryByRole('switch', { name: 'Ringkasan pagi' })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'Isi aktivitas' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'Permintaan' }));
    expect(await screen.findByText('Tersimpan')).toBeInTheDocument();
    const put = fetch.calls.find((c) => c.url.includes('/settings'))!;
    expect(JSON.parse(String(put.init.body))).toEqual({ switches: { requests: false } });
  });

  it('axe: Profil › Notifikasi, on and blocked', async () => {
    browser(UA.android, 'granted', true);
    stubFetch({ 'GET /notifications/push': { body: STATE({ device: { subscribed: true, askedCount: 0, nextAskAt: null, neverAsk: false } }) } });
    const { container } = page();
    await screen.findByText('Notifikasi aktif');
    expect(await violations(container)).toEqual([]);
    cleanup();
    browser(UA.android, 'denied', true);
    stubFetch({ 'GET /notifications/push': { body: STATE() } });
    const blocked = page();
    await screen.findByText('Notifikasi diblokir');
    expect(await violations(blocked.container)).toEqual([]);
  });
});
