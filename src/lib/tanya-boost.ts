import { api } from './api-client';

/**
 * ***Tanya Boost*** (P19.40-T3; ADR-0299 §5; R10; UI-261 (26 Nov); `functional/tanya-boost.md`): one question, one answer —
 * short lines and the source line under them. Answered on the server from what the app holds, within the asker's role;
 * **nothing is stored** there, and nothing here either: the chat lives in the page while it is open.
 */
export type BoostAnswerKind =
  | 'howto' | 'product' | 'premium' | 'training' | 'numbers' | 'team' | 'ask_missing' | 'refusal' | 'out_of_scope';

export interface BoostAnswer {
  kind: BoostAnswerKind;
  /** Each a line; `**…**` is drawn bold, `*…*` italic. */
  lines: string[];
  /** Where it came from — always there. */
  source: string;
  link: { href: string; label: string } | null;
}

export interface BoostSuggestions {
  suggestions: string[];
}

/** The longest question the server takes (`TANYA_BOOST.QUESTION_MAX_LENGTH`), mirrored for the input's own limit. */
export const BOOST_QUESTION_MAX = 300;

export const askBoost = (question: string) => api<BoostAnswer>('/tanya', { method: 'POST', body: { question } });
export const readBoostSuggestions = () => api<BoostSuggestions>('/tanya/suggestions');

/** A line's words and their emphasis: `**bold**` and `*italic*`, nothing else (the answers carry no markup beyond it). */
export function emphasisOf(line: string): { text: string; bold: boolean; italic: boolean }[] {
  const out: { text: string; bold: boolean; italic: boolean }[] = [];
  const pattern = /\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let at = 0;
  for (const match of line.matchAll(pattern)) {
    if (match.index! > at) out.push({ text: line.slice(at, match.index), bold: false, italic: false });
    out.push(match[1] !== undefined
      ? { text: match[1], bold: true, italic: false }
      : { text: match[2], bold: false, italic: true });
    at = match.index! + match[0].length;
  }
  if (at < line.length) out.push({ text: line.slice(at), bold: false, italic: false });
  return out;
}
