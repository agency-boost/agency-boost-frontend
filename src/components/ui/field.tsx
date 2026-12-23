import React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import { REMOVED_ON_PHONE, SWITCH_LINE_PHONE, SWITCH_TAP_PHONE, TAP_TARGET } from '@/components/ui/phone';
import { BUTTON_TOUCH, FIELD_TOUCH, TAP_TARGET_TABLET } from '@/components/ui/touch';
import { ConsoleCode } from '@/components/ui/console-code';
import { CodeWord, ErrorWords } from '@/components/ui/ui-words';
import { errorReference } from '@/lib/browser-errors';

/** One place, so `FieldRow.Actions`'s spacer is the same height as a label by construction. */
const LABEL_CLASS = 'text-sm font-semibold text-navy';

/**
 * Fields laid out across a row, lining up whether or not they carry a hint.
 *
 * **The row is `items-start`, and that is the whole fix.** It was `items-end`, which lined the
 * inputs up only by accident: the hint used to sit *between* label and input, so every field was
 * the same height. Moving the hint below the control — which is where it belongs — took the
 * accident away, and a hinted field started riding up while its neighbour sat low.
 *
 * Top-aligning makes it structural instead: every field starts with a label, so labels line up and
 * inputs line up, and a hint hangs below its own field pushing nothing.
 */
export function FieldRow({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn('flex flex-wrap items-start gap-3', className)}>{children}</div>;
}

/**
 * The buttons that belong to a {@link FieldRow} — Add and Cancel, Save and Cancel.
 *
 * **A button has no label, so top-aligning would put it level with the labels rather than with
 * the inputs.** The spacer is an empty element carrying the label's own classes, so it is exactly
 * a label tall — by construction, not by a measured offset that a change to the type scale would
 * silently break.
 */
