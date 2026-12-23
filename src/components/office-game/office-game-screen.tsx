'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Boost } from '@/components/boost';
import { LOG_TODAY_HREF } from '@/components/gamification/streak-strip';
import { ErrorBanner } from '@/components/ui/field';
import { NavIcon } from '@/components/ui/nav-icon';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { Skeleton, SkeletonBar } from '@/components/ui/skeleton';
import { Toast, useToast } from '@/components/ui/toast';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { gamificationMessages } from '@/i18n/messages/gamification';
import { officeGameMessages } from '@/i18n/messages/office-game';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import { readMyPoints, readPointRules, readRecognitions, type MyPoints, type PointRules, type TierCode } from '@/lib/gamification';
import {
  buildOffice, buyOfficeDeco, readOffice, startOffice, type OfficeCondition, type OfficeGame, type OfficeTap,
} from '@/lib/office-game';
import { useSession } from '@/lib/session';
import { COIN, DECO_ICON, mini, scene, type SceneFx } from './office-art';

const TIER_INDEX: Record<TierCode, number> = { BRONZE: 0, SILVER: 1, GOLD: 2, PLATINUM: 3, DIAMOND: 4 };
const DIRT: Record<OfficeCondition, number> = { clean: 0, dusty: 1, dirty: 2, broken: 3 };
const TAG: Record<OfficeCondition, string> = {
  clean: 'bg-pill-green text-pill-green-ink',
  dusty: 'bg-potensi text-potensi-ink',
  dirty: 'bg-pill-amber text-pill-amber-ink',
  broken: 'bg-pill-red text-pill-red-ink',
};
const DROP_SEEN = 'office-drop-seen';
/** The game's one primary button, the prototype's amber pill. */
const PRIMARY = 'min-h-12 w-full rounded-full bg-primary font-extrabold text-primary-contrast disabled:bg-line disabled:text-muted';
/** *Kantor Cabang* → *Cabang*: a stage's name under its thumbnail. */
const shortName = (s: { name: string }) => s.name.replace('Kantor ', '');

/** Boost's tip with *Catat*: why the office looks as it does, and the one thing that fixes it. */
function LogTip({ text, log }: { text: string; log: string }) {
  return (
    <div className="mt-2 flex items-center gap-2 rounded-xl bg-potensi/60 p-2.5 text-sm">
      <Boost pose="thinking" size={40} alt="" />
      <span className="flex-1">{text}</span>
      <Link href={LOG_TODAY_HREF} className="min-h-11 px-2 py-3 font-bold text-primary-ink">{log}</Link>
    </div>
  );
}

/** An SVG string of our own drawing (`office-art.ts`): numbers and fixed words, the one name escaped. */
function Art({ svg, className }: { svg: string; className?: string }) {
  // eslint-disable-next-line react/no-danger
  return <span className={cn('block [&>svg]:block [&>svg]:h-full [&>svg]:w-full', className)} dangerouslySetInnerHTML={{ __html: svg }} />;
}

/**
 * The tier, streak and *Bintang KPM* the office shows (`GET /gamification/me`, `/recognitions`). A page that has
 * read the points already (Home, *Pencapaian*) passes them, and only the recognitions are read here.
 */
export function useOfficeFx(given?: MyPoints | null): { fx: SceneFx; points: MyPoints | null } {
  const { me } = useSession();
  const [read, setRead] = useState<MyPoints | null>(null);
  const [star, setStar] = useState(false);
  const own = given === undefined;
  useEffect(() => {
    if (!own) return;
    let live = true;
    readMyPoints().then((p) => { if (live) setRead(p); }).catch(() => {});
    return () => { live = false; };
  }, [own]);
  const points = own ? read : given;
  useEffect(() => {
    let live = true;
    readRecognitions()
      .then((r) => { if (live) setStar(r.recognitions.some((x) => x.winner?.membershipId === me?.membership?.membershipId)); })
      .catch(() => {});
    return () => { live = false; };
  }, [me?.membership?.membershipId]);
  return {
    points,
    fx: { tier: points ? TIER_INDEX[points.tier.code] : 1, streak: points?.streak.current ?? 0, star },
  };
}

/**
 * ***Kantor Agency Saya*** (the office game; owner 18–24 Dec 2026; prototype v3): the office drawn at its stage with
 * what was bought, its condition, *Bangun*, the five stages, what the reader's achievements show on it, and the
 * decorations to buy. Every number is the server's (`GET /gamification/office`); a tap sends it and draws the answer.
 */
