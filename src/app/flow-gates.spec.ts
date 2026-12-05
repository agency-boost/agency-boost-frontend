import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { parse, renderable, sourceFiles, SRC } from '@test/copy-scan';

/**
 * **The source gates of the 2 December package's shared rules** (P19.42-T1 AC-1, T3 AC-4, T3 AC-6;
 * [ADR-0302](../../../docs/04-adr/0302-one-premium-calculation-the-seven-tables-by-migration-and-the-flow-shell.md); README
 * *Shared rules* (2 Dec); §1.4, §1.5, §4.4 *Naming* (2 Dec); P0-0). Each reads the syntax tree or the files themselves,
 * so a rule cannot quietly come undone in a later change:
 *
 * 1. **One premium source** — no rate, divisor, factor or premium formula in the Proposal, Simulasi or Financial Needs
 *    Analysis code of this application (the backend's own flows: `backend/src/modules/product-data/premium-source.spec.ts`).
 * 2. **No emoji anywhere** in either flow — their screens, components and words.
 * 3. **Never "FNA"** — no rendered string, label, accessible name or toast here, in either language, and no PDF or push
 *    the API writes: always *Financial Needs Analysis*.
 */

/** Where Proposal, Simulasi premi and the Financial Needs Analysis are drawn, relative to `src/`. */
const FLOW_DIRS = [
  'components/proposal', 'components/fna', 'components/flow', 'app/(agent)/proposal', 'app/(agent)/fna', 'app/(agent)/simulasi',
];
const FLOW_FILES = [
  'lib/proposals.ts', 'lib/fna.ts', 'lib/flow-shell.ts',
  'i18n/messages/proposal.ts', 'i18n/messages/proposal-flow.ts', 'i18n/messages/fna.ts',
  'i18n/messages/flow.ts',
  // P19.43 (ADR-0303 §2, §3): the lead card's icon and the sheet of both tools — never "FNA", no emoji.
  'i18n/messages/lead-tools.ts', 'components/lead-tools.tsx', 'components/lead-card.tsx',
];

function flowSources(): string[] {
  const out = [...FLOW_FILES];
  for (const dir of FLOW_DIRS) {
    for (const name of readdirSync(join(SRC, dir), { recursive: true, encoding: 'utf8' })) {
      if (/\.tsx?$/.test(name) && !name.includes('.spec.')) out.push(`${dir}/${name}`);
    }
  }
  return out.filter((f) => existsSync(join(SRC, f)));
}

