'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FnaAnswers, FnaPlan } from '@/lib/fna';
import { saveFnaDraft } from '@/lib/fna-draft';

/** How long the typing rests before the draft is saved. */
export const FNA_AUTOSAVE_MS = 800;

/**
 * ***Tersimpan otomatis*** (R1, 14 Dec; UI-271): each change is queued and saved to the lead's draft once the typing
 * rests — also when the screen is left or hidden. The saves go one after another, so an older one never lands over a
 * newer one; a failed save is kept and sent with the next change or `flush`.
 */
export function useFnaDraft(leadId: string, step: 'pertanyaan' | 'hasil') {
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const pending = useRef<{ answers: FnaAnswers; plan: FnaPlan } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const at = useRef(step);
  at.current = step;

  const flush = useCallback((): Promise<void> => {
    if (timer.current) clearTimeout(timer.current);
    const draft = pending.current;
    if (!draft) return chain.current;
    pending.current = null;
    chain.current = chain.current.then(async () => {
      try {
        const saved = await saveFnaDraft(leadId, draft.answers, draft.plan, at.current);
        setSavedAt(saved.savedAt);
        setFailed(false);
      } catch {
        pending.current ??= draft;
        setFailed(true);
      }
    });
    return chain.current;
  }, [leadId]);

  const queue = useCallback((draft: { answers: FnaAnswers; plan: FnaPlan }) => {
    pending.current = draft;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush(); }, FNA_AUTOSAVE_MS);
  }, [flush]);

  /**
   * Before *Simpan di lead*: what is on its way has landed, then nothing queued is sent any more — cleared after the wait,
   * so a send that failed meanwhile does not put its draft back. A failed *Simpan* queues the answers again (`queue`).
   */
  const drop = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    await chain.current;
    pending.current = null;
    setSavedAt(null);
    setFailed(false);
  }, []);

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') void flush(); };
    document.addEventListener('visibilitychange', onHide);
    return () => { document.removeEventListener('visibilitychange', onHide); void flush(); };
  }, [flush]);

  return { savedAt, setSavedAt, failed, queue, flush, drop };
}
