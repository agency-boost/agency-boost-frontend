import { waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeMe, renderWithSession, stubFetch } from '@test/harness';
import { tellOpened } from '@/lib/push';
import { DeviceOpened } from './device-opened';

const opened = (stub: ReturnType<typeof stubFetch>) => stub.calls.filter((c) => /\/push\/devices\/[^/]+\/opened$/.test(c.url));
/** Any device's address: the id is the device's own, random. */
const stubbed = () => {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    return new Response(null, { status: 204 });
  }));
  return { calls } as unknown as ReturnType<typeof stubFetch>;
};

/** What *Home screen* and *Notifikasi* on the KPM Overview read (17 December 2026). */
describe('DeviceOpened', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('tells the API this device was opened: its kind, whether from the icon, and the ask’s state', async () => {
    const stub = stubbed();
    renderWithSession(<DeviceOpened />, { me: makeMe() });
    await waitFor(() => expect(opened(stub)).toHaveLength(1));
    const { init } = opened(stub)[0];
    expect(init.method).toBe('PUT');
    expect(Object.keys(JSON.parse(String(init.body))).sort()).toEqual(['askedCount', 'neverAsk', 'permission', 'platform', 'standalone']);
  });

  it('says the same thing once a day, and again the next', async () => {
    const stub = stubbed();
    await tellOpened('mem-1', new Date('2026-12-17T02:00:00Z'));
    await tellOpened('mem-1', new Date('2026-12-17T09:00:00Z'));
    expect(opened(stub)).toHaveLength(1);
    await tellOpened('mem-1', new Date('2026-12-18T02:00:00Z'));
    expect(opened(stub)).toHaveLength(2);
  });

  it('never in a support session: the device is the operator’s', async () => {
    const stub = stubbed();
    renderWithSession(<DeviceOpened />, { me: makeMe({ isImpersonating: true } as never) });
    await Promise.resolve();
    expect(opened(stub)).toEqual([]);
  });
});
