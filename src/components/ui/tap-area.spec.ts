import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * **Every invisible tap square hangs from its own control** (the walk of Phases 19.32–19.41, finding 1).
 *
 * `TAP_AREA` (and its tablet half, `TAP_AREA_TABLET`, and the People sheet's `HIT_AFTER`) is an absolutely placed `::after`
 * at least 44 × 44px, centred on the element wearing it and `max(100%, 2.75rem)` of its box. It hangs from the nearest
 * *positioned* box. On *Daftar hadir*, the QR screen and the scanner the ✕ was not positioned, so its square hung from the
 * overlay itself — `fixed inset-0` — and became the whole screen: on a phone `elementFromPoint` at the tabs and at
 * *Check-in manual* answered `button[Tutup]`, and a tap on *Tidak datang* closed the list.
 *
 * So this reads every source file outside the specs and, for each use of one of the three, the expression it is used in —
 * the `cn(…)` call, the template literal — and fails unless that expression also positions the element: `relative`,
 * `absolute`, `fixed` or `sticky`, unprefixed or at a width the square applies (`max-md:`, `max-lg:`). A pseudo-element's
 * own `after:absolute` does not count. jsdom lays nothing out, so a static read is the guard that can see this; the
 * screens' own specs pin the ✕'s classes beside it.
 */
const ROOT = join(__dirname, '..', '..');
const NAMES = ['TAP_AREA', 'TAP_AREA_TABLET', 'HIT_AFTER'] as const;
/** Where a name is declared, not worn. */
const DECLARED = /export const (TAP_AREA|TAP_AREA_TABLET|HIT_AFTER)\b/;
/** A width variant under which the square exists: none, or one that holds on a phone or a tablet. */
const APPLIES = new Set(['max-md', 'max-lg', 'max-xl']);
const POSITION = new Set(['relative', 'absolute', 'fixed', 'sticky']);
/**
 * **A square that hangs from a wrapper of the control's own size**, by design (2026-11-30, CI's real-browser walk):
 * `TippedGlyph`'s button sits in `<span class="relative inline-flex">`, exactly its size, so the square is centred on the
 * glyph as on any control — and a `face` that clips its words (the activity table's short names, `overflow-hidden` /
 * `line-clamp-2`) does not clip the square with them. A positioned button does: it becomes the square's containing block,
 * and its own `overflow: hidden` cut the 44px area to the words' 22px (`unit-activities.browser.spec.ts`, `tapAreaKept`).
 * Each file is held below to its wrapper, and its control to staying unpositioned.
 */
const WRAPPED: Record<string, RegExp> = {
  'components/ui/tipped-glyph.tsx': /className=\{cn\('relative inline-flex', className\)\}/,
};

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) && !/\.(spec|test)\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

/** A line of code, not of a comment: `//`, `/*` and a JSDoc's `*` lines are words about the name, not a use of it. */
const isComment = (line: string) => /^\s*(\/\/|\/\*|\*)/.test(line);

/**
 * The expression a use at `at` sits in: the innermost unclosed `(` before it to its `)`, or — inside `${…}` — the whole
 * template literal. Strings' brackets are balanced in this codebase's class lists (`h-[max(100%,2.75rem)]`).
 */
export function enclosing(text: string, at: number): string {
  let depth = 0;
  for (let i = at - 1; i >= 0; i -= 1) {
    const c = text[i];
    if (c === ')' || c === '}' || c === ']') depth += 1;
    else if (c === '(' || c === '{' || c === '[') {
      if (depth > 0) { depth -= 1; continue; }
      if (c === '{' && text[i - 1] === '$') {
        const open = text.lastIndexOf('`', i);
        const close = text.indexOf('`', at);
        return text.slice(open, close + 1);
      }
      const closer = c === '(' ? ')' : c === '{' ? '}' : ']';
      let inner = 0;
      for (let j = at; j < text.length; j += 1) {
        if (text[j] === c) inner += 1;
        else if (text[j] === closer) {
          if (inner === 0) return text.slice(i, j + 1);
          inner -= 1;
        }
      }
      return text.slice(i);
    }
  }
  return text.slice(Math.max(0, at - 200), at + 200);
}

