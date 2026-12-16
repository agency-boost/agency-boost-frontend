import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * **P19.6-T1 AC-1: every amber and navy use is sorted into the semantic tokens** (ADR-0218 §6, §7; *Brand
 * tokens*). A brand fill, tint or word reads the primary or the secondary family; text stays the fixed `text-navy`; a
 * status, role or feature use keeps its fixed token. This guard reads every source file outside the specs, comments
 * aside, and fails on:
 *
 * - a raw hex of the amber or navy families anywhere but `globals.css`;
 * - an amber or navy class, or `var(--color-amber…)` / `var(--color-navy…)`, outside the map below — `text-navy` and
 *   `text-navy-soft` (the fixed ink) and a navy scrim (`bg-navy/<a>`, a ≥ 0.25) are always allowed;
 * - navy words on a primary fill, or white words on a secondary fill, in one class list: they take the fill's
 *   contrast token, so a KPM's colour never leaves its words unreadable.
 */
const ROOT = join(__dirname, '..');

/**
 * **The exceptions: the fixed amber and navy, each with its reason.** Everything else is a semantic token. Keep this in
 * step with the design tokens, *The sweep*.
 */
const KEPT: Record<string, { tokens: string[]; why: string }> = {
  // fix-brand-colors PR 3: the ratio card, the lesson card and the plan's head take the KPM's secondary — their entries
  // went; only the plan's *Cek kecocokan* pill keeps the status amber.
  'components/plan/phone-plan.tsx': {
    tokens: ['bg-amber'],
    why: '*Cek kecocokan* is a warning, a status amber pill with navy words, readable on any secondary (§7)',
  },
  'components/fna/info-tip.tsx': {
    tokens: ['bg-navy'],
    why: 'the ⓘ *Cara hitung* popover is navy with white words, and its arrow (P0-8; ADR-0304 §7; R7)',
  },
  'components/fna/fna-flow.tsx': {
    tokens: ['bg-navy'],
    why: 'the category colour of *Penghasilan* in *Alur uang*, apart from *Pengeluaran hidup*’s secondary',
  },
  'components/fna/fna-strategy.tsx': {
    tokens: ['bg-navy'],
    why: 'the same category colour of *Penghasilan*, in *Strategi*',
  },
  'components/ui/role-badge.tsx': {
    tokens: ['text-amber-deep', 'bg-navy/10', 'bg-navy-soft/[0.12]'],
    why: 'role cues: the AB is amber as a role, not as the brand (§7)',
  },
  'components/campaigns/campaign-parts.tsx': {
    tokens: ['bg-amber', 'bg-amber-dark', 'bg-amber/[0.14]', 'bg-navy', 'bg-navy-soft', 'bg-navy/[0.06]', 'text-amber-ink'],
    why: 'a campaign poster’s palette, stored by token name (`campaigns.poster.color`), and the tag drawn on it',
  },
  'components/campaigns/campaign-phone.tsx': {
    tokens: ['bg-amber/[0.14]', 'text-amber-ink', 'bg-navy/[0.08]'],
    why: 'the same poster palette, as the phone draws it',
  },
  'components/calendar/calendar-parts.tsx': {
    tokens: ['border-navy-soft', 'bg-navy-soft/[0.12]', 'bg-navy-soft/[0.14]', 'border-amber-dark', 'bg-amber/[0.18]'],
    why: 'the calendar’s entry types, a categorical palette with *Client*, *Task* and Travel’s teal (feature colours, §7)',
  },
  'components/calendar/calendar-tasks.tsx': {
    tokens: ['bg-navy-soft', 'bg-amber-dark'],
    why: 'the same entry types’ swatches',
  },
  'components/kpm-template/analytics/analytics-thresholds-tab.tsx': {
    tokens: ['bg-amber'],
    why: 'a threshold’s *watch* dot: status amber (§7)',
  },
  'components/kpm-template/analytics/analytics-survey-tab.tsx': {
    tokens: ['bg-amber'],
    why: 'NPS *passive*: status amber beside the promoters’ green and the detractors’ red (§7)',
  },
  'components/ui/status-pill.tsx': {
    tokens: ['bg-amber/15'],
    why: '*Watch closely*: a verdict between success and alert, status amber (§7)',
  },
  'components/recruitment/pitch-card.tsx': {
    tokens: ['bg-amber/[0.14]', 'bg-amber-dark'],
    why: '*Uploaded · needs confirmation*: a warning, status amber (§7)',
  },
  'components/events/feedback-summary.tsx': {
    tokens: ['bg-amber/[0.14]'],
    why: 'an NPS *passive*, as the survey tab’s (§7)',
  },
  // *Removed 2026-11-20 (P19.23; ADR-0277):* `app/(admin)/admin/page.tsx`'s attention queue, whose *template* severity
  // read the fixed amber — the rebuilt *Perlu tindakan* rows read the status pills' own `pill-amber` now.
  'components/ui/toast.tsx': {
    tokens: ['text-amber'],
    why: 'the action word on the toast’s fixed ink, where it reads 6.9:1; a KPM’s colour could not be read there',
  },
  // *Removed 2026-11-12 (P19.13-T2; UI-196):* `components/app-shell.tsx`'s `fill-amber`, the org-chart mark's node — the
  // sidebar draws the app's icon now, and the wordmark's *Boost* reads `text-primary-on-secondary`, readable on any panel.
};

