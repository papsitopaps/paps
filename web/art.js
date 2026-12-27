// Small line-and-fill illustrations for the guide and bake mode. Inline SVG, no network needed.
// They are decoration: the text beside each one says the same thing, so they are hidden from
// screen readers. Colours come from the .art rules in styles.css.

const table = '<path class="a-table" d="M0 98h200v32H0z"/>';
const bowl = (inside = '') => `${inside}<path class="a-steel" d="M46 56h108c0 32-20 48-54 48S46 88 46 56z"/><path class="a-steel2" d="M42 52h116a4 4 0 0 1 0 8H42a4 4 0 0 1 0-8z"/>`;
const arrow = d => `<path class="a-arrow" d="${d}"/>`;
const hand = (x, y, flip = 1) => `<g transform="translate(${x} ${y}) scale(${flip} 1)"><path class="a-skin" d="M-40-14c10-6 22-5 32 0l12 7c5 3 3 9-3 8l-9-2 8 9c4 5-2 9-6 6L-18 4c-6 5-14 6-22 4z"/><path class="a-sleeve" d="M-56-18h18v30h-18z"/></g>`;
const flame = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><g class="a-flick"><path class="a-fire" d="M0 0c-9 0-13-7-10-14 2-5 6-7 6-14 7 4 7 9 8 12 1-2 2-3 2-5 5 6 8 21-6 21z"/><path class="a-fire2" d="M0 0c-4 0-6-4-4-8 1-2 3-3 3-6 5 4 7 14 1 14z"/></g></g>`;
const ball = (x, y, r = 17) => `<path class="a-dough" d="M${x - r} ${y}c0-${r * 1.25} ${r * 2}-${r * 1.25} ${r * 2} 0 0 4-3 5-6 5h-${r * 2 - 12}c-3 0-6-1-6-5z"/><path class="a-shine" d="M${x - r * 0.55} ${y - r * 0.5}c2-4 6-6 10-6"/>`;
const bubbles = pts => pts.map(([x, y, r]) => `<circle class="a-bubble" cx="${x}" cy="${y}" r="${r}"/>`).join('');
const pizza = (x, y, rx, ry) => `<ellipse class="a-crust" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/><ellipse class="a-sauce" cx="${x}" cy="${y}" rx="${rx * 0.76}" ry="${ry * 0.72}"/>`
  + [[-0.35, -0.2], [0.25, -0.3], [0.05, 0.3], [0.45, 0.15], [-0.45, 0.25]].map(([a, b]) => `<ellipse class="a-cheese" cx="${x + a * rx}" cy="${y + b * ry}" rx="${rx * 0.15}" ry="${ry * 0.16}"/>`).join('')
  + [[-0.08, -0.12], [0.3, 0.38]].map(([a, b]) => `<path class="a-basil" d="M${x + a * rx} ${y + b * ry}q6-7 13-1q-6 6-13 1z"/>`).join('');
const spots = pts => pts.map(([x, y]) => `<ellipse class="a-char" cx="${x}" cy="${y}" rx="2.6" ry="1.9"/>`).join('');
const pan = inside => `${inside}<path class="a-pan" d="M30 70h140l-8 30a6 6 0 0 1-6 4H44a6 6 0 0 1-6-4z"/><path class="a-pan2" d="M26 66h148a3 3 0 0 1 0 7H26a3 3 0 0 1 0-7z"/>`;
const clock = (x, y) => `<circle class="a-clock" cx="${x}" cy="${y}" r="13"/><path class="a-line" d="M${x} ${y - 8}v8l6 4"/>`;
const oven = inside => `<path class="a-oven" d="M30 104V74c0-36 28-58 70-58s70 22 70 58v30z"/><path class="a-mouth" d="M54 98V78c0-22 18-36 46-36s46 14 46 36v20z"/>${inside}<path class="a-steel2" d="M24 98h152v8H24z"/>`;
const home = inside => `<rect class="a-oven" x="36" y="12" width="128" height="96" rx="8"/><rect class="a-mouth" x="48" y="34" width="104" height="62" rx="5"/><circle class="a-knob" cx="60" cy="23" r="4"/><circle class="a-knob" cx="76" cy="23" r="4"/><path class="a-knob" d="M112 20h36v6h-36z"/>${inside}`;
const steam = x => `<path class="a-steam" d="M${x} 34c-5-6 5-9 0-16"/>`;

const SCENES = {
  mix: table + bowl('<path class="a-flour" d="M58 56c8-18 26-22 42-22s34 4 42 22z"/><path class="a-water" d="M84 56c4-8 28-8 32 0z"/>') + '<path class="a-wood" d="M118 60L148 8l7 4-28 50z"/>' + '<path class="a-water" d="M66 10c6 9 8 12 8 16a8 8 0 0 1-16 0c0-4 2-7 8-16z"/>',
  knead: table + '<path class="a-dough" d="M54 98c-6-24 18-38 46-36 30 0 52 14 46 36z"/><path class="a-shine" d="M74 78c6-6 14-8 22-8"/>' + hand(78, 62) + hand(130, 56, -1) + arrow('M92 30c10-8 24-6 30 4'),
  fold: table + bowl('<path class="a-dough" d="M54 56c4-14 24-18 46-18s42 4 46 18z"/><path class="a-dough2" d="M112 44c16-34 34-26 28-10-3 9-12 16-22 20z"/>') + hand(150, 24, -1) + arrow('M126 14c-22-10-46 0-52 18'),
  rise: table + bowl(`<g class="a-grow"><path class="a-dough" d="M54 56c0-26 22-32 46-32s46 6 46 32z"/>${bubbles([[80, 42, 4], [104, 36, 5], [124, 46, 3.5]])}</g>`) + '<path class="a-cloth" d="M44 52C60 14 140 14 156 52"/>' + clock(176, 24),
  balls: table + ball(40, 92) + ball(84, 92) + ball(158, 92, 22) + hand(140, 66) + arrow('M136 44c12-12 38-10 44 6'),
  ballsrest: table + '<path class="a-tray" d="M22 72h156v26a6 6 0 0 1-6 6H28a6 6 0 0 1-6-6z"/>' + [54, 100, 146].map(x => ball(x, 97, 19)).join('') + '<path class="a-tray2" d="M18 64h164v8H18z"/>' + clock(176, 26),
  fridge: '<path class="a-table" d="M0 116h200v14H0z"/><rect class="a-fridge" x="58" y="8" width="84" height="110" rx="8"/><path class="a-fridge2" d="M58 44h84"/><path class="a-line" d="M68 24v12M68 54v20"/><rect class="a-tray" x="78" y="82" width="54" height="22" rx="3"/>' + ball(93, 101, 10) + ball(117, 101, 10) + '<path class="a-frost" d="M30 34v24M20 40l20 12M40 40L20 52M172 60v24M162 66l20 12M182 66l-20 12"/>',
  starter: table + '<path class="a-levain" d="M68 98V52c8-8 18-4 32-4s24-4 32 4v46z"/>' + bubbles([[82, 64, 5], [104, 60, 4], [118, 74, 6], [94, 82, 4.5], [112, 90, 3.5], [78, 86, 3]]) + '<path class="a-glass" d="M66 22h68v78a5 5 0 0 1-5 5H71a5 5 0 0 1-5-5z"/><path class="a-band" d="M65 78h70v5H65z"/>' + arrow('M152 82V52'),
  preferment: table + '<path class="a-dough" d="M66 98V62c4-6 12-8 34-8s30 2 34 8v36z"/>' + bubbles([[84, 70, 4], [102, 64, 3], [116, 76, 4.5], [94, 86, 3.5]]) + '<path class="a-glass" d="M62 30h76v70a5 5 0 0 1-5 5H67a5 5 0 0 1-5-5z"/><path class="a-tray2" d="M58 24h84v8H58z"/>' + clock(172, 40),
  open: table + '<ellipse class="a-dough2" cx="100" cy="92" rx="72" ry="20"/><ellipse class="a-dough" cx="100" cy="87" rx="72" ry="19"/><ellipse class="a-dough2" cx="100" cy="88" rx="54" ry="12"/>' + hand(88, 76) + hand(116, 76, -1) + arrow('M74 42H42') + arrow('M126 42h32'),
  top: table + '<path class="a-wood" d="M32 100h136v6H32z"/>' + pizza(100, 86, 66, 17) + '<path class="a-basil" d="M92 30q10-12 22-2q-10 10-22 2z"/><ellipse class="a-cheese" cx="74" cy="42" rx="8" ry="6"/><ellipse class="a-cheese" cx="132" cy="46" rx="8" ry="6"/>' + arrow('M104 42v18'),
  preheat: oven(flame(74, 96, 1.2) + flame(100, 96, 1.6) + flame(126, 96, 1.2)) + clock(178, 26),
  preheathome: home('<path class="a-steel" d="M54 72h92v5H54z"/><path class="a-heat" d="M62 88h76M62 42h76"/>') + clock(182, 26),
  launch: oven(flame(64, 88, 1.1) + flame(136, 88, 1.1) + pizza(100, 90, 32, 7) + spots([[70, 88], [82, 84], [118, 84], [130, 89], [92, 96], [110, 96]])) + arrow('M76 118c14 9 36 9 48 0'),
  bakehome: home('<path class="a-steel" d="M54 82h92v5H54z"/><path class="a-heat" d="M62 42h76"/>' + pizza(100, 76, 36, 7) + spots([[68, 75], [84, 71], [120, 71], [132, 77]])),
  pan: table + pan('<path class="a-dough" d="M36 68c6-12 30-10 64-10s58-2 64 10z"/>') + hand(84, 54) + hand(120, 54, -1) + arrow('M74 28H42') + arrow('M126 28h32'),
  panrise: table + pan(`<g class="a-grow"><path class="a-dough" d="M34 68c2-24 28-26 66-26s64 2 66 26z"/>${bubbles([[70, 54, 4], [96, 50, 5], [128, 55, 4]])}</g>`) + clock(178, 26),
  dimple: table + pan('<path class="a-dough" d="M34 68c0-14 8-20 16-18s8 9 14 8 8-10 16-10 10 9 18 9 10-9 18-9 9 10 16 10 8-10 16-10 18 6 18 20z"/>') + hand(92, 48) + '<path class="a-oil" d="M150 8c7 10 9 14 9 18a9 9 0 0 1-18 0c0-4 2-8 9-18z"/>',
  frico: table + pan('<path class="a-dough" d="M34 68c0-16 14-20 66-20s66 4 66 20z"/><path class="a-cheese" d="M32 68c0-14 10-22 26-22h84c16 0 26 8 26 22l-8-9-10 6-12-7-14 7-14-7-14 7-14-7-14 7-12-6-12 7z"/><path class="a-sauce" d="M58 45h20v6H58zM92 43h20v6H92zM126 45h20v6h-20z"/>'),
  bakepan: home('<path class="a-heat" d="M62 42h76"/><path class="a-crust" d="M62 72c0-14 10-16 38-16s38 2 38 16z"/><path class="a-pan" d="M58 70h84l-5 18H63z"/>') + steam(174) + steam(186),
  baguettes: table + [[100, 46], [100, 66], [100, 88]].map(([x, y]) => `<path class="a-dough" d="M${x - 72} ${y}c14-11 36-10 72-10s58-1 72 10c-14 10-36 9-72 9s-58 1-72-9z"/><path class="a-shine" d="M${x - 40} ${y - 4}h50"/>`).join('') + arrow('M66 22H34') + arrow('M134 22h32'),
  loaf: table + '<path class="a-dough" d="M46 96c-6-34 18-52 54-52s60 18 54 52z"/><path class="a-shine" d="M68 66c8-9 20-11 30-11"/>' + hand(56, 84) + hand(146, 84, -1) + arrow('M76 26c14-10 36-10 48 0'),
  proof: table + '<path class="a-dough" d="M50 72c0-28 22-38 50-38s50 10 50 38z"/><path class="a-dough2" d="M94 38q8 10 16 0z"/>' + '<path class="a-basket" d="M42 70h116c-4 24-16 34-30 34H72c-14 0-26-10-30-34z"/><path class="a-weave" d="M48 80h104M56 91h88"/>' + '<path class="a-skin" d="M97 34V10a5 5 0 0 1 10 0v24a5 5 0 0 1-10 0z"/>' + clock(178, 26),
  score: table + '<path class="a-dough" d="M36 96c-4-32 24-46 64-46s68 14 64 46z"/><path class="a-cut" d="M66 74c20-16 44-20 70-12"/>' + '<path class="a-wood" d="M140 54l38-30 5 6-38 30z"/><path class="a-steel" d="M128 58l16-8 5 7-15 8z"/>',
  bakeloaf: home('<path class="a-heat" d="M62 42h76"/><path class="a-crust" d="M66 84c-2-22 12-30 34-30s36 8 34 30z"/><path class="a-cut" d="M82 66c12-7 24-7 36-1"/><path class="a-pan" d="M58 80h84v10a5 5 0 0 1-5 5H63a5 5 0 0 1-5-5z"/>') + steam(174) + steam(186),
  bakebaguette: home('<path class="a-heat" d="M62 42h76"/>' + [66, 82].map(y => `<path class="a-crust" d="M56 ${y}c10-8 24-8 44-8s34 0 44 8c-10 7-24 7-44 7s-34 0-44-7z"/><path class="a-cut" d="M74 ${y + 1}l10-5M94 ${y + 1}l10-5M114 ${y + 1}l10-5"/>`).join('')) + steam(174) + steam(186),
  cool: table + '<path class="a-line" d="M34 98h132M46 98v8M154 98v8M66 90v8M100 90v8M134 90v8"/><path class="a-crust" d="M44 92c-4-32 20-46 56-46s60 14 56 46z"/><path class="a-cut" d="M70 68c18-12 40-14 62-6"/>' + '<path class="a-steam" d="M80 36c-5-7 5-11 0-20M102 34c-5-7 5-11 0-20M124 36c-5-7 5-11 0-20"/>',
};

export const ART = Object.keys(SCENES);
export const art = name => (SCENES[name] ? `<svg class="art" viewBox="0 0 200 130" aria-hidden="true" focusable="false">${SCENES[name]}</svg>` : '');
