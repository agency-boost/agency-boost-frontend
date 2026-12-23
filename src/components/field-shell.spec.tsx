import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { atWidth, makeMe, renderLive, renderWithSession, resetLanguage, wears } from '@test/harness';
import { openEveryGroup } from '@test/sidebar';
import type { Me } from '@/lib/session';
import { AgentShell } from './agent-shell';
import { PageHeader } from './page-header';
import { Page } from './page';
import { Shell } from './shell';

const route = vi.hoisted(() => ({ path: '/goals' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => route.path,
  useSearchParams: () => new URLSearchParams(),
}));

function member(over: Partial<NonNullable<Me['membership']>> = {}, me: Partial<Me> = {}): Me {
  return makeMe({
    membership: {
      membershipId: 'mem-1', kpmId: 'kpm-1', orgLevelCode: 'AB', hierarchyRole: 'ab', status: 'active',
      isKpmOwner: false, isKpmAdmin: false, directCount: 0, ...over,
    },
    ...me,
  });
}

const AB = member({ directCount: 4, office: { code: '0417', branch: 'Cempaka Putih' } }, {
  permissions: ['member:invite', 'new_hires:read_roster', 'member:search_untagged_pool'],
});
const CORE_LEADER = member({ directCount: 4, isCoreLeader: true }, {
  permissions: ['member:invite', 'new_hires:read_roster', 'member:search_untagged_pool'],
});
const AGENT = member({ orgLevelCode: 'AGENT', hierarchyRole: 'agent', directCount: 0 });

/** A page in the field shell, as a group layout and a page render it. */
function screenWith(props: Partial<React.ComponentProps<typeof Page>> = {}) {
  return (
    <AgentShell>
      <Page title="Goal Setting" subtitle="Turn your annual target into this month’s activity." {...props}>
        <p>content</p>
      </Page>
    </AgentShell>
  );
}

const tabBar = () => document.querySelector<HTMLElement>('[data-tab-bar]');
const tabWords = () => Array.from(tabBar()!.querySelectorAll('[data-tab]')).map((tab) => (tab.textContent ?? '').trim());

afterEach(() => {
  vi.unstubAllGlobals();
  route.path = '/goals';
  resetLanguage();
});

