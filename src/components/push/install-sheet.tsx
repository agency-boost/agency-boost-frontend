'use client';

import { useEffect, useState } from 'react';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { Button } from '@/components/ui/field';
import { useMessages } from '@/i18n/language-provider';
import { pushMessages } from '@/i18n/messages/push';
import { cn } from '@/lib/cn';
import { forgetInstallPrompt, installPrompt, readThisDevice } from '@/lib/push';
import { PushIcon } from './push-icons';

/** How long the hint at the Share button stays, unless tapped away. */
const HINT_MS = 10_000;

/**
 * ***Instal aplikasi di HP*, the sheet** (P19.41-T1 AC-1; R11: *"Android and iPhone look the same (owner, 26 Nov)"*; the
 * stop motion's section F): **exactly two numbered rows** and one orange button — only the rows' words and the button
 * differ by device:
 *
 * - **Android and a laptop** — *Ketuk Instal di bawah* · *Ketuk Instal lagi di jendela HP*; **Instal** opens the
 *   browser's own install window (`beforeinstallprompt`, kept by `public/install-prompt.js`). A browser that offered
 *   none (already installed, or one that never offers) gets a toast saying where its own menu does it.
 * - **iPhone and iPad** — *Ketuk Bagikan di bawah* · *Ketuk Tambahkan ke Layar Utama › Tambah*; **Mulai** closes the
 *   sheet and points at Safari's Share button with an animated hint (at the bottom on an iPhone, at the top on an iPad,
 *   whose Share button is there — OD-592).
 *
 * The same sheet from Home's card and from *Profil › Instal aplikasi di HP* — and, since P19.45 (ADR-0305; OD-617),
 * **opening by itself** when the app is opened on a phone where it is not the installed app (`openingPopups`). Closed
 * by its ✕, the backdrop or Escape, it is *Nanti saja*: it opens by itself again seven days on.
 */
export function InstallSheet({
  open, onClose, onToast, onInstalled,
}: {
  open: boolean;
  onClose: () => void;
  onToast: (message: string) => void;
  /** The browser's window was answered *Instal* (P19.45: the ask then waits for the installed app's first opening). */
  onInstalled?: () => void;
}) {
  const t = useMessages(pushMessages).install;
  const [device] = useState(() => readThisDevice());
  const [hint, setHint] = useState(false);
  const ios = device.device === 'ios';
  const rows = ios
    ? [device.ipad ? t.iosRow1Ipad({}) : t.iosRow1({}), t.iosRow2({})]
    : [t.androidRow1({}), t.androidRow2({})];
  const icons = ios ? (['share', 'squarePlus'] as const) : (['download', 'check'] as const);

  useEffect(() => {
    if (!hint) return undefined;
    const timer = window.setTimeout(() => setHint(false), HINT_MS);
    return () => window.clearTimeout(timer);
  }, [hint]);

  const go = async () => {
    if (ios) {
      onClose();
      setHint(true);
      return;
    }
    const offer = installPrompt();
    if (!offer) {
      onToast(t.noPrompt);
      return;
    }
    await offer.prompt();
    const choice = await offer.userChoice.catch(() => ({ outcome: 'dismissed' as const }));
    forgetInstallPrompt();
    if (choice.outcome === 'accepted') onInstalled?.();
    onClose();
    if (choice.outcome === 'accepted') onToast(t.installedToast);
  };

  return (
    <>
      <ResponsiveSheet
        open={open}
        title={t.sheetTitle}
        onClose={onClose}
        footer={(
          <Button className="min-h-[52px] w-full" onClick={() => void go()} data-install-go="">
            {ios ? t.iosButton : t.androidButton}
          </Button>
        )}
      >
        <ol className="flex flex-col" data-install-rows={ios ? 'ios' : 'android'}>
          {rows.map((row, index) => (
            <li key={index} className="flex min-h-[52px] items-center gap-3 border-t border-divider py-2 first:border-t-0">
              <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-bold text-secondary-contrast">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1 text-md text-ink">{row}</span>
              <PushIcon name={icons[index]} className="text-primary-ink" />
            </li>
          ))}
        </ol>
      </ResponsiveSheet>
      {hint && <ShareHint ipad={device.ipad} onClose={() => setHint(false)} />}
    </>
  );
}

/**
 * **The animated hint at Safari's Share button** (R11: *"'Mulai' → closes the sheet and points at the Share button"*): a
 * navy bubble *Ketuk Bagikan* with an arrow that bobs toward the button — still, for a reader who asked for less
 * motion. Tapping it, or ten seconds, puts it away. Announced politely, so a screen reader hears where to tap.
 */
export function ShareHint({ ipad, onClose }: { ipad: boolean; onClose: () => void }) {
  const t = useMessages(pushMessages).install;
  return (
    <div
      role="status"
      aria-live="polite"
      data-share-hint={ipad ? 'top' : 'bottom'}
      className={cn(
        'pointer-events-none fixed inset-x-0 z-50 flex flex-col items-center px-4',
        ipad ? 'top-[max(8px,env(safe-area-inset-top))] items-end' : 'bottom-[max(12px,env(safe-area-inset-bottom))]',
      )}
    >
      {ipad && <PushIcon name="arrowUp" className="mr-6 h-8 w-8 text-primary motion-safe:animate-bounce" />}
      <div className="pointer-events-auto flex min-h-11 items-center gap-2 rounded-pill bg-secondary pl-4 pr-1 text-md font-bold text-secondary-contrast shadow-lg">
        <PushIcon name="share" />
        <span>{t.shareHint}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.shareHintClose}
          className="flex h-11 w-11 items-center justify-center rounded-full"
        >
          <PushIcon name="x" className="h-4 w-4" />
        </button>
      </div>
      {!ipad && <PushIcon name="arrowDown" className="mt-1 h-8 w-8 text-primary motion-safe:animate-bounce" />}
    </div>
  );
}