const HEX = /#(?:1b2b4b|e8954a|f2994a|d97f30|b5651d|a85e1b|2e4370)\b/i;
const UTILITY = '(?:bg|text|border(?:-[xytrblse])?|ring(?:-offset)?|outline|accent|fill|stroke|from|via|to|divide|decoration|caret|shadow|placeholder)';
const LEGACY = new RegExp(`(?:^|[\\s'"\`:!\\[])(-?${UTILITY}-(?:navy-soft|navy|amber-dark|amber-deep|amber-ink|amber)(?:/(?:\\[[0-9.]+\\]|[0-9]+))?)(?=$|[\\s'"\`\\]])`, 'g');
const LEGACY_VAR = /var\(--color-(?:navy|amber)[a-z-]*\)/g;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(ts|tsx)$/.test(name) && !/\.spec\.tsx?$/.test(name) ? [path] : [];
  });
}

/**
 * The file's code and string literals with its comments blanked. A small scanner, not a parser: enough for the shapes
 * this repo writes — `//` and `/* *\/` comments, the three quotes, a template's `${…}`.
 */
export function withoutComments(src: string): string {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const two = src.slice(i, i + 2);
    if (two === '//') {
      const end = src.indexOf('\n', i);
      i = end < 0 ? src.length : end;
      continue;
    }
    if (two === '/*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end < 0 ? src.length : end + 2;
      out += src.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
      continue;
    }
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < src.length && src[j] !== c && (c === '`' || src[j] !== '\n')) j += src[j] === '\\' ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    out += c;
    i += 1;
  }
  return out;
}

const alpha = (token: string): number | null => {
  const m = /\/(?:\[([0-9.]+)\]|([0-9]+))$/.exec(token);
  if (!m) return null;
  return m[1] ? Number(m[1]) : Number(m[2]) / 100;
};

