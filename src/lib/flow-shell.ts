/**
 * **The flow shell's route rule** (P19.42-T3 AC-1; [ADR-0302](../../../docs/04-adr/0302-one-premium-calculation-the-seven-tables-by-migration-and-the-flow-shell.md)
 * §5; §1.1 (2 Dec); P0-0 (2 Dec); input B1, D7): **no floating navbar while filling in**. The bottom bar *Activity ·
 * Calendar · Home · Unit · Lainnya* is not drawn on a step of Proposal or the Financial Needs Analysis — `/proposal/new`,
 * `/proposal/:id` at any `?step=` (the preview included), `/fna/analisa` and `/fna/analisa/:id` (the result included) — nor
 * under any sheet opened from them, so the page scrolls to its end. It stays on the list and menu pages: `/proposal`
 * (*Proposal saya*), `/fna` (*Mau mulai dari mana?*, the choice `fna-ui-fix` left open, answered by §1.1) and `/leads`.
 * The laptop's sidebar, which the package does not name, is unchanged.
 *
 * Pure: the path in, the answer out — `flow-shell.spec.ts` walks every route the package names.
 */

const FLOW_STEPS: readonly RegExp[] = [
  /^\/proposal\/new\/?$/,
  /^\/proposal\/[^/]+\/?$/,
  /^\/fna\/analisa(?:\/[^/]+)?\/?$/,
];

/** Whether `pathname` is a step of a flow: no tab bar there. A query string never changes the answer. */
export function isFlowStep(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const path = pathname.split(/[?#]/)[0];
  return FLOW_STEPS.some((rule) => rule.test(path));
}

/**
 * **Where a flow's ‹ leaves to when there is no page to go back to** (§1.2 (2 Dec): *"On the first step it leaves the
 * flow"*): a link opened in a fresh tab, or a step reached first. Each flow's own list or menu page.
 */
export const FLOW_EXIT = {
  proposal: '/proposal',
  fna: '/fna',
} as const;
