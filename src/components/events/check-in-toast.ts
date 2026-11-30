import { messagesIn } from '@/i18n/catalogue';
import type { Language } from '@/i18n/language';
import { checkInMessages } from '@/i18n/messages/check-in';
import type { CheckInResult } from '@/lib/event-check-in';
import { formatOfficeTime, OFFICE_TIME_ZONE } from '@/lib/format';

/**
 * **The toast a check-in ends with** (R9 §1: *"Check-in berhasil · 09.05 · +5 poin"*): the time in the office's zone,
 * and the points **only as the server gives them** — the ledger's `points` (+5), or `null` when nothing was earned, so
 * nothing says a number nobody has earned (OD-526).
 *
 * *In a module of its own since 2026-11-30 (the bundle):* Home's event card says it, and took it from `check-in-scan.tsx`
 * — the camera overlay it loads only on *Scan QR*. `check-in-scan.tsx` re-exports it.
 */
export function checkInToast(result: Pick<CheckInResult, 'checkedInAt' | 'points' | 'already'>, figures: Language): string {
  const t = messagesIn(checkInMessages, figures);
  const time = formatOfficeTime(result.checkedInAt, OFFICE_TIME_ZONE, figures);
  if (result.already) return t.already({ time });
  return result.points ? `${t.success({ time })} · ${t.points({ n: result.points })}` : t.success({ time });
}
