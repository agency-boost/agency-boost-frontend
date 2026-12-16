import { api, ApiRequestError } from './api-client';
import type { FnaAnswers, FnaCalculation, FnaPlan } from './fna';

/**
 * **The analysis' draft on the lead** (R1, 14 Dec; UI-271): the answers and the plan as the agent left them, kept by the
 * server — one per lead, its owner's alone, erased 30 days after its last change and by *Simpan di lead*. A module of its
 * own (the bundle): the lead's sheet asks only whether there is one.
 */
export interface FnaDraft extends FnaCalculation {
  leadId: string; savedAt: string; step: 'pertanyaan' | 'hasil'; answers: FnaAnswers; plan: FnaPlan;
}

const draftPath = (leadId: string) => `/fna/leads/${encodeURIComponent(leadId)}/draft`;

/** The lead's draft, or `null` where there is none. */
export async function readFnaDraft(leadId: string): Promise<FnaDraft | null> {
  try {
    return await api<FnaDraft>(draftPath(leadId));
  } catch (err) {
    if (err instanceof ApiRequestError && err.status === 404) return null;
    throw err;
  }
}

export const saveFnaDraft = (leadId: string, answers: FnaAnswers, plan: FnaPlan, step: 'pertanyaan' | 'hasil') =>
  api<{ leadId: string; savedAt: string }>(draftPath(leadId), { method: 'PUT', body: { answers, plan, step } });
