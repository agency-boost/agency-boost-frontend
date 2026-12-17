'use client';

import { useRef, useState } from 'react';
import { LineIcon } from '@/components/ui/line-icon';
import { useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { cn } from '@/lib/cn';
import { jtNumber, readJt } from '@/lib/fna';
import { useFnaFigures } from './fna-parts';

/**
 * **The pencil's value box** (UI-293, 14 Dec): the number with its unit and a small pencil; a tap makes it a box of the
 * same size with a navy focus ring, the number selected. Enter or a tap outside saves, Esc leaves it as it was, and so
 * does an empty box.
 */
export function PencilBox({ name, value, unit = 'jt', decimals = true, min = 0, max, tone, readOnly = false, onSave }: {
  name: string; value: number; unit?: 'jt' | 'th'; decimals?: boolean; min?: number; max?: number; tone?: string; readOnly?: boolean;
  onSave: (value: number) => void;
}) {
  const t = useMessages(fnaMessages).flow;
  const { language, jt } = useFnaFigures();
  const [typed, setTyped] = useState<string | null>(null);
  const done = useRef(false);
  const shown = unit === 'jt' ? jt(value) : `${value} ${unit}`;
  const [figure, unitWord] = [shown.slice(0, shown.lastIndexOf(' ')), shown.slice(shown.lastIndexOf(' ') + 1)];
  const size = 'flex h-11 w-[104px] shrink-0 items-center gap-1 rounded-row px-2 text-row font-bold';
  if (readOnly) return <span className={cn(size, 'justify-end', tone ?? 'text-navy')}>{figure}<span className="text-sm font-normal text-muted">{unitWord}</span></span>;
  if (typed === null) {
    return (
      <button type="button" aria-label={t.edit({ name, value: shown })} onClick={() => { done.current = false; setTyped(jtNumber(value, language)); }}
        className={cn(size, 'border border-transparent hover:bg-hover-row', tone ?? 'text-navy')}>
        <LineIcon name="pencil" className="h-3.5 w-3.5 shrink-0 text-muted" />
        <span className="min-w-0 flex-1 text-right">{figure}</span><span className="text-sm font-normal text-muted">{unitWord}</span>
      </button>
    );
  }
  const finish = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    const read = save && typed.trim() !== '' ? readJt(typed, language) : null;
    setTyped(null);
    if (read === null) return;
    const next = Math.min(max ?? Infinity, Math.max(min, decimals ? read : Math.round(read)));
    if (next !== value) onSave(next);
  };
  return (
    <span className={cn(size, 'border border-secondary ring-[3px] ring-secondary-100')}>
      {/* eslint-disable-next-line jsx-a11y/no-autofocus -- the tap on the pencil opened this box */}
      <input autoFocus aria-label={name} type="text" inputMode={decimals ? 'decimal' : 'numeric'} autoComplete="off" value={typed}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setTyped(e.target.value.replace(/[^\d.,]/g, ''))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); finish(true); }
          if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
        }}
        onBlur={() => finish(true)}
        className="w-0 min-w-0 flex-1 bg-transparent text-right font-bold text-navy outline-none focus-visible:outline-none" />
      <span aria-hidden="true" className="text-sm font-normal text-muted">{unit}</span>
    </span>
  );
}
