import type { Me } from './session';

/**
 * **The two rules screens borrow from the navigation, in a module that loads nothing** (the bundle, 2026-11-30).
 *
 * `lib/field-nav.ts` builds every family's menus — each destination, its group, its words — and every page loaded all of
 * it for `isUnder`, which `RequireSession` asks through `lib/no-kpm.ts`; four screens loaded it for `leadsByRole`. They
 * live here, and `lib/field-nav.ts` re-exports both, so either import reads the same function.
 */

/**
 * **A leader by role** (ADR-0189 §1; OD-247's default): on a leader rung — an AB or an AAB by class, the rung's leader
 * tier (ADR-0156 §3) — or the office's Owner or an Admin, or anybody who already leads somebody. A count may add the
 * items, never remove them: a new AB with nobody yet is a leader, and an Agent with a direct report stays one.
 * Somebody in no office, or whose membership is pending or removed — not in the office yet — is not.
 */
export function leadsByRole(membership: Me['membership'] | null | undefined): boolean {
  if (!membership || membership.status !== 'active') return false;
  return membership.hierarchyRole === 'ab' || membership.hierarchyRole === 'aab'
    || membership.isKpmOwner || membership.isKpmAdmin
    // Data may add the tools, never take them away (ADR-0189 §1): somebody on an Agent rung who already leads people
    // keeps the leader items they had under ADR-0087.
    || (membership.directCount ?? 0) > 0;
}

/** Whether `pathname` is `href` or a page beneath it. */
export function isUnder(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
