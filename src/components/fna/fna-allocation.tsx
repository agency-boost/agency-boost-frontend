'use client';

import { useId, useState } from 'react';
import { LineIcon } from '@/components/ui/line-icon';
import { useMessages } from '@/i18n/language-provider';
import { fnaMessages } from '@/i18n/messages/fna';
import { cn } from '@/lib/cn';
import {
  jtToMinor, minorToJt, type FnaAllocation, type FnaAllocationInput, type FnaLimits, type FnaPatokan, type FnaWhy, type GoalType, type Tangga,
} from '@/lib/fna';
import { JtBox, ROW_COLOUR, useFnaFigures } from './fna-parts';
import { InfoTip } from './info-tip';

/**
 * **− · a box you type into · +** (R8 *5b*: *"Penghasilan and Biaya hidup step 1 jt, Cicilan step 0,5 jt; typed values
 * allowed"*; *Strategi*'s *Ubah biaya hidup* and *Pensiun di usia*). The step is the button's; the value is the box's.
 */
export function StepBox({
  value, onChange, step, label, unit = 'jt', min = 0, max = 100_000, decimals = true,
}: { value: number; onChange: (v: number) => void; step: number; label: string; unit?: 'jt' | 'th'; min?: number; max?: number; decimals?: boolean }) {
  const t = useMessages(fnaMessages).strategy;
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v * 10) / 10)));
  return (
    <span role="group" aria-label={label} className="flex shrink-0 items-center gap-1.5">
      <button type="button" aria-label={`${t.fewer} ${label}`} onClick={() => set(value - step)} disabled={value <= min}
        className="flex h-11 w-10 items-center justify-center rounded-row bg-hover-row text-navy disabled:opacity-40"><LineIcon name="minus" className="h-5 w-5" /></button>
      <JtBox label={label} value={value} unit={unit} size="compact" decimals={decimals} onChange={(v) => set(v ?? 0)} />
      <button type="button" aria-label={`${t.more} ${label}`} onClick={() => set(value + step)} disabled={value >= max}
        className="flex h-11 w-10 items-center justify-center rounded-row bg-hover-row text-navy disabled:opacity-40"><LineIcon name="plus" className="h-5 w-5" /></button>
    </span>
  );
}

/**
 * **Kalkulator alokasi** (P19.39-T2 AC-1; R8 *5b* and every update, the latest wins): *"Kalau penghasilan saya…"* —
 * penghasilan, biaya hidup, cicilan; *Alokasi yang tepat*: one thin stacked bar, the grey line *Hidup · Cicilan · sisa*,
 * then tangga 1–5 — colour dot, name, *butuh x jt*, its own jt box (the automatic in-order split, or what is typed) and
 * ▾ to its settings (accordion, one open at a time, full width under its row); a tangga fully covered has a light-green
 * row. The footer: *Dibagi Rp x jt dari Rp y jt* with *Lebih* / *Sisa* / *Pas ✓*, and *Kebutuhan belum tertutup*.
 *
 * **Every figure is the server's** (`FnaAllocation`): a box changes `input` and the screen asks again. Changing
 * penghasilan, biaya hidup or cicilan, or a setting, resets the rows to the automatic split.
 *
 * *Since P19.44:* **the real sisa** (P0-7) — never clamped for display: *"sisa −1 jt"* in red, *"Dibagi Rp 0 jt dari −Rp 1
 * jt"* with a red ***Minus 1 jt***, never *Pas ✓* or *Sisa* below zero; **Proteksi's butuh is the layers needed and not yet
 * *Sudah*** (P0-6) — one already there reads *"✓ sudah ada · tidak dihitung"* and costs 0; *Dana dibutuhkan otomatis* is
 * *biaya hidup × 12 × 25 (maks 70% gaji)* and *Sudah ada* *dana pensiun + aset investasi*; an ⓘ on each *butuh x jt*.
 */
