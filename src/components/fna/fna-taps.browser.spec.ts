import { createElement, type ComponentProps } from 'react';
import { fireEvent } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CHROME, pageFor, startBrowser } from '@test/chrome-page';
import { atWidth, makeMe, renderInIndonesian } from '@test/harness';
import { FNA_PERMISSIONS, KARTIKA_CALC } from '@test/fna-fixtures';
import { DEFAULT_PLAN } from '@/lib/fna';
import { FnaAllocationCalculator } from './fna-allocation';
import { PencilBox } from './fna-amount';

const ME = makeMe({ permissions: FNA_PERMISSIONS });

function calculator(width: number): string {
  atWidth(width);
  const rendered = renderInIndonesian(createElement(FnaAllocationCalculator, {
    allocation: KARTIKA_CALC.allocation, input: DEFAULT_PLAN.allocation, patokan: KARTIKA_CALC.patokan, why: KARTIKA_CALC.why,
    limits: KARTIKA_CALC.limits, onChange: () => undefined, readOnly: false,
  } as ComponentProps<typeof FnaAllocationCalculator>), { me: ME });
  // `innerHTML` writes a class's `&` as `&amp;`, which Tailwind would not read as the `[&_…]` class it is.
  const html = rendered.container.innerHTML.replaceAll('&amp;_', '&_');
  rendered.unmount();
  return html;
}

function openPencil(): string {
  atWidth(375);
  const rendered = renderInIndonesian(createElement(PencilBox, { name: 'Penghasilan', value: 15, onSave: () => undefined }), { me: ME });
  fireEvent.click(rendered.getByRole('button'));
  const html = rendered.container.innerHTML;
  rendered.unmount();
  return html;
}

/** What a tap lands on and what a focus draws: only a laid-out page can say. */
describe.skipIf(!CHROME)('the calculator row and the pencil box, in a real browser', () => {
  let browser: Awaited<ReturnType<typeof startBrowser>>;
  beforeAll(async () => { browser = await startBrowser(); }, process.env.CI ? 120_000 : 30_000);
  afterAll(async () => { await browser?.stop(); });

  it.each([[375, 812], [1280, 800]])('at %ipx a tap on the ▾ is a tap on the row; the ⓘ and the amount keep their own', async (width, height) => {
    await browser.show(await pageFor(calculator(width)), width, height);
    const rows = await browser.tab.evaluate<{ arrow: boolean; tip: boolean; amount: boolean }[]>(`(() =>
      [...document.querySelectorAll('[data-fna-tangga]')].filter((li) => li.querySelector('button[aria-expanded]')).map((li) => {
        li.scrollIntoView({ block: 'center' });
        const under = (el) => { const r = el.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); };
        const arrow = [...li.querySelectorAll('span[aria-hidden="true"]')].find((s) => s.textContent === '▾');
        const tip = li.querySelector('[data-info-tip]');
        const amount = li.querySelector('input');
        return { arrow: under(arrow) === li.querySelector('button[aria-expanded]'), tip: tip.contains(under(tip)), amount: under(amount) === amount };
      }))()`);
    expect(rows).toEqual(Array.from({ length: 4 }, () => ({ arrow: true, tip: true, amount: true })));
  });

  it('the pencil box shows one focus ring: the input draws none of its own', async () => {
    await browser.show(await pageFor(openPencil()), 375, 812);
    await browser.tab.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    const drawn = await browser.tab.evaluate<{ focused: boolean; colour: string; ring: string }>(`(() => {
      const input = document.querySelector('input');
      input.focus();
      return { focused: input.matches(':focus-visible'), colour: getComputedStyle(input).outlineColor, ring: getComputedStyle(input.parentElement).boxShadow };
    })()`);
    expect(drawn.focused).toBe(true);
    expect(drawn.colour).toBe('rgba(0, 0, 0, 0)');
    expect(drawn.ring).not.toBe('none');
  });
});