describe('UI-004 the field shell below 1024px: no app bar, the title row, the floating tab bar', () => {
  it.each([360, 375, 768])('UI-004 at %ipx draws no dark bar and no sidebar, and the five labelled tabs in the owner’s order', (px) => {
    atWidth(px);
    renderWithSession(screenWith(), { me: AB });
    expect(document.querySelector('aside')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open menu' })).not.toBeInTheDocument();
    const bar = tabBar()!;
    expect(bar).toHaveAccessibleName('Main');
    expect(tabWords()).toEqual(['Activity', 'Calendar', 'Home', 'Unit', 'More']);
    // Labels never wrap at 360px: one line each, 12px — and never icon-only.
    for (const face of bar.querySelectorAll('[data-tab-face]')) {
      expect(face).toHaveClass('whitespace-nowrap', 'text-xs');
      expect(face.querySelector('svg')).not.toBeNull();
      expect((face.textContent ?? '').trim()).not.toBe('');
    }
    // A white pill 64px tall, 12px from the sides and the bottom, above the home indicator; gone from 1024px.
    expect(bar).toHaveClass('fixed', 'inset-x-3', 'h-16', 'bg-card', 'lg:hidden');
    expect(bar.className).toContain('bottom-[calc(0.75rem+env(safe-area-inset-bottom))]');
  });

  it('UI-004 links each tab to its page — Home to /home — with the current one a navy pill', () => {
    atWidth(375);
    route.path = '/calendar';
    renderWithSession(screenWith(), { me: AB });
    const bar = within(tabBar()!);
    expect(bar.getByRole('link', { name: 'Activity' })).toHaveAttribute('href', '/activity/log');
    expect(bar.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/home');
    expect(bar.getByRole('link', { name: 'Unit' })).toHaveAttribute('href', '/unit/dashboard');
    const calendar = bar.getByRole('link', { name: 'Calendar' });
    expect(calendar).toHaveAttribute('aria-current', 'page');
    expect(calendar.querySelector('[data-tab-face]')).toHaveClass('bg-secondary', 'text-secondary-contrast');
    expect(bar.getByRole('link', { name: 'Home' }).querySelector('[data-tab-face]')).not.toHaveClass('bg-secondary');
  });

  it('O-10 gives an Agent Summary in the fourth slot, to their Personal Summary', () => {
    atWidth(360);
    renderWithSession(screenWith(), { me: AGENT });
    expect(tabWords()).toEqual(['Activity', 'Calendar', 'Home', 'Summary', 'More']);
    expect(within(tabBar()!).getByRole('link', { name: 'Summary' })).toHaveAttribute('href', '/summary');
  });

  it('UI-004 the title row: the title at 20px/800 (20px tablet since P19.1-T1), the page’s control, the 36px avatar to Profil saya', () => {
    atWidth(375);
    renderWithSession(
      screenWith({ actions: <button type="button">Wide desktop action</button>, control: <button type="button">Bulan ini</button> }),
      { me: AB },
    );
    const title = screen.getByRole('heading', { level: 1, name: 'Goal Setting' });
    expect(title).toHaveClass('text-title', 'font-extrabold', 'text-navy');
    const row = title.closest('[data-title-row]')!;
    expect(wears(row, 375)).toContain('min-h-11');
    expect(wears(row, 375)).toContain('mb-3');
    // The control below 1024px, the actions from 1024px.
    expect(screen.getByRole('button', { name: 'Bulan ini' }).parentElement).toHaveClass('lg:hidden');
    expect(screen.getByRole('button', { name: 'Wide desktop action' }).parentElement).toHaveClass('max-lg:hidden');
    const avatar = within(row as HTMLElement).getByRole('link', { name: 'Your profile' });
    expect(avatar).toHaveAttribute('href', '/profile');
    expect(avatar.querySelector('span')).toHaveClass('h-9', 'w-9');
    // No bell but on Home.
    expect(row.querySelector('[data-title-bell]')).toBeNull();
  });

  it('UI-004 draws the bell, with its count, left of the avatar — on Home alone', async () => {
    atWidth(375);
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true, status: 200, json: async () => ({ items: [], unread: 12, total: 12, page: 1, pageSize: 1 }),
    } as Response)));
    renderWithSession(screenWith({ title: 'Home', bell: true }), {
      me: member({ directCount: 4 }, { permissions: ['notification:read_inbox'] }),
    });
    const bell = await screen.findByRole('link', { name: 'Notifications, 12 unread' });
    expect(bell).toHaveAttribute('href', '/notifications');
    expect(within(bell).getByText('9+')).toBeInTheDocument();
    const avatar = screen.getByRole('link', { name: 'Your profile' });
    expect(bell.compareDocumentPosition(avatar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('UI-004 hides a page’s sub-line on a phone when the page says so', () => {
    atWidth(375);
    renderWithSession(screenWith({ subtitleOnPhone: false, subtitleOnTablet: false }), { me: AB });
    const line = screen.getByText('Turn your annual target into this month’s activity.');
    expect(wears(line, 375).split(' ')).toContain('hidden');
  });

  /*
   * *Changed 2026-11-04 (P19.1-T1 AC-1, ADR-0196; UI-112, Conflicts row 150):* **no grey sub-line at 768px and wider**,
   * whatever the page says; it showed from 1024px. A phone keeps each page's own rule.
   */
  it.each([768, 1024, 1280])('P19.1-T1 AC-1 draws no sub-line at %ipx, whatever the page says', (px) => {
    atWidth(px);
    renderWithSession(screenWith({ subtitleOnPhone: true }), { me: AB });
    const line = screen.getByText('Turn your annual target into this month’s activity.');
    expect(wears(line, px).split(' ')).toContain('hidden');
    // The phone is out of UI-112's scope: a page that keeps its sub-line there still does.
    expect(wears(line, 375).split(' ')).not.toContain('hidden');
  });

  it('P19.1-T1 AC-1 keeps a sub-line that prevents a mistake (a record’s state) at every size', () => {
    atWidth(1280);
    renderWithSession(
      <AgentShell><PageHeader title="DIMAS PRATAMA" subtitle="Closed on 3 Nov 2026" keepSubtitle /></AgentShell>,
      { me: AB },
    );
    const line = screen.getByText('Closed on 3 Nov 2026');
    for (const px of [375, 768, 1280]) expect(wears(line, px).split(' ')).not.toContain('hidden');
  });

  it('UI-004 leaves room under the content for the bar, the home indicator included (no content behind it)', () => {
    atWidth(375);
    renderWithSession(screenWith(), { me: AB });
    const main = screen.getByRole('main');
    expect(wears(main, 375)).toContain('pb-[calc(var(--tab-bar-space)+1.5rem)]');
    expect(wears(main, 375)).toContain('px-4');
    expect(wears(main, 1280)).toContain('lg:pb-14'.replace('lg:', ''));
  });

  /*
   * **Never under the clock** (the product owner's staging review, 2026-10-31: *the top of every screen looks blurred* on
   * an iPhone, partly as a Home Screen app). `viewport-fit=cover` (UI-103) draws the page under the status bar, where iOS
   * frosts what passes beneath; the field shell has no bar up there below 1024px. So the page starts below the top inset,
   * and a strip as tall as the inset, in the page's ground, stands over the page as it scrolls. jsdom computes no `env()`:
   * what is pinned is what each element asks for — 0px wherever there is no inset.
   */
  /*
   * *Changed 2026-11-04 (P19-T5 AC-4; UI-158, the cloud findings' R3):* the header starts **16px below the inset** on a
   * phone and a tablet — it started at the inset itself, inside the band iOS blurs (8px, 12px on a tablet, with none).
   */
  it('P19-T5 AC-4 starts the page header 16px below the top inset on a phone and a tablet; beside the sidebar 32px or that, the more', () => {
    atWidth(375);
    renderWithSession(screenWith(), { me: AB });
    const main = screen.getByRole('main');
    expect(wears(main, 375).split(' ')).toContain('pt-[calc(1rem+env(safe-area-inset-top))]');
    expect(wears(main, 768).split(' ')).toContain('pt-[calc(1rem+env(safe-area-inset-top))]');
    expect(wears(main, 1280).split(' ')).toContain('pt-[max(2rem,calc(1rem+env(safe-area-inset-top)))]');
    expect(main.className).not.toMatch(/pt-\[max\(0\.5rem|pt-\[max\(0\.75rem/);
    expect(main.className.split(/\s+/)).not.toContain('pt-2');
  });

  it.each([375, 768])('draws the status bar’s band at %ipx: fixed at the top, the inset tall, the page’s ground, hidden from readers', (px) => {
    atWidth(px);
    renderWithSession(screenWith(), { me: AB });
    const band = document.querySelector('[data-safe-top]') as HTMLElement;
    expect(band).toHaveAttribute('aria-hidden', 'true');
    expect(band).toHaveClass('fixed', 'inset-x-0', 'top-0', 'h-[env(safe-area-inset-top)]', 'bg-base', 'pointer-events-none');
    expect(wears(band, px).split(' ')).not.toContain('hidden');
    // Over the page as it scrolls (the calendar's pinned head is z-20), under the tab bar (z-40), every sheet and dialog
    // (z-50) and the toast (z-[60]); the floating bars (z-[9]) are at the foot and never meet it.
    expect(band).toHaveClass('z-30');
    expect(tabBar()).toHaveClass('z-40');
    expect(band.textContent).toBe('');
  });

  /*
   * *Changed 2026-11-04 (P19-T5 AC-4; UI-158):* from 1024px the band stays, **under the sidebar** — a tablet's Home Screen
   * app in landscape scrolled the page's column under its clock. Below the sidebar's `z-10`, so its navy still runs up.
   */
  it('P19-T5 AC-4 keeps the band from 1024px, under the sidebar, over the page’s column', () => {
    atWidth(1280);
    renderWithSession(screenWith(), { me: AB });
    const band = document.querySelector('[data-safe-top]') as HTMLElement;
    const worn = wears(band, 1280).split(' ');
    expect(worn).not.toContain('hidden');
    // `lg:z-[5]` over the phone's `z-30`: under the sidebar's `z-10`.
    expect(band.className.split(' ')).toContain('lg:z-[5]');
    expect(worn).toContain('z-[5]');
  });

  it('UI-008, P19.2-T1 AC-1 marks the field shell a V1 surface at every width — and the office’s pages now too (UI-146)', () => {
    atWidth(1280);
    const field = renderWithSession(screenWith(), { me: AB });
    expect(document.querySelector('[data-surface="v1"]')).not.toBeNull();
    field.unmount();
    route.path = '/people/members';
    renderWithSession(<Shell family="tenant" title="All Members">x</Shell>, {
      me: member({ isKpmOwner: true }, { permissions: ['member:read_profile'] }),
    });
    // The office console was not a V1 surface until P19.2-T1; the one shell is, for every role (ADR-0197 §2).
    expect(document.querySelector('[data-surface="v1"]')).not.toBeNull();
  });
});

describe('UI-004 the field shell from 1024px: the sidebar, regrouped as the sheet', () => {
  /*
   * *Changed 2026-11-04 (P19.1-T1 AC-1, ADR-0196; UI-112: one title row at every size, the avatar on its right):* the
   * title row carries the avatar from 1024px too; it was the sidebar's foot alone there, which keeps the account menu.
   */
  it.each([1024, 1280])('UI-004, P19.1-T1 AC-1 at %ipx draws the sidebar and no tab bar, and the avatar on the title row', (px) => {
    atWidth(px);
    renderWithSession(screenWith(), { me: CORE_LEADER });
    expect(tabBar()).toBeNull();
    const row = screen.getByRole('heading', { level: 1, name: 'Goal Setting' }).closest('[data-title-row]') as HTMLElement;
    const avatar = within(row).getByRole('link', { name: 'Your profile' });
    expect(avatar).toHaveAttribute('href', '/profile');
    expect(wears(avatar, px).split(' ')).not.toContain('hidden');
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });

  /*
   * *Changed 2026-11-20 (P19.17-T3 AC-4, AC-5; ADR-0269; part E, `sidebar-icons-laptop`):* the top section is **Home ·
   * Activity · Calendar · Unit Dashboard**, *Search agent* the field under the logo (P19.13-T2), **every group open**, a
   * core leader's extras — KPM · People — after *Program*, and **Pengaturan pinned** last, below the groups.
   */
  it('P19.17-T3 AC-4, AC-5 at 1280px lists the sidebar: the top section, every group open in part E’s order, Pengaturan last', () => {
    atWidth(1280);
    renderWithSession(screenWith(), { me: CORE_LEADER });
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const headings = () => Array.from(nav.querySelectorAll('[aria-controls^="nav-group"]'));
    // P19.35-T3 AC-2 (UI-245): the current page's group alone is open — *Goal Setting* is in *Me*.
    expect(headings().map((h) => [h.querySelector('span.truncate')?.textContent, h.getAttribute('aria-expanded')])).toEqual([
      ['Me', 'true'], ['Activities', 'false'], ['My team', 'false'], ['Programs', 'false'], ['KPM', 'false'], ['People', 'false'],
    ]);
    openEveryGroup(nav);
    const order = Array.from(nav.querySelectorAll('[aria-controls^="nav-group"] span.truncate, li > a, li > button, [data-sidebar-pinned] a'))
      .map((el) => (el.querySelector('span.truncate, [data-nav-label]')?.textContent ?? el.textContent ?? '').trim());
    // Unit Dashboard heads the sidebar's top section and is listed once; the sheet keeps it as *My team*'s first.
    expect(order).toEqual([
      'Home', 'Activity', 'Calendar', 'Unit Dashboard',
      'Me', 'Leads', 'Goal Setting', 'Personal Summary', 'Training', 'Surveys', 'Achievements', 'My Agency Office', 'Leaderboard', 'Guides',
      // P19.38-T1 AC-1 (ADR-0297 §1): Sales · Recruitment · Financial Needs Analysis · Simulasi premi · Proposal.
      'Activities', 'Sales', 'Recruitment', 'Financial Needs Analysis', 'Premium simulation', 'Proposal',
      'My team', 'Coaching', 'New Hires', 'User Management', 'Group Tree',
      // P19.40-T1 AC-2 (R9): Program's Campaign · Event · Agency Update.
      'Programs', 'Campaign', 'Event', 'Agency Update',
      'KPM', 'Overview', 'Advanced analytics', 'Strategic Leader Forum', 'Data upload',
      'People', 'All members', 'Import people', 'Org tree',
      'Settings',
    ]);
  });

  it('P19.17-T3 AC-5 writes the group names in small grey capitals with a chevron, no icon; no UNIT TOOLS', () => {
    atWidth(1280);
    renderWithSession(screenWith(), { me: AB });
    const heading = screen.getByRole('button', { name: 'My team' });
    expect(heading).toHaveClass('uppercase', 'text-xs', 'font-bold', 'text-secondary-muted');
    // Folded: the page (*Goal Setting*) is in *Me* (P19.35-T3 AC-2).
    expect(heading).toHaveAttribute('aria-expanded', 'false');
    expect(Array.from(heading.querySelectorAll('svg')).map((svg) => svg.getAttribute('data-icon'))).toEqual(['ti-chevron-down']);
    expect(screen.queryByText(/unit tools/i)).not.toBeInTheDocument();
  });

  it('UI-004, UI-012 Search agent opens the agent search picker over the page, focused, and Escape closes it', async () => {
    atWidth(1280);
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true, status: 200, json: async () => ({ members: [], items: [], unread: 0, total: 0, page: 1, pageSize: 1 }),
    } as Response)));
    renderWithSession(screenWith(), { me: AB });
    const trigger = screen.getByRole('button', { name: 'Search agent' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
    await userEvent.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: 'Search agent' });
    await waitFor(() => expect(within(dialog).getByRole('combobox')).toHaveFocus());
    await userEvent.keyboard('{Escape}{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Search agent' })).not.toBeInTheDocument());
  });

  it('P19.13-T2 AC-3 Search agent is a 40px field under the logo, for a leader only', () => {
    atWidth(1280);
    const leader = renderWithSession(screenWith(), { me: AB });
    const field = screen.getByRole('button', { name: 'Search agent' });
    expect(field).toHaveAttribute('data-search-agent');
    expect(field).toHaveClass('h-10', 'rounded-xl', 'bg-secondary-contrast/[0.08]');
    // Under the logo row, above the nav.
    expect(field.compareDocumentPosition(screen.getByRole('navigation', { name: 'Main' }))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(within(screen.getByRole('navigation', { name: 'Main' })).queryByText('Search agent')).not.toBeInTheDocument();
    leader.unmount();
    renderWithSession(screenWith(), { me: AGENT });
    expect(screen.queryByText('Search agent')).not.toBeInTheDocument();
    expect(screen.queryByText('Unit Dashboard')).not.toBeInTheDocument();
  });
});

