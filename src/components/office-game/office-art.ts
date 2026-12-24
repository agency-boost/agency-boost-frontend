/* eslint-disable max-len, no-restricted-syntax -- an illustration's own palette, as the prototype draws it: not UI colours, so no tokens. */
/**
 * **The office game's drawings** (*Kantor Agency Saya*; prototype v3, `AGENCYBOOST/tasks/feat-game-kantor`): the five
 * stages, the decorations, the dirt and the effects of tier, streak and *Bintang KPM*, drawn as SVG strings by hand —
 * no image file, no library. Every string is built here from numbers and fixed words; the one value from outside, the
 * name on *Papan nama*, is escaped.
 */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** The first name, up to 8 letters, as the sign fits it. */
const signName = (name: string) => (name.trim().split(/\s+/)[0] || 'AGENCY').slice(0, 8).toUpperCase();
const LAST = 4;

export interface SceneFx { tier: number; streak: number; star: boolean }
interface SceneArgs {
  stage: number; decos: readonly string[]; ghost?: boolean; idPrefix?: string; dirt?: number; fx: SceneFx; prog?: number;
  /** The member's name, for *Papan nama*. */
  name: string;
  /** The picture's accessible name. */
  label: string;
}

export const TIERS = [
  { name: 'Bronze',   trim: '#9c6a43', medal: '#d9a57a' },
  { name: 'Silver',   trim: '#8e98a5', medal: '#e3e8ee' },
  { name: 'Gold',     trim: '#c9a227', medal: '#f4d27a' },
  { name: 'Platinum', trim: '#2a2c30', medal: '#8a8f97' },
  { name: 'Diamond',  trim: '#2c58b4', medal: '#9fd0ff' },
];
const litLevel = (streak: number, dirt: number) => dirt >= 2 ? 0 : streak >= 30 ? 10 : streak >= 7 ? 6 : streak >= 3 ? 3 : 0;
let LIT = 0, TRIM = '#8e98a5';
/** The brand's own colours on the sign and the trims: the KPM's tokens, so a KPM's office wears its colours. */
const NAVY = 'var(--color-secondary)', SOFT = 'var(--color-secondary-hover)', AMBER = 'var(--color-primary)';
const win = (x: number, y: number, cols: number, rows: number, w: number, h: number, gx: number, gy: number, fill: string) => {
  let o = '';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++)
    o += `<rect x="${x + c * (w + gx)}" y="${y + r * (h + gy)}" width="${w}" height="${h}" rx="1.5" fill="${((r * 7 + c * 3) % 10) < LIT ? '#ffd98a' : fill}"/>`;
  return o;
};
const BUILD = [
  // 0 Kios
  () => `
    <rect x="140" y="160" width="80" height="52" fill="#f4e6cf"/>
    <rect x="150" y="167" width="60" height="16" style="fill:${SOFT}"/>
    <rect x="146" y="183" width="68" height="8" fill="#c98b4e"/>
    <path d="M134 146h92l-6 16h-80z" fill="#fff"/>
    ${[0,1,2,3,4,5].map(i => `<path d="M${134 + i*15.3} 146h7.6l-1 16h-7.6z" style="fill:${AMBER}"/>`).join('')}
    <rect x="155" y="130" width="50" height="16" rx="3" fill="${TRIM}"/>
    <text x="180" y="142" text-anchor="middle" font-size="10" font-weight="800" fill="#fff" font-family="Inter,sans-serif">AB</text>`,
  // 1 Ruko
  () => `
    <rect x="125" y="120" width="110" height="92" fill="#f2dcc0"/>
    <rect x="120" y="112" width="120" height="10" fill="${TRIM}"/>
    ${win(136, 130, 3, 1, 22, 22, 12, 0, '#9fb4d6')}
    <rect x="125" y="160" width="110" height="5" style="fill:${NAVY}"/>
    <path d="M122 165h116l-5 12H127z" style="fill:${AMBER}"/>
    <rect x="166" y="178" width="28" height="34" style="fill:${SOFT}"/>
    ${win(133, 182, 1, 1, 26, 22, 0, 0, '#9fb4d6')}${win(201, 182, 1, 1, 26, 22, 0, 0, '#9fb4d6')}`,
  // 2 Kantor
  () => `
    <rect x="110" y="80" width="140" height="132" fill="#eef1f6"/>
    <rect x="104" y="72" width="152" height="10" fill="${TRIM}"/>
    ${win(120, 92, 5, 3, 20, 16, 7, 9, '#8fa7cf')}
    <rect x="110" y="166" width="140" height="14" style="fill:${NAVY}"/>
    <text x="180" y="176.5" text-anchor="middle" font-size="9" font-weight="800" style="fill:${AMBER}" font-family="Inter,sans-serif">AgencyBoost</text>
    <rect x="160" y="184" width="40" height="28" fill="#7d97c2"/><rect x="179" y="184" width="2" height="28" fill="#eef1f6"/>
    ${win(120, 186, 1, 1, 30, 18, 0, 0, '#8fa7cf')}${win(210, 186, 1, 1, 30, 18, 0, 0, '#8fa7cf')}`,
  // 3 Kantor Cabang
  () => `
    <rect x="235" y="128" width="38" height="84" style="fill:${SOFT}"/>
    ${win(241, 136, 2, 6, 10, 7, 6, 5, '#6f8bb8')}
    <rect x="122" y="40" width="116" height="172" style="fill:${NAVY}"/>
    <rect x="118" y="34" width="124" height="8" fill="${TRIM}"/>
    <rect x="166" y="46" width="28" height="12" rx="2" style="fill:${AMBER}"/>
    <text x="180" y="55.5" text-anchor="middle" font-size="8" font-weight="800" style="fill:${NAVY}" font-family="Inter,sans-serif">AB</text>
    ${win(132, 66, 5, 9, 14, 9, 5, 5, '#6f8bb8')}
    <rect x="160" y="190" width="40" height="22" fill="#9fb4d6"/><rect x="179" y="190" width="2" height="22" style="fill:${NAVY}"/>`,
  // 4 Kantor Pusat: wide and grand (an agency's head office), not a tall tower
  () => `
    <rect x="76" y="112" width="44" height="100" style="fill:${SOFT}"/>${win(82, 122, 3, 6, 9, 8, 4, 6, '#6f8bb8')}
    <rect x="240" y="112" width="44" height="100" style="fill:${SOFT}"/>${win(246, 122, 3, 6, 9, 8, 4, 6, '#6f8bb8')}
    <rect x="72" y="106" width="52" height="7" fill="${TRIM}"/><rect x="236" y="106" width="52" height="7" fill="${TRIM}"/>
    <rect x="110" y="52" width="140" height="160" style="fill:${NAVY}"/>
    <rect x="104" y="44" width="152" height="10" fill="${TRIM}"/>
    <rect x="132" y="60" width="96" height="16" rx="3" style="fill:${AMBER}"/>
    <text x="180" y="71.5" text-anchor="middle" font-size="9" font-weight="800" style="fill:${NAVY}" font-family="Inter,sans-serif">AgencyBoost</text>
    ${win(120, 84, 6, 6, 15, 10, 5, 7, '#6f8bb8')}
    <rect x="138" y="176" width="84" height="6" fill="${TRIM}"/>
    <rect x="146" y="182" width="68" height="30" fill="#9fb4d6"/><rect x="179" y="182" width="2" height="30" style="fill:${NAVY}"/><rect x="162" y="182" width="1.5" height="30" style="fill:${NAVY}"/><rect x="196" y="182" width="1.5" height="30" style="fill:${NAVY}"/>
    <rect x="140" y="208" width="80" height="4" fill="#d7d3c7"/>`,
];
const ROOF = [130, 112, 72, 34, 44];
const BOX = [[140, 220], [125, 235], [110, 250], [122, 238], [110, 250]];
const DIRT: ([number, number] | null)[] = [null, [.8, .92], [.55, .82], [.35, .7]];
const dirtFilter = (id: string, lvl: number) => {
  if (!DIRT[lvl]) return '';
  const [sat, br] = DIRT[lvl]!;
  return `<filter id="${id}"><feColorMatrix type="saturate" values="${sat}"/><feComponentTransfer><feFuncR type="linear" slope="${br}" intercept=".04"/><feFuncG type="linear" slope="${br}" intercept=".02"/><feFuncB type="linear" slope="${br * .92}"/></feComponentTransfer></filter>`;
};
function grime(stage: number, lvl: number) {
  if (!lvl) return '';
  const [x1, x2] = BOX[stage], y1 = ROOF[stage] + 12, w = x2 - x1, h = 205 - y1;
  const pts = [[.15,.2],[.7,.15],[.4,.45],[.85,.55],[.2,.7],[.6,.8],[.3,.3],[.9,.3],[.5,.65],[.1,.5]];
  let o = pts.slice(0, lvl * 3 + 1).map(([a, b], i) =>
    `<ellipse cx="${x1 + a * w}" cy="${y1 + b * h}" rx="${6 + (i % 3) * 3}" ry="${3 + (i % 2) * 2}" fill="#6b5a45" opacity="${.18 + lvl * .06}"/>`).join('');
  if (lvl >= 2) o += `<path d="M${x1 + 3} ${y1 - 6}q10 6 18 0M${x1 + 3} ${y1 - 6}l9 9M${x1 + 3} ${y1 - 6}l2 12" stroke="#fff" stroke-width=".8" fill="none" opacity=".8"/>`;
  if (lvl >= 3) o += `<path d="M${x1 + w * .62} ${y1 + 8}l-6 14 8 6-5 16" stroke="#3b2a1a" stroke-width="1.6" fill="none"/><path d="M${x1 + w * .25} ${y1 + h * .55}l5 10-4 9" stroke="#3b2a1a" stroke-width="1.4" fill="none"/>
    <g transform="translate(${x2 - 40} 196)"><rect width="34" height="14" rx="2" fill="#f2c230"/><path d="M4 0l8 14M14 0l8 14M24 0l8 14" stroke="#1c1c1a" stroke-width="3"/></g>`;
  return o;
}
const range = (a: number, b: number, s = 1) => { const r: number[] = []; for (let i = a; i <= b + 1e-9; i += s) r.push(+i.toFixed(2)); return r; };
/* Mercedes-style luxury saloon (S-Class shape, no logo or star) */
let CARN = 0;
const lux = (cx: number, rim = '#d4d8de') => `<circle cx="${cx}" cy="-11" r="11.8" fill="#121214"/><circle cx="${cx}" cy="-11" r="10.6" fill="#1d1e21"/><circle cx="${cx}" cy="-11" r="9" fill="${rim}"/><circle cx="${cx}" cy="-11" r="8" fill="#3a3d43"/>${range(0, 19).map(i => { const a = i * Math.PI / 10; return `<path d="M${(cx + 2.2 * Math.cos(a)).toFixed(2)} ${(-11 + 2.2 * Math.sin(a)).toFixed(2)}L${(cx + 8 * Math.cos(a + .12)).toFixed(2)} ${(-11 + 8 * Math.sin(a + .12)).toFixed(2)}" stroke="${rim}" stroke-width=".75"/>`; }).join('')}<circle cx="${cx}" cy="-11" r="2.6" fill="${rim}"/><circle cx="${cx}" cy="-11" r="1.2" fill="#3a3d43"/><path d="M${cx - 7} -17A9 9 0 0 1 ${cx + 6} -17.6" stroke="#fff" stroke-opacity=".45" stroke-width=".7" fill="none"/>`;
const sedan = (c = '#15181d') => { const g = 'pt' + (++CARN), ch = '#dfe3e8';
  const body = 'M3 -14Q2 -26 9 -29L33 -32Q45 -45 62 -47L88 -47.5Q100 -46.6 112 -34L130 -30.5Q137.5 -28.5 138 -21L138 -12Q138 -7 133 -7L124.5 -7A14.6 14.6 0 0 0 95.5 -7L44.5 -7A14.6 14.6 0 0 0 15.5 -7L7 -7Q3 -7 3 -14Z';
  return `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".32" stop-color="#fff" stop-opacity=".08"/><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient></defs>
    <ellipse cx="70" cy="1" rx="72" ry="3.6" fill="#000" opacity=".3"/>
    <circle cx="30" cy="-11" r="13.4" fill="#08080a"/><circle cx="110" cy="-11" r="13.4" fill="#08080a"/>
    <path d="${body}" fill="${c}"/><path d="${body}" fill="url(#${g})"/>
    <path d="M38 -33Q49 -43.4 63 -44.6L87 -45Q97 -44.2 106.5 -34Z" fill="#161c24" stroke="${ch}" stroke-width="1.1" stroke-linejoin="round"/>
    <path d="M46.5 -33L51 -41.6M71 -45V-33" stroke="${c}" stroke-width="2.4"/>
    <path d="M7 -27.5Q70 -31 133 -28" stroke="#fff" stroke-opacity=".42" stroke-width="1.1" fill="none"/>
    <path d="M44 -32.5V-9.5M72 -32.5V-8M101 -33V-9.5" stroke="#000" stroke-opacity=".35" stroke-width=".6"/>
    <rect x="57" y="-26.5" width="7" height="1.4" rx=".7" fill="${ch}"/><rect x="86" y="-26.5" width="7" height="1.4" rx=".7" fill="${ch}"/>
    <path d="M16 -9.4H124" stroke="${ch}" stroke-width="1" stroke-linecap="round" opacity=".9"/>
    <path d="M24 -32.6Q30 -33.4 38 -33.2" stroke="${ch}" stroke-width="1.1" fill="none"/><path d="M5 -20.5Q70 -22.5 135 -20.5" stroke="#000" stroke-opacity=".25" stroke-width=".7" fill="none"/>
    <path d="M10 -27.2Q70 -30.6 130 -27.8L130 -25.6Q70 -28.2 10 -25.2Z" fill="#fff" opacity=".1"/>
    <path d="M124 -27.6L136.4 -25.6L137.2 -22.6L126 -24.2Z" fill="#eef3f8"/><path d="M136.6 -20.5V-12.5" stroke="${ch}" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M3 -24.5L9.5 -25.4L9.8 -23.2L3.2 -22.6Z" fill="#b5121b"/>
    ${lux(30)}${lux(110)}`; };


