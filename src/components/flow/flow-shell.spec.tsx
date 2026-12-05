import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { atWidth, makeMe, renderInIndonesian, renderWithSession, resetLanguage } from '@test/harness';
import { AgentShell } from '@/components/agent-shell';
import { Page } from '@/components/page';
import { FLOW_EXIT, isFlowStep } from '@/lib/flow-shell';
import type { Me } from '@/lib/session';
import { FLOW_BAR_ROOM, FlowActionBar, FlowBarButton, FlowBarIconButton } from './flow-action-bar';
import { ageNextBirthday, KelaminRow, MerokokRow, UmurRow } from './client-rows';

const route = vi.hoisted(() => ({ path: '/proposal/new' }));
const nav = vi.hoisted(() => ({ back: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: vi.fn(), back: nav.back, prefetch: vi.fn() }),
  usePathname: () => route.path,
  useSearchParams: () => new URLSearchParams(),
}));

const AGENT: Me = makeMe({
  membership: {
    membershipId: 'mem-1', kpmId: 'kpm-1', orgLevelCode: 'AGENT', hierarchyRole: 'agent', status: 'active',
    isKpmOwner: false, isKpmAdmin: false, directCount: 0,
  },
  permissions: ['proposal:read', 'fna:read', 'tanya_boost:ask'],
});

afterEach(() => {
  route.path = '/proposal/new';
  nav.back.mockReset();
  vi.unstubAllGlobals();
  resetLanguage();
});

const tabBar = () => document.querySelector('[data-tab-bar]');
/** jsdom has no canvas: axe's contrast rule cannot sample pixels here (the tokens' own test covers contrast). */
const NO_CANVAS = { rules: { 'color-contrast': { enabled: false } } };

/**
 * **P19.42-T3 — the flow shell** (ADR-0302 §5; §1.1–§1.4 (2 Dec); P0-0 (2 Dec)): no navbar while filling in, ‹ by the
 * title, the compact floating action bar; and **P19.42-T4 — the client rows both flows share** (§3; P0-1).
 */
describe('P19.42-T3 AC-1 no navbar while filling in — the route rule', () => {
  it.each([
    '/proposal/new', '/proposal/p-1', '/proposal/6b0f5c86c191fadef43647bc?step=data', '/proposal/p-1?step=pdf',
    '/fna/analisa', '/fna/analisa/l-1', '/fna/analisa/l-1?step=hasil',
  ])('P19.42-T3 AC-1 %s is a flow step: no tab bar', (path) => {
    expect(isFlowStep(path)).toBe(true);
  });

  it.each(['/proposal', '/proposal/', '/fna', '/leads', '/home', '/simulasi', '/fna/kalkulator', null])(
    'P19.42-T3 AC-1 %s keeps the tab bar (a list, a menu, or not a flow)', (path) => {
      expect(isFlowStep(path)).toBe(false);
    },
  );

  it.each([[360], [375], [768]])('P19.42-T3 AC-1 at %ipx a flow step draws no tab bar; Proposal saya, the start and Leads do', (px) => {
    atWidth(px);
    for (const [path, drawn] of [['/proposal/new', false], ['/fna/analisa/l-1', false], ['/proposal', true], ['/fna', true], ['/leads', true]] as const) {
      route.path = path;
      const { unmount } = renderWithSession(<AgentShell><Page title="Proposal"><p>content</p></Page></AgentShell>, { me: AGENT });
      expect([path, tabBar() !== null]).toEqual([path, drawn]);
      unmount();
    }
  });
});