/** Whether a class list positions its element at the widths the square exists: `relative`, `max-md:relative`, `absolute …`. */
export function positions(expression: string): boolean {
  return expression.split(/[\s'"`]+/).some((token) => {
    const parts = token.split(':');
    const utility = parts.pop()!;
    if (!POSITION.has(utility)) return false;
    return parts.every((variant) => APPLIES.has(variant));
  });
}

interface Use { file: string; line: number; name: string; expression: string }

function uses(): Use[] {
  const found: Use[] = [];
  for (const path of sources(ROOT)) {
    const text = readFileSync(path, 'utf8');
    if (!NAMES.some((name) => text.includes(name))) continue;
    const lines = text.split('\n');
    let offset = 0;
    lines.forEach((line, index) => {
      if (!isComment(line) && !/^\s*import\b/.test(line) && !DECLARED.test(line) && !/^\s*}\s*from\b/.test(line)) {
        for (const match of line.matchAll(/\b(TAP_AREA_TABLET|TAP_AREA|HIT_AFTER)\b/g)) {
          // A name inside an import's braces on its own line (`  TAP_AREA,`) is not a use either.
          if (/^\s*[A-Z_, ]+,?\s*$/.test(line) && /import\s*{[^}]*$/.test(text.slice(0, offset))) continue;
          found.push({
            file: relative(ROOT, path), line: index + 1, name: match[1],
            expression: enclosing(text, offset + (match.index ?? 0)),
          });
        }
      }
      offset += line.length + 1;
    });
  }
  return found;
}

describe('every invisible tap square hangs from its own control (the walk of 19.32–19.41, finding 1)', () => {
  const all = uses();

  it('finds the uses: the scan reads what it guards', () => {
    // The three the walk found among them; if the scan stops seeing them it guards nothing.
    const files = new Set(all.map((u) => u.file));
    for (const file of ['components/events/attendance-list.tsx', 'components/events/check-in-qr.tsx', 'components/events/check-in-scan.tsx']) {
      expect(files).toContain(file);
    }
    expect(all.length).toBeGreaterThanOrEqual(10);
  });

  it('positions every element that wears one', () => {
    const loose = all.filter((u) => !positions(u.expression) && !(u.file in WRAPPED))
      .map((u) => `${u.file}:${u.line} ${u.name} in ${u.expression.replace(/\s+/g, ' ').slice(0, 160)}`);
    expect(loose).toEqual([]);
  });

  it('hangs a wrapped square from its positioned wrapper, the control inside it unpositioned (a face may clip its words)', () => {
    for (const [file, wrapper] of Object.entries(WRAPPED)) {
      expect({ file, wrapper: wrapper.test(readFileSync(join(ROOT, file), 'utf8')) }).toEqual({ file, wrapper: true });
      const inside = all.filter((u) => u.file === file);
      expect({ file, uses: inside.length > 0 }).toEqual({ file, uses: true });
      expect({ file, positioned: inside.filter((u) => positions(u.expression)).map((u) => u.line) }).toEqual({ file, positioned: [] });
    }
  });

  it('reads a position only where the square exists, and never the square’s own after:absolute', () => {
    expect(positions("cn('relative flex h-11', TAP_AREA)")).toBe(true);
    expect(positions("cn('flex', 'max-md:relative', TAP_AREA)")).toBe(true);
    expect(positions("cn(onPoster ? 'absolute right-3' : 'absolute right-3', TAP_AREA)")).toBe(true);
    expect(positions('`relative ${TAP_AREA} inline-flex`')).toBe(true);
    expect(positions("cn('flex h-11 w-11 items-center', TAP_AREA)")).toBe(false);
    expect(positions("cn('flex md:relative', TAP_AREA)")).toBe(false);
    expect(positions("cn('flex after:absolute max-md:after:absolute', TAP_AREA)")).toBe(false);
  });

  it('takes the expression a use sits in: the call, or the template literal', () => {
    const call = "const a = 1; const b = cn('relative flex', TAP_AREA, x && 'y'); const c = (2);";
    expect(enclosing(call, call.indexOf('TAP_AREA'))).toBe("(\'relative flex\', TAP_AREA, x && 'y')");
    const literal = 'const link = `relative ${TAP_AREA} inline-flex h-10`;';
    expect(enclosing(literal, literal.indexOf('TAP_AREA'))).toBe('`relative ${TAP_AREA} inline-flex h-10`');
  });
});