FieldRow.Actions = function FieldRowActions({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <span aria-hidden="true" className={LABEL_CLASS}>{'\u00a0'}</span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
};

export function Field({
  label,
  hint,
  hintOnPhone = true,
  error,
  htmlFor,
  children,
  className,
}: {
  /**
   * Usually a string. `ReactNode` because a label may carry a badge — *Months left this year* with
   * an `auto` chip beside it (the agent-app prototype at `:2913`) — and a badge inside the `<label>` is how the
   * prototype does it and how it stays on the same line as the words it qualifies.
   */
  label: React.ReactNode;
  hint?: string;
  /**
   * `false`: **the hint is not drawn below 768px** — the client's *Remove* verdict on a grey sentence (P18.7-T7
   * AC-1; ADR-0167 §7). It still describes the control there, as it does at every width: a screen reader reads a
   * description it is not shown.
   */
  hintOnPhone?: boolean;
  error?: string;
  htmlFor: string;
  children: React.ReactNode;
  className?: string;
}) {
  const hintId = hint ? `${htmlFor}-hint` : undefined;
  const errorId = error ? `${htmlFor}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  /*
   * The hint is **linked**, not merely printed beside the field.
   *
   * It rendered as a loose `<p>`, so a screen reader announced the label and stopped —
   * every *"Permanent once saved"*, every *"The server checks this too"* was invisible to
   * the readers most likely to need it. Cloning the control is the only way to attach it
   * without making every caller remember an id.
   */
  const described = React.isValidElement(children) && describedBy
    ? React.cloneElement(children as React.ReactElement<{ 'aria-describedby'?: string }>, {
      'aria-describedby': describedBy,
    })
    : children;

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={htmlFor} className={LABEL_CLASS}>
        {label}
      </label>
      {described}
      {/*
       * **Below the control, never between it and the label.**
       *
       * Two fields side by side, one hinted and one not, put their inputs on different lines —
       * the hinted one pushed down by the height of its own hint. The client's report was that
       * the rows looked broken, and they were: the only thing holding them apart was guidance
       * that belongs *after* the thing it describes anyway.
       *
       * `aria-describedby` is id-based, so nothing announced changes. Hint before error keeps
       * the visual order matching the `describedBy` string built above.
       */}
      {hint && <p id={hintId} className={cn('text-xs text-muted', !hintOnPhone && REMOVED_ON_PHONE)}>{hint}</p>}
      {/* Announced to assistive technology, not just coloured red. */}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-semibold text-alert">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * The stable code of the row being edited — shown, and not changeable.
 *
 * **`readOnly`, not `disabled`, and the difference is the whole point.** A disabled input leaves
 * the tab order and most screen readers skip it, so the reader who most needs to be told *"this is
 * the identity and you cannot change it"* would be told nothing at all. `readOnly` looks the same
 * greyed, announces as read-only, and — the part that matters in practice — can be **selected and
 * copied**, which is one of the two reasons to put a code on a screen.
 *
 * This replaces `ReadOnlyField` for codes. `ReadOnlyField` stays for the platform facts it was
 * built for — a tenant's time zone, its currency, its owner — which are not form fields at all.
 */
export function CodeField({
  id,
  value,
  reason,
  className,
  inputClassName,
}: {
  id: string;
  value: string;
  /** Why it cannot change. Not optional: a greyed field with no explanation reads as broken. */
  reason: string;
  className?: string;
  /** The box's own classes beside its look — `CONTROL_PHONE`, where a screen's fields are 44px on a phone (P18.9-T7). */
  inputClassName?: string;
}) {
  return (
    <Field label={<CodeWord />} htmlFor={id} hint={reason} className={className}>
      <TextInput id={id} value={value} readOnly className={cn('bg-base text-muted', inputClassName)} />
    </Field>
  );
}

/**
 * A value the form shows but nobody can change.
 *
 * Not a disabled `TextInput`: a disabled control says *not available right now*, and
 * these are permanent v1 product decisions — a KPM's time zone and its currency. It is
 * not a `Field` either, because a `<label>` with nothing to label is a lie to a screen
 * reader; this is a `<dl>` row, which is what the office detail screen already uses for
 * the same two values.
 *
 * A value shown with no control and no explanation reads as a field that failed to load, so
 * the reason is left out only where the screen already says it beside the figure: Goal
 * Settings' carrier APE, whose provenance marker sits on the *Already produced* tile under it,
 * or in this label when there is no tile to carry it (ADR-0063 §5, P10.1-T6) — which is why the
 * label may hold more than text. Everywhere else the reason is given.
 *
 * **`layout="field"` stands among inputs** (P10.1-T8). In a {@link FieldRow} the default — a box with
 * the label inside it — put its label below the row's labels and its figure nowhere near the inputs',
 * and the client found Goal Settings' row lopsided. As a field, the label is a `Field`'s, on the row's
 * label line, and the figure sits in a box an affixed input's height and border, so labels line up
 * with labels and the figure with the inputs. The page's ground, not an input's white, is what says it
 * cannot be typed into.
 */
export function ReadOnlyField({
  label,
  value,
  reason,
  layout = 'card',
  className,
}: {
  label: React.ReactNode;
  value: string;
  reason?: string;
  /** `card`, the default, is a box of its own; `field` lines up with the inputs of a `FieldRow`. */
  layout?: 'card' | 'field';
  className?: string;
}) {
  if (layout === 'field') {
    return (
      <dl className={cn('flex flex-col gap-1', className)}>
        <dt className={LABEL_CLASS}>{label}</dt>
        <dd className="flex h-10 items-center rounded-md border-[1.5px] border-hairline bg-base px-3 text-base text-navy">
          {value}
        </dd>
        {reason && <dd className="text-xs text-muted">{reason}</dd>}
      </dl>
    );
  }
  return (
    <dl className={cn('flex flex-col gap-1 rounded-md border border-hairline bg-base p-3', className)}>
      <dt className="text-sm font-semibold text-navy">{label}</dt>
      <dd className="text-md text-navy">{value}</dd>
      {reason && <dd className="text-xs text-muted">{reason}</dd>}
    </dl>
  );
}

/**
 * How much room a control takes, and whether it looks like a control at rest.
 *
 * `default` is a form field: a 40px box you can see. **`cell` is a table cell you can type into** —
 * transparent until you touch it, revealing a hairline on hover and an amber ring on focus
 * (the agent-app prototype at `:453-467`). The design system has specified that treatment for the data
 * table since Phase 1; there was no way to express it, so the leads screen shipped 40px boxes in every
 * cell of every row and the table read as a form rather than as a list.
 *
 * The border is present at both densities and only *coloured* differently, so nothing reflows when a
 * cell is hovered — a transparent border that becomes visible costs no layout, one that appears does.
 */
const DENSITY = {
  // 48px below 1024px (UI V1, UI-010: *fields 48px*).
  default: `h-10 ${FIELD_TOUCH} rounded-md border bg-card px-3 text-base`,
  cell:
    'w-full rounded-sm border bg-transparent px-1.5 py-[3px] text-base leading-tight '
    + 'hover:border-hairline focus:border-primary focus:bg-card focus:ring-1 focus:ring-focus-ring',
} as const;

/** `cell` starts transparent; `default` shows its hairline at rest. */
const DENSITY_REST = { default: 'border-hairline', cell: 'border-transparent' } as const;

export type Density = keyof typeof DENSITY;

function controlClass(density: Density, invalid?: boolean) {
  return cn(DENSITY[density], 'text-navy', invalid ? 'border-alert' : DENSITY_REST[density]);
}

/**
 * A number field grows no spinner, and a wheel over it scrolls the page instead of the value.
 *
 * The arrows are a 12px target nobody aims for on purpose, and they cost far more than they give: a
 * focused `type="number"` treats a scroll as an **increment**, so somebody reading down a form with the
 * case-size field still focused changes it without touching it — and the field they changed is off
 * screen by the time it happens.
 *
 * Blurring on wheel rather than preventing it: React attaches `wheel` passively at the root, so
 * `preventDefault()` there does nothing. Losing focus is also the honest outcome — the reader has
 * moved on from the field.
 */
const NUMBER_INPUT = '[appearance:textfield] '
  + '[&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none';

export function TextInput({
  className,
  invalid,
  density = 'default',
  prefix,
  suffix,
  onWheel,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  invalid?: boolean;
  density?: Density;
  /** `Rp` before the number. */
  prefix?: React.ReactNode;
  /** `%`, `months` after it. */
  suffix?: React.ReactNode;
} ) {
  const numeric = props.type === 'number';
  const input = (
    <input
      {...props}
      aria-invalid={invalid || undefined}
      onWheel={numeric
        ? (e) => { e.currentTarget.blur(); onWheel?.(e); }
        : onWheel}
      className={cn(
        controlClass(density, invalid),
        numeric && NUMBER_INPUT,
        (prefix || suffix) && AFFIXED_INPUT,
        /*
         * **Pad the side that has no affix.** The affix supplies the gap on its own side, and a
         * field with only a suffix — `30 %`, `3.2 months` — had the number hard against the left
         * border with nothing between them. The prototype's input carries no padding because both
         * its fields happen to have an affix on the side the text starts from; ours do not.
         */
        (prefix || suffix) && !prefix && 'pl-3',
        (prefix || suffix) && !suffix && 'pr-3',
        (prefix || suffix) ? undefined : className,
      )}
    />
  );

  /**
   * **The wrapper exists only when there is an affix**, and that is load-bearing rather than tidy:
   * `ui.spec.tsx` reaches a `FieldRow` by walking up from the labelled control, and an
   * unconditional wrapper lands that walk one level short — failing in a test about row alignment,
   * nowhere near the change that caused it.
   */
  if (!prefix && !suffix) return input;

  return (
    <span
      className={cn(
        'inline-flex h-10 items-center overflow-hidden rounded-md border-[1.5px] bg-card',
        FIELD_TOUCH,
        invalid ? 'border-alert' : 'border-hairline',
        // The same weight the global rule gives a bare input — 2px amber, offset by one — so nothing
        // is lost by moving the indicator out here.
        'focus-within:border-primary focus-within:ring-2 focus-within:ring-focus-ring focus-within:ring-offset-1',
        className,
      )}
    >
      {prefix ? <span aria-hidden="true" className={AFFIX}>{prefix}</span> : null}
      {input}
      {suffix ? <span aria-hidden="true" className={AFFIX}>{suffix}</span> : null}
    </span>
  );
}

/**
 * `Rp` and `%` inside the box, as the prototype's `.input-affix` has them
 * (the agent-app prototype at `:669-682`).
 *
 * **Not appended to the label.** *"Annual APE target (Rp)"* makes the unit part of the question's
 * name, which is what a screen reader then reads back, and it leaves the field itself saying nothing
 * about what it wants. Inside the box the unit is where the number goes.
 *
 * `aria-hidden`, because the label already names the field and the unit is either implied by it or
 * carried by the hint. A screen reader announcing "Rp" as a second unnamed thing beside the input is
 * noise.
 *
 * **On a phone the unit is 16px, as the number beside it is** (`globals.css` raises a field's text there
 * so iOS does not zoom, UI-014): the prototype's affix is the input's own size, and a 13px *Rp* beside a
 * 16px figure read as a footnote.
 */
const AFFIX = 'shrink-0 select-none px-3 text-base font-semibold text-muted max-md:text-lg';
/**
 * Inside the group the input owns no border, no ground and **no focus ring of its own**.
 *
 * `globals.css` puts a 2px amber outline on every `:focus-visible`, and the group draws the same ring
 * on `focus-within` — so focusing an affixed field drew two, one around the number and one around the
 * number *and* its unit. It read as two fields stacked on each other, which is what it was.
 *
 * Suppressing the inner outline is not the defect that rule guards against: the replacement is larger
 * and more visible than what it replaces, and it surrounds the whole control rather than half of it.
 */
const AFFIXED_INPUT = 'h-full min-w-0 flex-1 border-0 bg-transparent px-0 text-base text-navy '
  + 'focus:outline-none focus-visible:outline-none focus:ring-0';

export function Select({
  className,
  invalid,
  density = 'default',
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean; density?: Density }) {
  return (
    <select
      {...props}
      aria-invalid={invalid || undefined}
      className={cn(controlClass(density, invalid), className)}
    />
  );
}

/**
 * A colour, picked or typed.
 *
 * **Both halves, and neither is decoration.** A native `<input type="color">` opens the operating
 * system's picker, which is the point — the field used to ask for *"a hash and six hex digits"* and
 * most people do not think in hex. But that picker is a dialog a screen reader cannot drive, and it
 * is no way to paste a brand colour somebody was handed, so the text input stays and the two are
 * kept in step.
 *
 * The swatch is `aria-hidden` and carries no label of its own: it would otherwise announce as a
 * second, unnamed control for the same value.
 */
export function ColorInput({
  id,
  value,
  disabled,
  onChange,
  className,
  'aria-describedby': describedBy,
}: {
  id: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  className?: string;
  /**
   * Forwarded to the **text** input, not kept on the wrapper.
   *
   * `Field` attaches the hint by cloning its single child, and this component's single child is
   * a `<div>` — so without this the description would land on a `<div>` nothing announces, and
   * the hint would be linked to nothing. The swatch is `aria-hidden`, so the text input is the
   * one control here that a description can belong to.
   */
  'aria-describedby'?: string;
}) {
  /*
   * The picker has no empty state — it falls back to black — so an unset colour shows the card's
   * own surface rather than claiming a value nobody chose.
   *
   * The literal is the **value of a form control**, not a style: `<input type="color">` takes a
   * hex string and cannot be handed a CSS variable. It is `--color-card` written out, and the
   * token lint cannot tell the two uses apart.
   */
  // eslint-disable-next-line no-restricted-syntax
  const UNSET = '#ffffff';
  const swatch = /^#[0-9a-fA-F]{6}$/.test(value) ? value : UNSET;
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <input
        type="color"
        aria-hidden="true"
        tabIndex={-1}
        value={swatch}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-12 shrink-0 cursor-pointer rounded-md border border-hairline bg-card p-1 disabled:cursor-not-allowed"
      />
      <TextInput
        id={id}
        value={value}
        disabled={disabled}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1"
      />
    </div>
  );
}

/**
 * A switch, in the prototype's own shape (the KPM Owner prototype at `:435-441`).
 *
 * **One control, not a badge and a button.** The module list showed a *Published* badge beside an
 * *Unpublish* button, which is two things answering one question — and whichever a reader trusted,
 * the other one contradicted it. A switch's state **is** the answer.
 *
 * A real `<input type="checkbox" role="switch">` rather than a styled `<button>`: the checkbox
 * carries checked-ness to assistive technology on its own, and `role="switch"` is what makes it
 * announce as *on* / *off* rather than *checked*. The visible track is a sibling the input drives
 * through `peer-checked`, so the control a pointer hits and the control a screen reader reads are
 * the same element.
 *
 * **The label never changes with the state.** *Published* stays *Published* whether it is on or
 * off; a name that flipped to *Draft* would announce as a different control appearing.
 *
 * **`phoneTarget`: a 44 × 44px target below 768px** (P18.9-T7 AC-6, ADR-0178 §5; UI-040): the transparent input a
 * square centred on the track and the line as tall, the track drawn as before (`SWITCH_TAP_PHONE`, `phone.ts`). On the
 * screens the client's UI-040 names; from 768px it changes nothing.
 */
/** `Switch`'s line and target on a tablet, as `SWITCH_LINE_PHONE` and `SWITCH_TAP_PHONE` are on a phone (UI-142). */
const SWITCH_LINE_TABLET = 'md:max-lg:min-h-11';
const SWITCH_TAP_TABLET = 'md:max-lg:left-1/2 md:max-lg:top-1/2 md:max-lg:h-11 md:max-lg:w-11 '
  + 'md:max-lg:-translate-x-1/2 md:max-lg:-translate-y-1/2';

export function Switch({
  id,
  label,
  checked,
  disabled,
  onChange,
  describedBy,
  className,
  phoneTarget = false,
  tabletTarget = false,
  labelHidden = false,
}: {
  id: string;
  /** Stays the same in both states — it names the control, not the state. */
  label: string;
  /**
   * The label for a screen reader only (`sr-only`): the switch stands alone where its mockup draws it alone — a table's
   * *Aktif* column, beside a title (the browser walk of 19.32–19.41, finding 2). The accessible name is unchanged.
   */
  labelHidden?: boolean;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  describedBy?: string;
  className?: string;
  /** Below 768px, a 44 × 44px target (P18.9-T7 AC-6). */
  phoneTarget?: boolean;
  /**
   * From 768 to 1023px, the same 44 × 44px target (P19.2-T3 AC-4; UI-142: *≥ 44px on a phone and a tablet*). Opt-in: a
   * caller that does not ask is unchanged at every width.
   */
  tabletTarget?: boolean;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2', phoneTarget && SWITCH_LINE_PHONE, tabletTarget && SWITCH_LINE_TABLET, className)}>
      <span className="relative inline-flex h-[22px] w-[38px] shrink-0 items-center">
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.checked)}
          className={cn(
            'peer absolute inset-0 z-10 m-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed',
            phoneTarget && SWITCH_TAP_PHONE,
            tabletTarget && SWITCH_TAP_TABLET,
          )}
        />
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-0 rounded-pill bg-hairline transition-colors',
            'peer-checked:bg-success peer-disabled:opacity-40',
            // The amber ring the project keeps, moved onto the visible track because the input
            // itself is transparent.
            'peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-focus-ring',
          )}
        />
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute left-[3px] h-4 w-4 rounded-full bg-card shadow-sm transition-transform',
            'peer-checked:translate-x-4 peer-disabled:opacity-40',
          )}
        />
      </span>
      <label htmlFor={id} className={labelHidden ? 'sr-only' : cn(LABEL_CLASS, disabled && 'opacity-40')}>{label}</label>
    </span>
  );
}

export function Textarea({
  className,
  invalid,
  density = 'default',
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  invalid?: boolean;
  density?: Density;
  /** React 19 passes a ref as an ordinary prop; `AutoGrowTextarea` measures the element. */
  ref?: React.Ref<HTMLTextAreaElement>;
}) {
  return (
    <textarea
      {...props}
      aria-invalid={invalid || undefined}
      className={cn(
        density === 'default'
          ? cn('min-h-20 rounded-md border bg-card px-3 py-2 text-base text-navy',
              invalid ? 'border-alert' : 'border-hairline')
          : cn(controlClass(density, invalid), 'resize-none overflow-hidden leading-snug'),
        className,
      )}
    />
  );
}

/** A button shaped like a button. Not for the two inline variants, which are text. */
const BUTTON_BASE =
  `inline-flex h-10 ${BUTTON_TOUCH} items-center justify-center rounded-md px-4 text-md font-semibold`;
/**
 * A row's own action: text, not a box (the KPM Owner prototype at `:289-292`).
 *
 * Still a real `<button>` — only the paint changes, so the focus ring, the keyboard and the
 * accessible role all stay. `inline-flex` with no height or padding so it sits on the text
 * baseline of the row it belongs to.
 */
const INLINE_BASE = cn(
  'inline-flex items-center rounded-sm text-sm font-semibold',
  /*
   * **44 × 44px on a phone, its words centred in it** (ADR-0167; UI-029: the text links were 17–20px
   * tall). Below 768px only; wider, it sits on the row's baseline as it always did.
   */
  TAP_TARGET,
  'max-md:justify-center',
  // And on a tablet (UI V1, UI-010).
  TAP_TARGET_TABLET,
);
/** The `onSecondary` button's colours alone, for an element that keeps its own shape (a tour's pill, a card's link). */
export const ON_SECONDARY_ACTION = 'bg-action-on-secondary text-action-on-secondary-contrast hover:bg-action-on-secondary-hover';

const BUTTON_VARIANT = {
  /*
   * **Orange is an action; navy is where you are** (ADR-0137, the client's request of 2026-10-10).
   * Save, Create, Add, Confirm — anything that does something — is amber. A selected tab, filter
   * chip, segmented option or toggle stays navy, and so does the nav: those say what is chosen,
   * not what a press will do. A selection is never painted with this variant.
   *
   * **Navy text, not the prototype's white** (`.btn-primary`, the agent-app prototype at `:2244`). White on amber
   * is 2.23:1 and fails WCAG AA 1.4.3; navy on amber is 6.31:1, and on the amber-dark hover 4.71:1.
   * `a11y.spec.tsx` pins all three. Registered in the parity register.
   */
  primary: 'bg-primary text-primary-contrast hover:bg-primary-hover',
  /**
   * **An action on the KPM's secondary colour** (fix-brand-colors): the primary where it stands 2:1 apart from the
   * secondary, else the secondary's own words (`derivePalette`'s `actionOnSecondary`), with its words and hover.
   */
  onSecondary: ON_SECONDARY_ACTION,
  secondary: 'border border-hairline bg-card text-navy',
  // The prototype's `.btn-danger` (the agent-app prototype at `:2244-2245`): transparent, with an
  // alert-red border and alert-red text. Deliberately quieter than the primary — a
  // destructive action should not be the most inviting thing on the card.
  danger: 'border-[1.5px] border-alert bg-transparent text-alert hover:bg-alert/5',
  /** Edit, Restore, Use the company's — the row's own actions. */
  inline: 'text-muted underline-offset-2 hover:text-navy hover:underline',
  /**
   * Archive, Remove — **grey at rest**, red only on hover, exactly as `.cfg-actions a.danger`
   * has it. A row of permanently red links reads as a list of warnings.
   */
  inlineDanger: 'text-muted underline-offset-2 hover:text-alert hover:underline',
  /**
   * A glyph in a table row: `✓ ✕ 🗑` (the agent-app prototype at `:489-498`).
   *
   * Grey at rest like the inline variants and for the same reason, with the **hover** carrying the
   * meaning — green where it succeeds, red where it does not. Pass `tone` to say which; the glyph and
   * its `aria-label` are the caller's.
   *
   * Used where a row has three or more actions and their words would be wider than the data. Two
   * actions stay text (`inline`): an icon is only a saving once there are enough of them to crowd.
   */
  icon: 'text-muted',
} as const;

/** Hover tint and colour for `variant="icon"`, which is grey until you reach for it. */
const ICON_TONE = {
  success: 'hover:bg-success/[0.12] hover:text-success',
  alert: 'hover:bg-alert/10 hover:text-alert',
  neutral: 'hover:bg-secondary/[0.08] hover:text-navy',
} as const;

/** The three that are not a 40px box, so `Button` picks the right base. */
const INLINE_VARIANTS = new Set(['inline', 'inlineDanger']);

/**
 * The classes a button of this variant wears — for the rare element that must look like one and
 * cannot be one.
 *
 * An `<a download>` is the case: it saves a file, which is neither an action a `<button>` can
 * perform nor a navigation `ButtonLink`'s `next/link` should intercept. Rather than a third component
 * or a copied class string, it is the expression `ButtonLink` itself renders with.
 *
 * **Not `icon`.** That variant has its own base and a `tone`, and only `Button` knows both; the type
 * leaves it out so it cannot be asked for here and painted as a 40px box.
 */
export function buttonClass(
  variant: Exclude<keyof typeof BUTTON_VARIANT, 'icon'> = 'primary',
  className?: string,
) {
  return cn(
    INLINE_VARIANTS.has(variant) ? INLINE_BASE : BUTTON_BASE,
    BUTTON_VARIANT[variant],
    className,
  );
}
/**
 * 19×19 in the prototype; 28px here, because 19px is not a tap target on a phone — **and 44px on one**
 * (ADR-0167; UI-029: the ⌄ and ⋮ were 28px), the glyph the same size in the middle of it. Below 768px
 * only. A glyph inside a line of words keeps its box and grows an area instead (`TippedGlyph`).
 */
const ICON_BASE = cn(
  'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-sm text-sm leading-none',
  TAP_TARGET,
  // And on a tablet (UI V1, UI-010).
  TAP_TARGET_TABLET,
);

/**
 * `type="button"` by default, which is **not** what a bare `<button>` does.
 *
 * HTML defaults a button inside a form to `submit`, so every Cancel on this project's
 * inline panels was submitting the form it was cancelling. The worst of them was the
 * Cancel on the member-removal form: somebody who typed the confirmation word, thought
 * better of it and pressed **Cancel** removed the person. The add-a-ratio Cancel created
 * the ratio, and login's *resend verification* fired a second sign-in attempt.
 *
 * A component library's default should be the harmless one. Every button here that
 * genuinely submits already says `type="submit"` — all nineteen of them — so nothing
 * loses behaviour, and a caller can still override it.
 */
export function Button({
  variant = 'primary',
  type = 'button',
  tone = 'neutral',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof BUTTON_VARIANT;
  /** `variant="icon"` only: which way the hover reads. */
  tone?: keyof typeof ICON_TONE;
  /** React 19 passes a ref as an ordinary prop; `Dialog` moves focus onto its buttons. */
  ref?: React.Ref<HTMLButtonElement>;
}) {
  const base =
    variant === 'icon' ? ICON_BASE : INLINE_VARIANTS.has(variant) ? INLINE_BASE : BUTTON_BASE;
  return (
    <button
      type={type}
      {...props}
      className={cn(
        base,
        'disabled:cursor-not-allowed',
        // 40% everywhere, except the icon button, where the prototype uses 30% (`:497`) — a row of
        // three glyphs needs the unavailable one to recede further than a lone button does.
        variant === 'icon' ? 'disabled:opacity-30' : 'disabled:opacity-40',
        BUTTON_VARIANT[variant],
        variant === 'icon' && ICON_TONE[tone],
        variant === 'icon' && 'disabled:hover:bg-transparent disabled:hover:text-muted',
        className,
      )}
    />
  );
}

/**
 * A link that looks like a button.
 *
 * Not `<Link><Button/></Link>`: interactive content inside an anchor is invalid, the
 * accessible name and activation behaviour both become ambiguous, and a screen reader
 * announces a control that is really navigation. If it navigates, it is a link.
 */
export function ButtonLink({
  href,
  variant = 'primary',
  className,
  onClick,
  children,
}: {
  href: string;
  /** The set `Button` offers, less `icon` — a link inside a row is a row action like any other. */
  variant?: Exclude<keyof typeof BUTTON_VARIANT, 'icon'>;
  className?: string;
  /**
   * For a link that may have to ask first — the training list holds unsaved edits that leaving
   * would discard, so opening a module checks before it goes. It is still a link: without a
   * reason to stop, it navigates, and it opens in a new tab like any other.
   */
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} onClick={onClick} className={buttonClass(variant, className)}>
      {children}
    </Link>
  );
}

/**
 * `compact` is the prototype's own card: `padding:16px 20px` (the agent-app prototype at `:635`), snapped to the
 * spacing scale. `default` is the roomier `--space-6` this product uses for a form.
 *
 * **A prop rather than `className="px-5 py-4"`**, because `twMerge` does not drop `p-6` when a caller
 * adds `px`/`py` — the two do not fully overlap — so the card would carry three padding utilities and
 * which one won would depend on the order Tailwind happens to emit them in.
 */
const CARD_PADDING = { default: 'p-6', compact: 'px-5 py-4' } as const;

export function Card({
  children,
  className,
  density = 'default',
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { density?: keyof typeof CARD_PADDING }) {
  return (
    <div
      {...props}
      className={cn('rounded-lg border border-card-edge bg-card', CARD_PADDING[density], className)}
    >
      {children}
    </div>
  );
}

/**
 * The standard way to render an ApiRequestError.
 *
 * **The sentence, and nothing else** (P19.32-T1 AC-3; ADR-0291 §2; UI-220 (24 Nov): *"no error code string is rendered
 * anywhere in the UI (log them only)"*). A server's answer showed its code and request id under its sentence —
 * *PERM_OWNER_ONLY · r-1* — until the owner found *AUTH_TOKEN_INVALID · 913af1ec-…* on an invitee's first page. Now every
 * failure, a server's or one the browser detected, **shows its sentence alone**; its code and request id go to the
 * console (`ConsoleCode`, once per failure) and onto the alert as `data-error-code` / `data-request-id`, where support and
 * the tests read them. `/login` first, and every screen through this one component.
 */
export function ErrorBanner({ code, message, requestId }: { code: string; message: string; requestId?: string }) {
  return (
    <div
      role="alert"
      data-error-code={code}
      data-request-id={requestId && requestId !== 'unknown' ? requestId : undefined}
      className="rounded-md border border-alert/30 bg-alert/5 p-3"
    >
      <p className="text-md font-semibold text-alert"><ErrorWords code={code} message={message} /></p>
      <ConsoleCode code={code} message={message} reference={errorReference({ code, requestId })} />
    </div>
  );
}