const DECO_ART = {
  pot: (x: number) => `<g><path d="M${x-5} 216h10l-2 9h-6z" fill="#c8643b"/><circle cx="${x}" cy="212" r="6" fill="#6aa84f"/><circle cx="${x-3}" cy="210" r="2.2" fill="#ef6f8f"/><circle cx="${x+3}" cy="211" r="2.2" fill="#f5c518"/></g>`,
  bangku: () => `<g fill="#8a5a33"><rect x="104" y="217" width="24" height="3" rx="1"/><rect x="104" y="212" width="24" height="2.5" rx="1"/><rect x="106" y="220" width="2" height="6"/><rect x="124" y="220" width="2" height="6"/></g>`,
  motor: () => [236, 256].map((x, i) => `<g><circle cx="${x}" cy="225" r="3.4" fill="#333"/><circle cx="${x + 13}" cy="225" r="3.4" fill="#333"/><path d="M${x} 224h13l-3-6h-6z" fill="${i ? '#3b82c4' : '#d93a3a'}"/><rect x="${x + 9}" y="214" width="2" height="6" fill="#4a5568"/></g>`).join(''),
  kopi: () => `<g><rect x="38" y="190" width="34" height="22" fill="#f6efe4" stroke="#8a5a33" stroke-width="1"/><path d="M35 190l3-8h34l3 8z" fill="#c8643b"/><path d="M38 190h34" stroke="#fff" stroke-width="2" stroke-dasharray="4 4"/><rect x="42" y="198" width="26" height="4" fill="#8a5a33"/><text x="55" y="196" text-anchor="middle" font-size="5.5" font-weight="800" fill="#8a5a33" font-family="Inter,sans-serif">KOPI</text></g>`,
  hias: (y: number, x1: number, x2: number) => `<g>${Array.from({ length: Math.floor((x2 - x1) / 10) + 1 }, (_, i) => `<circle cx="${x1 + i * 10}" cy="${y + 3 + (i % 2) * 2}" r="2" fill="${['#ff6b6b', '#f5c518', '#5ec27a', '#5aa9ff'][i % 4]}"/>`).join('')}<path d="M${x1} ${y + 3}${Array.from({ length: Math.floor((x2 - x1) / 10) }, (_, i) => `Q${x1 + i * 10 + 5} ${y + 7} ${x1 + i * 10 + 10} ${y + 3 + ((i + 1) % 2) * 2}`).join('')}" stroke="#4a5568" stroke-width=".6" fill="none"/></g>`,
  atap: (y: number, _x1: number, x2: number) => `<g>${[0, 1, 2].map(i => { const x = x2 - 16 - i * 18; return `<rect x="${x - 7}" y="${y - 4}" width="14" height="4" fill="#8a5a33"/><circle cx="${x - 3}" cy="${y - 7}" r="5" fill="#6aa84f"/><circle cx="${x + 3}" cy="${y - 8}" r="5" fill="#78b85b"/>`; }).join('')}</g>`,
  gerbang: () => `<g><rect x="318" y="192" width="28" height="20" fill="#e3e8ee" stroke="#8e98a5"/><path d="M315 192l17-8 17 8z" style="fill:${NAVY}"/><rect x="323" y="197" width="10" height="7" fill="#cfe0f4"/><rect x="336" y="198" width="6" height="14" fill="#8e98a5"/>
    ${[150, 210].map(x => `<rect x="${x - 4}" y="204" width="8" height="24" fill="#d8d2c4" stroke="#a89f8d"/><rect x="${x - 5}" y="202" width="10" height="3" fill="#a89f8d"/><circle cx="${x}" cy="199" r="2.6" fill="#ffd98a"/>`).join('')}
    <path d="M92 222H146M214 222H272" stroke="#a89f8d" stroke-width="2"/><path d="M92 216v6M101 216v6M110 216v6M119 216v6M128 216v6M137 216v6M223 216v6M232 216v6M241 216v6M250 216v6M259 216v6M268 216v6" stroke="#a89f8d" stroke-width="2"/></g>`,
  taman: (x: number) => `<g><rect x="${x-2}" y="196" width="4" height="18" fill="#8a5a33"/><circle cx="${x}" cy="190" r="13" fill="#6aa84f"/><circle cx="${x-7}" cy="196" r="8" fill="#5c9a43"/><circle cx="${x+7}" cy="195" r="8" fill="#78b85b"/></g>`,
  kolam: () => `<g><ellipse cx="72" cy="224" rx="20" ry="6" fill="#b9c3cf"/><ellipse cx="72" cy="222" rx="16" ry="4" fill="#7fc2e8"/><rect x="70" y="206" width="4" height="16" fill="#b9c3cf"/><path d="M72 206c-6 2-10 8-10 14M72 206c6 2 10 8 10 14" stroke="#7fc2e8" stroke-width="2" fill="none"/></g>`,
  lampu: (x: number) => `<g><rect x="${x-1.5}" y="176" width="3" height="38" fill="#4a5568"/><rect x="${x-6}" y="172" width="12" height="6" rx="2" fill="#4a5568"/><circle cx="${x}" cy="181" r="9" fill="#ffd98a" opacity=".55"/></g>`,
  papan: (name: string) => `<g><rect x="284" y="198" width="3" height="16" fill="#8a5a33"/><rect x="305" y="198" width="3" height="16" fill="#8a5a33"/><rect x="278" y="184" width="36" height="18" rx="3" style="fill:${NAVY}"/><text x="296" y="196" text-anchor="middle" font-size="7.5" font-weight="800" fill="#fff" font-family="Inter,sans-serif">${esc(signName(name))}</text></g>`,
  bendera: (y: number, x: number) => `<g><rect x="${x - 1}" y="${y-26}" width="2" height="26" fill="#4a5568"/><path d="M${x + 1} ${y-26}h16l-4 5 4 5h-16z" fill="#d93a3a"/></g>`,
  mobil: () => `<g transform="translate(178 250.5) scale(.52)">${sedan()}</g>`,
};
const STAR_AT = [[180, 112], [180, 94], [180, 54], [180, 16], [180, 26]];
const starPath = (cx: number, cy: number, r: number) => Array.from({ length: 10 }, (_, i) => {
  const a = Math.PI / 5 * i - Math.PI / 2, rr = i % 2 ? r * .45 : r;
  return `${i ? 'L' : 'M'}${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`;
}).join('') + 'Z';
function effects(stage: number, fx: SceneFx, dirt: number) {
  let back = '', front = '';
  if (fx.star) {
    const [x, y] = STAR_AT[stage];
    back += `<path d="M40 252L${x - 8} ${y}h16L120 252z" fill="#fff3b0" opacity=".35"/><path d="M320 252L${x + 8} ${y}h-16L240 252z" fill="#fff3b0" opacity=".35"/>`;
    front += `<circle cx="${x}" cy="${y}" r="16" fill="#ffe27a" opacity=".45"/><path d="${starPath(x, y, 12)}" fill="#f5c518" stroke="#b8862b" stroke-width="1.2"/>`;
  }
  if (fx.tier === 4) front += [[BOX[stage][0] - 6, ROOF[stage] + 4], [BOX[stage][1] + 4, ROOF[stage] + 20], [BOX[stage][0] + 8, ROOF[stage] - 10]]
    .map(([x, y]) => `<path d="M${x} ${y - 6}l1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4-4.4-1.6 4.4-1.6z" fill="#9fd0ff"/>`).join('');
  if (fx.streak >= 3 && dirt < 2) {
    const x = BOX[stage][1] - 34, y = stage === 4 ? ROOF[stage] + 36 : Math.max(ROOF[stage] + 14, 22);
    front += `<g transform="translate(${x} ${y})"><rect width="32" height="16" rx="8" fill="#fff" style="stroke:${AMBER}" stroke-width="1.2"/>
      <path transform="translate(3 1.5) scale(.55)" d="M12 2c1.2 3.6 5.5 5.6 5.5 11a5.5 5.5 0 01-11 0c0-2.6 1.2-4 2.5-5.2 0 2.4 1.1 3.6 2.4 3.6C11.4 8 10.8 5 12 2z" fill="#f08a24"/>
      <text x="21.5" y="11.6" text-anchor="middle" font-size="8.5" font-weight="800" style="fill:${NAVY}" font-family="Inter,sans-serif">${fx.streak}</text></g>`;
  }
  return { back, front };
}
// Building the next stage: it rises from the ground over the old one, one slice per tap, under a crane.
function construction(stage: number, prog: number, idPrefix: string, dirtAttr: string) {
  if (stage >= LAST || prog <= 0) return '';
  const n = stage + 1, top = ROOF[n] - (n === 4 ? 0 : 2), h = 212 - top, y = 212 - prog * h;
  const [x1, x2] = BOX[n];
  return `<defs><clipPath id="${idPrefix}rise"><rect x="0" y="${y.toFixed(1)}" width="360" height="${(212 - y).toFixed(1)}"/></clipPath></defs>
    <g clip-path="url(#${idPrefix}rise)"><g ${dirtAttr}>${BUILD[n]()}</g></g>
    <g stroke="#c98b4e" stroke-width="1.6"><path d="M${x1 - 6} 212V${y}M${x2 + 6} 212V${y}"/></g>
    <rect x="${x1 - 8}" y="${y - 2}" width="${x2 - x1 + 16}" height="3" fill="#c98b4e"/>
    <g stroke="#f2c230" stroke-width="2.4" fill="none"><path d="M64 212V${top - 18}M58 ${top - 14}H${x1 + 24}M64 ${top - 18}l-12 8"/></g>
    <path d="M${x1 + 20} ${top - 14}V${y - 12}" stroke="#4a5568" stroke-width="1"/>
    <rect x="${x1 + 14}" y="${y - 13}" width="13" height="8" rx="1" fill="#c8643b"/>`;
}
export function scene({ stage, decos, ghost = true, idPrefix = 'm', dirt = 0, fx, prog = 0, name, label }: SceneArgs): string {
  LIT = litLevel(fx.streak, dirt); TRIM = TIERS[fx.tier].trim;
  const ef = effects(stage, fx, dirt);
  const next = stage < LAST && ghost ? `<g opacity=".14">${BUILD[stage + 1]()}</g>` : '';
  const dirtAttr = dirt ? `filter="url(#${idPrefix}dirt)"` : '';
  const on = (id: string) => decos.includes(id);
  return `<svg viewBox="0 0 360 260" role="img" aria-label="${esc(label)}">
    <defs><linearGradient id="${idPrefix}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d7e6f7"/><stop offset="1" stop-color="#f6efe4"/></linearGradient>${dirtFilter(idPrefix + 'dirt', dirt)}</defs>
    <rect width="360" height="260" fill="url(#${idPrefix}sky)"/>
    <circle cx="300" cy="46" r="18" fill="#ffe2a8"/>
    <g fill="#fff" opacity=".9"><ellipse cx="62" cy="50" rx="22" ry="8"/><ellipse cx="78" cy="44" rx="14" ry="8"/><ellipse cx="250" cy="88" rx="18" ry="6"/></g>
    ${ef.back}${next}
    <g data-office-building=""><g ${dirtAttr}>${BUILD[stage]()}</g>${grime(stage, dirt)}${ghost ? construction(stage, prog, idPrefix, dirtAttr) : ''}</g>
    <rect y="212" width="360" height="18" fill="${dirt >= 2 ? '#d6d3a6' : '#cfe3b4'}"/>
    <rect y="230" width="360" height="22" fill="#a7afb8"/>
    <g fill="#fff">${Array.from({ length: 9 }, (_, i) => `<rect x="${8 + i * 40}" y="240" width="20" height="2"/>`).join('')}</g>
    <rect y="252" width="360" height="8" fill="#cfe3b4"/>
    <g ${dirt >= 2 ? 'style="filter:saturate(.45) sepia(.35)"' : ''}>
    ${on('taman') ? DECO_ART.taman(22) + DECO_ART.taman(342) : ''}
    ${on('kopi') ? DECO_ART.kopi() : ''}
    ${on('hias') ? DECO_ART.hias(ROOF[stage], BOX[stage][0], BOX[stage][1]) : ''}
    ${on('atap') ? DECO_ART.atap(ROOF[stage], BOX[stage][0], BOX[stage][1]) : ''}
    ${on('lampu') ? DECO_ART.lampu(96) + DECO_ART.lampu(266) : ''}
    ${on('papan') ? DECO_ART.papan(name) : ''}
    ${on('kolam') ? DECO_ART.kolam() : ''}
    ${on('gerbang') ? DECO_ART.gerbang() : ''}
    ${on('bangku') ? DECO_ART.bangku() : ''}
    ${on('pot') ? DECO_ART.pot(on('gerbang') ? 138 : 150) + DECO_ART.pot(on('gerbang') ? 222 : 210) : ''}
    ${on('motor') ? DECO_ART.motor() : ''}
    ${on('bendera') ? DECO_ART.bendera(ROOF[stage], BOX[stage][0] + 10) : ''}
    ${on('mobil') ? DECO_ART.mobil() : ''}
    </g>
    ${ef.front}
  </svg>`;
}
export const DECO_ICON: Record<string, string> = {
  pot:     `<svg viewBox="0 0 40 40"><path d="M11 24h18l-3 13H14z" fill="#c8643b"/><circle cx="20" cy="17" r="9" fill="#6aa84f"/><circle cx="15" cy="14" r="3.5" fill="#ef6f8f"/><circle cx="24" cy="16" r="3.5" fill="#f5c518"/><circle cx="20" cy="10" r="3" fill="#ef6f8f"/></svg>`,
  bangku:  `<svg viewBox="0 0 40 40" fill="#8a5a33"><rect x="4" y="22" width="32" height="5" rx="1.5"/><rect x="4" y="12" width="32" height="4" rx="1.5"/><rect x="7" y="27" width="3" height="9"/><rect x="30" y="27" width="3" height="9"/><rect x="7" y="16" width="3" height="6"/><rect x="30" y="16" width="3" height="6"/></svg>`,
  motor:   `<svg viewBox="0 0 40 40"><circle cx="9" cy="29" r="6" fill="#333"/><circle cx="31" cy="29" r="6" fill="#333"/><circle cx="9" cy="29" r="2.5" fill="#bbb"/><circle cx="31" cy="29" r="2.5" fill="#bbb"/><path d="M9 28h22l-5-10H15z" fill="#d93a3a"/><rect x="25" y="9" width="3" height="11" fill="#4a5568"/><rect x="22" y="8" width="9" height="3" rx="1.5" fill="#4a5568"/></svg>`,
  kopi:    `<svg viewBox="0 0 40 40"><rect x="6" y="16" width="28" height="20" fill="#f6efe4" stroke="#8a5a33" stroke-width="1.5"/><path d="M3 16l4-9h26l4 9z" fill="#c8643b"/><path d="M6 16h28" stroke="#fff" stroke-width="3" stroke-dasharray="5 4"/><path d="M15 23h9v7a3 3 0 0 1-3 3h-3a3 3 0 0 1-3-3z" fill="#8a5a33"/><path d="M24 25h2a2 2 0 0 1 0 4h-2" stroke="#8a5a33" stroke-width="1.5" fill="none"/></svg>`,
  hias:    `<svg viewBox="0 0 40 40"><rect x="8" y="14" width="24" height="24" style="fill:${NAVY}"/><path d="M4 12Q12 20 20 12T36 12" stroke="#4a5568" stroke-width="1" fill="none"/><circle cx="6" cy="13" r="3" fill="#ff6b6b"/><circle cx="13" cy="16" r="3" fill="#f5c518"/><circle cx="20" cy="13" r="3" fill="#5ec27a"/><circle cx="27" cy="16" r="3" fill="#5aa9ff"/><circle cx="34" cy="13" r="3" fill="#ff6b6b"/><rect x="12" y="22" width="5" height="5" fill="#ffd98a"/><rect x="23" y="22" width="5" height="5" fill="#ffd98a"/><rect x="12" y="30" width="5" height="5" fill="#ffd98a"/><rect x="23" y="30" width="5" height="5" fill="#ffd98a"/></svg>`,
  atap:    `<svg viewBox="0 0 40 40"><rect x="4" y="24" width="32" height="14" style="fill:${NAVY}"/><rect x="2" y="21" width="36" height="4" fill="#8e98a5"/><rect x="6" y="17" width="12" height="4" fill="#8a5a33"/><rect x="22" y="17" width="12" height="4" fill="#8a5a33"/><circle cx="9" cy="13" r="5" fill="#6aa84f"/><circle cx="15" cy="12" r="5" fill="#78b85b"/><circle cx="25" cy="13" r="5" fill="#6aa84f"/><circle cx="31" cy="12" r="5" fill="#78b85b"/></svg>`,
  gerbang: `<svg viewBox="0 0 40 40"><rect x="3" y="12" width="7" height="26" fill="#d8d2c4" stroke="#a89f8d"/><rect x="30" y="12" width="7" height="26" fill="#d8d2c4" stroke="#a89f8d"/><circle cx="6.5" cy="9" r="3" fill="#ffd98a"/><circle cx="33.5" cy="9" r="3" fill="#ffd98a"/><path d="M10 20h20M10 30h20" stroke="#4a5568" stroke-width="2"/><path d="M14 18v14M18 18v14M22 18v14M26 18v14" stroke="#4a5568" stroke-width="1.6"/></svg>`,
  papan:   `<svg viewBox="0 0 40 40"><rect x="9" y="22" width="3" height="14" fill="#8a5a33"/><rect x="28" y="22" width="3" height="14" fill="#8a5a33"/><rect x="4" y="8" width="32" height="16" rx="3" style="fill:${NAVY}"/><rect x="9" y="14" width="22" height="3" rx="1.5" fill="#fff"/></svg>`,
  taman:   `<svg viewBox="0 0 40 40"><rect x="18" y="22" width="4" height="14" fill="#8a5a33"/><circle cx="20" cy="16" r="11" fill="#6aa84f"/><circle cx="13" cy="22" r="6" fill="#5c9a43"/><circle cx="27" cy="21" r="6" fill="#78b85b"/></svg>`,
  mobil: `<svg viewBox="0 0 40 40"><g transform="translate(.6 27) scale(.275)">${sedan()}</g></svg>`,
  bendera: `<svg viewBox="0 0 40 40"><rect x="10" y="4" width="3" height="32" fill="#4a5568"/><path d="M13 5h20l-5 6 5 6H13z" fill="#d93a3a"/></svg>`,
  lampu:   `<svg viewBox="0 0 40 40"><circle cx="20" cy="12" r="10" fill="#ffd98a" opacity=".6"/><rect x="18.5" y="10" width="3" height="26" fill="#4a5568"/><rect x="13" y="6" width="14" height="6" rx="2" fill="#4a5568"/></svg>`,
  kolam:   `<svg viewBox="0 0 40 40"><ellipse cx="20" cy="31" rx="17" ry="6" fill="#b9c3cf"/><ellipse cx="20" cy="29" rx="13" ry="4" fill="#7fc2e8"/><rect x="18" y="12" width="4" height="16" fill="#b9c3cf"/><path d="M20 12c-6 2-9 7-9 13M20 12c6 2 9 7 9 13" stroke="#7fc2e8" stroke-width="2" fill="none"/></svg>`,
};
export const mini = (i: number, tier: number): string => { TRIM = TIERS[tier].trim; LIT = 0; return `<svg viewBox="56 -4 248 220" aria-hidden="true"><rect x="56" y="-4" width="248" height="220" fill="#e6eef7"/>${BUILD[i]()}<rect x="56" y="210" width="248" height="6" fill="#cfe3b4"/></svg>`; };
export const COIN = `<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9.2" fill="#e0a526"/><circle cx="10" cy="10" r="7" fill="#f5c518" stroke="#c98a12" stroke-width=".8"/><text x="10" y="13.6" text-anchor="middle" font-size="10" font-weight="800" fill="#8a5a0c" font-family="Inter,sans-serif">B</text></svg>`;