export function FnaAllocationCalculator({
  allocation, input, patokan, why, limits, onChange, readOnly, alone = false,
}: {
  allocation: FnaAllocation; input: FnaAllocationInput; patokan: FnaPatokan; onChange: (next: FnaAllocationInput) => void; readOnly: boolean;
  /**
   * *Penuh dalam*'s choices, a goal's years, the retirement age, *Hasil investasi*'s top, the number of goals and a new
   * goal's starting row — the server's `limits` (invariant §7).
   */
  limits: FnaLimits;
  /** The server's *Cara hitung* words (`calc.<tangga>`). */
  why: Record<string, FnaWhy>;
  /** `/fna/kalkulator`: no client, so no age or gender to read a premium table by — the note says that, not *no table*. */
  alone?: boolean;
}) {
  const t = useMessages(fnaMessages);
  const f = useFnaFigures();
  const ids = useId();
  const [open, setOpen] = useState<Tangga | null>(null);
  const k = allocation;
  const reset = (patch: Partial<FnaAllocationInput>) => onChange({ ...input, ...patch, amountsMinor: null });
  const amountAt = (i: number, jt: number) => onChange({
    ...input, amountsMinor: k.rows.map((r, j) => jtToMinor(j === i ? jt : r.amountJt)),
  });
  const bar = [
    { key: 'living' as const, jt: k.livingJt }, { key: 'installment' as const, jt: k.installmentJt },
    ...k.rows.map((r) => ({ key: r.tangga, jt: r.amountJt })),
    { key: 'rest' as const, jt: Math.max(0, k.leftJt) },
  ].filter((s) => s.jt > 0);
  const goals = input.goals ?? k.goals.map((g) => ({ type: g.type, label: g.label, needMinor: jtToMinor(g.needJt), years: g.years }));
  const goalName = (g: { type: GoalType; label: string | null }) => g.label?.trim() || t.goalTypes[g.type];
  // **Nothing typed yet** (the walk of 19.32–19.41, finding 5): no income is nothing divided and nothing covered — the
  // footer neither says *Pas ✓* nor *Semua kebutuhan tertutup ✓*, it asks for the income.
  const empty = k.incomeJt <= 0;
  const pill = k.minus ? { text: t.calc.minus({ amount: f.jt(-k.spareJt) }), cls: 'bg-pill-red text-pill-red-ink' }
    : k.leftJt < 0 ? { text: t.calc.over({ amount: f.jt(-k.leftJt) }), cls: 'bg-pill-red text-pill-red-ink' }
      : k.leftJt > 0 ? { text: t.calc.left({ amount: f.jt(k.leftJt) }), cls: 'bg-pill-green text-pill-green-ink' }
        : { text: t.calc.exact, cls: 'bg-pill-green text-pill-green-ink' };

  const settings = (tangga: Tangga) => {
    if (tangga === 'emergency') {
      return (
        <div className="flex flex-col gap-1.5">
          <span className="text-muted">{t.calc.fill}</span>
          <div role="group" aria-label={t.calc.fill} className="flex gap-1 rounded-row bg-card p-0.5">
            {limits.emergencyFillOptions.map((m) => (
              <button key={m} type="button" aria-pressed={k.fillMonths === m} disabled={readOnly} onClick={() => reset({ emergencyFillMonths: m })}
                className={cn('min-h-11 flex-1 rounded-md text-base font-bold', k.fillMonths === m ? 'bg-secondary text-secondary-contrast' : 'text-navy')}>
                {t.calc.fillMonths({ n: m })}
              </button>
            ))}
          </div>
        </div>
      );
    }
    if (tangga === 'protection') {
      const status = (l: FnaAllocation['layers'][number]) => (l.status === 'covered'
        ? <span className="text-success">{t.calc.coveredLayer}</span>
        : l.status === 'not_needed' ? <span className="text-muted">{t.calc.notNeededLayer}</span>
          : l.status === 'full' ? <span className="text-success">{t.calc.full}</span>
            : l.status === 'part' ? <span className="text-pill-amber-ink">{t.calc.part({ paid: f.num(l.paidJt), of: f.jt(l.costJt) })}</span>
              : <span className="text-muted">{t.calc.none}</span>);
      return (
        <table className="relative w-full text-md">
          <thead>
            <tr className="text-sm font-extrabold tracking-wide text-muted">
              <th className="text-left font-extrabold">{t.calc.layer}</th>
              <th className="w-[88px] text-center font-extrabold">{t.calc.cover}</th>
              <th className="w-[88px] text-right font-extrabold">{t.calc.premium}</th>
            </tr>
          </thead>
          <tbody>
            {k.layers.map((l) => {
              const letter = { health: 'a', income: 'b', life: 'c' }[l.key];
              const name = { health: t.q2.health, income: t.q2.income, life: t.q2.life }[l.key].replace(/^[abc] · /, '');
              return (
                <tr key={l.key} className="border-t border-divider">
                  <td className="py-1.5">
                    <span className="flex items-center gap-2">
                      <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center rounded-md bg-card text-sm font-extrabold text-primary-ink">{letter}</span>
                      <span><span className="block font-semibold">{name}</span><span className="block text-sm">{status(l)}</span></span>
                    </span>
                  </td>
                  {l.state !== 'missing' ? (
                    <>
                      <td className="text-center text-sm text-muted">{l.key === 'health' ? t.calc.inpatient : l.coverJt === null ? '—' : f.jt(l.coverJt)}</td>
                      <td className="text-right text-sm text-muted">{t.sheets.protection.notCounted}</td>
                    </>
                  ) : l.key === 'health' ? (
                    <>
                      <td className="text-center text-sm text-muted">{t.calc.inpatient}</td>
                      <td className="py-1.5 text-right">
                        <span className="inline-flex"><JtBox size="compact" label={`${name} · ${t.calc.premium}`} readOnly={readOnly}
                          value={l.premiumJt} onChange={(v) => reset({ healthPremiumMinor: jtToMinor(v ?? 0) })} /></span>
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="py-1.5 text-center">
                        <span className="inline-flex"><JtBox size="compact" label={`${name} · ${t.calc.cover}`} readOnly={readOnly}
                          value={l.coverJt} onChange={(v) => reset(l.key === 'income' ? { incomeCoverMinor: jtToMinor(v ?? 0) } : { lifeCoverMinor: jtToMinor(v ?? 0) })} /></span>
                      </td>
                      <td className="text-right font-bold text-navy">{l.premiumJt === null ? '—' : f.jt(l.premiumJt)}</td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      );
    }
    if (tangga === 'goals') {
      return (
        <div className="flex flex-col">
          <div className="flex gap-1.5 pb-1 text-sm font-extrabold tracking-wide text-muted">
            <span className="flex-1">{t.calc.goal}</span><span className="w-[88px] text-center">{t.calc.goalNeed}</span>
            <span className="w-[88px] text-center">{t.calc.goalTime}</span><span className="w-12 text-right">{t.calc.goalMonthly}</span>
          </div>
          {goals.map((g, i) => (
            <div key={i} className="flex items-center gap-1.5 border-t border-divider py-1">
              <span className="flex min-w-0 flex-1 items-center gap-1">
                {!readOnly && (
                  <button type="button" aria-label={t.calc.removeGoal({ name: goalName(g) })} onClick={() => reset({ goals: goals.filter((_, j) => j !== i) })}
                    className="flex h-11 w-8 shrink-0 items-center justify-center text-muted"><LineIcon name="close" className="h-4 w-4" /></button>
                )}
                <b className="truncate text-md">{goalName(g)}</b>
              </span>
              <JtBox size="compact" label={`${goalName(g)} · ${t.calc.goalNeed}`} value={minorToJt(g.needMinor)} readOnly={readOnly}
                onChange={(v) => reset({ goals: goals.map((x, j) => (j === i ? { ...x, needMinor: jtToMinor(v ?? 0) } : x)) })} />
              <JtBox size="compact" unit="th" decimals={false} label={`${goalName(g)} · ${t.calc.goalTime}`} value={g.years} readOnly={readOnly}
                onChange={(v) => { const years = Math.min(limits.goalYearsMax, Math.max(1, Math.round(v ?? 1))); reset({ goals: goals.map((x, j) => (j === i ? { ...x, years } : x)) }); }} />
              <b className="w-12 text-right text-md text-navy">{k.goals[i] ? f.num(k.goals[i].monthlyJt) : '—'}</b>
            </div>
          ))}
          {!readOnly && goals.length < limits.goalsMax && (
            <button type="button" onClick={() => reset({ goals: [...goals, { type: 'other', label: t.calc.newGoal({ n: goals.length + 1 }), needMinor: jtToMinor(limits.goalNeedDefaultJt), years: limits.goalYearsDefault }] })}
              className="mt-1.5 min-h-11 rounded-row border-[1.5px] border-dashed border-primary text-md font-bold text-primary-ink">{t.calc.addGoal}</button>
          )}
        </div>
      );
    }
    if (tangga === 'pension') {
      const p = k.pension;
      const auto = p.targetJt === p.autoTargetJt && input.pensionTargetMinor === null;
      const row = (label: string, sub: React.ReactNode, control: React.ReactNode, last = false) => (
        <div className={cn('flex items-center gap-2 py-1.5', !last && 'border-b border-divider')}>
          <span className="min-w-0 flex-1"><span className="block">{label}</span><span className="block text-sm text-muted">{sub}</span></span>
          <span className="flex w-[104px] justify-end">{control}</span>
        </div>
      );
      if (p.retired) return <p className="text-muted">{t.calc.retiredPension}</p>;
      return (
        <div className="flex flex-col">
          {row(t.calc.retire, t.calc.retireSub({ n: p.yearsLeft }),
            <JtBox size="compact" unit="th" decimals={false} label={t.calc.retire} value={p.retireAge} readOnly={readOnly}
              onChange={(v) => reset({ retireAge: Math.min(limits.retireAgeMax, Math.max(limits.ageMin + 1, Math.round(v ?? p.retireAge))) })} />)}
          {row(t.calc.target,
            auto ? t.calc.targetAuto({ pct: patokan.pensionIncomePct, n: patokan.pensionYears })
              : <button type="button" disabled={readOnly} onClick={() => reset({ pensionTargetMinor: null })} className="min-h-11 text-left font-bold text-primary-ink">{t.calc.useAuto({ amount: f.jt(p.autoTargetJt) })}</button>,
            <JtBox size="compact" label={t.calc.target} value={p.targetJt} readOnly={readOnly} onChange={(v) => reset({ pensionTargetMinor: jtToMinor(v ?? 0) })} />)}
          {row(t.calc.has, t.calc.hasSub,
            <JtBox size="compact" label={t.calc.has} value={p.fundJt} readOnly={readOnly} onChange={(v) => reset({ pensionFundMinor: jtToMinor(v ?? 0) })} />)}
          {row(t.calc.returnRate, t.calc.returnSub({ pct: f.num(patokan.inflationPct) }),
            <JtBox size="compact" unit="%" label={t.calc.returnRate} value={p.returnPct} readOnly={readOnly} onChange={(v) => reset({ returnPct: Math.min(limits.returnMaxPct, v ?? 0) })} />)}
          {row(t.calc.saving, t.calc.savingSub, <b className="text-row text-navy">{t.calc.savingValue({ amount: f.jt(p.monthlyJt) })}</b>, true)}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="rounded-lg bg-card p-3.5" data-fna-calculator="">
      <p className="mb-1 text-row font-bold text-ink">{t.calc.ifIncome}</p>
      {([['incomeMinor', t.calc.income, k.incomeJt, 1], ['livingMinor', t.calc.living, k.livingJt, 1], ['installmentMinor', t.calc.installment, k.installmentJt, 0.5]] as const)
        .map(([key, label, value, step], i) => (
          <div key={key} className={cn('flex items-center gap-2 py-2', i > 0 && 'border-t border-divider')}>
            <span className="min-w-0 flex-1"><span className="block text-row font-bold">{label}</span><span className="block text-sm text-muted">{t.calc.perMonth}</span></span>
            {readOnly ? <b className="text-lg text-navy">{f.jt(value)}</b>
              : <StepBox label={label} value={value} step={step} onChange={(v) => reset({ [key]: jtToMinor(v) })} />}
          </div>
        ))}
      <p className="mb-2 mt-3 border-t border-divider pt-3 text-row font-bold text-ink">{t.calc.right}</p>
      <div aria-hidden="true" className="mb-1 flex h-3.5 gap-0.5 overflow-hidden rounded-md">
        {bar.map((s, i) => <span key={i} className={ROW_COLOUR[s.key]} style={{ flex: s.jt }} />)}
      </div>
      <p className="mb-1 mt-1.5 text-base text-muted" data-fna-calc-line="">
        {t.calc.line({
          living: f.jt(k.livingJt), lp: `${k.livingPct}%`, installment: f.jt(k.installmentJt), ip: `${k.installmentPct}%`, left: '',
        }).replace(/\s*$/, ' ')}
        {/* P0-7: the real sisa, red below zero — never clamped to 0. */}
        <b className={k.minus ? 'text-alert' : 'text-navy'} data-fna-calc-spare="">{k.minus ? `−${f.jt(-k.spareJt)}` : f.jt(k.spareJt)}</b>
      </p>
      {alone && !empty && <p className="mb-1 text-sm text-muted">{t.calc.aloneNote}</p>}
      <ul className="flex flex-col">
        {k.rows.map((r, i) => {
          const name = `${i + 1} ${t.tangga[r.tangga]}`;
          const has = r.tangga !== 'legacy';
          const isOpen = open === r.tangga;
          return (
            <li key={r.tangga} data-fna-tangga={r.tangga} className={cn(r.full ? 'my-1 rounded-row bg-pill-green px-2 py-2' : 'border-t border-divider py-2')}>
              <div className="relative flex items-center gap-2">
                <i aria-hidden="true" className={cn('h-2.5 w-2.5 shrink-0 rounded-sm', ROW_COLOUR[r.tangga])} />
                {has ? (
                  // The whole row opens its settings, the ▾ too; the ⓘ and the amount box stand over the row's button.
                  <span className="min-h-11 min-w-0 flex-1">
                    <button type="button" aria-expanded={isOpen} aria-controls={`${ids}-${r.tangga}`} aria-label={`${name} · ${t.calc.need({ amount: f.jt(r.needJt) })}`}
                      onClick={() => setOpen(isOpen ? null : r.tangga)} className="absolute inset-0 z-0 w-full" />
                    <span className="pointer-events-none relative block py-0.5 text-left [&_[data-info-tip]]:pointer-events-auto">
                      <span className="block text-md font-semibold text-ink">{name}</span>
                      <span className="flex items-center text-sm text-muted">{t.calc.need({ amount: f.jt(r.needJt) })}<InfoTip text={why[`calc.${r.tangga}`]} name={name} /></span>
                    </span>
                  </span>
                ) : (
                  <span className="min-w-0 flex-1"><span className="block text-md font-semibold text-ink">{name}</span><span className="block text-sm text-muted">{t.calc.optional}</span></span>
                )}
                <span className="relative shrink-0"><JtBox size="compact" label={t.calc.amount({ name })} value={r.amountJt} readOnly={readOnly} onChange={(v) => amountAt(i, v ?? 0)} /></span>
                <span aria-hidden="true" className="w-4 text-center text-md font-extrabold text-primary-ink">{has ? (isOpen ? '▴' : '▾') : ''}</span>
              </div>
              {has && isOpen && (
                <div id={`${ids}-${r.tangga}`} className="mt-2 rounded-row bg-hover-row px-2.5 py-2 text-md">{settings(r.tangga)}</div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-1 flex items-center gap-2 border-t border-divider pt-2.5" aria-live="polite" data-fna-calc-divided="">
        <span className="flex-1 text-md">{t.calc.divided({ amount: f.rp(k.dividedJt), of: k.minus ? `−${f.rp(-k.spareJt)}` : f.rp(k.spareJt) })}</span>
        {!empty && <span className={cn('whitespace-nowrap rounded-pill px-2.5 py-1 text-sm font-bold', pill.cls)}>{pill.text}</span>}
      </div>
      <div data-fna-calculator-footer={empty ? 'empty' : k.uncoveredJt > 0 ? 'uncovered' : 'covered'}
        className={cn('mt-2.5 rounded-row px-3 py-2.5', empty ? 'bg-hover-row' : k.uncoveredJt > 0 ? 'bg-pill-red' : 'bg-pill-green')}>
        {empty ? <p className="text-base text-muted">{t.calc.noIncome}</p> : k.uncoveredJt > 0 ? (
          <>
            <p className="text-base text-muted">{t.calc.uncovered}</p>
            <p className="text-2xl font-extrabold text-alert">{t.calc.uncoveredValue({ amount: f.rp(k.uncoveredJt) })}</p>
          </>
        ) : <p className="text-lg font-extrabold text-success">{t.calc.allCovered}</p>}
      </div>
    </div>
  );
}

