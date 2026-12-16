'use client';

import { useEffect, useState } from 'react';
import { LineIcon } from '@/components/ui/line-icon';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { cn } from '@/lib/cn';
import { DEFAULT_PRIORITIES, type Priority, type Tangga } from '@/lib/fna';
import { ROW_COLOUR } from './fna-parts';

/** The tangga each movable langkah is. */
export const TANGGA_OF: Record<Priority, Tangga> = { proteksi: 'protection', tujuan: 'goals', pensiun: 'pension' };

/**
 * ***Ubah prioritas*** (R11, UI-289, 14 Dec): the client's own order of langkah 2–4; 0, 1 and 5 are locked. Nothing
 * changes until *Simpan*; *Kembalikan ke saran* puts Proteksi, Tujuan, Pensiun back in the list.
 */
export function PrioritySheet({ open, order, onSave, onClose }: { open: boolean; order: Priority[]; onSave: (order: Priority[]) => void; onClose: () => void }) {
  const t = useMessages(fnaMessages);
  const w = t.priority;
  const [draft, setDraft] = useState(order);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the order as it is when the sheet opens
  useEffect(() => { if (open) setDraft(order); }, [open]);
  const move = (i: number, by: -1 | 1) => setDraft((was) => { const next = [...was]; [next[i], next[i + by]] = [next[i + by], next[i]]; return next; });
  const badge = (n: number, colour: string) => (
    <span aria-hidden="true" className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-sm font-extrabold text-card', colour)}>{n}</span>
  );
  const locked = (n: number, name: string, colour: string) => (
    <li className="flex h-12 items-center gap-2.5 rounded-row bg-hover-row px-3" data-fna-priority-row={n}>
      {badge(n, colour)}<b className="flex-1 text-row text-ink">{name}</b>
      <LineIcon name="lock" className="h-5 w-5 text-muted" /><span className="sr-only">{w.locked}</span>
    </li>
  );
  return (
    <ResponsiveSheet open={open} title={w.title} description={w.sub} onClose={onClose} footer={(
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={() => setDraft(DEFAULT_PRIORITIES)} className="min-h-11 text-md font-semibold text-muted underline">{w.reset}</button>
        <button type="button" onClick={() => { onSave(draft); onClose(); }} className="min-h-11 rounded-pill bg-primary px-6 text-md font-bold text-primary-contrast">{w.save}</button>
      </div>
    )}>
      <ol className="fna-neutral flex flex-col gap-2">
        {locked(0, t.findings.cashflow, 'bg-secondary')}
        {locked(1, t.tangga.emergency, ROW_COLOUR.emergency)}
        {draft.map((key, i) => {
          const name = t.tangga[TANGGA_OF[key]];
          return (
            <li key={key} className="flex h-12 items-center gap-2.5 rounded-row border border-hairline pl-3 pr-0.5" data-fna-priority-row={i + 2}>
              {badge(i + 2, ROW_COLOUR[TANGGA_OF[key]])}<b className="flex-1 text-row text-ink">{name}</b>
              {([-1, 1] as const).map((by) => (
                <button key={by} type="button" aria-label={by < 0 ? w.up({ name }) : w.down({ name })} disabled={i + by < 0 || i + by > 2} onClick={() => move(i, by)}
                  className="flex h-11 w-11 items-center justify-center rounded-row text-navy hover:bg-hover-row disabled:opacity-30">
                  <LineIcon name={by < 0 ? 'chevronUp' : 'chevronDown'} className="h-5 w-5" />
                </button>
              ))}
            </li>
          );
        })}
        {locked(5, t.tangga.legacy, ROW_COLOUR.legacy)}
      </ol>
    </ResponsiveSheet>
  );
}
