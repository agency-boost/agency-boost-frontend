'use client';

import { useEffect, useRef, useState } from 'react';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { calculateFna, type FnaAnswers, type FnaCalculation, type FnaPlan } from '@/lib/fna';

/** How long the typing rests before the server works it out again. */
export const FNA_RECALC_MS = 300;

/**
 * **The analysis, worked out on the server as the agent types** (ADR-0298 §3; invariant §7: no number is computed
 * here). Each change waits `FNA_RECALC_MS`, then asks `POST /fna/calculate`; an answer that arrives after a later
 * question is dropped, so the screen never shows an older figure over a newer one. The last good answer stays on
 * screen while the next is on its way (*"recalculates instantly"*: what was there does not blank out).
 */
export function useFnaCalculation(answers: FnaAnswers | null, plan: FnaPlan, enabled: boolean) {
  const [calc, setCalc] = useState<FnaCalculation | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const sequence = useRef(0);
  const key = JSON.stringify([answers, plan]);

  useEffect(() => {
    if (!enabled) return undefined;
    const mine = ++sequence.current;
    setBusy(true);
    const timer = setTimeout(() => {
      calculateFna(answers, plan)
        .then((answer) => { if (mine === sequence.current) { setCalc(answer); setError(null); } })
        .catch((err) => { if (mine === sequence.current) setError(toDisplayError(err)); })
        .finally(() => { if (mine === sequence.current) setBusy(false); });
    }, calc === null ? 0 : FNA_RECALC_MS);
    return () => clearTimeout(timer);
    // `key` is the inputs' content: a new object with the same answers is not a new question.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, attempt]);

  return { calc, error, busy, retry: () => setAttempt((n) => n + 1) };
}
