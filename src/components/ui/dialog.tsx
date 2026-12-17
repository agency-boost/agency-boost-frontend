'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useMessages } from '@/i18n/language-provider';
import { uiMessages } from '@/i18n/messages/ui';
import { cn } from '@/lib/cn';
import { useScrollLock } from '@/lib/use-scroll-lock';
import { Button } from './field';

/**
 * *Are you sure?* — and nothing else.
 *
 * The prototype built this (the agent-app prototype at `:539-553`, markup `:4669-4677`) **instead of**
 * `window.confirm`, and the reason is in what native confirm does: it is the browser's chrome, not the
 * product's, it cannot be styled or read aloud in the page's own voice, its buttons say OK and Cancel
 * whatever the question was, and on a phone it arrives as a system sheet over the app. We shipped
 * `window.confirm` anyway on the leads screen, twice — so ours was the divergence, not the prototype's.
 *
 * **Confirmations only. There is no `children`.** A message, a Cancel and one confirming button. That
 * restriction is the component's whole design: parity I-21 and I-25 record two *forms* deliberately
 * moved out of modals and onto the page, and a `Dialog` with a content slot is exactly how somebody
 * puts them back without noticing they are undoing a decision.
 *
 * **Focus.** The confirming button takes focus on open, Escape and the backdrop both cancel, and focus
 * returns to whatever had it when the dialog closes — so a refused delete leaves you back on the row's
 * delete button rather than at the top of the page. Tab is trapped between the two buttons, because a
 * modal whose focus escapes into the page behind it is a modal only visually.
 *
 * *Added 2026-11-07 (P19.8-T3 AC-7; MOB UI-169, ADR-0228 §5), both optional, every caller before it unchanged:*
 * **`detail`** — a second, grey line under the question, which then reads bold (*Hapus event ini?* over *Kickoff 2026 ·
 * Rabu, 11 Nov 2026*), the dialog named by the question and described by the line; **`tone="dangerFill"`** — the
 * confirming button filled red with white words, and the two buttons of equal width, as the 7 November mockup's
 * `confirmDel()` draws them.
 */
export function Dialog({
  open,
  message,
  detail,
  note,
  icon,
  confirmLabel,
  cancelLabel,
  tone = 'primary',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  message: string;
  /** A grey line under the question — what it is about (P19.8-T3; MOB UI-169). Given, the question reads bold. */
  detail?: string;
  /** A short green line under `detail` — *Tersimpan otomatis · 14 Des, 15.42* (the analysis' UI-296): words, never a control. */
  note?: ReactNode;
  /** A glyph in a green square over a question with a `detail` — what it opens (the analysis' *Kalkulator alokasi*, UI-296). */
  icon?: ReactNode;
  /** Says what will happen — *Delete lead*, *Discard counts* — never *OK*. */
  confirmLabel: string;
  /** *Cancel* in the reader's language where a caller names nothing else (P18.10-T4). */
  cancelLabel?: string;
  /**
   * `danger` for something that destroys, which the prototype paints quieter, not louder. `dangerFill` where the owner
   * drew it louder: red filled, white words, the two buttons side by side at equal width (MOB UI-169).
   */
  tone?: 'primary' | 'danger' | 'dangerFill';
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useMessages(uiMessages);
  const confirm = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<Element | null>(null);
  const messageId = useId();
  const detailId = useId();
  const filled = tone === 'dangerFill';

  // The page behind holds still while the question is asked — over a drawer or a dialog too, counted.
  useScrollLock(open);

  useEffect(() => {
    if (!open) return;
    returnTo.current = document.activeElement;
    confirm.current?.focus();
    return () => {
      (returnTo.current as HTMLElement | null)?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  const trap = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onCancel();
      return;
    }
    if (e.key !== 'Tab') return;
    const [a, b] = e.shiftKey ? [confirm.current, cancel.current] : [cancel.current, confirm.current];
    if (document.activeElement === b) {
      a?.focus();
      e.preventDefault();
    }
  };

  return createPortal(
    // The backdrop cancels; a click inside the box must not, or dragging to select the message
    // dismisses the question you were reading.
    // Its 20px above becomes the top inset where that is more, so the box never sits under a Home Screen app's clock
    // (staging review, 2026-10-31); its cap is the screen less both.
    //
    // **Over the dialog that asked** (staging review, 2026-10-31: *"di calendar tidak bisa hapus"*): a question asked
    // from a `Modal` — a calendar entry's *Hapus*, a lead sheet's *Hapus tugas* — was drawn where its caller sits in
    // the page, under the modal, which `Modal` draws at the end of `<body>` at the same `z-50`: the backdrop dimmed, the
    // question never showed, and the tap did nothing. So it is drawn at the end of `<body>` too, one step above
    // (`z-[55]`, under the toast's `z-[60]`), and marked a modal root, so a popover that asks `inModal` treats it as
    // its own and not as a click outside.
    <div
      data-modal-root=""
      data-dialog-root=""
      className="fixed inset-0 z-[55] flex items-center justify-center bg-navy/35 p-5 pt-[max(1.25rem,env(safe-area-inset-top))]"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={detail === undefined ? message : undefined}
        aria-labelledby={detail === undefined ? undefined : messageId}
        aria-describedby={detail === undefined ? undefined : detailId}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={trap}
        // Never taller than the screen (P18.8-T1 AC-2): a long question scrolls inside, and the two buttons stay.
        className="flex max-h-[calc(100dvh-1.25rem-max(1.25rem,env(safe-area-inset-top)))] w-full max-w-[22.5rem] flex-col rounded-lg bg-card p-6 shadow-modal"
      >
        {detail === undefined ? (
          <p className="mb-4 min-h-0 overflow-y-auto overscroll-contain text-md leading-relaxed text-navy">{message}</p>
        ) : (
          <div className="mb-4 min-h-0 overflow-y-auto overscroll-contain">
            {icon && <span aria-hidden="true" className="mb-3 flex h-11 w-11 items-center justify-center rounded-row bg-pill-green text-pill-green-ink">{icon}</span>}
            <p id={messageId} className="text-lg font-bold leading-snug text-navy">{message}</p>
            <p id={detailId} className="mt-1.5 break-words text-sm text-muted">{detail}</p>
            {note && <p className="mt-2 flex items-center gap-1.5 text-sm font-bold text-success">{note}</p>}
          </div>
        )}
        <div className={cn('flex shrink-0 gap-2.5', !filled && 'justify-end')}>
          <Button ref={cancel} variant="secondary" onClick={onCancel} className={cn(filled && 'flex-1')}>
            {cancelLabel ?? t.cancel}
          </Button>
          <Button
            ref={confirm}
            variant={filled ? 'secondary' : tone}
            onClick={onConfirm}
            className={cn(filled && 'flex-1 border-alert bg-alert text-white hover:bg-alert/90')}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