/** Whether a legacy token is the fixed ink or a scrim, which every file may use. */
function alwaysAllowed(token: string): boolean {
  if (/^text-navy(?:-soft)?(?:\/.+)?$/.test(token)) return true;
  if (/^bg-navy\//.test(token)) return (alpha(token) ?? 0) >= 0.25;
  return false;
}

/**
 * **fix-brand-colors: the on-navy colours read on navy only.** A file that paints a secondary surface (`bg-secondary`,
 * `from-secondary`) writes its words, status and lines in the `on-secondary-*` tokens, derived from the KPM's
 * secondary — never `on-navy-*`, which vanish on a light one (BSD City's pink: 1.01–1.29:1). These files paint both,
 * and their on-navy colours are fills of their own (on white, or a pill), never words on the secondary.
 */
const ON_NAVY_OFF_SECONDARY: Record<string, string> = {
  'components/advanced-analytics/demographics-section.tsx': 'the chart’s segment fills, drawn on a white card',
  'components/advanced-analytics/quant-section.tsx': 'the leaders’ bars and their key, drawn on a white card',
  'components/plan/phone-plan.tsx': 'the *Cocok* pill’s own light-green fill with navy words, readable on any secondary',
};
/**
 * **fix-brand-colors: a primary button on the secondary takes the action colour.** `buttonClass('primary')` paints
 * `bg-primary`, which vanishes on a secondary as red as the primary (BSD City: 1:1). In a file that paints a secondary
 * surface each call names `bg-action-on-secondary` too, but in these, whose primary buttons sit on white.
 */
const PRIMARY_OFF_SECONDARY: Record<string, string> = {
  'components/push/phone-app-cards.tsx': 'the open-in-browser card and sheet are white',
  'components/surveys/survey-form.tsx': 'the thanks page is white; the secondary is a chosen answer',
  'components/unit/unit-dashboard.tsx': 'the locked update button sits in the white header; the secondary is a tab',
};
/**
 * **fix-brand-colors: a secondary card's own `<Button>`** (the component, primary by default) takes the action colour
 * too — *Instal* on Pasang aplikasi and *Unggah* on the roster card vanished on a red secondary. A card is a rounded
 * secondary fill; a `<Button>` with no variant, or the primary one, opened within the card's next 30 lines is its own.
 */
const FILL = String.raw`(?<![\w:/-])(?:bg|from)-secondary(?![\w/-])`;
const SECONDARY_CARD = new RegExp(`rounded-(?:lg|xl|2xl|md)[^'"\`]*${FILL}|${FILL}[^'"\`]*rounded-(?:lg|xl|2xl|md)`);
const CARD_REACH = 30;
const SECONDARY_SURFACE = /(?:^|[\s'"`:])(?:bg|from)-secondary(?:-hover)?(?=$|[\s'"`/])/;
const ON_NAVY = /(?:^|[\s'"`:])(?:[a-z]+-)+?on-navy-[a-z]+/g;

const sources = files(ROOT).map((path) => ({ rel: relative(ROOT, path), code: withoutComments(readFileSync(path, 'utf8')) }));

describe('P19.6-T1 AC-1 the brand tokens: every amber and navy use is sorted', () => {
  it('reads every source file', () => {
    expect(sources.length).toBeGreaterThan(300);
  });

  it('P19.6-T1 AC-1 no raw hex of the amber or navy families outside globals.css', () => {
    const found = sources.filter(({ code }) => HEX.test(code)).map(({ rel }) => rel);
    expect(found).toEqual([]);
  });

  it('P19.6-T1 AC-1 no amber or navy class outside the map: a brand use reads the primary or the secondary', () => {
    const outside: string[] = [];
    for (const { rel, code } of sources) {
      const kept = KEPT[rel]?.tokens ?? [];
      for (const m of code.matchAll(LEGACY)) {
        const token = m[1].replace(/^-/, '');
        if (alwaysAllowed(token) || kept.includes(token)) continue;
        outside.push(`${rel}: ${token}`);
      }
      for (const m of code.matchAll(LEGACY_VAR)) outside.push(`${rel}: ${m[0]}`);
    }
    expect(outside).toEqual([]);
  });

  it('P19.6-T1 AC-1 every exception is still used, so the map never lists a file that moved', () => {
    const stale: string[] = [];
    for (const [rel, { tokens }] of Object.entries(KEPT)) {
      const source = sources.find((s) => s.rel === rel);
      if (!source) {
        stale.push(`${rel}: no such file`);
        continue;
      }
      const used = new Set(Array.from(source.code.matchAll(LEGACY), (m) => m[1].replace(/^-/, '')));
      for (const token of tokens) if (!used.has(token)) stale.push(`${rel}: ${token}`);
    }
    expect(stale).toEqual([]);
  });

  it('P19.6-T1 AC-1 words on a brand fill take its contrast token, in the same class list', () => {
    const wrong: string[] = [];
    for (const { rel, code } of sources) {
      for (const m of code.matchAll(/(['"`])([^'"`\n]*)\1/g)) {
        const tokens = m[2].split(/\s+/).filter(Boolean);
        const split = (t: string) => {
          const at = t.lastIndexOf(':');
          return at < 0 ? ['', t] : [t.slice(0, at + 1), t.slice(at + 1)];
        };
        const fills = (name: RegExp) => new Set(tokens.map(split).filter(([, core]) => name.test(core)).map(([v]) => v));
        const primary = fills(/^bg-primary$/);
        const secondary = fills(/^(?:bg|from)-secondary(?:-hover)?$/);
        for (const t of tokens) {
          const [v, core] = split(t);
          if (primary.has(v) && core === 'text-navy') wrong.push(`${rel}: ${m[2]}`);
          if (secondary.has(v) && /^text-(?:white|card)(?:\/.+)?$/.test(core)) wrong.push(`${rel}: ${m[2]}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('fix-brand-colors a file that paints the secondary writes no on-navy colour, but where listed', () => {
    const wrong: string[] = [];
    for (const { rel, code } of sources) {
      if (!SECONDARY_SURFACE.test(code) || ON_NAVY_OFF_SECONDARY[rel]) continue;
      for (const m of code.matchAll(ON_NAVY)) wrong.push(`${rel}: ${m[0].trim()}`);
    }
    expect(wrong).toEqual([]);
  });

  it('fix-brand-colors a primary button in a file that paints the secondary takes the action colour, but where listed', () => {
    const wrong: string[] = [];
    for (const { rel, code } of sources) {
      if (!SECONDARY_SURFACE.test(code) || PRIMARY_OFF_SECONDARY[rel]) continue;
      for (const line of code.split('\n')) {
        if (/buttonClass\(\s*(?:'primary'\s*)?[,)]/.test(line) && !line.includes('bg-action-on-secondary')) wrong.push(`${rel}: ${line.trim()}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('fix-brand-colors a primary <Button> inside a secondary card takes the action colour', () => {
    const wrong: string[] = [];
    for (const { rel, code } of sources) {
      const lines = code.split('\n');
      let card = -Infinity;
      lines.forEach((line, i) => {
        if (SECONDARY_CARD.test(line)) card = i;
        if (!/<Button(?:\s|>|$)/.test(line) || i - card > CARD_REACH) return;
        // The opening tag, which may run over the next lines: its variant and its classes are in it.
        const tag = lines.slice(i, i + 8).join(' ').split(/(?<!=)>/)[0];
        const primary = !tag.includes('variant=') || tag.includes('variant="primary"');
        if (primary && !tag.includes('bg-action-on-secondary')) wrong.push(`${rel}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(wrong).toEqual([]);
  });

  it('fix-brand-colors every primary-button exception still paints both, so the list never names a file that moved', () => {
    const stale = Object.keys(PRIMARY_OFF_SECONDARY).filter((rel) => {
      const source = sources.find((s) => s.rel === rel);
      return !source || !SECONDARY_SURFACE.test(source.code) || !/buttonClass\(\s*'primary'/.test(source.code);
    });
    expect(stale).toEqual([]);
  });

  it('fix-brand-colors every on-navy exception still paints both, so the list never names a file that moved', () => {
    const stale = Object.keys(ON_NAVY_OFF_SECONDARY).filter((rel) => {
      const source = sources.find((s) => s.rel === rel);
      return !source || !SECONDARY_SURFACE.test(source.code) || !new RegExp(ON_NAVY.source).test(source.code);
    });
    expect(stale).toEqual([]);
  });
});
