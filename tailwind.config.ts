import type { Config } from 'tailwindcss';

/**
 * A colour token that takes an opacity modifier — `bg-amber/15`, `bg-navy/[0.06]`.
 *
 * **A bare `var(--color-amber)` does not.** Tailwind 3 cannot see a colour inside a custom
 * property, so it cannot split it into channels, and it drops every class that asks for an opacity
 * — no rule is emitted at all. That is how every tint in the product rendered transparent: the role
 * badge's wash, the leads table's status rungs, the notices, the hover states, the KPI tiles. Found
 * walking the *Active (MAA)* column in a browser (ADR-0054), whose tinted circles were not there,
 * after every jsdom test had passed — jsdom applies no stylesheet, so no test could have seen it.
 *
 * `color-mix` against `transparent` is how Tailwind 4 does it, and it keeps the token a token:
 * `<alpha-value>` is `1` for `bg-amber` and `0.15` for `bg-amber/15`. `theme.spec.ts` compiles the
 * classes and asserts the rules exist, so this cannot silently go back.
 */
const token = (name: string) => `color-mix(in srgb, var(--color-${name}) calc(<alpha-value> * 100%), transparent)`;

/**
 * The theme maps to the CSS custom properties in globals.css, so a token change
 * propagates without rebuilding class names — and so no component ever needs a raw
 * hex value. `bg-[#F2994A]` fails review.
 */
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    /**
     * **`text-base` is a size and must never also be a colour.**
     *
     * `colors.base` and `fontSize.base` both generate a `.text-base` rule, and the colour one is
     * emitted second — so `text-base` painted every element it was on in `--color-base`, a
     * near-white. It only showed where nothing set a colour afterwards and the class carried extra
     * specificity: `[&_td]:text-base` on the leads table (0,1,1) beat the cell's own `.text-navy`
     * (0,1,0), and the row number and the registered date came out invisible on white.
     *
     * **At `theme`, not `theme.extend`.** Inside `extend` this merged with the default scale, and
     * the default `textColor` *is* `theme('colors')` — so `base` came straight back through it and
     * the rule stayed in the stylesheet. Declared here it replaces the scale, and `theme('colors')`
     * resolves after the extend below, so every other colour survives, `text-white` included.
     *
     * Nothing wants near-white text on a light ground; `text-card` and `text-white` exist for the
     * dark ones. `theme.spec.ts` asserts no colour name collides with a font size again.
     */
    textColor: ({ theme }) => {
      const { base: _base, ...rest } = theme('colors') as Record<string, string>;
      return rest;
    },
    extend: {
      colors: {
        navy: { DEFAULT: token('navy'), soft: token('navy-soft') },
        amber: {
          DEFAULT: token('amber'),
          dark: token('amber-dark'),
          deep: token('amber-deep'),
          ink: token('amber-ink'),
        },
        /*
         * **A KPM's two colours** (P19.6-T1 AC-1; ADR-0218 §6; *Brand tokens*): every brand use reads these,
         * never `amber` or `navy`, which stay as the fixed palette their defaults point at (`styles/brand-sweep.spec.ts`).
         */
        primary: {
          DEFAULT: token('primary'),
          hover: token('primary-hover'),
          contrast: token('primary-contrast'),
          ink: token('primary-ink'),
          deep: token('primary-deep'),
          'on-secondary': token('primary-on-secondary'),
          50: token('primary-50'),
          100: token('primary-100'),
        },
        secondary: {
          DEFAULT: token('secondary'),
          hover: token('secondary-hover'),
          contrast: token('secondary-contrast'),
          ink: token('secondary-ink'),
          muted: token('secondary-muted'),
          50: token('secondary-50'),
          100: token('secondary-100'),
        },
        /*
         * **Words, status and lines on a secondary surface, and a primary button on one** (fix-brand-colors): a card
         * filled `bg-secondary` writes these, never the fixed `on-navy-*`, which read only on navy.
         */
        'on-secondary': {
          accent: token('on-secondary-accent'),
          success: token('on-secondary-success'),
          alert: token('on-secondary-alert'),
          lavender: token('on-secondary-lavender'),
          line: token('on-secondary-line'),
        },
        'action-on-secondary': {
          DEFAULT: token('action-on-secondary'),
          contrast: token('action-on-secondary-contrast'),
          hover: token('action-on-secondary-hover'),
        },
        'focus-ring': token('focus-ring'),
        base: token('base'),
        card: token('card'),
        muted: token('muted'),
        hairline: token('hairline'),
        // UI V1 (UI-008, the report's token table). A card's edge: the hairline, and none on a V1 surface (`globals.css`).
        'card-edge': token('card-edge'),
        // The four status pills, tint and words (D-27: never a dot).
        pill: {
          red: token('pill-red'),
          'red-ink': token('pill-red-ink'),
          amber: token('pill-amber'),
          'amber-ink': token('pill-amber-ink'),
          green: token('pill-green'),
          'green-ink': token('pill-green-ink'),
          grey: token('pill-grey'),
          'grey-ink': token('pill-grey-ink'),
          // The Group Tree's *Anda* pill on the reader's own row (UI-059; W1-B's shared person row).
          blue: token('pill-blue'),
          'blue-ink': token('pill-blue-ink'),
        },
        // Words on white, and words on navy.
        signal: {
          red: token('signal-red'), green: token('signal-green'), grey: token('signal-grey'), amber: token('signal-amber'),
        },
        'on-navy': {
          red: token('on-navy-red'),
          // P19.26-T0 AC-4 (ADR-0284 §4; UI-206): the navy card's light orange, its big numbers and its %.
          orange: token('on-navy-orange'),
          green: token('on-navy-green'),
          lavender: token('on-navy-lavender'),
          // The ratio card's *Target X*, and the line between its rows (UI-053; W1-B).
          muted: token('on-navy-muted'),
          line: token('on-navy-line'),
        },
        // WhatsApp's round button (UI-081; W1-B's `ContactButtons`).
        whatsapp: token('whatsapp'),
        // P19.44-T5 AC-4 (P0-9): the segitiga asuransi's layer states — fill, stroke and words.
        segitiga: {
          covered: token('segitiga-covered'), 'covered-ink': token('segitiga-covered-ink'),
          missing: token('segitiga-missing'), 'missing-ink': token('segitiga-missing-ink'),
          none: token('segitiga-none'), 'none-line': token('segitiga-none-line'), 'none-ink': token('segitiga-none-ink'),
          partial: token('segitiga-partial'), 'partial-ink': token('segitiga-partial-ink'),
        },
        // The one ink, the desktop's row under the pointer, a divider between rows, the tree's lines, the Recruitment bar.
        ink: token('ink'),
        'hover-row': token('hover-row'),
        divider: token('divider'),
        line: token('line'),
        lavender: token('lavender'),
        'sidebar-text': token('sidebar-text'),
        'input-focus': token('input-focus'),
        success: token('success'),
        club: { chairman: token('club-chairman') },
        // MDRT's poster fill, and its ✓ on the roster at 4.03:1 (P18.2-T7, row 44).
        gold: { DEFAULT: token('gold'), ink: token('gold-ink') },
        alert: token('alert'),
        neutral: token('neutral'),
        info: token('info'),
        // Travel (H-19). `DEFAULT` and `ink` merge into Tailwind's own teal scale, which no component
        // uses: `bg-teal`, `border-teal` and `text-teal-ink` are the calendar's.
        teal: { DEFAULT: token('teal'), ink: token('teal-ink') },
        // The calendar's *Tugas* blue and a phone's today (P19.1-T3; UI-154; *November 2026 tokens*):
        // `bg-tugas`, `text-tugas-ink`, `border-tugas-edge`, `bg-today`, `text-today-ink`.
        tugas: { DEFAULT: token('tugas'), ink: token('tugas-ink'), edge: token('tugas-edge') },
        today: { DEFAULT: token('today'), ink: token('today-ink') },
        // The *Potensi* switch, the avatar's ✓ badges, the *n potensi* pill and a kandidat's avatar (P19.1-T2, T6; UI-153,
        // UI-155): `bg-switch-off`, `border-switch-off-edge`, `bg-badge-potensi`, `bg-badge-won`, `bg-potensi`,
        // `text-potensi-ink`, `bg-kandidat`, `text-kandidat-ink`.
        'switch-off': { DEFAULT: token('switch-off'), edge: token('switch-off-edge') },
        badge: { potensi: token('badge-potensi'), won: token('badge-won') },
        potensi: { DEFAULT: token('pill-potensi'), ink: token('pill-potensi-ink') },
        kandidat: { DEFAULT: token('avatar-kandidat'), ink: token('avatar-kandidat-ink') },
        // P19.35 (UI-240 to UI-243 (24 Nov); *Gamification tokens*): a tier's card and medal, the flame by its
        // band, the strip's four states, and the podium's three places.
        tier: {
          bronze: { from: token('tier-bronze-from'), to: token('tier-bronze-to'), medal: token('tier-bronze-medal'), 'medal-dark': token('tier-bronze-medal-dark') },
          silver: { from: token('tier-silver-from'), to: token('tier-silver-to'), medal: token('tier-silver-medal'), 'medal-dark': token('tier-silver-medal-dark') },
          gold: { from: token('tier-gold-from'), to: token('tier-gold-to'), medal: token('tier-gold-medal'), 'medal-dark': token('tier-gold-medal-dark') },
          platinum: { from: token('tier-platinum-from'), to: token('tier-platinum-to'), medal: token('tier-platinum-medal'), 'medal-dark': token('tier-platinum-medal-dark') },
          diamond: { from: token('tier-diamond-from'), to: token('tier-diamond-to'), medal: token('tier-diamond-medal'), 'medal-dark': token('tier-diamond-medal-dark') },
        },
        flame: {
          grey: { DEFAULT: token('flame-grey'), core: token('flame-grey-core') },
          yellow: { DEFAULT: token('flame-yellow'), core: token('flame-yellow-core') },
          orange: { DEFAULT: token('flame-orange'), core: token('flame-orange-core') },
          red: { DEFAULT: token('flame-red'), core: token('flame-red-core') },
          purple: { DEFAULT: token('flame-purple'), core: token('flame-purple-core') },
          blue: { DEFAULT: token('flame-blue'), core: token('flame-blue-core') },
          face: token('flame-face'),
        },
        streak: {
          risk: { DEFAULT: token('streak-risk'), edge: token('streak-risk-edge'), ink: token('streak-risk-ink') },
          safe: { DEFAULT: token('streak-safe'), edge: token('streak-safe-edge') },
          off: { DEFAULT: token('streak-off'), edge: token('streak-off-edge'), ink: token('streak-off-ink') },
        },
        podium: {
          1: { DEFAULT: token('podium-1'), tint: token('podium-1-tint') },
          2: { DEFAULT: token('podium-2'), tint: token('podium-2-tint') },
          3: { DEFAULT: token('podium-3'), tint: token('podium-3-tint') },
        },
        // P19.22-T6, T7 (DESIGN-RULES; ADR-0276): the NPS bar, *Status kerja*, *Lama di KPM*, the response panel's agents.
        nps: { promoter: token('nps-promoter'), passive: token('nps-passive'), detractor: token('nps-detractor') },
        survey: { 'part-time': token('survey-part-time'), agent: token('survey-agent') },
        tenure: { 1: token('tenure-1'), 2: token('tenure-2'), 3: token('tenure-3'), 4: token('tenure-4') },
        role: {
          ab: token('role-ab'),
          aab: token('role-aab'),
          agent: token('role-agent'),
        },
      },
      fontFamily: {
        display: 'var(--font-display)',
        body: 'var(--font-body)',
      },
      // Nine steps replacing the prototype's 18 sizes, several separated by half a
      // pixel. Declared in rem so browser zoom and OS text sizing work.
      //
      // **The five steps under 16px are custom properties** (`globals.css`), at the same rem they
      // always had, so a phone can move them and nothing wider does (ADR-0167, the client's UI review
      // of 2026-10-26): below 768px `2xs` and `xs` read 12px, the floor (UI-029), and inside a field all
      // five read 16px, so iOS does not zoom the page on focus (UI-014). One rule each, rather than a
      // `max-md:` class on 244 call sites. `theme.spec.ts` pins the values.
      fontSize: {
        '2xs': ['var(--text-2xs)', '1.4'],
        xs: ['var(--text-xs)', '1.4'],
        sm: ['var(--text-sm)', '1.45'],
        base: ['var(--text-base)', '1.45'],
        md: ['var(--text-md)', '1.45'],
        lg: ['1rem', '1.45'],
        xl: ['1.125rem', '1.2'],
        '2xl': ['1.25rem', '1.2'],
        '3xl': ['1.75rem', '1.2'],
        // A page's title (UI V1, UI-004, UI-008): 20px, 22px from 768px, 24px from 1024px — the width is the stylesheet's.
        title: ['var(--text-title)', '1.2'],
        // The Super Admin's phone type scale's two sizes the scale lacked (P19.26-T0 AC-4; ADR-0284 §4): 15px and 24px.
        row: ['var(--text-row)', '1.4'],
        figure: ['var(--text-figure)', '1.2'],
      },
      // `lg` is a card's corner: 12px, and 16px on a V1 surface; `row` a row's or a tile's inside one, 14px there (UI-008).
      // `sidebar` the floating panel's 20px corners (P19.13-T2, UI-196).
      borderRadius: {
        sm: '4px', md: '8px', lg: 'var(--radius-card)', row: 'var(--radius-row)', pill: '999px', sidebar: 'var(--radius-sidebar)',
      },
      boxShadow: { modal: 'var(--shadow-modal)', bar: 'var(--shadow-bar)' },
      /*
       * **The desktop frame's spacing scale** (P19.13-T1 AC-1, AC-4; UI-192, UI-194; ADR-0252): `gap-cards` 16px between
       * sibling cards, `gap-section` / `mb-section` 24px between sections and under the title row, `px-frame` the frame's
       * 32px sides. Used behind `lg:` only: the phone keeps its own spacing.
       */
      spacing: {
        sidebar: 'var(--sidebar-width)',
        cards: 'var(--space-cards)',
        section: 'var(--space-section)',
        frame: 'var(--page-frame-gutter)',
      },
      // The frame's 1320px and a form's or a reading column's 720px (UI-192, UI-198): `lg:max-w-frame`, `lg:max-w-form`.
      maxWidth: { frame: 'var(--page-frame-max)', form: 'var(--form-max)' },
    },
  },
  plugins: [],
};

export default config;
