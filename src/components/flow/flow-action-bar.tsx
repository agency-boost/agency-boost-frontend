'use client';

import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import { FLOATING_BAR_ROOM, FloatingBar } from '@/components/ui/floating-bar';
import { LineIcon, type LineIconName } from '@/components/ui/line-icon';
import { cn } from '@/lib/cn';

/**
 * **The room a flow step leaves under its last line while the bar stands over its foot** (P19.42-T3 AC-3; §1 *Done when*:
 * *"nothing is hidden behind the action bar at the bottom"*): the floating bar's one room class. With no tab bar on a
 * flow step (`isFlowStep`), the bar stands 12px above the home indicator, and the room clears it.
 */
export const FLOW_BAR_ROOM = FLOATING_BAR_ROOM;

/**
 * **The compact action bar** (P19.42-T3 AC-3; ADR-0302 §5; §1.3 (2 Dec); P0-0 (2 Dec), third bullet; input B2, D8) — in
 * the pattern of the Activity save bar (*Belum disimpan · Batal · Simpan aktivitas*): **one white floating pill, 12px
 * from the sides and the bottom** (`FloatingBar`), **the status on the left in two lines — bold, then small** — and the
 * main button on the right, **never full width**. It takes the place of the full-width button on the steps of Proposal
 * and the Financial Needs Analysis; each step gives its own words and buttons (19.43, 19.44; §1.3's table):
 *
 * | Step | `status` / `sub` | `children` |
 * |---|---|---|
 * | Proposal ② | *36 th · Laki-laki* / *Tidak merokok* | `FlowBarButton` *Lanjut* |
 * | Proposal ③ | *Rp 6.138.000* / *per tahun · 1 produk* | `FlowBarButton` *Lihat proposal*, `disabled` with no product |
 * | Proposal preview | *PDF siap* / *tersimpan sebagai draf* | `FlowBarButton variant="whatsapp"` *Kirim lewat WhatsApp* |
 * | Pertanyaan | *Bisa disisihkan 2 jt* / *per bulan* (`tone="alert"` when minus) | *Lihat hasil* |
 * | Hasil | *Laporan siap* / *untuk NAME* | `FlowBarIconButton` PDF, Bagikan, then *Simpan di lead* |
 *
 * The status is a live region, so a changed figure is read out. From 1024px the same pill stands in the page, under what
 * it acts on (`wide="pill"`), as Activity's does. A page that draws it leaves `FLOW_BAR_ROOM` under its last line.
 * `note` is a card above the pill — a refusal, a failure — as `FloatingBar` draws it. Line icons only, never an emoji.
 */
export function FlowActionBar({
  status, sub, tone = 'default', note, children, className, ...rest
}: Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /** The bold line: the step's state or figure. Absent, the buttons stand alone on the right. */
  status?: ReactNode;
  /** The small line under it. */
  sub?: ReactNode;
  /** `alert`: the bold line in the alert colour — a minus that is real (P0-0: *"red when it's minus"*). */
  tone?: 'default' | 'alert';
  note?: ReactNode;
  /** The buttons, right: `FlowBarIconButton`s, then the main `FlowBarButton`. */
  children: ReactNode;
}) {
  return (
    <FloatingBar {...rest} data-flow-bar="" wide="pill" note={note} className={className} pillClassName="gap-2">
      <span className="flex min-w-0 flex-1 flex-col" aria-live="polite" data-flow-bar-status="">
        {status !== undefined && status !== null && (
          <strong className={cn('truncate text-md font-extrabold', tone === 'alert' ? 'text-alert' : 'text-navy')}>{status}</strong>
        )}
        {sub !== undefined && sub !== null && <span className="truncate text-sm text-muted">{sub}</span>}
      </span>
      <span className="flex shrink-0 items-center gap-1.5" data-flow-bar-actions="">{children}</span>
    </FloatingBar>
  );
}

/**
 * **The bar's main button**: the accent pill (`primary`) or WhatsApp's green (`whatsapp`, Proposal's *Kirim lewat
 * WhatsApp*), 44px, sized to its words — never stretched across the bar. `disabled` greys it and, with `describedBy`, a
 * screen reader hears why.
 */
export function FlowBarButton({
  variant = 'primary', icon, describedBy, className, children, type = 'button', ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  variant?: 'primary' | 'whatsapp';
  icon?: LineIconName;
  describedBy?: string;
  children: ReactNode;
}) {
  return (
    <button
      type={type}
      data-flow-bar-button={variant}
      aria-describedby={describedBy}
      className={cn(
        'inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-pill px-5 text-md font-bold',
        'disabled:cursor-not-allowed disabled:opacity-40',
        variant === 'whatsapp'
          ? 'bg-whatsapp text-white hover:opacity-90'
          : 'bg-primary text-primary-contrast hover:bg-primary-hover',
        className,
      )}
      {...rest}
    >
      {icon && <LineIcon name={icon} className="h-[18px] w-[18px]" />}
      {children}
    </button>
  );
}

/**
 * **A round icon button on the bar** (P0-0 (2 Dec): *"round PDF and Bagikan icon buttons"* on the result): 44px, the app's
 * outline icon, an orange line on the orange tint (§1.4), named for a screen reader and given a tooltip.
 */
export function FlowBarIconButton({
  icon, label, className, type = 'button', ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> & { icon: LineIconName; label: string }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      data-flow-bar-icon=""
      className={cn(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-ink',
        'disabled:cursor-not-allowed disabled:opacity-40',
        className,
      )}
      {...rest}
    >
      <LineIcon name={icon} className="h-5 w-5" />
    </button>
  );
}
