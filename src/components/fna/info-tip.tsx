'use client';

import { useEffect, useId, useRef, type CSSProperties } from 'react';
import { useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { cn } from '@/lib/cn';
import type { FnaWhy } from '@/lib/fna';

/** The popover's widest (P0-8: *"max width 260 px"*) and how far it keeps from the screen's edges and from its ⓘ. */
export const TIP = { MAX_WIDTH: 260, EDGE: 8, GAP: 8, ARROW: 10 } as const;

/**
 * **Where the popover goes** (P0-8 *Position*): below the ⓘ with its arrow pointing up at it; **above** when there is no
 * room before the bottom — the compact bar's top (`[data-flow-bar]`) or the window's — and always `EDGE` px inside the
 * screen's sides. Self-contained — no import, no closure — so the real-Chrome spec runs the very same function in the page
 * (`info-tip.browser.spec.ts`) as the screen does.
 */
export function placeTip(trigger: HTMLElement, tip: HTMLElement, sizes: { maxWidth: number; edge: number; gap: number; arrow: number }): 'below' | 'above' {
  const width = Math.min(sizes.maxWidth, window.innerWidth - 2 * sizes.edge);
  tip.style.width = `${width}px`;
  const r = trigger.getBoundingClientRect();
  const h = tip.getBoundingClientRect().height;
  const bar = document.querySelector('[data-flow-bar] [data-floating-bar-pill]') ?? document.querySelector('[data-flow-bar]');
  const floor = bar ? Math.min(window.innerHeight, bar.getBoundingClientRect().top) - sizes.edge : window.innerHeight - sizes.edge;
  const cx = r.left + r.width / 2;
  const left = Math.max(sizes.edge, Math.min(cx - width / 2, window.innerWidth - width - sizes.edge));
  const below = r.bottom + sizes.gap + h <= floor || r.top - sizes.gap - h < sizes.edge;
  const top = below ? r.bottom + sizes.gap : r.top - sizes.gap - h;
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
  tip.style.setProperty('--tip-arrow-x', `${Math.max(sizes.arrow, Math.min(width - 2 * sizes.arrow, cx - left - sizes.arrow / 2))}px`);
  tip.dataset.side = below ? 'below' : 'above';
  return below ? 'below' : 'above';
}

const canHover = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/**
 * **ⓘ *Cara hitung*** (P19.44-T5 AC-1, AC-2; P0-8 (2 Dec), E1; ADR-0304 §7) — after every number the analysis
 * **calculates**, never one the client typed: a grey outlined circle with *i*, 16px, a 44px tap area; tapped, **a navy
 * popover** — *since 14 Dec (R7, UI-287)* the server's four parts (`why`): the **result** first, a story of one line, the
 * formula in words (dimmed), then in the client's numbers (bold). No *CARA HITUNG* label.
 *
 * - **The top layer, never the page's flow** (the 2 Dec fix: the first version broke the Proteksi sheet): the native
 *   Popover API (`popover="auto"`, opened by `popovertarget`), so no row, grid cell, table, card, sheet or modal is
 *   pushed, wrapped or resized; placed from the ⓘ by `placeTip` — below with an arrow, above near the bar, 8px inside the
 *   screen. It sits over a sheet's `<dialog>` too, being opened after it.
 * - **One open at a time, closed by a tap anywhere else or on the same ⓘ and by Escape** — what `popover="auto"` does
 *   itself — **and by a scroll**, and with the sheet it lives in. **On a laptop it opens on hover as well.**
 * - **Read out**: the ⓘ is named (*Cara hitung Pensiun*) and described by the words, so a screen reader hears them on
 *   focus without opening anything.
 */
export function InfoTip({ text, name, className }: { text: FnaWhy | null | undefined; name: string; className?: string }) {
  const t = useMessages(fnaMessages).info;
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const leave = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const el = tip.current;
    const trigger = button.current;
    if (!el || !trigger || typeof el.showPopover !== 'function') return undefined;
    const close = () => { try { el.hidePopover(); } catch { /* closed already */ } };
    const onToggle = (event: Event) => {
      const open = (event as ToggleEvent).newState === 'open';
      if (open) {
        el.style.visibility = 'hidden';
        placeTip(trigger, el, { maxWidth: TIP.MAX_WIDTH, edge: TIP.EDGE, gap: TIP.GAP, arrow: TIP.ARROW });
        el.style.visibility = '';
        window.addEventListener('scroll', close, { capture: true, passive: true, once: true });
        window.addEventListener('resize', close, { once: true });
      } else {
        window.removeEventListener('scroll', close, { capture: true });
        window.removeEventListener('resize', close);
      }
    };
    el.addEventListener('toggle', onToggle);
    return () => {
      el.removeEventListener('toggle', onToggle);
      window.removeEventListener('scroll', close, { capture: true });
      window.removeEventListener('resize', close);
    };
  }, []);

  if (!text) return null;
  const hover = {
    onPointerEnter: () => {
      if (!canHover() || !tip.current || typeof tip.current.showPopover !== 'function') return;
      if (leave.current) clearTimeout(leave.current);
      if (!tip.current.matches(':popover-open')) tip.current.showPopover();
    },
    onPointerLeave: () => {
      if (!canHover() || !tip.current) return;
      leave.current = setTimeout(() => { try { tip.current?.hidePopover(); } catch { /* closed already */ } }, 200);
    },
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-label={t.open({ name })}
        aria-describedby={id}
        data-info-tip=""
        onClick={(e) => e.stopPropagation()}
        {...hover}
        className={cn(
          'relative ml-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-[1.5px] border-signal-grey align-[1px]',
          'text-[10px] font-extrabold not-italic leading-none text-muted',
          className,
        )}
      >
        <span aria-hidden="true">i</span>
        {/* The 44px tap area around the 16px circle (its padding box, + 2 × 15px) — it overlaps its neighbours, never moves them. */}
        <span aria-hidden="true" className="absolute -inset-[15px]" />
      </button>
      {/* A span, so the ⓘ may stand in a line of text, a cell or a heading (phrasing content) — the top layer places it. */}
      <span
        ref={tip}
        id={id}
        popover="auto"
        role="tooltip"
        data-info-tip-popover=""
        onPointerEnter={hover.onPointerEnter}
        onPointerLeave={hover.onPointerLeave}
        onClick={(e) => e.stopPropagation()}
        style={{ inset: 'auto', margin: 0, position: 'fixed', maxWidth: TIP.MAX_WIDTH } as CSSProperties}
        className={cn(
          'overflow-visible whitespace-normal rounded-card bg-navy px-3 py-2 text-left text-md font-medium leading-snug text-white shadow-modal',
          '[&[data-side=above]_[data-tip-arrow]]:-bottom-[5px] [&[data-side=below]_[data-tip-arrow]]:-top-[5px]',
        )}
      >
        <b className="block text-row font-extrabold" data-tip-result="">{text.result}</b>
        <span className="block">{text.story}</span>
        {text.words && <span className="mt-1.5 block text-base text-white/75">{text.words}</span>}
        {text.numbers && <b className="block text-base font-bold">{text.numbers}</b>}
        <span aria-hidden="true" data-tip-arrow="" className="absolute left-[var(--tip-arrow-x,1rem)] h-2.5 w-2.5 rotate-45 bg-navy" />
      </span>
    </>
  );
}