describe('UI-004 the Lainnya sheet', () => {
  async function openSheet(me: Me = AB, px = 375) {
    atWidth(px);
    renderWithSession(screenWith(), { me });
    await userEvent.click(within(tabBar()!).getByRole('button', { name: 'More' }));
    return screen.findByRole('dialog', { name: 'More' });
  }
  /** A group's heading by its name, before the extras' tag (P19.17-T3 AC-7), which is its own element. */
  const nameOf = (h: HTMLElement) => h.querySelector('[data-group-name]')?.textContent;
  const groupsOf = (sheet: HTMLElement) => within(sheet).getAllByRole('heading', { level: 2 }).map(nameOf);
  const tilesOf = (sheet: HTMLElement, group: string) => within(
    within(sheet).getAllByRole('heading', { level: 2 }).find((h) => nameOf(h) === group)!.closest('section')!,
  ).getAllByRole('listitem').map((li) => (li.textContent ?? '').trim());

  it('UI-004 opens from More: the account row on top, then the groups as 4-column tiles, then Sign out last', async () => {
    const sheet = await openSheet();
    expect(within(tabBar()!).getByRole('button', { name: 'More' })).toHaveAttribute('aria-expanded', 'true');
    const change = within(sheet).getByRole('link', { name: /Change photo/ });
    expect(change).toHaveAttribute('href', '/profile');
    expect(within(sheet).getByText('Rina')).toBeInTheDocument();
    expect(within(sheet).getByText('AB · 0417 · Cempaka Putih')).toBeInTheDocument();
    expect(groupsOf(sheet)).toEqual(['Me', 'Activities', 'My team', 'Programs']);
    expect(tilesOf(sheet, 'Me')).toEqual(['Leads', 'Goal Setting', 'Personal Summary', 'Training', 'Surveys', 'Achievements', 'My Agency Office', 'Leaderboard', 'Guides']);
    // P19.35-T3 AC-2 (UI-245): the two new tiles say *New*, drawn at the icon's corner and in the name.
    expect(within(sheet).getByRole('link', { name: 'Achievements, New' })).toHaveAttribute('href', '/achievements');
    expect(within(sheet).getByRole('link', { name: 'Leaderboard, New' }).querySelector('[data-tile-fresh="New"]')).not.toBeNull();
    expect(tilesOf(sheet, 'My team')).toEqual(['Unit Dashboard', 'Coaching', 'New Hires', 'User Mgmt', 'Group Tree']);
    for (const grid of sheet.querySelectorAll('ul')) expect(grid).toHaveClass('grid-cols-4');
    const buttons = within(sheet).getAllByRole('button');
    expect(buttons[buttons.length - 1]).toHaveAccessibleName('Sign out');
    expect(buttons[buttons.length - 1]).toHaveClass('text-pill-red-ink');
  });

  it('P19.17-T3 AC-7 gives a core leader the sidebar’s groups in its order — KPM, People, Pengaturan — tagged Core leader, orange', async () => {
    const sheet = await openSheet(CORE_LEADER);
    expect(groupsOf(sheet)).toEqual(['Me', 'Activities', 'My team', 'Programs', 'KPM', 'People', 'Settings']);
    expect(tilesOf(sheet, 'KPM')).toEqual(['Overview', 'Advanced analytics', 'Strategic Leader Forum', 'Data upload']);
    expect(tilesOf(sheet, 'People')).toEqual(['All members', 'Import people', 'Org tree']);
    expect(tilesOf(sheet, 'Settings')).toEqual(['KPM settings']);
    expect(tilesOf(sheet, 'My team')).toContain('Group Tree');
    for (const group of ['KPM', 'People', 'Settings']) {
      const heading = within(sheet).getAllByRole('heading', { level: 2 }).find((h) => nameOf(h) === group)!;
      expect(heading.querySelector('[data-sheet-tag]')).toHaveTextContent('Core leader');
    }
    expect(within(sheet).getByRole('link', { name: 'Advanced analytics' })).toHaveAttribute('href', '/kpm/advanced-analytics');
    expect(within(sheet).getByRole('link', { name: 'KPM settings' })).toHaveAttribute('href', '/kpm/settings');
    // The extras' tiles are the orange tint; the field's the grey (`lainnya-owner-mobile`).
    expect(within(sheet).getByRole('link', { name: 'Overview' }).querySelector('[aria-hidden]')).toHaveClass('bg-primary-50');
    expect(within(sheet).getByRole('link', { name: 'Leads' }).querySelector('[aria-hidden]')).toHaveClass('bg-pill-grey');
  });

  it('P19.17-T3 AC-7 gives the Owner the same groups, tagged KPM Owner, KPM admins in People and no Group Tree', async () => {
    const sheet = await openSheet(member({ directCount: 3, isKpmOwner: true }, { permissions: ['member:read_profile'] }));
    expect(groupsOf(sheet)).toEqual(['Me', 'Activities', 'My team', 'Programs', 'KPM', 'People', 'Settings']);
    expect(tilesOf(sheet, 'People')).toEqual(['All members', 'Import people', 'Org tree', 'KPM admins']);
    expect(tilesOf(sheet, 'My team')).toEqual(['Unit Dashboard', 'Coaching', 'New Hires', 'User Mgmt']);
    expect(sheet.querySelector('[data-sheet-tag]')).toHaveTextContent('KPM Owner');
    expect(sheet.textContent).not.toMatch(/KPM Analytics|Core leaders & groups|\bGuide\b/);
    // Keluar, an outlined pill, after the last group.
    const signOut = within(sheet).getByRole('button', { name: 'Sign out' });
    expect(signOut).toHaveClass('rounded-pill', 'border');
  });

  it('P19.17-T3 AC-7 a normal AB: Saya · Aktivitas · Tim saya · Program only', async () => {
    const sheet = await openSheet(AB);
    expect(groupsOf(sheet)).toEqual(['Me', 'Activities', 'My team', 'Programs']);
    expect(sheet.querySelector('[data-sheet-tag]')).toBeNull();
  });

  it('UI-004 hides from an Agent what they may not open: no KPM group, and Tim saya holds User Mgmt alone', async () => {
    const sheet = await openSheet(AGENT, 360);
    expect(groupsOf(sheet)).toEqual(['Me', 'Activities', 'My team', 'Programs']);
    expect(tilesOf(sheet, 'My team')).toEqual(['User Mgmt']);
    expect(within(sheet).getByRole('link', { name: 'User Mgmt' })).toHaveAttribute('href', '/user-management/kpm');
    for (const name of ['Coaching', 'Group Tree', 'New Hires', 'Strategic Leader Forum']) {
      expect(within(sheet).queryByRole('link', { name })).not.toBeInTheDocument();
    }
  });

  it('the lead’s intake: a new hire’s 90-day activation is the first tile of Saya', async () => {
    const sheet = await openSheet(member({ orgLevelCode: 'AGENT', hierarchyRole: 'agent' }, { activation: { open: true, complete: false } }));
    expect(tilesOf(sheet, 'Me')[0]).toBe('90-day activation');
    expect(within(sheet).getByRole('link', { name: '90-day activation' })).toHaveAttribute('href', '/activation');
  });

  it('UI-004 makes every sidebar page reachable from the bar or the sheet', async () => {
    atWidth(1280);
    const desk = renderWithSession(screenWith(), { me: CORE_LEADER });
    const sidebar = Array.from(screen.getByRole('navigation', { name: 'Main' }).querySelectorAll('a[href]'))
      .map((a) => a.getAttribute('href'));
    desk.unmount();
    const sheet = await openSheet(CORE_LEADER);
    const reachable = new Set([
      ...Array.from(tabBar()!.querySelectorAll('a[href]')).map((a) => a.getAttribute('href')),
      ...Array.from(sheet.querySelectorAll('a[href]')).map((a) => a.getAttribute('href')),
    ]);
    expect(sidebar.filter((href) => !reachable.has(href))).toEqual([]);
  });

  it('UI-004 closes on Escape and gives the focus back to More; on ✕ and on the backdrop as well', async () => {
    const sheet = await openSheet();
    expect(within(sheet).getByRole('button', { name: 'Close' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'More' })).not.toBeInTheDocument();
    expect(within(tabBar()!).getByRole('button', { name: 'More' })).toHaveFocus();

    await userEvent.click(within(tabBar()!).getByRole('button', { name: 'More' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'More' })).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'More' })).not.toBeInTheDocument();

    await userEvent.click(within(tabBar()!).getByRole('button', { name: 'More' }));
    await screen.findByRole('dialog', { name: 'More' });
    await userEvent.click(document.querySelector('[data-scrim]')!);
    expect(screen.queryByRole('dialog', { name: 'More' })).not.toBeInTheDocument();
  });

  it('UI-004 closes when its head is swiped down, and not on a small drag', async () => {
    const sheet = await openSheet();
    const head = sheet.querySelector('[data-sheet-head]')!;
    fireEvent.touchStart(head, { touches: [{ clientY: 100 }] });
    fireEvent.touchEnd(head, { changedTouches: [{ clientY: 130 }] });
    expect(screen.getByRole('dialog', { name: 'More' })).toBeInTheDocument();
    fireEvent.touchStart(head, { touches: [{ clientY: 100 }] });
    fireEvent.touchEnd(head, { changedTouches: [{ clientY: 220 }] });
    expect(screen.queryByRole('dialog', { name: 'More' })).not.toBeInTheDocument();
  });

  it('UI-004 keeps Tab inside the sheet: from the last it goes round to the first, and back', async () => {
    const sheet = await openSheet();
    const first = within(sheet).getByRole('link', { name: /Change photo/ });
    const buttons = within(sheet).getAllByRole('button');
    const last = buttons[buttons.length - 1];
    act(() => last.focus());
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
  });

  it('UI-004 signs out from Sign out', async () => {
    const signOut = vi.fn(async () => undefined);
    atWidth(375);
    renderWithSession(screenWith(), { me: AB, signOut });
    await userEvent.click(within(tabBar()!).getByRole('button', { name: 'More' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'More' })).getByRole('button', { name: 'Sign out' }));
    expect(signOut).toHaveBeenCalled();
  });

  it('UI-004 makes More the current tab on a page the sheet holds, and marks its tile', async () => {
    route.path = '/leads';
    const sheet = await openSheet();
    expect(within(tabBar()!).getByRole('button', { name: 'More' })).toHaveAttribute('aria-current', 'page');
    expect(within(sheet).getByRole('link', { name: 'Leads' })).toHaveAttribute('aria-current', 'page');
  });

  it('UI-004, ADR-0180 in Indonesian: Lainnya, Saya · Aktivitas · Tim saya · Program, Ubah foto, Keluar — and the ID | EN switch here, not on the page', async () => {
    atWidth(375);
    renderLive(screenWith(), { me: CORE_LEADER });
    // No switch in the page's header on a phone (ADR-0180 reverses I-533's placement there).
    expect(screen.getByRole('main').querySelector('[data-language-switch]')).toBeNull();
    await userEvent.click(within(tabBar()!).getByRole('button', { name: 'Lainnya' }));
    const sheet = await screen.findByRole('dialog', { name: 'Lainnya' });
    expect(groupsOf(sheet)).toEqual(['Saya', 'Aktivitas', 'Tim saya', 'Program', 'KPM', 'People', 'Pengaturan']);
    expect(within(sheet).getByRole('link', { name: 'Pengaturan KPM' })).toHaveAttribute('href', '/kpm/settings');
    expect(within(sheet).getByRole('link', { name: /Ubah foto/ })).toBeInTheDocument();
    expect(within(sheet).getByRole('group', { name: 'Bahasa' })).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Keluar' })).toBeInTheDocument();
    // *Survei* is the reader's word (P19.5-T4, C-R2); no item is *Segera hadir* any more.
    expect(within(sheet).getByRole('link', { name: 'Survei' })).toHaveAttribute('href', '/surveys');
    // The destinations stay as the report writes them, in both languages.
    expect(within(sheet).getByRole('link', { name: 'Goal Setting' })).toBeInTheDocument();
  });

  /*
   * *Changed 2026-11-04 (P19.1-T1 AC-1, ADR-0196; UI-112, Conflicts row 145):* **no *ID | EN* on any page at any size**
   * — ADR-0180 §3 kept it in a desktop's page header. It lives in the account menu: the sidebar foot's, from 1024px.
   */
  it.each([768, 1024, 1280])('P19.1-T1 AC-1 draws no ID | EN on the page at %ipx', (px) => {
    atWidth(px);
    renderLive(screenWith(), { me: AB });
    expect(screen.getByRole('main').querySelector('[data-language-switch]')).toBeNull();
  });

  it('P19.1-T1 AC-1 puts ID | EN in the account menu from 1024px, under who is signed in', async () => {
    atWidth(1280);
    renderLive(screenWith(), { me: AB });
    expect(screen.getByRole('main').querySelector('[data-language-switch]')).toBeNull();
    expect(document.querySelector('[data-account-language]')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Rina/ }));
    const panel = document.querySelector('[data-account-panel]') as HTMLElement;
    const language = within(panel).getByRole('group', { name: 'Bahasa' });
    expect(language).toHaveAttribute('data-language-switch', 'bar');
    expect(within(language).getByRole('button', { name: 'ID' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('UI-004 passes axe with the sheet open, and with the tab bar alone', async () => {
    atWidth(375);
    renderWithSession(screenWith(), { me: CORE_LEADER });
    const rules = { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } };
    expect((await axe(document.body, rules)).violations).toEqual([]);
    await userEvent.click(within(tabBar()!).getByRole('button', { name: 'More' }));
    await screen.findByRole('dialog', { name: 'More' });
    await waitFor(async () => expect((await axe(document.body, rules)).violations).toEqual([]));
  });
});
