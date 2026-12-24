/**
 * **New hire or existing agent, as the server decides it** (owner, 23–24 Dec 2026; the backend's `joinedAsFor`): a new
 * hire when the agent code was issued no more than 12 months before joining, to the same day a year back, both ends
 * included. Shown on the add forms before saving; **the server's answer is the one kept**. `null` until both are whole
 * days.
 */
export function joinedAsFor(joinDate: string, issued: string): 'new_hire' | 'existing_agent' | null {
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (!day.test(joinDate) || !day.test(issued)) return null;
  const earliest = `${Number(joinDate.slice(0, 4)) - 1}${joinDate.slice(4)}`;
  return issued >= earliest && issued <= joinDate ? 'new_hire' : 'existing_agent';
}

/** A code day after today, which every form refuses before the server does. */
export const codeIssuedLate = (issued: string, today: string) => issued !== '' && issued > today;

/**
 * *Activation 3M: hari ke-N dari 90*: the code's day is day 1. Counted here, as `calendar.ts`' `daysInclusive` counts,
 * because that module is loaded on demand and this one is on *Profil saya*'s first load (`first-load.spec.ts`).
 */
export const daysSinceIssued = (issued: string, today: string) =>
  Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${issued}T00:00:00Z`)) / 86_400_000) + 1;
