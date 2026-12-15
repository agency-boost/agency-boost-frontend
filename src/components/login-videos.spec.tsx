import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { renderWithSession } from '@test/harness';
import { LoginVideoCards, LoginVideoPanel } from './login-videos';

/** A screen `width` wide whose reader asked for less motion or not, as `matchMedia` answers it. */
function screenOf(width: number, { reduced = false } = {}) {
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    media: query,
    matches: query.includes('prefers-reduced-motion') ? reduced
      : query.includes('min-width: 1024px') ? width >= 1024
        : query.includes('max-width: 767.98px') ? width < 768
          : width >= 768 && width < 1024,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })));
}

let play: MockInstance<() => Promise<void>>;
beforeEach(() => {
  play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
    this.dispatchEvent(new Event('play'));
    return Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) {
    this.dispatchEvent(new Event('pause'));
  });
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup(); // unmount first, while the media stubs are still in place
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('LoginVideoCards (below 1024px)', () => {
  it('names the two videos by what they show, no running time, and loads no video before a tap', () => {
    screenOf(375);
    renderWithSession(<LoginVideoCards />);
    expect(screen.getByRole('heading', { level: 2, name: 'New to AgencyBoost?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play video: Growing together as a team' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play video: Arrive with data' })).toBeInTheDocument();
    expect(document.querySelector('video')).toBeNull();
    expect(document.body.textContent).not.toMatch(/\d:\d\d|leader|agent/i);
    // Hidden from 1024px, where the panel shows the videos instead.
    expect(document.querySelector('[data-login-video-cards]')).toHaveClass('lg:hidden');
  });

  it('a tap opens the player with sound and controls; Close and Escape close it and stop the video', async () => {
    screenOf(375);
    renderWithSession(<LoginVideoCards />);
    const card = screen.getByRole('button', { name: 'Play video: Arrive with data' });
    await userEvent.click(card);
    const dialog = screen.getByRole('dialog', { name: 'Arrive with data' });
    const video = dialog.querySelector('video')!;
    expect(video).toHaveAttribute('src', '/videos/login-2.mp4');
    expect(video).toHaveAttribute('controls');
    expect(video.muted).toBe(false);
    expect(play).toHaveBeenCalled();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toHaveFocus();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
    expect(card).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: 'Play video: Growing together as a team' }));
    expect(screen.getByRole('dialog', { name: 'Growing together as a team' }).querySelector('video'))
      .toHaveAttribute('src', '/videos/login-1.mp4');
    // Tab is the browser's own (the video's controls stay reachable); the two edges send focus round.
    const dialog2 = screen.getByRole('dialog');
    const edge = (at: string) => dialog2.querySelector<HTMLElement>(`[data-focus-edge="${at}"]`)!;
    act(() => edge('end').focus());
    expect(within(dialog2).getByRole('button', { name: 'Close' })).toHaveFocus();
    act(() => edge('start').focus());
    expect(dialog2.querySelector('video')).toHaveFocus();
    fireEvent.keyDown(dialog2, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the video under React’s development double run (StrictMode)', async () => {
    screenOf(375);
    renderWithSession(<StrictMode><LoginVideoCards /></StrictMode>);
    await userEvent.click(screen.getByRole('button', { name: 'Play video: Arrive with data' }));
    expect(screen.getByRole('dialog').querySelector('video')).toHaveAttribute('src', '/videos/login-2.mp4');
  });

  it('moves (Boost waving, a pulse on each play button) unless less motion is asked for', () => {
    screenOf(375);
    const { unmount } = renderWithSession(<LoginVideoCards />);
    expect(document.querySelector('[data-boost="phone"]')).toHaveClass('ab-boost-wave');
    expect(document.querySelectorAll('[data-play-pulse]')).toHaveLength(2);
    unmount();

    screenOf(375, { reduced: true });
    renderWithSession(<LoginVideoCards />);
    expect(document.querySelector('[data-boost="phone"]')).not.toHaveClass('ab-boost-wave');
    expect(document.querySelectorAll('[data-play-pulse]')).toHaveLength(0);
  });
});

describe('LoginVideoPanel (from 1024px)', () => {
  it('plays the first video muted and looping, decorative, once the page has loaded', () => {
    screenOf(1280);
    renderWithSession(<LoginVideoPanel />);
    const video = document.querySelector('video')!;
    expect(video).toHaveAttribute('src', '/videos/login-1.mp4');
    expect(video.muted).toBe(true);
    expect(video).toHaveAttribute('loop');
    expect(video).toHaveAttribute('playsinline');
    expect(video).toHaveAttribute('aria-hidden', 'true');
    expect(play).toHaveBeenCalled();
    expect(screen.getByRole('region', { name: 'AgencyBoost introduction videos' })).toHaveClass('hidden', 'lg:flex');
  });

  it('turns the sound on and off, pauses and plays, and switches between the two videos', async () => {
    screenOf(1280);
    renderWithSession(<LoginVideoPanel />);
    await userEvent.click(screen.getByRole('button', { name: 'Turn sound on' }));
    expect(document.querySelector('video')!.muted).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Turn sound off' }));
    expect(document.querySelector('video')!.muted).toBe(true);

    Object.defineProperty(document.querySelector('video')!, 'paused', { configurable: true, value: false });
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();

    const choose = screen.getByRole('group', { name: 'Choose a video' });
    expect(within(choose).getByRole('button', { name: 'Growing together as a team' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(within(choose).getByRole('button', { name: 'Arrive with data' }));
    expect(document.querySelector('video')).toHaveAttribute('src', '/videos/login-2.mp4');
    expect(within(choose).getByRole('button', { name: 'Arrive with data' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('with less motion asked for: the poster and Play video, and nothing loads until it is pressed', async () => {
    screenOf(1280, { reduced: true });
    renderWithSession(<LoginVideoPanel />);
    expect(document.querySelector('video')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Play video' }));
    expect(document.querySelector('video')).toHaveAttribute('src', '/videos/login-1.mp4');
    expect(document.querySelector('video')!.muted).toBe(true);
  });

  it('with Save-Data: no autoplay', () => {
    screenOf(1280);
    Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: true } });
    try {
      renderWithSession(<LoginVideoPanel />);
      expect(document.querySelector('video')).toBeNull();
      expect(screen.getByRole('button', { name: 'Play video' })).toBeInTheDocument();
    } finally {
      // @ts-expect-error -- the stub goes, as jsdom had none
      delete navigator.connection;
    }
  });

  it('below 1024px it draws and loads nothing, not even the poster', () => {
    screenOf(1023);
    const { container } = renderWithSession(<LoginVideoPanel />);
    act(() => undefined);
    expect(document.querySelector('video')).toBeNull();
    expect(document.querySelector('img')).toBeNull();
    expect(container).toBeEmptyDOMElement();
  });
});