export function OfficeGameScreen() {
  const t = useMessages(officeGameMessages);
  const g = useMessages(gamificationMessages);
  const figures = useFigureLanguage();
  const n = (value: number) => formatNumber(value, {}, figures);
  const { me } = useSession();
  const name = me?.user?.fullName ?? '';
  const { fx, points } = useOfficeFx();
  const { toast, show } = useToast();
  const [game, setGame] = useState<OfficeGame | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<null | 'intro' | 'how' | 'level' | 'drop' | { deco: string } | { preview: number }>(null);
  const [rules, setRules] = useState<PointRules | null>(null);
  const [bump, setBump] = useState(0);

  const load = () => {
    setError(null);
    readOffice().then((next) => {
      setGame(next);
      if (!next.started) setSheet('intro');
      else if (next.dropped && window.localStorage.getItem(DROP_SEEN) !== next.dropped.on) setSheet('drop');
    }).catch((err) => setError(toDisplayError(err)));
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The drawings are long strings: built again only when what they show changes, not on every tap or sheet.
  const { tier, streak, star } = fx;
  const minis = useMemo(() => Array.from({ length: game?.stages.length ?? 0 }, (_, i) => mini(i, tier)), [game?.stages.length, tier]);
  const mainSvg = useMemo(() => {
    if (!game) return null;
    return scene({
      stage: game.stage, decos: game.owned, prog: game.cost ? game.built / game.cost : 0, dirt: DIRT[game.condition], idPrefix: 'm',
      fx: { tier, streak, star }, name, label: t.sceneLabel({ stage: game.stages[game.stage].name }),
    });
  }, [game, tier, streak, star, name, t]);
  useEffect(() => { if (sheet === 'how' && !rules) readPointRules().then(setRules).catch(() => {}); }, [sheet, rules]);

  const tap = async (call: () => Promise<OfficeTap>, after: (next: OfficeTap) => void) => {
    if (busy) return;
    setBusy(true);
    try {
      const next = await call();
      setGame(next);
      after(next);
    } catch (err) {
      show(toDisplayError(err).message);
      readOffice().then(setGame).catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  if (error && !game) {
    return (
      <div className="grid gap-2">
        <ErrorBanner {...error} />
        <button type="button" className="min-h-11 self-start font-bold text-primary-ink" onClick={load}>{t.retry}</button>
      </div>
    );
  }
  if (!game) return <Skeleton label={t.title}><SkeletonBar className="aspect-[36/26] h-auto w-full rounded-2xl" /></Skeleton>;

  const stage = game.stages[game.stage];
  const of = game.stages.length;
  const next = game.stages[game.stage + 1] ?? null;
  const prog = game.cost ? game.built / game.cost : 0;
  const broken = game.condition === 'broken';
  const use = game.cost ? Math.min(game.step, game.coins, game.cost - game.built) : 0;
  const owned = new Set(game.owned);
  const cumTo = (i: number) => game.stages.slice(1, i + 1).reduce((a, s) => a + s.cost, 0);
  const hint = game.condition === 'clean' ? null : t.hint[game.condition]({ n: game.idleDays }) + (!broken ? ''
    : (game.daysToDrop !== null && game.stage > 0 ? t.hint.drop({ n: game.daysToDrop, stage: game.stages[game.stage - 1].name }) : '')
      + (game.idleDays >= 7 ? t.hint.back({ n: game.returnBonus }) : ''));
  const sceneSvg = (opts: { stage: number; prog?: number; dirt?: number; prefix: string }) => scene({
    stage: opts.stage, decos: game.owned, prog: opts.prog ?? 0, dirt: opts.dirt ?? 0, idPrefix: opts.prefix, fx, name,
    label: t.sceneLabel({ stage: game.stages[opts.stage].name }),
  });
  const deco = sheet && typeof sheet === 'object' && 'deco' in sheet ? game.decos.find((d) => d.code === sheet.deco) ?? null : null;
  const preview = sheet && typeof sheet === 'object' && 'preview' in sheet ? sheet.preview : null;
  const close = () => {
    if (sheet === 'drop' && game.dropped) window.localStorage.setItem(DROP_SEEN, game.dropped.on);
    setSheet(null);
  };

  return (
    <div data-office-game="" className="grid gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
      <div className="relative overflow-hidden rounded-2xl border border-line bg-card">
        <Art key={bump} svg={mainSvg ?? ''} className="aspect-[36/26]" />
        <span className="absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-full bg-card/95 px-3 py-1.5 shadow-sm">
          <Art svg={COIN} className="h-5 w-5" />
          <b className="text-row" data-office-coins="">{n(game.coins)}</b>
          <small className="text-sm text-muted">{t.coin}</small>
        </span>
      </div>

      <div className="grid gap-3">
        <section className="rounded-2xl border border-line bg-card p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-lg font-extrabold">{stage.name}</h2>
            <span className="text-sm text-muted">{t.stageOf({ n: game.stage + 1, of })}</span>
          </div>
          <div className="mt-2 flex items-center gap-2 text-base">
            <span>{t.condition}</span>
            <span className={cn('rounded-full px-2.5 py-0.5 text-sm font-bold', TAG[game.condition])}>{t.conditions[game.condition]}</span>
          </div>
          {hint && (
            <LogTip text={hint} log={t.log} />
          )}
          {next && (
            <div className="mt-3">
              <div className="mb-1 flex justify-between text-sm">
                <span>{t.nextLabel({ stage: next.name })}</span>
                <span><b>{n(game.built)}</b> / {n(game.cost ?? 0)} coin</span>
              </div>
              <div role="progressbar" aria-label={t.progress} aria-valuemin={0} aria-valuemax={game.cost ?? 0} aria-valuenow={game.built} className="h-2.5 overflow-hidden rounded-full bg-line/60">
                <i className="block h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.round(prog * 100)}%` }} />
              </div>
            </div>
          )}
          <ol aria-label={t.stagesLabel} className="mt-3 grid grid-cols-5 gap-1.5">
            {game.stages.map((s, i) => (
              <li key={s.code}>
                <button
                  type="button"
                  onClick={() => setSheet({ preview: i })}
                  aria-label={s.name}
                  className={cn('grid w-full justify-items-center gap-1 text-xs', i === game.stage && 'font-bold')}
                >
                  <span className={cn(
                    'relative block aspect-square w-full overflow-hidden rounded-lg border-2',
                    i === game.stage ? 'border-primary' : i < game.stage ? 'border-secondary' : 'border-line opacity-50 grayscale',
                  )}>
                    <Art svg={minis[i] ?? ''} className="h-full w-full" />
                    {i < game.stage && (
                      <span className="absolute right-0.5 top-0.5 grid h-4 w-4 place-items-center rounded-full bg-secondary text-xs text-secondary-contrast">✓</span>
                    )}
                  </span>
                  <span className="truncate">{shortName(s)}</span>
                </button>
              </li>
            ))}
          </ol>
          {!game.started ? (
            <button
              type="button"
              data-office-start=""
              onClick={() => setSheet('intro')}
              className={cn(PRIMARY, 'mt-3 text-base')}
            >
              {t.intro.cta({ n: game.starter })}
            </button>
          ) : next ? (
            <button
              type="button"
              data-office-build=""
              disabled={busy || broken || use <= 0}
              onClick={() => tap(buildOffice, (r) => {
                if (r.leveledUp) setSheet('level');
                else { setBump((b) => b + 1); show(t.built({ n: r.used })); }
              })}
              className={cn(PRIMARY, 'mt-3 text-base')}
            >
              {broken ? t.repairFirst : use > 0 ? t.build({ n: use }) : t.noCoins}
            </button>
          ) : (
            <p className="mt-3 rounded-xl bg-pill-green p-3 text-center font-bold text-pill-green-ink">{t.finished}</p>
          )}
          {next && game.coins === 0 && !broken && (
            <LogTip text={t.empty} log={t.log} />
          )}
          <p className="mt-2 text-center text-sm text-muted">
            {t.pointsSafe}{' '}
            <button type="button" className="min-h-11 font-bold text-primary-ink underline-offset-2 hover:underline" onClick={() => setSheet('how')}>{t.howTo}</button>
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-card p-4">
          <div className="mb-1 flex items-baseline justify-between">
            <h3 className="font-extrabold">{t.fxTitle}</h3>
            <span className="text-sm text-muted">{t.fxNote}</span>
          </div>
          <ul className="divide-y divide-line">
            {[
              { icon: 'ti-building', title: t.fxTier({ tier: points?.tier.name ?? '' }), line: t.fxTierLine, on: true },
              { icon: 'ti-flame', title: fx.streak >= 3 ? t.fxStreak({ n: fx.streak }) : t.fxStreakOff, line: t.fxStreakLine, on: fx.streak >= 3 },
              { icon: 'ti-trophy', title: t.fxStar, line: t.fxStarLine, on: fx.star },
            ].map((row) => (
              <li key={row.icon} className="flex items-center gap-3 py-2.5">
                <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-lg', row.on ? 'bg-pill-amber text-primary-ink' : 'bg-line/50 text-muted')}>
                  <NavIcon name={row.icon} className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <b className="block text-base">{row.title}</b>
                  <span className="block text-sm text-muted">{row.line}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-line bg-card p-4">
          <div className="mb-2 flex items-baseline justify-between">
            <h3 className="font-extrabold">{t.decoTitle}</h3>
            <span className="text-sm text-muted">{t.decoCount({ n: owned.size, of: game.decos.length })}</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {game.decos.map((d) => {
              const on = owned.has(d.code);
              const open = game.best >= d.min;
              const can = !on && open && game.coins >= d.price && !broken;
              return (
                <button
                  key={d.code}
                  type="button"
                  data-office-deco={d.code}
                  onClick={() => setSheet({ deco: d.code })}
                  className={cn(
                    'relative grid min-h-[96px] justify-items-center gap-1 rounded-xl border p-2 text-center text-sm',
                    on ? 'border-pill-green bg-pill-green/50' : can ? 'border-primary bg-primary/5' : 'border-line',
                    !open && 'opacity-60',
                  )}
                >
                  <Art svg={DECO_ICON[d.code] ?? ''} className={cn('h-9 w-9', !open && 'grayscale')} />
                  <b className="leading-tight">{d.name}</b>
                  <span className={cn('flex items-center gap-1 text-xs', on ? 'font-bold text-pill-green-ink' : 'text-muted')}>
                    {on ? t.owned : open ? <><Art svg={COIN} className="h-3 w-3" />{n(d.price)}</> : t.from({ stage: shortName(game.stages[d.min]) })}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* The intro, once a year: *Ambil +10 coin & main*. */}
      <ResponsiveSheet
        open={sheet === 'intro'}
        title={t.intro.title}
        onClose={close}
        footer={(
          <button
            type="button"
            disabled={busy}
            onClick={() => tap(startOffice, () => setSheet(null))}
            className={PRIMARY}
          >
            {t.intro.cta({ n: game.starter })}
          </button>
        )}
      >
        <div className="grid justify-items-center"><Boost pose="pointing" size={120} alt="" /></div>
        <p className="mt-2 text-center">{t.intro.lead}</p>
        <ul className="mt-3 grid gap-2">
          {[
            [t.intro.coin, t.intro.coinLine],
            [t.intro.safe, t.intro.safeLine],
            [t.intro.gift({ n: game.starter }), t.intro.giftLine],
            [t.intro.stages, game.stages.map((s) => s.name).join(', ') + '.'],
            [t.intro.care, t.intro.careLine],
          ].map(([b, line]) => (
            <li key={b} className="rounded-xl bg-hover-row p-3 text-base"><b>{b}</b> {line}</li>
          ))}
        </ul>
      </ResponsiveSheet>

      <ResponsiveSheet
        open={sheet === 'how'}
        title={t.howTo}
        onClose={close}
        footer={<button type="button" onClick={close} className={PRIMARY}>{t.how.ok}</button>}
      >
        <p>{t.how.lead}</p>
        <ul className="mt-2 divide-y divide-line">
          {(rules?.rules ?? []).map((r) => (
            <li key={r.source} className="flex justify-between gap-3 py-2.5">
              <span>{g.source[r.source]}</span><b>+{n(r.points)}</b>
            </li>
          ))}
          <li className="py-2.5">{t.how.back({ n: game.returnBonus })}</li>
        </ul>
      </ResponsiveSheet>

      <ResponsiveSheet
        open={sheet === 'level'}
        title={t.level.title({ stage: stage.name })}
        onClose={close}
        footer={<button type="button" onClick={close} className={PRIMARY}>{t.level.cta}</button>}
      >
        <div className="grid justify-items-center"><Boost pose="celebrating" size={110} alt="" /></div>
        <p className="mt-2 text-center">{next ? t.level.line({ n: game.stage + 1, of }) : t.level.top}</p>
        {sheet === 'level' && <Art svg={sceneSvg({ stage: game.stage, prefix: 'l' })} className="mt-3 aspect-[36/26] overflow-hidden rounded-xl" />}
      </ResponsiveSheet>

      <ResponsiveSheet
        open={sheet === 'drop' && game.dropped !== null}
        title={t.drop.title({ stage: stage.name })}
        onClose={close}
        footer={(
          <div className="grid gap-2">
            <Link href={LOG_TODAY_HREF} onClick={close} className="grid min-h-12 place-items-center rounded-full bg-primary font-extrabold text-primary-contrast">{t.drop.cta}</Link>
            <button type="button" onClick={close} className="min-h-11 font-bold">{t.drop.later}</button>
          </div>
        )}
      >
        <div className="grid justify-items-center"><Boost pose="thinking" size={110} alt="" /></div>
        <p className="mt-2 text-center">{game.dropped ? t.drop.line({ from: game.stages[game.dropped.from].name }) : ''}</p>
        {sheet === 'drop' && <Art svg={sceneSvg({ stage: game.stage, prog, dirt: 3, prefix: 'd' })} className="mt-3 aspect-[36/26] overflow-hidden rounded-xl" />}
      </ResponsiveSheet>

      <ResponsiveSheet
        open={preview !== null}
        title={preview !== null ? (preview <= game.stage ? game.stages[preview].name : t.preview.title({ stage: game.stages[preview].name })) : ''}
        onClose={close}
        footer={<button type="button" onClick={close} className={PRIMARY}>{t.preview.ok}</button>}
      >
        {preview !== null && (
          <>
            <p>
              {preview < game.stage ? t.preview.done : preview === game.stage ? t.preview.now
                : t.preview.need({ n: preview + 1, of, need: n(Math.max(0, cumTo(preview) - cumTo(game.stage) - game.built)) })}
            </p>
            <Art svg={sceneSvg({ stage: preview, prefix: 'p' })} className="mt-3 aspect-[36/26] overflow-hidden rounded-xl" />
          </>
        )}
      </ResponsiveSheet>

      <ResponsiveSheet
        open={deco !== null}
        title={deco?.name ?? ''}
        onClose={close}
        footer={deco && !owned.has(deco.code) ? (
          <div className="grid gap-2">
            <button
              type="button"
              data-office-buy=""
              disabled={busy || game.best < deco.min || broken || game.coins < deco.price}
              onClick={() => tap(() => buyOfficeDeco(deco.code), () => { setSheet(null); setBump((b) => b + 1); show(t.bought({ name: deco.name })); })}
              className={PRIMARY}
            >
              {game.best < deco.min ? t.fromStage({ stage: game.stages[deco.min].name })
                : broken ? t.repairFirst
                  : game.coins < deco.price ? t.needMore({ n: deco.price - game.coins }) : t.buy({ price: deco.price })}
            </button>
            <button type="button" onClick={close} className="min-h-11 font-bold">{t.later}</button>
          </div>
        ) : <button type="button" onClick={close} className="min-h-11 w-full font-bold">{t.close}</button>}
      >
        {deco && (
          <>
            <Art svg={DECO_ICON[deco.code] ?? ''} className={cn('mx-auto h-24 w-24', game.best < deco.min && 'grayscale')} />
            <p className="mt-2 text-center">
              {owned.has(deco.code) ? t.decoOwned : t.decoPrice({ price: n(deco.price), have: n(game.coins) })}
            </p>
          </>
        )}
      </ResponsiveSheet>

      <Toast toast={toast} />
    </div>
  );
}

/** The office, small, for an entry card: the stage drawn with what was bought, no construction. */
export function OfficeThumb({ game, fx }: { game: OfficeGame; fx: SceneFx }) {
  const { me } = useSession();
  const name = me?.user?.fullName ?? '';
  const { stage, owned, condition } = game;
  const { tier, streak, star } = fx;
  const svg = useMemo(
    () => scene({ stage, decos: owned, ghost: false, idPrefix: 't', dirt: DIRT[condition], fx: { tier, streak, star }, name, label: '' }),
    [stage, owned, condition, tier, streak, star, name],
  );
  return <Art svg={svg} className="h-full w-full" />;
}