describe('P19.42-T1 AC-1 one premium source: no premium formula in the flows of this application', () => {
  it('P19.42-T1 AC-1 no premium multiplied or divided, no ÷ 11, no rule or rounding of the calculation’s, in Proposal, Simulasi or the Financial Needs Analysis', () => {
    const found: string[] = [];
    for (const file of flowSources()) {
      const sf = parse(file, readFileSync(join(SRC, file), 'utf8'));
      const visit = (n: ts.Node) => {
        if (ts.isBinaryExpression(n) && [ts.SyntaxKind.SlashToken, ts.SyntaxKind.AsteriskToken].includes(n.operatorToken.kind)) {
          const sides = [n.left, n.right].map((side) => side.getText(sf));
          const premium = sides.some((side) => /premi/i.test(side));
          const eleven = n.operatorToken.kind === ts.SyntaxKind.SlashToken && n.right.getText(sf).trim() === '11';
          if (premium || eleven) found.push(`${file}: ${n.getText(sf)}`);
        }
        if (ts.isIdentifier(n) && ['divideBy', 'PREMIUM_DERIVED'].includes(n.text)) found.push(`${file}: ${n.text}`);
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    expect(found).toEqual([]);
  });
});

describe('P19.42-T3 AC-4 no emoji anywhere in either flow (§1.4: the app’s own outline icons)', () => {
  it('P19.42-T3 AC-4 finds no emoji in the flows’ screens, components and words', () => {
    const found = flowSources().flatMap((file) => [...readFileSync(join(SRC, file), 'utf8').matchAll(/\p{Extended_Pictographic}/gu)]
      .map((m) => `${file}: ${m[0]} U+${m[0].codePointAt(0)!.toString(16).toUpperCase()}`));
    expect(found).toEqual([]);
  });
});

const FNA_WORD = /\bFNA\b/;

/** Every piece of text a file can put on a screen, a PDF or a push: its string literals and template text. */
function literalsOf(file: string, source: string): string[] {
  const sf = parse(file, source);
  const out: string[] = [];
  const visit = (n: ts.Node) => {
    const text = renderable(n);
    if (text !== null) out.push(text);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

describe('P19.42-T3 AC-6 never "FNA": always Financial Needs Analysis, in both languages, on screen, in a PDF and in a push', () => {
  it('P19.42-T3 AC-6 no rendered string, label, accessible name or toast of this application says FNA (both languages’ catalogues included)', () => {
    const found = sourceFiles().flatMap((file) => literalsOf(file, readFileSync(join(SRC, file), 'utf8'))
      .filter((text) => FNA_WORD.test(text)).map((text) => `${file}: ${text}`));
    expect(found).toEqual([]);
  });

  it('P19.42-T3 AC-6 no message, PDF word or push the API writes says FNA', () => {
    const api = join(SRC, '..', '..', 'backend', 'src');
    const found: string[] = [];
    for (const name of readdirSync(api, { recursive: true, encoding: 'utf8' })) {
      if (!name.endsWith('.ts') || name.includes('.spec.') || name.startsWith('seed') || name.startsWith('migrations')) continue;
      for (const text of literalsOf(name, readFileSync(join(api, name), 'utf8'))) if (FNA_WORD.test(text)) found.push(`${name}: ${text}`);
    }
    expect(found).toEqual([]);
  });
});

/**
 * **The Financial Needs Analysis declares no bound of its own** (invariant §7; P19.44's docs verification): the ages,
 * *Anak*, the retirement age, a goal's years, the KPR's tenor and *bunga*, *Hasil investasi*, *Penuh dalam 12 · 18 · 24*
 * and every starting value are the server's (`limits`, `FNA_LIMITS`) — never a number written here. A clamp to a literal
 * (`Math.min(30, …)`), a stepper's literal end (`max={75}`), a domain field set to a literal (`years: 15`) and a list of
 * numbers (`[12, 18, 24]`) each fail. 0, 1 and 100 pass: the floor, the first step and a bar's full width are no patokan.
 */
const FNA_SOURCES = () => flowSources().filter((f) => f === 'lib/fna.ts' || f.startsWith('components/fna/') || f.startsWith('app/(agent)/fna/'));
const NEUTRAL = new Set(['0', '1', '100']);
const BOUNDED_FIELDS = new Set([
  'age', 'retireAge', 'children', 'years', 'yearsLeft', 'ratePct', 'returnPct', 'emergencyFillMonths', 'fillMonths', 'target',
]);

describe('P19.44 invariant §7 the Financial Needs Analysis takes every bound from the server', () => {
  it('P19.44 invariant §7 no literal clamp, stepper end, starting value or list of choices in its screens or its lib', () => {
    const found: string[] = [];
    const literal = (n: ts.Node | undefined) => n !== undefined && ts.isNumericLiteral(n) && !NEUTRAL.has(n.text);
    for (const file of FNA_SOURCES()) {
      const sf = parse(file, readFileSync(join(SRC, file), 'utf8'));
      const visit = (n: ts.Node) => {
        const at = () => `${file}: ${n.getText(sf).slice(0, 80)}`;
        if (ts.isCallExpression(n) && /^Math\.(min|max)$/.test(n.expression.getText(sf)) && n.arguments.some((a) => literal(a))) found.push(at());
        if (ts.isJsxAttribute(n) && ['min', 'max'].includes(n.name.getText(sf)) && n.initializer && ts.isJsxExpression(n.initializer)
          && literal(n.initializer.expression)) found.push(at());
        if (ts.isPropertyAssignment(n) && BOUNDED_FIELDS.has(n.name.getText(sf)) && literal(n.initializer)) found.push(at());
        // A list of numbers is a list of choices — except a skeleton's index list (`[0, 1, 2]`), which bounds nothing.
        if (ts.isArrayLiteralExpression(n) && n.elements.length > 1
          && n.elements.every((e) => ts.isNumericLiteral(e)) && !n.elements.every((e, i) => (e as ts.NumericLiteral).text === String(i))) found.push(at());
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    expect(found).toEqual([]);
  });
});