describe('P19.42-T3 AC-2 ‹ by the title', () => {
  const flowPage = (title: string, exitHref: string) => (
    <AgentShell><Page title={title} flow={{ exitHref }}><p>content</p></Page></AgentShell>
  );

  it.each([['Proposal', FLOW_EXIT.proposal], ['Financial Needs Analysis', FLOW_EXIT.fna]])(
    'P19.42-T3 AC-2 ‹ %s: a 32px round white button before the title, leaving to %s', (title, exit) => {
      atWidth(375);
      renderWithSession(flowPage(title, exit), { me: AGENT });
      const row = document.querySelector('[data-title-row]')!;
      const back = within(row as HTMLElement).getByRole('link', { name: 'Back' });
      expect(back).toHaveAttribute('href', exit);
      expect(back.querySelector('span')).toHaveClass('h-8', 'w-8', 'rounded-full', 'bg-card');
      // ‹ comes before the title in the row.
      const heading = screen.getByRole('heading', { level: 1, name: title });
      expect(back.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(heading).toHaveAttribute('data-flow-title');
    },
  );

  it('P19.42-T3 AC-2 ‹ returns to the page the agent came from; with no page before, it leaves the flow by its link', async () => {
    atWidth(375);
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(3);
    renderWithSession(flowPage('Proposal', '/proposal'), { me: AGENT });
    fireEvent.click(screen.getByRole('link', { name: 'Back' }));
    expect(nav.back).toHaveBeenCalledTimes(1);
  });

  it('P19.42-T3 AC-2 below 768px the row keeps Boost and leaves the avatar out, so the title fits one line (OD-620)', () => {
    atWidth(375);
    renderWithSession(flowPage('Financial Needs Analysis', '/fna'), { me: AGENT });
    const avatar = document.querySelector('[data-title-row] a[href="/profile"]');
    expect(avatar?.closest('.max-md\\:hidden')).not.toBeNull();
  });

  it('P19.42-T3 AC-2 a page that is not a flow keeps its row as it was: no ‹, the avatar always drawn', () => {
    atWidth(375);
    route.path = '/proposal';
    renderWithSession(<AgentShell><Page title="Proposal saya"><p>content</p></Page></AgentShell>, { me: AGENT });
    expect(document.querySelector('[data-flow-back]')).toBeNull();
    expect(document.querySelector('[data-title-row] a[href="/profile"]')?.closest('.max-md\\:hidden')).toBeNull();
  });
});

describe('P19.42-T3 AC-3 the compact action bar', () => {
  it('P19.42-T3 AC-3 one white floating pill, 12px from the sides and the bottom: the status in two lines left, the button right — never full width', async () => {
    const { container } = renderWithSession(
      <div className={FLOW_BAR_ROOM}>
        <p>last line</p>
        <FlowActionBar status="Rp 6.138.000" sub="per tahun · 1 produk">
          <FlowBarButton>Lihat proposal</FlowBarButton>
        </FlowActionBar>
      </div>,
      { me: AGENT },
    );
    const bar = document.querySelector<HTMLElement>('[data-flow-bar]')!;
    expect(bar).toHaveClass('fixed', 'inset-x-3');
    expect(bar.className).toContain('bottom-[max(calc(var(--tab-bar-space)+0.75rem),calc(env(safe-area-inset-bottom)+0.75rem))]');
    const pill = bar.querySelector('[data-floating-bar-pill]')!;
    expect(pill).toHaveClass('rounded-pill', 'bg-card');
    const status = bar.querySelector('[data-flow-bar-status]')!;
    expect(status.querySelector('strong')).toHaveTextContent('Rp 6.138.000');
    expect(status).toHaveTextContent('per tahun · 1 produk');
    expect(status).toHaveAttribute('aria-live', 'polite');
    const button = screen.getByRole('button', { name: 'Lihat proposal' });
    expect(button).toHaveClass('shrink-0', 'whitespace-nowrap');
    expect(button.className).not.toMatch(/\b(w-full|flex-1)\b/);
    // The page's last content clears the bar.
    expect(container.firstElementChild).toHaveClass('max-lg:pb-24');
    expect((await axe(container, NO_CANVAS)).violations).toEqual([]);
  });

  it('P19.42-T3 AC-3 a disabled main button, the green WhatsApp variant, round icon buttons, a red minus', async () => {
    const { container } = renderWithSession(
      <>
        <FlowActionBar status="Belum ada produk" sub="pilih minimal 1"><FlowBarButton disabled describedBy="why">Lihat proposal</FlowBarButton><span id="why" className="sr-only">Pilih produk dulu.</span></FlowActionBar>
        <FlowActionBar status="PDF siap"><FlowBarButton variant="whatsapp" icon="whatsapp">Kirim lewat WhatsApp</FlowBarButton></FlowActionBar>
        <FlowActionBar status="Laporan siap" sub="untuk BUDI">
          <FlowBarIconButton icon="ti-download" label="PDF" />
          <FlowBarIconButton icon="ti-share" label="Bagikan" />
          <FlowBarButton>Simpan di lead</FlowBarButton>
        </FlowActionBar>
        <FlowActionBar status="Bisa disisihkan −Rp 1,2 jt" sub="per bulan" tone="alert"><FlowBarButton>Lihat hasil</FlowBarButton></FlowActionBar>
      </>,
      { me: AGENT },
    );
    expect(screen.getByRole('button', { name: 'Lihat proposal' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Lihat proposal' })).toHaveAccessibleDescription('Pilih produk dulu.');
    expect(screen.getByRole('button', { name: 'Kirim lewat WhatsApp' })).toHaveClass('bg-whatsapp');
    for (const name of ['PDF', 'Bagikan']) expect(screen.getByRole('button', { name })).toHaveClass('h-11', 'w-11', 'rounded-full', 'bg-primary-50', 'text-primary-ink');
    expect(screen.getByText('Bisa disisihkan −Rp 1,2 jt')).toHaveClass('text-alert');
    expect((await axe(container, NO_CANVAS)).violations).toEqual([]);
  });
});

describe('P19.42-T4 AC-1, AC-2 the client rows both flows share', () => {
  const TODAY = '2026-12-04';

  it('P19.42-T4 AC-1 Umur: Ulang tahun berikutnya under it; the calendar, then − n +; never a typed box', async () => {
    const changes: { age: number; birthDate: string | null }[] = [];
    const { container } = renderWithSession(<UmurRow age={36} today={TODAY} onChange={(c) => changes.push(c)} first />, { me: AGENT });
    const group = screen.getByRole('group', { name: 'Age' });
    expect(screen.getByText('Next birthday')).toBeInTheDocument();
    expect(group).toHaveTextContent('36');
    expect(screen.queryByRole('textbox')).toBeNull();
    const buttons = within(group).getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(buttons).toEqual(['One year younger', 'One year older']);
    // The calendar is the app's date field, first in the row, named for what it does.
    const calendar = within(group).getByLabelText('Fill in the date of birth');
    expect(calendar).toHaveAttribute('type', 'date');
    expect(calendar.closest('[data-umur-calendar]')).toHaveClass('bg-primary-50', 'text-primary-ink');
    await userEvent.click(screen.getByRole('button', { name: 'One year older' }));
    await userEvent.click(screen.getByRole('button', { name: 'One year younger' }));
    expect(changes).toEqual([{ age: 37, birthDate: null }, { age: 35, birthDate: null }]);
    expect((await axe(container, NO_CANVAS)).violations).toEqual([]);
  });

  it('P19.42-T4 AC-1 the calendar opens the date-of-birth picker and fills in the age at the next birthday on the office’s day', async () => {
    const changes: { age: number; birthDate: string | null }[] = [];
    renderWithSession(<UmurRow age={null} today={TODAY} onChange={(c) => changes.push(c)} />, { me: AGENT });
    const date = screen.getByLabelText('Fill in the date of birth');
    const showPicker = vi.fn();
    Object.defineProperty(date, 'showPicker', { value: showPicker, configurable: true });
    await userEvent.click(date);
    expect(showPicker).toHaveBeenCalled();
    expect(date).toHaveAttribute('max', TODAY);
    fireEvent.change(date, { target: { value: '1990-12-05' } });
    expect(changes).toEqual([{ age: 36, birthDate: '1990-12-05' }]);
    expect(ageNextBirthday('1991-05-14', '2026-11-26')).toBe(36);
    expect(ageNextBirthday('2027-01-01', TODAY)).toBeNull();
  });

  it('P19.42-T4 AC-1 − and + stop at the bounds; from no age either gives the start', async () => {
    const changes: { age: number; birthDate: string | null }[] = [];
    const { rerender } = renderWithSession(<UmurRow age={17} min={17} max={80} today={TODAY} onChange={(c) => changes.push(c)} />, { me: AGENT });
    expect(screen.getByRole('button', { name: 'One year younger' })).toBeDisabled();
    rerender(<UmurRow age={null} start={30} today={TODAY} onChange={(c) => changes.push(c)} />);
    await userEvent.click(screen.getByRole('button', { name: 'One year younger' }));
    expect(changes).toEqual([{ age: 30, birthDate: null }]);
  });

  it('P19.42-T4 AC-2 Kelamin Laki-laki · Perempuan and Merokok Tidak · Ya, in Indonesian; small segmented controls', async () => {
    const picked: unknown[] = [];
    const { container } = renderInIndonesian(
      <><KelaminRow value="male" onChange={(g) => picked.push(g)} first /><MerokokRow value={false} onChange={(s) => picked.push(s)} /></>,
      { me: AGENT },
    );
    const kelamin = await screen.findByRole('radiogroup', { name: 'Kelamin' });
    expect(within(kelamin).getAllByRole('radio').map((r) => [r.textContent, r.getAttribute('aria-checked')])).toEqual([['Laki-laki', 'true'], ['Perempuan', 'false']]);
    const merokok = screen.getByRole('radiogroup', { name: 'Merokok' });
    expect(within(merokok).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Tidak', 'Ya']);
    await userEvent.click(within(kelamin).getByRole('radio', { name: 'Perempuan' }));
    await userEvent.click(within(merokok).getByRole('radio', { name: 'Ya' }));
    expect(picked).toEqual(['female', true]);
    expect((await axe(container, NO_CANVAS)).violations).toEqual([]);
  });

  it('P19.42-T4 AC-2 read-only rows change nothing', async () => {
    const picked: unknown[] = [];
    renderWithSession(<><UmurRow age={36} today={TODAY} readOnly onChange={(c) => picked.push(c)} /><KelaminRow value="male" readOnly onChange={(g) => picked.push(g)} /></>, { me: AGENT });
    for (const b of screen.getAllByRole('button')) expect(b).toBeDisabled();
    expect(screen.getByLabelText('Fill in the date of birth')).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Female' })).toBeDisabled();
    expect(picked).toEqual([]);
  });
});
