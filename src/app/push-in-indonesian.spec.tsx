import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhoneAppCards } from '@/components/push/phone-app-cards';
import { pushMessages } from '@/i18n/messages/push';
import { englishOnly, englishShown } from '@test/english-left';
import { makeMe, renderInIndonesian, stubFetch } from '@test/harness';
import NotificationSettingsPage from './profile/notifications/page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/profile/notifications',
  useSearchParams: () => new URLSearchParams(),
}));

const ENGLISH = englishOnly(pushMessages);
const ME = makeMe({ permissions: ['notification:read_inbox', 'notification_preference:manage', 'push_subscription:manage'] });
const STATE = {
  push: 'on', publicKey: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', member: true,
  switches: [
    { code: 'morning', on: true, at: '07:30', dayOfMonth: null, minutesBefore: null },
    { code: 'evening', on: true, at: '20:00', dayOfMonth: null, minutesBefore: null },
    { code: 'schedule', on: true, at: null, dayOfMonth: null, minutesBefore: 30 },
    { code: 'agency_update', on: true, at: null, dayOfMonth: null, minutesBefore: null },
    { code: 'requests', on: true, at: null, dayOfMonth: null, minutesBefore: null },
    { code: 'contest', on: false, at: '10:00', dayOfMonth: null, minutesBefore: null },
    { code: 'team', on: true, at: '20:30', dayOfMonth: null, minutesBefore: null },
    { code: 'coaching', on: true, at: '08:00', dayOfMonth: null, minutesBefore: null },
    { code: 'survey', on: true, at: null, dayOfMonth: null, minutesBefore: null },
    { code: 'premium_table', on: true, at: '08:00', dayOfMonth: null, minutesBefore: null },
    { code: 'data_upload', on: true, at: '09:00', dayOfMonth: 5, minutesBefore: null },
  ],
  quietHours: { on: true, from: '21:00', until: '07:00' },
  device: { subscribed: false, askedCount: 0, nextAskAt: null, neverAsk: false },
};

function android(permission: NotificationPermission) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36');
  vi.stubGlobal('Notification', { permission, requestPermission: vi.fn(async () => permission) });
  vi.stubGlobal('PushManager', function PushManager() {});
  Object.defineProperty(navigator, 'serviceWorker', { value: { register: vi.fn(), ready: Promise.resolve({}) }, configurable: true });
}

/**
 * **Install and notifications in Indonesian** (P19.41; ADR-0179 §7): *Profil › Notifikasi* and Home's cards with the
 * sheet, read in ID mode — the stop motion's words, and no English message of the area left on the screen.
 */
describe('P19.41 install and notifications in Indonesian', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.localStorage.clear();
    window.sessionStorage.clear();
    (window as unknown as { __abInstallPrompt: unknown }).__abInstallPrompt = null;
  });

  it('/profile/notifications', async () => {
    android('default');
    stubFetch({ 'GET /notifications/push': { body: STATE } });
    renderInIndonesian(<NotificationSettingsPage />, { me: ME });
    expect(await screen.findByText('Notifikasi belum aktif')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nyalakan notifikasi' })).toBeInTheDocument();
    expect(screen.getByText('Tgl 5, 09.00')).toBeInTheDocument();
    expect(screen.getByText('21.00 – 07.00')).toBeInTheDocument();
    expect(englishShown(document.body, ENGLISH)).toEqual([]);
  });

  it('/profile/notifications, blocked', async () => {
    android('denied');
    stubFetch({ 'GET /notifications/push': { body: STATE } });
    renderInIndonesian(<NotificationSettingsPage />, { me: ME });
    expect(await screen.findByText('Notifikasi diblokir')).toBeInTheDocument();
    expect(englishShown(document.body, ENGLISH)).toEqual([]);
  });

  it('Home’s install card and Nyalakan notifikasi?', async () => {
    android('default');
    stubFetch({ 'GET /notifications/push': { body: STATE } });
    renderInIndonesian(<PhoneAppCards ready />, { me: ME });
    expect(await screen.findByRole('dialog', { name: 'Nyalakan notifikasi?' })).toBeInTheDocument();
    expect(screen.getByText('Buka lebih cepat')).toBeInTheDocument();
    expect(englishShown(document.body, ENGLISH)).toEqual([]);
  });

  it('P19.45 the install sheet on opening, before the ask', async () => {
    android('default');
    (window as unknown as { __abInstallPrompt: unknown }).__abInstallPrompt = {
      prompt: vi.fn(async () => undefined), userChoice: Promise.resolve({ outcome: 'dismissed' }),
    };
    stubFetch({ 'GET /notifications/push': { body: STATE } });
    renderInIndonesian(<PhoneAppCards ready />, { me: ME });
    expect(await screen.findByRole('dialog', { name: 'Instal aplikasi di HP' })).toHaveTextContent('Ketuk Instal lagi di jendela HP');
    expect(screen.queryByRole('dialog', { name: 'Nyalakan notifikasi?' })).not.toBeInTheDocument();
    expect(englishShown(document.body, ENGLISH)).toEqual([]);
  });

  it('P19.45 Buka di Chrome atau Safari on opening, inside WhatsApp', async () => {
    android('default');
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36 WhatsApp/2.24');
    stubFetch({ 'GET /notifications/push': { body: STATE } });
    renderInIndonesian(<PhoneAppCards ready />, { me: ME });
    const popup = await screen.findByRole('dialog', { name: 'Buka di Chrome atau Safari' });
    expect(popup).toHaveTextContent('Atau ⋮ › Buka di browser');
    expect(englishShown(document.body, ENGLISH)).toEqual([]);
  });
});
