/**
 * **Addresses one screen links to on another's behalf, in a module that imports nothing** (UI V1, P18.11-T16, the
 * bundle, 2026-10-30).
 *
 * Importing one export loads the module it lives in and everything that module imports. *Schedule 1:1* on New Hires
 * took `oneOnOneHref` from `lib/calendar.ts` and its row link `coachingSessionHref` from `lib/coaching.ts`, and with
 * them the Calendar's and Coaching's catalogues in both languages; the coaching record's *Activation* tab took a
 * constant from `lib/activation.ts`. Three string builders cost `/new-hires` about 12 kB and `/coaching/me/training`
 * 7 kB of first-load JavaScript, past the 200 kB budget. They live here, and their old homes re-export them, so either
 * import reads the same function. `first-load.spec.ts` keeps this module free of imports.
 */

/**
 * *Coaching →* opens the person on their *Coaching Session* tab (the agent-app prototype at `:10661`). **`from`**, an address of this
 * app, is where the header's *‹* goes back to (UI-029: *‹ goes back to where the leader came from*) — `/new-hires` from
 * New Hires' rows; without it, `/coaching`.
 */
export const coachingSessionHref = (membershipId: string, from?: string) =>
  `/coaching/${encodeURIComponent(membershipId)}/session` + (from ? `?from=${encodeURIComponent(from)}` : '');

/**
 * The reader's own coaching, on one session: the finalize notice's address (P11-T10 AC-8), and a coaching task row's on
 * the Calendar and Home. *Moved here 2026-11-10 (P19.11, the bundle):* Home's *Aksi hari ini* draws the Calendar's
 * `TaskRow`, and this link took `lib/coaching.ts` and Coaching's catalogue into `/home`'s first load.
 */
export const myCoachingHref = (sessionId?: string) =>
  (sessionId ? `/coaching/me?session=${encodeURIComponent(sessionId)}` : '/coaching/me');

/**
 * **A 1:1 with somebody, on the calendar** (P18.8-T6 AC-4; ADR-0173 §3): the address `/new-hires`' *Schedule 1:1*
 * opens — the calendar's new-entry dialog as a *1:1 coaching* entry with them invited. By membership id alone, so no
 * name rides in the address: the calendar finds it in the reader's own downline (`GET /calendar/downline`).
 */
export const oneOnOneHref = (membershipId: string) => `/calendar?with=${encodeURIComponent(membershipId)}`;

/** `/coaching/me`'s *Activation* tab (D-coaching-me). */
export const MY_COACHING_ACTIVATION_HREF = '/coaching/me/activation';

/**
 * Step 1 of a new proposal with nothing stored: `?leadId=` chooses that lead (*Buat proposal* on a lead's card and sheet,
 * and Home's orange button). *Moved here 2026-11-30 (the bundle):* Home's button and every lead card took it from
 * `lib/proposals.ts`, the proposal's whole client; `lib/proposals.ts` re-exports it.
 */
export function newProposalHref(leadId?: string): string {
  return leadId ? `/proposal/new?leadId=${encodeURIComponent(leadId)}` : '/proposal/new';
}

/**
 * ***Buat proposal ›*** on the analysis' product (UI-291, 14 Dec): ③ *Produk* with that product chosen for this lead, with
 * the plan, the term and the UP its premium was read with.
 */
export function newProposalForHref(leadId: string, product: { productId: string; plan: string | null; payTermYears: number | null; upJt: number | null }): string {
  const chosen = productQueryOf({ productId: product.productId, plan: product.plan, term: product.payTermYears, up: product.upJt });
  return `/proposal/new?${new URLSearchParams({ leadId, step: 'produk', ...chosen }).toString()}`;
}

/** The product's part of that address, written by `newProposalForHref` and read back by ③ *Produk*. */
const PRODUCT_QUERY = ['productId', 'plan', 'term', 'up'] as const;

/** The product's query values that are said — a non-empty string or a number — as strings, in `PRODUCT_QUERY`'s order. */
export function productQueryOf(from: Partial<Record<(typeof PRODUCT_QUERY)[number], unknown>>): Partial<Record<(typeof PRODUCT_QUERY)[number], string>> {
  const said = PRODUCT_QUERY.map((key) => [key, from[key]] as const)
    .filter((e): e is readonly [(typeof PRODUCT_QUERY)[number], string | number] => typeof e[1] === 'number' || (typeof e[1] === 'string' && e[1] !== ''));
  return Object.fromEntries(said.map(([key, value]) => [key, String(value)]));
}

/** The Financial Needs Analysis' step ① (*Klien*), where a lead is chosen. */
export const FNA_CLIENT_HREF = '/fna/analisa';

/**
 * ② and ③ of one lead's Financial Needs Analysis. *Moved here 2026-11-30 (the bundle):* the lead card's pill took it from
 * `lib/fna.ts`; `lib/fna.ts` re-exports it, with `FNA_CLIENT_HREF`.
 */
export const fnaLeadHref = (leadId: string, step: 'pertanyaan' | 'hasil' = 'pertanyaan') =>
  `${FNA_CLIENT_HREF}/${encodeURIComponent(leadId)}${step === 'hasil' ? '?step=hasil' : ''}`;
