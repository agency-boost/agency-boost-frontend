import { defineMessages, type MessagesOf } from '@/i18n/catalogue';
import { kept } from '@/i18n/kept';

/**
 * **The lead card's *Financial Needs Analysis* pill** (P19.39; ADR-0298; `functional/financial-needs-analysis.md`): the
 * pill a lead whose analysis is saved carries, and its accessible name. An area of its own since 2026-11-30 (the bundle;
 * `performance-and-scale.md`): it was `fna.ts`'s, and every list of lead cards — Leads, a coachee's *Leads*, the proposal
 * and Financial Needs Analysis pickers — loaded the analysis' whole catalogue for these two messages.
 *
 * The words are unchanged, the 26 Nov package's. *Financial Needs Analysis* is always written in full and kept (ADR-0290
 * §6). **A message never writes a figure**: the caller writes the date, in the figures' language.
 */
const en = {
  pill: ({ date }: { date: string }) => `${kept('Financial Needs Analysis')} · ${date}`,
  pillOpen: ({ who }: { who: string }) => `Open the Financial Needs Analysis of ${who}`,
};

const id: MessagesOf<typeof en> = {
  pill: ({ date }) => `${kept('Financial Needs Analysis')} · ${date}`,
  pillOpen: ({ who }) => `Buka Financial Needs Analysis ${who}`,
};

export const fnaPillMessages = defineMessages({ en, id });
