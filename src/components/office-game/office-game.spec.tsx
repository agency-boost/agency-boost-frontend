import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { makeMe, renderInIndonesian, stubFetch } from '@test/harness';
import { myPoints, RECOGNITIONS } from '@test/gamification-fixtures';
import type { OfficeGame } from '@/lib/office-game';
import { scene } from './office-art';
import { OfficeEntryCard } from './office-entry-card';
import { OfficeGameScreen } from './office-game-screen';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/office',
}));

afterEach(() => vi.unstubAllGlobals());

const STAGES = [
  { code: 'KIOS', name: 'Kios', cost: 0 }, { code: 'RUKO', name: 'Ruko', cost: 10 }, { code: 'KANTOR', name: 'Kantor', cost: 40 },
  { code: 'CABANG', name: 'Kantor Cabang', cost: 100 }, { code: 'PUSAT', name: 'Kantor Pusat', cost: 200 },
];
const DECOS = [
  { code: 'papan', name: 'Papan nama', price: 5, min: 1 },
  { code: 'mobil', name: 'Mobil kantor', price: 60, min: 2 },
];

/** Rina's office: Ruko, 120 coins, clean — unless `over` says otherwise. */
function office(over: Partial<OfficeGame> = {}): OfficeGame {
  return {
    year: 2026, started: true, coins: 120, points: 110, stage: 1, best: 1, built: 0, cost: 40, step: 5,
    condition: 'clean', idleDays: 0, daysToDrop: null, dropped: null, owned: [], stages: STAGES, decos: DECOS,
    starter: 10, returnBonus: 5, ...over,
  };
}

const me = makeMe({ permissions: ['gamification:read', 'gamification:acknowledge'] });
const draw = (ui: React.ReactElement) => renderInIndonesian(ui, { me });
const stub = (routes: Record<string, unknown> = {}) => stubFetch({
  '/gamification/me': { body: myPoints() },
  '/gamification/recognitions': { body: RECOGNITIONS },
  ...routes,
} as never);

describe('Kantor Agency Saya (the office game, 24 Dec 2026)', () => {
  it('opens on the intro once a year; Ambil +10 coin & main starts the office', async () => {
    const calls = stub({
      '/gamification/office': { body: office({ started: false, stage: 0, best: 0, cost: 10, coins: 110 }) },
      'POST /gamification/office/start': { body: { ...office({ stage: 0, best: 0, cost: 10 }), used: 0, leveledUp: false } },
    });
    draw(<OfficeGameScreen />);
    const intro = await screen.findByRole('dialog', { name: 'Game baru: bangun kantormu sendiri' });
    await userEvent.click(within(intro).getByRole('button', { name: 'Ambil +10 coin & main' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.calls.some((c) => c.url.endsWith('/gamification/office/start') && c.init.method === 'POST')).toBe(true);
    expect(document.querySelector('[data-office-coins]')).toHaveTextContent('120');
  });

  it('closing the intro leaves the start on the screen, which opens it again', async () => {
    stub({ '/gamification/office': { body: office({ started: false, stage: 0, best: 0, cost: 10, coins: 110 }) } });
    draw(<OfficeGameScreen />);
    await screen.findByRole('dialog', { name: 'Game baru: bangun kantormu sendiri' });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /^Bangun/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ambil +10 coin & main' }));
    expect(await screen.findByRole('dialog', { name: 'Game baru: bangun kantormu sendiri' })).toBeInTheDocument();
  });

  it('shows the stage, its condition and Bangun; a full stage opens the level-up sheet', async () => {
    stub({
      '/gamification/office': { body: office() },
      'POST /gamification/office/build': { body: { ...office({ stage: 2, best: 2, cost: 100, coins: 115 }), used: 5, leveledUp: true } },
    });
    draw(<OfficeGameScreen />);
    expect(await screen.findByRole('heading', { name: 'Ruko' })).toBeInTheDocument();
    expect(screen.getByText('Tahap 2 dari 5')).toBeInTheDocument();
    expect(screen.getByText('Bersih')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Bangun · 5 coin' }));
    expect(await screen.findByRole('dialog', { name: 'Kantormu naik jadi Kantor!' })).toBeInTheDocument();
  });

  it('a broken office says why and locks Bangun', async () => {
    stub({ '/gamification/office': { body: office({ condition: 'broken', idleDays: 9, daysToDrop: 21 }) } });
    draw(<OfficeGameScreen />);
    expect(await screen.findByText('Perlu perbaikan')).toBeInTheDocument();
    expect(screen.getByText(/9 hari tanpa aktivitas: −1 coin per hari dan tombol Bangun terkunci\. 21 hari lagi turun jadi Kios\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Perbaiki dulu dengan catat aktivitas' })).toBeDisabled();
  });

  it('buys what the stage unlocks, and says from which stage the rest can be bought', async () => {
    const calls = stub({
      '/gamification/office': { body: office() },
      'POST /gamification/office/decos': { body: { ...office({ owned: ['papan'], coins: 115 }), used: 0, leveledUp: false } },
    });
    draw(<OfficeGameScreen />);
    await userEvent.click(await screen.findByRole('button', { name: /Mobil kantor/ }));
    expect(screen.getByRole('button', { name: 'Bisa dibeli mulai Kantor' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Nanti saja' }));
    await userEvent.click(screen.getByRole('button', { name: /Papan nama/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Beli · 5 coin' }));
    await waitFor(() => expect(document.querySelector('[data-office-deco="papan"]')).toHaveTextContent('Terpasang'));
    const buy = calls.calls.find((c) => c.url.endsWith('/gamification/office/decos'));
    expect(JSON.parse(String(buy?.init.body))).toEqual({ deco: 'papan' });
  });

  it('has no accessibility violations', async () => {
    stub({ '/gamification/office': { body: office() } });
    const { container } = draw(<OfficeGameScreen />);
    await screen.findByRole('heading', { name: 'Ruko' });
    expect((await axe(container, { rules: { 'color-contrast': { enabled: false } } })).violations).toEqual([]);
  });
});

describe('the GAME card on Home and Pencapaian', () => {
  it('opens /office: the stage, the coins, and Bangun when five wait', async () => {
    stub({ '/gamification/office': { body: office() } });
    draw(<OfficeEntryCard />);
    const card = await screen.findByRole('link', { name: 'Buka Kantor Agency Saya' });
    expect(card).toHaveAttribute('href', '/office');
    expect(card).toHaveTextContent('GAMEKantor Agency SayaRuko · 120 coinBangun');
  });

  it('a dirty office asks for an activity instead', async () => {
    stub({ '/gamification/office': { body: office({ condition: 'dirty', idleDays: 4 }) } });
    draw(<OfficeEntryCard />);
    expect(await screen.findByRole('link', { name: 'Buka Kantor Agency Saya' })).toHaveTextContent('Kantor kotor · catat aktivitas');
  });

  it('draws nothing without gamification:read', () => {
    stub();
    const { container } = renderInIndonesian(<OfficeEntryCard />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('the drawing', () => {
  it('escapes the name on Papan nama, first name only, up to 8 letters', () => {
    const svg = scene({ stage: 1, decos: ['papan'], fx: { tier: 1, streak: 0, star: false }, name: '<b>Bartholomew</b> & co', label: 'x' });
    expect(svg).toContain('&#60;B&#62;BARTH');
    expect(svg).not.toContain('<b>');
  });
});
