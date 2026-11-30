import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBanner } from './field';

/**
 * **`ErrorBanner`, every screen's one way to say a failure** (P18.9-T4 AC-10, ADR-0176 §10; UI-032): its sentence alone,
 * a server's as much as one the browser detected — since P19.32-T1 AC-3 (ADR-0291 §2; UI-220) — its code to the console.
 */
describe('P18.9-T4 AC-10 ErrorBanner', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each(['NETWORK', 'UNEXPECTED', 'CONFIG', 'FILE_UNREADABLE'])(
    'P18.9-T4 AC-10 draws %s as its sentence alone and logs the code once', (code) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { rerender } = render(<ErrorBanner code={code} message="Something you can act on." requestId="unknown" />);
      const alert = screen.getByRole('alert');
      expect(alert).toHaveTextContent(/^Something you can act on\.$/);
      expect(alert.querySelectorAll('p')).toHaveLength(1);
      expect(warn).toHaveBeenCalledWith(`[${code}] Something you can act on.`);
      // A re-render of the same failure is not a second one.
      rerender(<ErrorBanner code={code} message="Something you can act on." requestId="unknown" />);
      expect(warn).toHaveBeenCalledTimes(1);
    },
  );

  it('P19.32-T1 AC-3 draws a server’s failure as its sentence alone too: its code and request id to the console and the data attributes', () => {
    // UI-220 (24 Nov): *"no error code string is rendered anywhere in the UI (log them only)"*.
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(<ErrorBanner code="PERM_OWNER_ONLY" message="Only this office’s Owner can do that." requestId="r-1" />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/^Only this office’s Owner can do that\.$/);
    expect(alert).not.toHaveTextContent('PERM_OWNER_ONLY');
    expect(alert).toHaveAttribute('data-error-code', 'PERM_OWNER_ONLY');
    expect(alert).toHaveAttribute('data-request-id', 'r-1');
    expect(warn).toHaveBeenCalledWith('[PERM_OWNER_ONLY · r-1] Only this office’s Owner can do that.');
  });

  it('P19.32-T1 AC-3 never draws AUTH_TOKEN_INVALID, ORG_INVITE_EXPIRED or any code where no request id came', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    for (const code of ['AUTH_TOKEN_INVALID', 'ORG_INVITE_EXPIRED', 'INTERNAL_ERROR']) {
      const { unmount } = render(<ErrorBanner code={code} message="Something went wrong. Please try again." requestId="unknown" />);
      const alert = screen.getByRole('alert');
      expect(alert).toHaveTextContent(/^Something went wrong\. Please try again\.$/);
      expect(alert).not.toHaveAttribute('data-request-id');
      unmount();
    }
  });
});
