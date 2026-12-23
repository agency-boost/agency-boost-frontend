/**
 * **New hire or existing agent, as the server decides it** (owner, 23 Dec 2026; the backend's `joinedAsFor`): a new hire
 * when the agent code was issued no more than 12 months before the month they join, both ends included. Shown on the
 * add forms before saving; **the server's answer is the one kept**. `null` until both are given.
 */
export function joinedAsFor(joinDate: string, codeMonth: string): 'new_hire' | 'existing_agent' | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(joinDate) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(codeMonth)) return null;
  const join = joinDate.slice(0, 7);
  const back = Number(join.slice(0, 4)) * 12 + Number(join.slice(5, 7)) - 1 - 12;
  const earliest = `${Math.floor(back / 12)}-${String((back % 12) + 1).padStart(2, '0')}`;
  return codeMonth >= earliest && codeMonth <= join ? 'new_hire' : 'existing_agent';
}
