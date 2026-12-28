import {
  LEAVENERS, computeDough, convertYeast, panDough, waterTemp, cToF, fToC,
  levainBuild, convertStarter, bulkHours, aliquotRise, starterPeakHours,
} from './engine.js';
import { leopardReport, recommendHydration, techniqueFor } from './leopard.js';
import { listBakes, getBake, putBake, deleteBake, importBakes, newId, shrinkPhoto } from './bakelog.js';
import { GLOSSARY } from './glossary.js';
import { recommendPlans, atNight } from './planner.js';
import { LIBRARY } from './recipes.js';
import { toOz, fromOz, ozText, volume, kindFor } from './units.js';
import { BASE, STYLES, OVENS, DEFAULT_SETTINGS, rebalanceFlours, normalizeFlours, sizeFor, weightFor, inchesOf } from './presets.js';
import { t, setLang, setTempUnit, getLang, detectLang, LANGS } from './i18n.js';
import { parseRecipe, searchLinks } from './importer.js';
import { timeSteps, completeStep, currentStep, buildIcs, countdown, waterFor, waterWarning, doughStages, MIXERS } from './bakemode.js';
import { art } from './art.js';
import { stageCards, stageZone } from './guide.js';
import { makeBackup, readBackup, mergeBackup } from './backup.js';
import { FLOURS, STYLE_FLOUR, flourById, strengthOf, blendInfo, newStarter, feedStarter, peakOf, starterStatus } from './flours.js';

const APP = 'Prozimi';
const VERSION = '1.3';
const STORE_KEY = 'prozimi:v1';
const SAVED_KEY = 'prozimi:saved:v1';
// Data saved before the app was renamed is moved to the new keys once.
const OLD_KEYS = { [STORE_KEY]: 'impasto:v1', [SAVED_KEY]: 'impasto:saved:v1' };
function migrateKey(key) {
  try {
    if (localStorage.getItem(key) == null && localStorage.getItem(OLD_KEYS[key]) != null) localStorage.setItem(key, localStorage.getItem(OLD_KEYS[key]));
    localStorage.removeItem(OLD_KEYS[key]);
  } catch {}
}
migrateKey(STORE_KEY); migrateKey(SAVED_KEY);

const freshRecipe = (key, oven = (state?.settings?.oven || 'gas')) =>
  structuredClone({ ...BASE, flourIds: [STYLE_FLOUR[key] || null, null, null, null], starterId: null, ...STYLES[key].defaults, ...(OVENS[oven]?.presets[key] || {}) });

// ---------- State ----------
let state = load() || { style: 'contemporary', recipes: {}, settings: { ...DEFAULT_SETTINGS } };
state.settings = { ...DEFAULT_SETTINGS, ...state.settings };
if (!OVENS[state.settings.oven]) state.settings.oven = 'gas';
if (!LANGS[state.settings.lang]) state.settings.lang = detectLang(navigator.languages || [navigator.language]);
setLang(state.settings.lang);
setTempUnit(() => state.settings.unit);
for (const k of Object.keys(STYLES)) {
  state.recipes[k] = { ...freshRecipe(k), ...(state.recipes[k] || {}) };
  state.recipes[k].flours = normalizeFlours(state.recipes[k].flours, state.settings.floursCount);
}
if (!STYLES[state.style]) state.style = 'contemporary';
state.myFlours ||= [];
state.starters ||= [];
let view = 'calc';
let logId = null;      // bake being viewed or edited
let logDraft = null;   // unsaved bake in the editor
let logQuery = '';
let imported = null;   // last parsed recipe on the library page
let findStyle = null;  // style chosen for online search

function load() { try { return JSON.parse(localStorage.getItem(STORE_KEY)); } catch { return null; } }
// Tell the user once if this device can't store data, instead of losing changes silently.
let storageWarned = false;
function storageFailed() {
  if (storageWarned) return;
  storageWarned = true;
  setTimeout(() => toast(t("Prozimi can't save on this device (storage is full or private browsing is on). Changes will be lost when you close the app.")), 0);
}
function persist() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch { storageFailed(); } }
function savedList() { try { return JSON.parse(localStorage.getItem(SAVED_KEY)) || []; } catch { return []; } }
function setSaved(list) { try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); return true; } catch { storageFailed(); return false; } }

const S = () => state.settings;
const R = () => state.recipes[state.style];
const ST = () => STYLES[state.style];
const coldOn = (st = ST(), s = S()) => !!(st.forceCold || s.ct);
// Recipe plus the style's always-on features, as the engine expects it.
function calcInput(r = R(), st = ST(), s = S()) {
  const x = { ...r, forceFat: !!st.forceFat, forceCold: !!st.forceCold };
  if (!st.rt2 || (st.rt2OnlyWithCold && !coldOn(st, s))) x.rt2Hours = 0;
  return x;
}
function leopardFor(r = R(), st = ST(), s = S()) {
  if (!st.pizza) return null;
  const x = calcInput(r, st, s);
  return leopardReport(x, {
    contemporary: !!st.contemporary, cold: coldOn(st, s) && r.ctHours > 0, rt2Counts: !st.rt2OnlyWithCold,
    fats: s.fats || st.forceFat, sugar: s.sugar,
    preferment: s.poolish ? 'poolish' : s.biga ? 'biga' : null,
  });
}
function hydrationAdvice(r = R(), st = ST(), s = S()) {
  if (!st.pizza) return null;
  const x = calcInput(r, st, s);
  const hours = x.rt1Hours + (coldOn(st, s) ? x.ctHours : 0) + x.rt2Hours;
  return recommendHydration({ contemporary: !!st.contemporary, ovenTemp: r.ovenTemp, roomTemp: r.rtTemp, flourW: r.flourW, hours });
}

// ---------- Helpers ----------
const $ = sel => document.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tx = m => esc(t(m)); // translate + escape
const round = (v, d) => Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : 0;
const num2 = v => round(v, 2).toLocaleString(getLang());
// Weights are stored in grams and shown in the chosen unit (g, or oz for both 'oz' and 'cups').
const metric = () => (S().weightUnit || 'g') === 'g';
const nfmt = (v, d) => v.toLocaleString(getLang(), { maximumFractionDigits: d, useGrouping: false });
function gramsOnly(v) {
  if (!Number.isFinite(v)) return '–';
  const d = v >= 50 ? 0 : v >= 1 ? 1 : 2;
  return `${nfmt(round(v, d), d)} g`;
}
function grams(v) {
  if (!Number.isFinite(v)) return '–';
  if (metric()) return gramsOnly(v);
  const o = ozText(v);
  return t('{n} oz', { n: nfmt(o.n, o.d) });
}
/** A piece weight (stored in g) for labels: "250 g" or "8.8 oz". */
const pieceW = g => metric() ? `${g} g` : t('{n} oz', { n: nfmt(round(toOz(g), 1), 1) });
function volumeText(v) {
  if (v.extra) return `${volumeText({ ...v, extra: null })} + ${volumeText(v.extra)}`;
  if (v.unit === 'cup') return v.plural ? t('{n} cups', { n: v.n }) : t('{n} cup', { n: v.n });
  if (v.unit === 'tbsp') return t('{n} tbsp', { n: v.n });
  return t('{n} tsp', { n: v.n });
}
/** An ingredient amount: in cups mode, a volume with the weight below it (when the ingredient has a volume). */
function amountHTML(g, kind) {
  const v = S().weightUnit === 'cups' && kind ? volume(g, kind) : null;
  // Small amounts (under ½ oz) are better weighed in grams: show both.
  const small = !metric() && g < 14;
  if (v) return `${esc(volumeText(v))}<small class="g-sub">${esc(small ? gramsOnly(g) : grams(g))}</small>`;
  return small ? `${esc(gramsOnly(g))}<small class="g-sub">${esc(grams(g))}</small>` : esc(grams(g));
}
const tUnit = () => `°${S().unit}`;
const toDisp = c => S().unit === 'F' ? cToF(c) : c;
const fromDisp = v => S().unit === 'F' ? fToC(v) : v;
const tempStr = c => `${Math.round(toDisp(c))}${tUnit()}`;
const fmtHours = h => t('{n} h', { n: h >= 10 ? Math.round(h) : round(h, 1) });
// Durations in schedules, to 5 minutes: "45 min", "1 h 45 min", "24 h".
const fmtStep = h => {
  const min = Math.max(5, Math.round(h * 12) * 5), rest = min % 60;
  if (!rest || min >= 600) return fmtHours(h);
  const m = t('{n} min', { n: rest });
  return min < 60 ? m : `${t('{n} h', { n: Math.floor(min / 60) })} ${m}`;
};
const fmtSec = s => t('{n} s', { n: s });
const fmtDate = ms => new Date(ms).toLocaleString(getLang(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const fmtWhen = d => d.toLocaleString(getLang(), { weekday: 'short', hour: '2-digit', minute: '2-digit' });

const ICON = {
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h10a4 4 0 0 1 4 4v12H8a3 3 0 0 1-3-3V4z"/><path d="M5 17a3 3 0 0 1 3-3h11"/></svg>',
  menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
  flame: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 .3 1.6 1.2 2.6 2.5 3 0-3-1-5.5 0-8z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>',
  auto: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg>',
  link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
};

function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), Math.max(2400, msg.length * 60));
}

const THEMES = ['auto', 'light', 'dark'];
const themeName = th => ({ auto: t('Automatic'), light: t('Light'), dark: t('Dark') }[th]);
function applyTheme() {
  const th = S().theme;
  if (th === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', th);
  const b = $('#btn-theme');
  if (b) {
    b.innerHTML = ICON[th === 'auto' ? 'auto' : th === 'light' ? 'sun' : 'moon'];
    const label = t('Appearance: {mode}. Tap to change.', { mode: themeName(th) });
    b.setAttribute('aria-label', label); b.title = label;
  }
}

let wakeLock = null;
async function applyWakeLock() {
  try {
    if ((S().keepAwake || view === 'bake') && 'wakeLock' in navigator && document.visibilityState === 'visible') {
      if (!wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    } else if (wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { wakeLock = null; }
}
document.addEventListener('visibilitychange', applyWakeLock);

// ---------- Field definitions ----------
function fieldDefs() {
  const s = S(), r = R(), st = ST();
  const lv = LEAVENERS[r.yeastType];
  const cold = coldOn();
  const temp = (key, label, min, max) => ({ key, label, step: 1, min, max, temp: true, fmt: v => `${Math.round(v)}°` });
  const hrs = v => fmtHours(v);
  const wfmt = v => metric() ? `${v} g` : t('{n} oz', { n: nfmt(v, 2) });
  const out = [{ sub: t('Dough') },
    { key: 'balls', label: t(st.piece), step: 1, min: 1, max: 999, fmt: v => `${v}` },
    { key: 'ballWeight', label: t(st.weight), step: 5, min: 10, max: 20000, weight: true, fmt: wfmt, sizer: !!st.size },
  ];
  if (s.twoSizes) out.push(
    { key: 'balls2', label: t('{label} · size 2', { label: t(st.piece) }), step: 1, min: 0, max: 999, fmt: v => `${v}` },
    { key: 'ballWeight2', label: t('{label} · size 2', { label: t(st.weight) }), step: 5, min: 10, max: 20000, weight: true, fmt: wfmt },
  );
  out.push(
    { key: 'hydration', label: t('Water'), step: 1, min: 40, max: 120, fmt: v => `${v}%`, range: st.range },
    { key: 'salt', label: t('Salt'), step: 0.1, min: 0, max: 5, fmt: v => `${round(v, 1)}%`, range: [1.8, 3.2] },
  );
  if (s.fats || st.forceFat) out.push({ key: 'fat', label: t(st.fatLabel || 'Fat / oil'), step: 0.5, min: 0, max: 20, fmt: v => `${round(v, 1)}%` });
  if (s.sugar) out.push({ key: 'sugar', label: t('Sugar / malt'), step: 0.5, min: 0, max: 20, fmt: v => `${round(v, 1)}%` });

  if (s.floursCount <= 1) out.push({ flourPick: true });

  out.push({ sub: t('Fermentation') });
  out.push({ key: 'rt1Hours', label: t(st.rt1), step: 1, min: 1, max: 72, fmt: hrs }, temp('rtTemp', t('Room temp'), 1, 40));
  if (cold) out.push({ key: 'ctHours', label: t('Fridge'), step: 1, min: 0, max: 120, fmt: hrs }, temp('ctTemp', t('Fridge temp'), 1, 12));
  if (st.rt2 && (!st.rt2OnlyWithCold || cold)) out.push({ key: 'rt2Hours', label: t(st.rt2), step: 0.5, min: 0, max: 24, fmt: hrs },
    { ...temp('rt2Temp', t('{stage} temp', { stage: t(st.rt2) }), 1, 40), auto: () => R().rtTemp });
  out.push(temp('ddt', t('Target dough temp'), 10, 32));

  out.push({ sub: t('Leavening') }, { yeast: true });
  if (!lv.sourdough) {
    out.push({ toggle: 'yeastManual', label: t('Set yeast by hand') });
    if (r.yeastManual) out.push({ key: 'yeastPct', label: t('Yeast · % of flour ({type})', { type: t(lv.label) }), step: 0.05, min: 0.01, max: 5, fmt: v => `${round(v, 2)}%` });
  }
  if (lv.sourdough) {
    out.push({ starterPick: true });
    out.push({ key: 'starterHydration', label: t('Starter hydration'), step: 5, min: 40, max: 200, fmt: v => `${v}%` });
    out.push({ toggle: 'levainManual', label: t('Set levain by hand') });
    if (r.levainManual) out.push({ key: 'levainPct', label: t('Levain · % of flour'), step: 1, min: 1, max: 60, fmt: v => `${v}%` });
  }

  if (st.pizza) {
    out.push({ sub: t('Bake') });
    out.push(temp('ovenTemp', t('Oven (stone)'), 150, (OVENS[s.oven] || OVENS.gas).max), { key: 'bakeSeconds', label: t('Bake time'), step: 5, min: 30, max: 900, fmt: fmtSec });
    out.push({ key: 'flourW', label: t('Flour strength (W)'), step: 10, min: 120, max: 450, fmt: v => `W ${v}` });
  }
  if (s.floursCount > 1) {
    out.push({ sub: t('Flour blend') });
    for (let i = 0; i < s.floursCount; i++) out.push({ flour: i });
  }
  if (s.poolish) out.push({ sub: t('Poolish') }, { key: 'poolishPct', label: t('Flour in poolish'), step: 5, min: 5, max: 100, fmt: v => `${v}%` }, { key: 'poolishHours', label: t('Poolish time'), step: 1, min: 2, max: 24, fmt: hrs });
  else if (s.biga) {
    const by = t(lv.sourdough ? LEAVENERS.CY.label : lv.label);
    out.push({ sub: t('Biga') }, { key: 'bigaPct', label: t('Flour in biga'), step: 5, min: 5, max: 100, fmt: v => `${v}%` }, { key: 'bigaHydration', label: t('Biga water'), step: 1, min: 40, max: 65, fmt: v => `${v}%` },
      { key: 'bigaYeastPct', label: t('Biga yeast · % of its flour ({type})', { type: by }), step: 0.05, min: 0.01, max: 3, fmt: v => `${round(v, 2)}%`, auto: () => round(lv.sourdough ? 1 : lv.factor, 2) },
      { key: 'bigaHours', label: t('Biga time'), step: 1, min: 6, max: 72, fmt: hrs }, temp('bigaTemp', t('Biga temp'), 1, 25));
  }
  if (s.oldDoughIn || s.oldDoughOut) out.push({ sub: t('Old dough') });
  if (s.oldDoughIn) out.push({ key: 'oldDoughIn', label: t('Old dough in'), step: 1, min: 1, max: 50, fmt: v => `${v}%` });
  if (s.oldDoughOut) out.push({ key: 'oldDoughOut', label: t('Keep for next time'), step: 1, min: 1, max: 50, fmt: v => `${v}%` });
  return out;
}

function valueOf(def) {
  const v = R()[def.key] ?? (def.auto ? def.auto() : 0);
  if (def.temp) return Math.round(toDisp(v));
  if (def.weight && !metric()) return round(toOz(v), 2);
  return v;
}

// Ounce weights show their unit beside the label, like temperatures, so the number fits a narrow card.
const ounces = d => !!d.weight && !metric();
const shown = (d, v) => (ounces(d) ? nfmt(v, 2) : d.fmt(v));
function tileHTML(d) {
  const v = valueOf(d);
  const unit = d.temp ? `<span class="unit">${tUnit()}</span>` : ounces(d) ? ` <span class="unit">${esc(t('{n} oz', { n: '' }).trim())}</span>` : '';
  return `<div class="tile" data-tile="${d.key}">
    <label for="f-${d.key}">${esc(d.label)}${unit}</label>
    <div class="tile-row">
      <input id="f-${d.key}" class="val" inputmode="decimal" autocomplete="off" value="${esc(shown(d, v))}" data-key="${d.key}">
      <div class="steps" data-key="${d.key}">
        <button type="button" data-dir="-1" aria-label="${esc(t('Decrease {label}', { label: d.label }))}">${ICON.minus}</button>
        <button type="button" data-dir="1" aria-label="${esc(t('Increase {label}', { label: d.label }))}">${ICON.plus}</button>
      </div>
    </div></div>`;
}

function renderCalc() {
  const r = R(), st = ST();
  const groups = [];
  for (const d of fieldDefs()) {
    if (d.sub) { groups.push({ title: d.sub, html: [] }); continue; }
    const g = groups[groups.length - 1];
    if (d.yeast) g.html.push(`<div class="tile wide"><div class="seg yeast" role="group" aria-label="${tx('Yeast type')}">${Object.values(LEAVENERS).map(l =>
        `<button type="button" data-yeast="${l.short}" aria-pressed="${r.yeastType === l.short}" title="${tx(l.label)}">${tx(l.name)}</button>`).join('')}</div></div>`);
    else if (d.toggle) g.html.push(`<label class="tile wide switch-row"><span>${esc(d.label)}</span>
      <span class="switch"><input type="checkbox" data-rtoggle="${d.toggle}" ${r[d.toggle] ? 'checked' : ''}><span></span></span></label>`);
    else if (d.flourPick) g.html.push(`<div class="tile wide flour-pick"><label for="fp-0" class="label">${tx('Flour')}</label>${flourSelectHTML(0)}${flourInfoHTML()}</div>`);
    else if (d.starterPick) g.html.push(starterPickHTML());
    else if (d.flour != null) {
      const f = r.flours[d.flour];
      const picked = (r.flourIds || [])[d.flour];
      const n = S().floursCount;
      const card = `<div class="flour-card">
        <span class="fc-num">${esc(t('Flour {n}', { n: d.flour + 1 }))}</span>
        ${flourSelectHTML(d.flour)}${picked ? '' : `<input type="text" class="flour-name" data-flour-name="${d.flour}" value="${tx(f.name)}" aria-label="${esc(t('Flour {n} name', { n: d.flour + 1 }))}">`}
        <div class="fc-row"><button type="button" class="fc-step" data-flour="${d.flour}" data-dir="-1" aria-label="${tx('Less')}">${ICON.minus}</button>
        <input class="val" inputmode="decimal" value="${f.pct}%" data-flour="${d.flour}" aria-label="${esc(t('{name} percent', { name: t(f.name) }))}">
        <button type="button" class="fc-step" data-flour="${d.flour}" data-dir="1" aria-label="${tx('More')}">${ICON.plus}</button></div>
        <span class="fc-bar"><span style="--w:${Math.min(100, Number(f.pct) || 0)}%"></span></span></div>`;
      // All flours share one full-width grid: 2 or 3 in a row, 4 as two rows of two.
      if (d.flour === 0) g.html.push(`<div class="tile wide flour-grid n${n}">${card}`);
      else g.html[g.html.length - 1] += card;
      if (d.flour === n - 1) g.html[g.html.length - 1] += '</div>';
    } else {
      g.html.push(tileHTML(d));
      // Water advice gets its own row under the water and salt pair.
      if (d.key === 'salt' && st.pizza) g.html.push('<div class="tile wide advice-box"><div class="advice" id="hyd-advice"></div></div>');
      if (d.sizer) g.html.push('<div class="tile wide size-box"><div class="advice" id="size-advice"></div></div>');
    }
  }
  if (S().floursCount > 1) {
    const blend = groups.find(g => g.title === t('Flour blend'));
    const total = r.flours.slice(0, S().floursCount).reduce((x, f) => x + Number(f.pct), 0);
    if (blend) blend.html.push(`<div class="tile wide flour-pick">${flourInfoHTML()}</div>`);
    if (blend) blend.html.push(`<p class="hint wide-note"><b class="${Math.abs(total - 100) < 0.01 ? 'ok-text' : 'warn'}">${esc(t('Total: {v}%', { v: round(total, 1) }))}</b> · ${tx('The blend always adds up to 100%: changing one flour adjusts the others.')}</p>`);
  }
  const intro = `<details class="style-intro" ${state.introClosed ? '' : 'open'}><summary><h2>${tx(st.name)}</h2></summary><p>${tx(st.about)}</p>
    <ul class="traits">${st.traits.map(x => `<li>${tx(x)}</li>`).join('')}</ul>
    <button type="button" class="btn guide-link" data-go="guide">${tx('Step-by-step guide')}</button></details>`;
  // Half-width cards sit in pairs; a card left without a partner (before a full-width
  // item or at the end of a section) stretches across the row.
  for (const g of groups) {
    let run = [];
    const close = () => { if (run.length % 2) g.html[run[run.length - 1]] = g.html[run[run.length - 1]].replace('class="tile"', 'class="tile span"'); run = []; };
    g.html.forEach((h, i) => { if (/class="tile"/.test(h.slice(0, 40))) run.push(i); else close(); });
    close();
  }
  $('#view').innerHTML = `<div class="calc">
    <div class="inputs">${intro}${groups.map(g => `<section class="group" aria-label="${esc(g.title)}"><h2 class="eyebrow">${esc(g.title)}</h2><div class="tiles">${g.html.join('')}</div></section>`).join('')}</div>
    <div class="results" id="results" aria-live="polite"></div></div>`;
  refreshRanges();
  renderResults();
}

// ---------- Flours & starters in the calculator ----------
const allFlours = () => [...FLOURS, ...state.myFlours];
function flourSelectHTML(i) {
  const id = (R().flourIds || [])[i] || '';
  const groups = [['Common types', FLOURS.filter(f => f.group === 'Common types')], ['Brands', FLOURS.filter(f => f.group === 'Brands')], ['My flours', state.myFlours]];
  return `<select id="fp-${i}" class="flour-select" data-flour-pick="${i}" aria-label="${esc(t('Flour {n}', { n: i + 1 }))}">
    ${groups.filter(([, list]) => list.length).map(([g, list]) => `<optgroup label="${tx(g)}">${list.map(f => `<option value="${esc(f.id)}" ${f.id === id ? 'selected' : ''}>${tx(f.name)}</option>`).join('')}</optgroup>`).join('')}
    <option value="" ${id ? '' : 'selected'}>${tx('Other (type a name)')}</option></select>`;
}
function currentBlend(r = R(), s = S()) {
  const n = Math.max(1, s.floursCount);
  return r.flours.slice(0, n).map((f, i) => ({ flour: flourById((r.flourIds || [])[i], state.myFlours), pct: n === 1 ? 100 : Number(f.pct) }));
}
function flourInfoHTML() {
  const r = R(), blend = currentBlend();
  const info = blendInfo(blend);
  if (!info) return `<p class="hint">${tx('Pick a flour to fill in its strength and typical water.')}</p>`;
  const single = blend.length === 1 ? blend[0].flour : null;
  const protein = single ? (single.protein[0] === single.protein[1] ? `${single.protein[0]}` : `${single.protein[0]}–${single.protein[1]}`) : null;
  const parts = [`${info.estimated ? '≈ ' : ''}W ${info.W}`, protein ? t('{p}% protein', { p: protein }) : null, t('usually {a}–{b}% water', { a: info.water[0], b: info.water[1] })].filter(Boolean);
  const off = r.hydration < info.water[0] - 1 || r.hydration > info.water[1] + 1;
  return `<p class="hint flour-info">${esc(parts.join(' · '))}${blend.length > 1 ? ` <span class="muted">(${tx('blend average')})</span>` : ''}</p>
    ${off ? `<p class="hint warn-text">${esc(t('Your water ({v}%) is outside the usual range for this flour.', { v: r.hydration }))}</p>` : ''}
    <p class="hint muted">${tx('Typical values: check the bag, batches vary.')}</p>`;
}
function pickFlour(i, id) {
  const r = R();
  r.flourIds = [...(r.flourIds || [])];
  r.flourIds[i] = id || null;
  const f = flourById(id, state.myFlours);
  if (f) r.flours[i].name = f.name;
  const info = blendInfo(currentBlend());
  if (info) r.flourW = info.W;
  persist(); renderCalc();
}
const STATUS_TEXT = { unfed: 'Not fed yet', rising: 'Rising', peak: 'At peak: use it now', past: 'Past peak', hungry: 'Hungry: feed it' };
function starterStatusText(st) {
  const s = starterStatus(st, Date.now());
  if (s.state === 'unfed') return t(STATUS_TEXT.unfed);
  const when = s.state === 'rising' ? t('peak about {when}', { when: fmtWhen(new Date(s.peak)) }) : t('fed {h} ago', { h: fmtHours(s.hoursSinceFeed) });
  return `${t(STATUS_TEXT[s.state])} · ${when}`;
}
function starterPickHTML() {
  const r = R();
  const list = state.starters;
  const cur = list.find(x => x.id === r.starterId);
  return `<div class="tile wide flour-pick"><label for="sp" class="label">${tx('Starter')}</label>
    <select id="sp" data-starter-pick>${list.map(x => `<option value="${esc(x.id)}" ${x.id === r.starterId ? 'selected' : ''}>${esc(x.name)} · ${x.hydration}%</option>`).join('')}
      <option value="" ${cur ? '' : 'selected'}>${list.length ? tx('No saved starter') : tx('No starters yet')}</option></select>
    <p class="hint">${cur ? `<span class="st-${starterStatus(cur, Date.now()).state}">${esc(starterStatusText(cur))}</span>` : `<a href="#" data-go="sourdough">${tx('Save your starters in the Sourdough lab')}</a>`}</p></div>`;
}

function refreshRanges() {
  for (const d of fieldDefs().filter(d => d.range)) {
    const i = document.getElementById(`f-${d.key}`); if (!i) continue;
    const v = valueOf(d);
    i.classList.toggle('ok', v >= d.range[0] && v <= d.range[1]);
    i.classList.toggle('off', !(v >= d.range[0] && v <= d.range[1]));
  }
  const sbox = document.getElementById('size-advice');
  const size = sizeFor(state.style, R().ballWeight);
  if (sbox && size) {
    const st = ST();
    // Inches first when weights are shown in ounces or cups.
    const label = c => Array.isArray(c)
      ? (metric() ? `${c[0]} × ${c[1]} cm (${inchesOf(c[0])} × ${inchesOf(c[1])}″)` : `${inchesOf(c[0])} × ${inchesOf(c[1])}″ (${c[0]} × ${c[1]} cm)`)
      : (metric() ? `${c} cm (${inchesOf(c)}″)` : `${inchesOf(c)}″ (${c} cm)`);
    const now = size.round
      ? t('Makes a pizza about {cm} cm ({inch} in) across', { cm: size.cm, inch: size.inch })
      : t('Fills a pan of about {w} × {l} cm ({wi} × {li} in)', { w: size.w, l: size.l, wi: size.wi, li: size.li });
    sbox.innerHTML = `<span><b>${esc(now)}</b></span>
      <span class="chips"><span class="chips-label">${size.round ? tx('Dough for a pizza of:') : tx('Dough for a pan of:')}</span> ${st.size.choices.map(c =>
        `<button type="button" class="chip${weightFor(state.style, c) === R().ballWeight ? ' on' : ''}" data-setsize='${JSON.stringify(c)}'>${esc(label(c))}</button>`).join('')}</span>`;
  }
  const box = document.getElementById('hyd-advice');
  const adv = hydrationAdvice();
  if (box && adv) {
    const inRange = R().hydration >= adv.min && R().hydration <= adv.max;
    box.innerHTML = `<span><b>${inRange ? tx('On target') : esc(t('Suggested {min}–{max}%', { min: adv.min, max: adv.max }))}</b> ${tx('for your oven, kitchen and flour')}</span>
      ${inRange ? '' : `<button type="button" class="chip" data-sethyd="${adv.target}">${esc(t('Use {v}%', { v: adv.target }))}</button>`}
      <details><summary>${tx('Why')}</summary><ul>${adv.reasons.map(x => `<li>${tx(x)}</li>`).join('')}</ul></details>`;
  }
}

function ring(score) {
  const C = 2 * Math.PI * 26;
  const tone = score >= 85 ? 'good' : score >= 65 ? 'mid' : 'low';
  return `<svg class="ring ${tone}" viewBox="0 0 64 64" role="img" aria-label="${esc(t('Leopard score {n} out of 100', { n: score }))}">
    <circle cx="32" cy="32" r="26" class="track"/><circle cx="32" cy="32" r="26" class="arc" stroke-dasharray="${(score / 100) * C} ${C}" transform="rotate(-90 32 32)"/>
    <text x="32" y="37" text-anchor="middle">${score}</text></svg>`;
}

function leopardCardHTML(rep) {
  const top = rep.fixes.slice(0, 3);
  return `<section class="card leopard">
    <header class="card-head">${ring(rep.score)}<div><p class="eyebrow">${ICON.flame} ${tx('Leoparding coach')}</p><h3>${tx(rep.grade)}</h3></div></header>
    ${top.length ? `<ol class="fixes">${top.map(i => `<li class="${i.status}"><b>${tx(i.label)}</b> · ${tx(i.value)}<br>${tx(i.advice)}</li>`).join('')}</ol>`
      : `<p class="note">${tx('Every factor is in range. The rest is technique: see the tips below.')}</p>`}
    <details><summary>${tx('All factors')}</summary><ul class="checks">${rep.items.map(i =>
      `<li class="${i.status}"><span class="dot" aria-hidden="true"></span><span><b>${tx(i.label)}</b> <span class="muted">${tx(i.value)}</span><br>${tx(i.advice)}</span></li>`).join('')}</ul></details>
    <details><summary>${tx('Technique tips')}</summary><dl class="tips">${[...(OVENS[S().oven] || OVENS.gas).tips.filter(([, , only]) => !only || only.includes(state.style)), ...techniqueFor(state.style)].map(([a, b]) => `<dt>${tx(a)}</dt><dd>${tx(b)}</dd>`).join('')}</dl></details>
  </section>`;
}

// Ingredient rows; names are message keys/objects so stored bakes can be shown in any language.
function ingredientRows(out, r, st) {
  const lv = LEAVENERS[r.yeastType];
  const F = out.flourTotal || 1;
  const rows = [];
  const ids = r.flourIds || [];
  if (out.flours.length > 1) out.flours.forEach((f, i) => rows.push([f.name, f.grams, kindFor('Flour', ids[i] || null)]));
  else rows.push(['Flour', out.flour, kindFor('Flour', ids[0] || null)]);
  rows.push(['Water', out.water, 'water'], ['Salt', out.salt, 'salt']);
  if (lv.sourdough) rows.push([{ k: 'Levain ({v}%)', p: { v: round(out.levain.pct, 1) } }, out.levain.mass, 'levain']);
  else rows.push([lv.label, out.yeast, lv.short === 'CY' ? null : lv.short]);
  if (out.fat > 0) rows.push([st.fatLabel || 'Fat', out.fat, 'oil']);
  if (out.sugar > 0) rows.push(['Sugar', out.sugar, 'sugar']);
  if (out.oldDough) rows.push(['Old dough', out.oldDough.mass, null]);
  if (out.preferment) rows.push([out.preferment.kind === 'poolish' ? 'Poolish (all)' : 'Biga (all)', out.preferment.total, null]);
  return rows.map(([name, g, kind]) => ({ name, g, kind, pct: (g / F) * 100 }));
}

function renderResults() {
  const r = R(), s = S(), st = ST();
  const out = computeDough(calcInput(), s);
  const rows = ingredientRows(out, r, st);
  const pieces = `${r.balls} × ${pieceW(r.ballWeight)}${s.twoSizes && r.balls2 ? ` + ${r.balls2} × ${pieceW(r.ballWeight2)}` : ''}`;
  let html = `<section class="hero">
    <p class="eyebrow">${tx(st.name)} · <span class="nocase">${esc(pieces)}</span></p>
    <p class="total"><span>${metric() ? Math.round(out.dough) : nfmt(round(toOz(out.dough), 1), 1)}</span> ${metric() ? tx('g dough') : tx('oz dough')}</p>
    <ul class="ingredients">${rows.map(x => `<li><span class="name">${tx(x.name)}</span><span class="pct">${round(x.pct, x.pct < 1 ? 2 : 1)}%</span><span class="g">${amountHTML(x.g, x.kind)}</span>
      <span class="fill" style="--w:${Math.min(100, x.pct).toFixed(1)}%"></span></li>`).join('')}</ul>
    <div class="actions"><button class="btn primary" data-act="log-new">${tx('Log this bake')}</button><button class="btn" data-act="save">${tx('Save recipe')}</button><button class="btn" data-act="share">${tx('Share')}</button></div>
  </section>`;

  html += plannerHTML(out);
  const rep = leopardFor();
  if (rep) html += leopardCardHTML(rep);

  if (out.preferment) {
    const p = out.preferment;
    const head = p.temp != null
      ? (p.kind === 'poolish' ? t('Poolish · make first, {h} ahead at {t}', { h: fmtHours(p.hours), t: tempStr(p.temp) }) : t('Biga · make first, {h} ahead at {t}', { h: fmtHours(p.hours), t: tempStr(p.temp) }))
      : (p.kind === 'poolish' ? t('Poolish · make first, {h} ahead', { h: fmtHours(p.hours) }) : t('Biga · make first, {h} ahead', { h: fmtHours(p.hours) }));
    html += `<section class="card"><h3>${esc(head)}</h3><table>
      <tr><td>${tx('Flour')}</td><td>${grams(p.flour)}</td></tr><tr><td>${tx('Water')}</td><td>${grams(p.water)}</td></tr>
      <tr><td>${esc(t('Yeast ({type}, {pct}%)', { type: t(LEAVENERS[p.yeastType].label), pct: num2(p.yeastPct) }))}</td><td>${grams(p.yeast)}</td></tr><tr><td>${tx('Total')}</td><td>${grams(p.total)}</td></tr></table>
      <p class="note">${tx('Mix all of it into the main dough.')}</p></section>`;
  }
  if (out.levain) {
    const L = out.levain;
    html += `<section class="card"><h3>${tx('Levain')}</h3><table>
      <tr><td>${esc(t('Levain at {v}% hydration', { v: round(L.hydration, 0) }))}</td><td>${grams(L.mass)}</td></tr>
      <tr><td>${tx('Flour in it')}</td><td>${grams(L.flour)}</td></tr><tr><td>${tx('Water in it')}</td><td>${grams(L.water)}</td></tr>
      ${out.levainHours ? `<tr><td>${esc(t('Fermentation it supports at {t}', { t: tempStr(r.rtTemp) }))}</td><td>≈ ${fmtHours(out.levainHours)}</td></tr>` : ''}
      </table><p class="note">${tx('Its flour and water already count toward the dough hydration.')} <a href="#" data-go="sourdough">${tx('Plan the build in the Sourdough lab.')}</a></p></section>`;
  }
  html += `<section class="card"><h3>${tx('Formula')}</h3><table>
    <tr><td>${tx('Total flour')}</td><td>${grams(out.flourTotal)}</td></tr>
    <tr><td>${tx('Total water')}</td><td>${grams(out.flourTotal * r.hydration / 100)}</td></tr>
    <tr><td>${tx('Fermentation, as hours at room temp')}</td><td>${fmtHours(out.hours)}</td></tr>
    ${waterRowHTML(out)}
    ${out.yeastManual ? `<tr><td>${tx('Yeast set by hand supports')}</td><td>≈ ${esc(t('{h} at room temp', { h: fmtHours(out.yeastHours) }))}</td></tr>` : `<tr><td>${tx('Fresh-yeast equivalent')}</td><td>${round(out.yeastPctCY, 3)}%</td></tr>`}
    ${out.oldDoughOut ? `<tr><td>${tx('Set aside for next batch')}</td><td>${grams(out.oldDoughOut)}</td></tr>` : ''}
    ${s.wastage ? `<tr><td>${tx('Wastage allowance')}</td><td>${s.wastage}%</td></tr>` : ''}
    </table>${out.yeastManual && out.yeastHours && (out.yeastHours > out.hours * 2.5 || out.yeastHours < out.hours / 2.5)
      ? `<p class="warn">${esc(t('Your schedule is about {a} at room temp, but this much yeast suits about {b}. Watch the dough rather than the clock.', { a: fmtHours(out.hours), b: fmtHours(out.yeastHours) }))}</p>` : ''}
    ${out.warnings.map(w => `<p class="warn">${tx(w)}</p>`).join('')}</section>`;
  if (r.method) html += `<section class="card method"><h3>${tx('Method')}${r.recipeName ? ` · ${tx(r.recipeName)}` : ''}</h3><ol>${r.method.map(m => `<li>${tx(m)}</li>`).join('')}</ol>
    ${r.source ? `<p class="note">${tx(r.source)}</p>` : ''}<button class="btn" data-act="clear-method">${tx('Hide method')}</button></section>`;
  $('#results').innerHTML = html;
  renderPeek(out);
}
// Phones: the settings push the recipe far down, so keep its amounts in a bar at the bottom
// until the recipe itself comes into view.
const peekObserver = 'IntersectionObserver' in window && new IntersectionObserver(([e]) => {
  document.body.classList.toggle('peeking', view === 'calc' && !e.isIntersecting && e.boundingClientRect.top > 0);
}, { rootMargin: '0px 0px -72px 0px' });
function renderPeek(out) {
  const lv = LEAVENERS[R().yeastType];
  const items = [['Flour', out.flour], ['Water', out.water], ['Salt', out.salt], lv.sourdough ? ['Levain', out.levain.mass] : ['Yeast', out.yeast]];
  if (out.preferment) items.unshift([out.preferment.kind === 'poolish' ? 'Poolish' : 'Biga', out.preferment.total]);
  $('#peek').innerHTML = `${items.map(([k, g]) => `<span><small>${tx(k)}</small><b>${esc(!metric() && g < 14 ? gramsOnly(g) : grams(g))}</b></span>`).join('')}<i aria-hidden="true">${ICON.down}</i><span class="sr">${tx('Go to the full recipe')}</span>`;
  if (!peekObserver) return;
  peekObserver.disconnect(); peekObserver.observe($('#results .hero'));
}

// Water temperature to reach the target dough temperature (desired-dough-temperature rule).
function waterNeeded(out, r = R()) {
  return waterFor({ target: r.ddt ?? 23, room: r.rtTemp, flour: r.rtTemp, mixer: S().mixer, levain: out.levain ? r.rtTemp : null });
}
function waterRowHTML(out, r = R()) {
  const w = waterNeeded(out, r);
  const warning = waterWarning(w);
  const note = warning ? `<p class="warn">${tx(warning)}</p>` : '';
  return `<tr><td>${esc(t('Water temperature for {t} dough ({mixer})', { t: tempStr(r.ddt ?? 23), mixer: t(MIXER_NAMES[S().mixer] || MIXER_NAMES.hand) }))}</td><td>${tempStr(Math.max(0, w))}</td></tr>${note ? `<tr><td colspan="2">${note}</td></tr>` : ''}`;
}
const MIXER_NAMES = { hand: 'by hand', stand: 'stand mixer', spiral: 'spiral mixer' };

// ---------- Schedule & bake planner ----------
const PL = () => (state.planner ||= { bakeAt: null, startAt: null });
// Pan pizza and bread bake in a home oven; Neapolitan and Contemporary in the oven from Settings.
const preheatHours = (st, s) => (st.pizza ? OVENS[s.oven] || OVENS.gas : OVENS.home).preheat;
// Steps: [label (already translated), hours, isBake, stage kind, preheat during this stage]
function scheduleSteps(out, r = R(), st = ST(), s = S()) {
  const steps = [];
  if (out.levain) steps.push([t('Build levain'), starterPeakHours({ ratio: [1, 2, 2], temp: r.rtTemp }), false, 'levain']);
  if (out.preferment) {
    const pf = out.preferment;
    const keep = { t: tempStr(pf.temp) };
    const label = pf.kind === 'poolish'
      ? (pf.temp != null ? t('Mix poolish (keep at {t})', keep) : t('Mix poolish'))
      : (pf.temp != null ? t('Mix biga (keep at {t})', keep) : t('Mix biga'));
    steps.push([label, pf.hours, false, pf.kind]);
  }
  const x = calcInput(r, st, s);
  const shape = t(st.shape);
  const label = {
    mix: () => t('Mix dough · {stage}', { stage: t(st.rt1) }),
    shapeRest: () => t('{shape} · rest at room temperature', { shape }),
    chill: () => t('Into the fridge'),
    shapeChill: () => t('{shape}, then into the fridge', { shape }),
    last: () => t(st.rt2),
    shapeLast: () => t('{shape} · {stage}', { shape, stage: t(st.rt2) }),
    preheat: () => t('Preheat the oven'),
    bake: () => t('Bake'),
  };
  for (const g of doughStages({ rt1: r.rt1Hours, ct: coldOn(st, s) ? r.ctHours : 0, rt2: x.rt2Hours, shapeFirst: !!st.shapeFirst, preheat: preheatHours(st, s) })) {
    const name = label[g.kind]();
    steps.push([g.preheat ? t('{stage} · preheat the oven now', { stage: name }) : name, g.hours, g.kind === 'bake', g.kind, !!g.preheat]);
  }
  return steps;
}
// The schedule as one bar: how long the dough spends warm, cold and near the oven. The list below
// it carries the same information as text, so the bar itself is hidden from screen readers.
function scheduleBar(steps) {
  const zones = steps.map(([, h, , kind]) => [stageZone(kind), h]);
  const used = ['prep', 'warm', 'cold', 'oven'].filter(z => zones.some(([k]) => k === z));
  const name = { prep: t('Levain or pre-ferment'), warm: t('Room temperature'), cold: t('Fridge'), oven: t('Oven') };
  return `<div class="sbar" aria-hidden="true"><div class="sbar-track">${zones.map(([z, h]) => `<span class="z-${z}" style="flex-grow:${Math.max(0.01, h).toFixed(2)}">${h >= 1 ? `<b>${esc(fmtHours(h))}</b>` : ''}</span>`).join('')}</div>
    <div class="sbar-key">${used.map(z => `<span class="z-${z}"><i></i>${esc(name[z])}</span>`).join('')}</div></div>`;
}
// What the guide needs to know about a recipe; stored with a bake so its pictures keep matching.
const guideContext = (r = R(), st = ST(), s = S()) => ({ sourdough: !!LEAVENERS[r.yeastType].sourdough, preferment: !!(s.poolish || s.biga), pizza: !!st.pizza, homeOven: s.oven === 'home', ovenTemp: r.ovenTemp, bakeSeconds: r.bakeSeconds });
function guideCards(style, kind, preheat, ctx) {
  return [...stageCards(style, kind, ctx), ...(preheat ? stageCards(style, 'preheat', ctx) : [])];
}
const guideCardsHTML = cards => `<div class="gcards">${cards.map(c => `<figure class="gcard">${art(c.art)}<figcaption><b>${tx(c.title)}</b><span>${tx(c.text)}</span></figcaption></figure>`).join('')}</div>`;
function guidePageHTML() {
  const out = computeDough(calcInput(), S());
  const steps = scheduleSteps(out), ctx = guideContext();
  const amounts = `<ul class="gamounts">${ingredientRows(out, R(), ST()).map(x => `<li>${tx(x.name)} <b>${amountHTML(x.g, x.kind)}</b></li>`).join('')}</ul>`;
  return `<h2 class="gtitle">${esc(t('{style}, step by step', { style: t(ST().name) }))}</h2>
    <p class="note">${tx('The times and amounts follow your recipe in the calculator.')}</p>${scheduleBar(steps)}
    ${steps.map(([label, h, , kind, preheat], i) => `<section class="gstage"><h3><span class="gnum z-${stageZone(kind)}">${i + 1}</span><span>${esc(label)}${h ? ` <span class="muted">${fmtStep(h)}</span>` : ''}</span></h3>
      ${kind === 'mix' ? amounts : ''}${guideCardsHTML(guideCards(state.style, kind, preheat, ctx))}</section>`).join('')}
    <p>${state.session ? `<button type="button" class="btn primary" data-go="bake">${tx('Open bake in progress')}</button>` : `<button type="button" class="btn primary" data-act="bake-start">${tx('Start bake')}</button>`}</p>`;
}
function timelineHTML(steps, startMs) {
  let at = startMs != null ? new Date(startMs) : null;
  return `${scheduleBar(steps)}<ol class="timeline${at ? ' timed' : ''}">${steps.map(([name, h, isBake]) => {
    const night = at && !isBake && atNight(at);
    const cell = at ? `<span class="when">${fmtWhen(at)}</span>` : '<span class="when"></span>';
    if (at) at = new Date(at.getTime() + h * 3600e3);
    return `<li${night ? ' class="night"' : ''}>${cell}<span>${esc(name)}${h ? ` <span class="muted">${fmtStep(h)}</span>` : ''}${night ? ` <span class="night-tag">${tx('at night')}</span>` : ''}</span></li>`;
  }).join('')}</ol>`;
}
function planVariant(plan) {
  const st = ST();
  const r = { ...R(), rt1Hours: plan.rt1Hours, ctHours: plan.ctHours, rt2Hours: plan.rt2Hours };
  const s = { ...S(), ct: st.forceCold ? S().ct : plan.ctHours > 0 };
  return { r, s, out: computeDough(calcInput(r, st, s), s) };
}
function leadHours(out, r = R()) {
  if (out.levain) return starterPeakHours({ ratio: [1, 2, 2], temp: r.rtTemp });
  if (out.preferment) return out.preferment.hours;
  return 0;
}
function quickTimes() {
  const at = (days, h, m) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d; };
  const list = [];
  const tonight = at(0, 19, 30);
  if (tonight - Date.now() > 4 * 3600e3) list.push([t('Tonight 19:30'), tonight]);
  list.push([t('Tomorrow 19:30'), at(1, 19, 30)], [t('In 2 days'), at(2, 19, 30)], [t('In 3 days'), at(3, 19, 30)]);
  return list;
}
function plannerHTML(out) {
  const pl = PL(), st = ST(), r = R();
  const start = pl.startAt || Date.now();
  const startVal = pl.startAt ? toLocalInput(new Date(pl.startAt)) : '';
  const head = `<section class="card planner"><h3>${tx('Bake planner')}</h3>
    <div class="plan-inputs">
      <label for="plan-start">${tx('I can start')}<input type="datetime-local" id="plan-start" value="${startVal}"><small>${pl.startAt ? '' : tx('Now')}</small></label>
      <label for="bake-at">${tx('I want to bake')}<input type="datetime-local" id="bake-at" value="${pl.bakeAt ? toLocalInput(new Date(pl.bakeAt)) : ''}"></label>
    </div>
    <div class="chips">${quickTimes().map(([label, d]) => `<button type="button" class="chip" data-bake-at="${d.getTime()}">${esc(label)}</button>`).join('')}
      ${pl.startAt ? `<button type="button" class="chip ghost" data-act="start-now">${tx('Start now')}</button>` : ''}</div>
    <div class="bake-cta">${state.session
      ? `<button type="button" class="btn primary" data-go="bake">${tx('Open bake in progress')}</button>`
      : `<button type="button" class="btn primary" data-act="bake-start">${tx('Start bake')}</button><span class="note">${tx('Step-by-step guide with timers, an ingredient checklist and calendar reminders.')}</span>`}</div>`;
  if (!pl.bakeAt) {
    const steps = scheduleSteps(out);
    const total = steps.reduce((a, [, h]) => a + h, 0);
    return `${head}<p class="note">${tx('Pick when you want to bake. Prozimi suggests how to split the time between room temperature and the fridge, and how much yeast that needs.')}</p>
      <h4>${esc(t('Current schedule · {h}', { h: fmtHours(total) }))}</h4>${timelineHTML(steps, null)}</section>`;
  }
  const hours = (pl.bakeAt - start) / 3600e3;
  if (hours <= 0) return `${head}<p class="warn">${tx('The bake time is before the start time.')}</p></section>`;
  const { plans } = recommendPlans({ style: state.style, hours, lead: leadHours(out) });
  const lv = LEAVENERS[r.yeastType];
  const cards = plans.map((p, i) => {
    const v = planVariant(p);
    const amount = lv.sourdough ? t('{g} levain', { g: grams(v.out.levain.mass) }) : `${t(lv.label)}: ${grams(v.out.yeast)}`;
    const rep = leopardFor(v.r, st, v.s);
    const inUse = r.rt1Hours === p.rt1Hours && (r.ctHours === p.ctHours || (!coldOn() && p.ctHours === 0)) && (calcInput().rt2Hours === p.rt2Hours) && coldOn() === (st.forceCold || p.ctHours > 0);
    const steps = scheduleSteps(v.out, v.r, st, v.s);
    const startMs = start + p.delay * 3600e3;
    const split = [t('{h} room temp', { h: fmtHours(p.rt1Hours) }), p.ctHours ? t('{h} fridge', { h: fmtHours(p.ctHours) }) : '', p.rt2Hours && st.rt2 ? `${fmtHours(p.rt2Hours)} ${t(st.rt2)}` : ''].filter(Boolean).join(' → ');
    const nights = (() => { let ms = startMs, n = 0; for (const [, h, isBake] of steps) { if (!isBake && atNight(new Date(ms))) n++; ms += h * 3600e3; } return n; })();
    return `<details class="plan${p.recommended ? ' best' : ''}" ${i === 0 ? 'open' : ''}>
      <summary><span class="plan-title">${tx(p.title)}${p.recommended ? ` <span class="tag">${tx('Recommended')}</span>` : ''}${inUse ? ` <span class="tag ghost">${tx('In use')}</span>` : ''}</span>
        <span class="plan-meta">${esc(split)} · ${esc(amount)}${rep ? ` · ${esc(t('leopard {n}', { n: rep.score }))}` : ''}</span></summary>
      <p class="note">${tx(p.why)}</p>
      ${p.warning ? `<p class="warn">${tx(p.warning)}</p>` : ''}
      ${p.delay >= 1 ? `<p class="note">${esc(t('You have more time than this plan needs. Start at {when} ({h} after your start time).', { when: fmtWhen(new Date(startMs)), h: fmtHours(p.delay) }))}</p>` : ''}
      ${timelineHTML(steps, startMs)}
      ${nights ? `<p class="note">${esc(t('Steps at night: {n}. Change the start or bake time, or check whether a step can wait until morning.', { n: nights }))}</p>` : ''}
      <button type="button" class="btn ${inUse ? '' : 'primary'}" data-plan="${i}" ${inUse ? 'disabled' : ''}>${inUse ? tx('Using this plan') : tx('Use this plan')}</button>
    </details>`;
  }).join('');
  return `${head}<p class="note">${esc(t('{h} from start to bake.', { h: fmtHours(hours) }))}</p>${cards}</section>`;
}
function toLocalInput(d) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

// ---------- Value changes ----------
function findDef(key) { return fieldDefs().find(d => d.key === key); }

/** A limit (stored units) as the user sees it, e.g. "40%", "34°", "0.35 oz". */
function limitText(d, v) {
  if (d.temp) return d.fmt(Math.round(toDisp(v)));
  if (d.weight && !metric()) return d.fmt(round(toOz(v), 2));
  return d.fmt(v);
}
function setValue(key, displayValue, quiet = false) {
  const d = findDef(key); if (!d) return;
  const input = document.getElementById(`f-${key}`);
  const text = String(displayValue).replace(',', '.').replace(/[^\d.\-]/g, '');
  let v = Number(text);
  if (text === '' || text === '-' || !Number.isFinite(v)) {
    // Keep the old value rather than jumping to the minimum.
    if (input) input.value = shown(d, valueOf(d));
    if (!quiet) toast(t('Enter a number for {label} ({min} to {max}).', { label: d.label, min: limitText(d, d.min), max: limitText(d, d.max) }));
    return;
  }
  if (d.temp) v = fromDisp(v);
  else if (d.weight) v = metric() ? Math.round(v) : round(fromOz(v), 1);
  const clamped = Math.min(d.max, Math.max(d.min, v));
  if (clamped !== v && !quiet) toast(t('{label} can be {min} to {max}, so it was set to {v}.', { label: d.label, min: limitText(d, d.min), max: limitText(d, d.max), v: limitText(d, clamped) }));
  v = clamped;
  R()[key] = round(v, 2);
  persist();
  if (input) input.value = shown(d, valueOf(d));
  refreshRanges();
  renderResults();
}
function bump(key, dir) {
  const d = findDef(key); if (!d) return;
  if (d.temp) { const c = R()[key] + dir * (S().unit === 'F' ? 5 / 9 : 1) * (key === 'ovenTemp' ? 5 : 1); setValue(key, toDisp(c), true); }
  else if (d.weight && !metric()) setValue(key, round((Math.round(valueOf(d) * 4) + dir) / 4, 2), true); // ¼ oz steps
  else setValue(key, valueOf(d) + dir * d.step, true);
}
function setFlour(i, pct) {
  R().flours = rebalanceFlours(R().flours, S().floursCount, i, pct);
  const info = blendInfo(currentBlend());
  if (info) R().flourW = info.W;
  persist(); renderCalc();
}
const bumpFlour = (i, dir) => setFlour(i, R().flours[i].pct + dir * 5);

let holdTimer = null;
function stopHold() { clearTimeout(holdTimer); clearInterval(holdTimer); holdTimer = null; }
document.addEventListener('pointerup', stopHold);
document.addEventListener('pointercancel', stopHold);

// ---------- Views ----------
const pageTitle = v => ({ guide: t('Step-by-step guide'),
  settings: t('Settings'), tools: t('Tools'), sourdough: t('Sourdough lab'), glossary: t('Glossary'), about: t('About'),
  open: t('Saved recipes'), library: t('Recipe library'), flours: t('Flour library'), shared: t('Share'), help: t('How to use'),
  log: t('Bake log'), 'log-edit': t('Log a bake'), 'log-detail': t('Bake'), bake: t('Bake mode'),
}[v] || '');

function renderChrome() {
  document.documentElement.lang = getLang();
  document.title = t('{app} · Dough calculator', { app: APP });
  $('#btn-log').innerHTML = `${ICON.book}<span>${tx('Bake log')}</span>`;
  $('#btn-log').setAttribute('aria-label', t('Bake log'));
  $('#btn-menu').innerHTML = ICON.menu;
  $('#btn-menu').setAttribute('aria-label', t('Menu'));
  $('#menu').innerHTML = `${state.session ? `<button data-go="bake"><b>${tx('Bake in progress')}</b></button><hr>` : ''}
    <button data-go="log">${tx('Bake log')}</button>
    <button data-go="guide">${tx('Step-by-step guide')}</button>
    <button data-go="library">${tx('Recipe library')}</button>
    <button data-go="flours">${tx('Flour library')}</button>
    <button data-go="open">${tx('Saved recipes')} <span class="badge">${savedList().length}</span></button>
    <button data-act="save">${tx('Save recipe')}</button>
    <button data-act="share">${tx('Share recipe')}</button>
    <hr>
    <button data-go="settings">${tx('Settings')}</button>
    <button data-go="tools">${tx('Tools')}</button>
    <button data-go="sourdough">${tx('Sourdough lab')}</button>
    <hr>
    <button data-go="glossary">${tx('Glossary')}</button>
    <button data-go="help">${tx('How to use')}</button>
    <button data-go="about">${tx('About')}</button>`;
  $('#tabs').setAttribute('aria-label', t('Dough style'));
  applyTheme();
}

function renderTabs() {
  const tabs = $('#tabs');
  tabs.hidden = view !== 'calc' && view !== 'guide';
  tabs.innerHTML = Object.entries(STYLES).map(([k, st]) =>
    `<button role="tab" data-style="${k}" aria-selected="${k === state.style}">${tx(st.name)}</button>`).join('');
}

async function render() {
  if (view !== 'calc') { peekObserver && peekObserver.disconnect(); document.body.classList.remove('peeking'); }
  renderChrome();
  renderTabs();
  if (view === 'calc') { $('#page-title').textContent = ''; renderCalc(); return; }
  $('#page-title').textContent = pageTitle(view);
  const body = view.startsWith('log') ? await LOG_PAGES[view]() : PAGES[view]();
  const backTo = view === 'log-detail' || view === 'log-edit' ? (logDraft && !logId ? 'calc' : 'log') : 'calc';
  $('#view').innerHTML = `<div class="page"><button class="btn ghost back" data-go="${backTo}">${ICON.back}${backTo === 'log' ? tx('Bake log') : tx('Calculator')}</button>${body}</div>`;
  if (view === 'tools') updateTools();
  if (view === 'sourdough') updateLab();
}

const toggleRow = (key, label, hint = '') => `<label class="row"><span>${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ''}</span>
  <span class="switch"><input type="checkbox" data-setting="${key}" ${S()[key] ? 'checked' : ''}><span></span></span></label>`;

const PAGES = {
  settings: () => `<div class="list">
    <div class="row"><label for="set-lang">${tx('Language')}</label><select id="set-lang" data-setting="lang">${Object.entries(LANGS).map(([k, n]) => `<option value="${k}" ${getLang() === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    ${toggleRow('twoSizes', t('Two piece sizes'))}
    <div class="row"><label for="set-flours">${tx('Number of flours')}</label><select id="set-flours" data-setting="floursCount">${[1, 2, 3, 4].map(n => `<option ${S().floursCount == n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    ${toggleRow('fats', t('Fats / oil'), t('Always on for Roman and focaccia.'))}
    ${toggleRow('sugar', t('Sugar / malt'))}
    ${toggleRow('ct', t('Cold fermentation'), t('Always on for Contemporary, Roman and sourdough loaf.'))}
    ${toggleRow('oldDoughIn', t('Old dough in'))}
    ${toggleRow('oldDoughOut', t('Old dough out'))}
    ${toggleRow('biga', t('Biga'), t('Stiff pre-ferment. Turns poolish off.'))}
    ${toggleRow('poolish', t('Poolish'), t('Liquid pre-ferment. Turns biga off.'))}
    <div class="row"><label for="set-waste">${tx('Wastage')}</label><select id="set-waste" data-setting="wastage">${[0, 1, 2, 3, 4, 5, 7, 10].map(n => `<option value="${n}" ${S().wastage == n ? 'selected' : ''}>${n}%</option>`).join('')}</select></div>
    <div class="row"><label for="set-oven">${tx('Pizza oven')}<small>${tx('Sets the stone temperature, bake time and tips for Neapolitan and Contemporary.')} ${(OVENS[S().oven] || OVENS.gas).hint ? tx(OVENS[S().oven].hint) : ''}</small></label><select id="set-oven" data-setting="oven">${Object.entries(OVENS).map(([k, o]) => `<option value="${k}" ${S().oven === k ? 'selected' : ''}>${tx(o.name)}</option>`).join('')}</select></div>
    <div class="row"><label for="set-mixer">${tx('Mixing')}<small>${tx('Used to work out the water temperature.')}</small></label><select id="set-mixer" data-setting="mixer">${Object.keys(MIXERS).map(k => `<option value="${k}" ${S().mixer === k ? 'selected' : ''}>${tx(MIXER_NAMES[k])}</option>`).join('')}</select></div>
    ${toggleRow('keepAwake', t('Keep screen on'))}
    <div class="row"><span>${tx('Weights')}<small>${tx('Cups are approximate: weigh flour when you can.')}</small></span><div class="seg small">${[['g', 'g'], ['oz', 'oz'], ['cups', t('cups')]].map(([u, l]) => `<button data-wunit="${u}" aria-pressed="${(S().weightUnit || 'g') === u}">${esc(l)}</button>`).join('')}</div></div>
    <div class="row"><span>${tx('Temperature')}</span><div class="seg small">${['C', 'F'].map(u => `<button data-unit="${u}" aria-pressed="${S().unit === u}">°${u}</button>`).join('')}</div></div>
    </div>
    <h3>${tx('Backup')}</h3>
    <p class="note">${tx('Everything is stored only in this browser. Export saves your bakes, saved recipes, starters and own flours in one file. Import adds them back, here or on another device, without removing anything.')}</p>
    <div class="btns">${backupTools()}</div>
    <p class="note">${tx('Light and dark mode: use the button at the top of the screen.')}</p>
    <p><button class="btn danger" data-act="reset">${esc(t('Reset {style} to defaults', { style: t(ST().name) }))}</button></p>`,

  tools: () => `
    <h3>${tx('Yeast converter')}</h3>
    <div class="list"><div class="row"><span><input type="number" id="ty-g" value="10" min="0" step="0.1" aria-label="${tx('Grams')}"> g</span>
      <select id="ty-from" aria-label="${tx('Yeast type')}">${Object.values(LEAVENERS).filter(l => !l.sourdough).map(l => `<option value="${l.short}">${tx(l.label)}</option>`).join('')}</select></div>
      <div class="row"><span>${tx('Equals')}</span><span class="tool-out" id="ty-out"></span></div></div>

    <h3>${tx('Dough for a pan')}</h3>
    <div class="list">
      <div class="row"><label for="tp-shape">${tx('Shape')}</label><select id="tp-shape"><option value="rect">${tx('Rectangular')}</option><option value="round">${tx('Round')}</option></select></div>
      <div class="row" id="tp-rect"><span>${tx('Size (cm)')}</span><span><input type="number" id="tp-l" value="40" class="narrow" aria-label="${tx('Length')}"> × <input type="number" id="tp-w" value="30" class="narrow" aria-label="${tx('Width')}"></span></div>
      <div class="row" id="tp-round" hidden><label for="tp-d">${tx('Diameter (cm)')}</label><input type="number" id="tp-d" value="28"></div>
      <div class="row"><label for="tp-f">${tx('Thickness factor (g/cm²)')}<small>${tx('Roman pan 0.55–0.65 · focaccia 0.6–0.7 · Detroit 0.5–0.6 · thin round 0.35–0.4')}</small></label><input type="number" id="tp-f" value="0.55" step="0.05"></div>
      <div class="row"><span class="tool-out" id="tp-out"></span><button class="btn primary" id="tp-use">${esc(t('Use for {style}', { style: t(ST().name) }))}</button></div>
    </div>

    <h3>${tx('Water temperature')}</h3>
    <div class="list">
      <div class="row"><label for="tw-t">${tx('Target dough temp')} (${tUnit()})</label><input type="number" id="tw-t" value="${Math.round(toDisp(24))}"></div>
      <div class="row"><label for="tw-r">${tx('Room')} (${tUnit()})</label><input type="number" id="tw-r" value="${Math.round(toDisp(22))}"></div>
      <div class="row"><label for="tw-f">${tx('Flour')} (${tUnit()})</label><input type="number" id="tw-f" value="${Math.round(toDisp(22))}"></div>
      <div class="row"><label for="tw-x">${tx('Mixer friction')} (${tUnit()})<small>${S().unit === 'F' ? tx('By hand ≈ 2 °F · stand mixer ≈ 9–18 °F · spiral ≈ 18–25 °F') : tx('By hand ≈ 1 °C · stand mixer ≈ 5–10 °C · spiral ≈ 10–14 °C')}</small></label><input type="number" id="tw-x" value="${S().unit === 'F' ? 2 : 1}"></div>
      <div class="row"><span>${tx('Water at')}</span><span class="tool-out" id="tw-out"></span></div>
    </div>`,

  sourdough: () => {
    const out = computeDough(calcInput(), S());
    const target = out.levain ? Math.ceil(out.levain.mass * 1.1) : 100;
    const cur = state.starters.find(x => x.id === R().starterId) || state.starters[0];
    const starters = state.starters.map(x => {
      const stt = starterStatus(x, Date.now());
      return `<div class="row starter-row"><span><b>${esc(x.name)}</b> <span class="chip-s st-${stt.state}">${esc(starterStatusText(x))}</span>
          <small>${esc(t('{h}% hydration · feeds {a}:{b}:{c}', { h: x.hydration, a: x.ratio[0], b: x.ratio[1], c: x.ratio[2] }))}${x.feedings.length ? ` · ${esc(t('{n} feedings logged', { n: x.feedings.length }))}` : ''}</small></span>
        <span class="btns"><button class="btn primary" data-feed="${esc(x.id)}">${tx('Fed now')}</button>${stt.peak && stt.peak > Date.now() ? `<button class="btn" data-peak-ics="${esc(x.id)}">${tx('Peak reminder')}</button>` : ''}<button class="btn danger" data-del-starter="${esc(x.id)}">${tx('Delete')}</button></span></div>`;
    }).join('');
    return `<h3>${tx('My starters')}</h3>
    ${starters ? `<div class="list">${starters}</div>` : `<p class="note">${tx('Save each starter you keep, with its hydration and usual feeding ratio. Log feedings to see when it will peak.')}</p>`}
    <form id="starter-form" class="list">
      <div class="row"><label for="ns-name">${tx('Name')}</label><input type="text" id="ns-name" class="grow" required placeholder="${tx('e.g. Rye starter')}"></div>
      <div class="row"><label for="ns-h">${tx('Starter hydration (%)')}</label><input type="number" id="ns-h" value="100" min="40" max="200"></div>
      <div class="row"><span>${tx('Ratio starter : flour : water')}</span><span><input type="number" id="ns-a" value="1" class="narrow" aria-label="${tx('Starter part')}"> : <input type="number" id="ns-b" value="2" class="narrow" aria-label="${tx('Flour part')}"> : <input type="number" id="ns-c" value="2" class="narrow" aria-label="${tx('Water part')}"></span></div>
      <div class="row"><button class="btn primary" type="submit">${tx('Add starter')}</button></div>
    </form>
    <p class="note">${tx('Tools for working with a starter. The levain target is your current recipe levain plus 10%, to allow for what sticks to the jar.')}</p>
    <h3>${tx('Levain build')}</h3>
    <div class="list">
      <div class="row"><label for="lb-t">${tx('Levain needed (g)')}</label><input type="number" id="lb-t" value="${target}"></div>
      <div class="row"><span>${tx('Ratio starter : flour : water')}</span><span><input type="number" id="lb-a" value="${cur ? cur.ratio[0] : 1}" class="narrow" aria-label="${tx('Starter part')}"> : <input type="number" id="lb-b" value="${cur ? cur.ratio[1] : 2}" class="narrow" aria-label="${tx('Flour part')}"> : <input type="number" id="lb-c" value="${cur ? cur.ratio[2] : 2}" class="narrow" aria-label="${tx('Water part')}"></span></div>
      <div class="row"><label for="lb-h">${tx('Starter hydration (%)')}</label><input type="number" id="lb-h" value="${cur ? cur.hydration : 100}"></div>
      <div class="row"><label for="lb-temp">${tx('Kitchen temp')} (${tUnit()})</label><input type="number" id="lb-temp" value="${Math.round(toDisp(R().rtTemp))}"></div>
      <div class="row block"><table id="lb-out"></table></div>
    </div>
    <h3>${tx('Bulk fermentation estimate')}</h3>
    <div class="list">
      <div class="row"><label for="bk-l">${tx('Levain (% of flour)')}</label><input type="number" id="bk-l" value="${out.levain ? Math.round(out.levain.pct) : 20}"></div>
      <div class="row"><label for="bk-t">${tx('Dough temp')} (${tUnit()})</label><input type="number" id="bk-t" value="${Math.round(toDisp(24))}"></div>
      <div class="row block"><table id="bk-out"></table>
      <p class="note">${tx('Put a small piece of dough in a straight-sided jar (an aliquot jar). End bulk when it has risen by the target. The warmer the dough, the less it should rise.')}</p></div>
    </div>
    <h3>${tx('Change starter hydration')}</h3>
    <div class="list">
      <div class="row"><label for="sc-m">${tx('Starter (g)')}</label><input type="number" id="sc-m" value="100"></div>
      <div class="row"><label for="sc-f">${tx('From (%)')}</label><input type="number" id="sc-f" value="100"></div>
      <div class="row"><label for="sc-t">${tx('To (%)')}</label><input type="number" id="sc-t" value="50"></div>
      <div class="row"><span>${tx('Add')}</span><span class="tool-out" id="sc-out"></span></div>
    </div>`;
  },

  flours: () => {
    const row = f => {
      const s = strengthOf(f);
      const protein = f.protein[0] === f.protein[1] ? `${f.protein[0]}` : `${f.protein[0]}–${f.protein[1]}`;
      return `<div class="row flour-row"><span><b>${tx(f.name)}</b><small>${esc([s ? `${s.estimated ? '≈ ' : ''}W ${f.W ? (f.W[0] === f.W[1] ? f.W[0] : `${f.W[0]}–${f.W[1]}`) : s.W}` : '', t('{p}% protein', { p: protein }), t('usually {a}–{b}% water', { a: f.water[0], b: f.water[1] })].filter(Boolean).join(' · '))}</small></span>
        ${f.custom ? `<button class="btn danger" data-del-flour="${esc(f.id)}">${tx('Delete')}</button>` : ''}</div>`;
    };
    return `<p class="note">${tx('Pick a flour in the calculator to fill in its strength (W) for the hydration advice and the leoparding coach. Values are typical: check the bag, batches vary. W marked ≈ is estimated from protein.')}</p>
      <h3>${tx('Common types')}</h3><div class="list">${FLOURS.filter(f => f.group === 'Common types').map(row).join('')}</div>
      <h3>${tx('Brands')}</h3><div class="list">${FLOURS.filter(f => f.group === 'Brands').map(row).join('')}</div>
      <h3>${tx('My flours')}</h3>${state.myFlours.length ? `<div class="list">${state.myFlours.map(row).join('')}</div>` : `<p class="note">${tx('Add the flours you use, with the numbers printed on the bag.')}</p>`}
      <form id="flour-form" class="list">
        <div class="row"><label for="mf-name">${tx('Name')}</label><input type="text" id="mf-name" class="grow" required placeholder="${tx('e.g. Caputo Nuvola')}"></div>
        <div class="row"><label for="mf-p">${tx('Protein (%)')}</label><input type="number" id="mf-p" step="0.1" min="5" max="20" required></div>
        <div class="row"><label for="mf-w">${tx('Strength W (if on the bag)')}</label><input type="number" id="mf-w" step="10" min="100" max="450"></div>
        <div class="row"><span>${tx('Usual water (%)')}</span><span><input type="number" id="mf-w1" class="narrow" value="60" aria-label="${tx('From (%)')}"> – <input type="number" id="mf-w2" class="narrow" value="70" aria-label="${tx('To (%)')}"></span></div>
        <div class="row"><button class="btn primary" type="submit">${tx('Add flour')}</button></div>
      </form>`;
  },

  glossary: () => `<dl class="gloss">${GLOSSARY.map(([a, b]) => `<dt>${tx(a)}</dt><dd>${tx(b)}</dd>`).join('')}</dl>`,

  about: () => `<div class="prose"><p><b>${APP} ${VERSION}</b> ${tx('is made for home pizza makers with a high-temperature pizza oven (gas, wood or pellet, up to about 500 °C). It also works out dough for Detroit-style pizza, focaccia, baguettes and sourdough bread, and suggests how much yeast or levain to use for the time and temperature you pick.')}</p>
    <p>${tx('Prozimi (προζύμι) is Greek for sourdough starter.')}</p>
    <p>${tx('For Neapolitan and Contemporary pizza it also suggests a hydration for your oven, kitchen and flour. A leoparding coach scores your recipe and bake setup.')}</p>
    <p>${tx('The Bake log keeps every bake with its exact recipe, notes, ratings and a photo. Recipes and bakes are stored only on this device. Use Export in the bake log to back them up or move them to another device.')}</p>
    <p>${tx('Install the app with Add to Dock (Safari on macOS), Add to Home Screen (iPhone and iPad), or the install button in Chrome and Edge. It works offline.')}</p>
    <p>${tx('The yeast, sourdough and leoparding models are informed approximations. Treat the numbers as a starting point and keep notes in the log.')}</p></div>`,

  help: () => `<ol class="prose">
    <li>${tx('Pick a style at the top.')}</li>
    <li>${tx('Set the number of pieces and their weight, then water and salt as a percentage of the flour.')}</li>
    <li>${tx('Set the fermentation time and temperature. The yeast or levain amount follows them.')}</li>
    <li>${tx('For pizza, enter your oven temperature, bake time and flour strength. Prozimi suggests a hydration, and the Leoparding coach tells you what to change.')}</li>
    <li>${tx('Turn on extras in Settings: a flour blend, oil, sugar, cold fermentation, biga or poolish, or old dough.')}</li>
    <li>${tx('Use the Bake planner to fit the dough to when you want to bake.')}</li>
    <li>${tx('Choose Log this bake when you bake. Later, open the Bake log to see exactly what you used, or load it again.')}</li>
    </ol><p class="note">${tx('Hold − or + to change a value quickly, or type a number into the box.')}</p>`,

  library: () => {
    const sel = findStyle === 'all' || STYLES[findStyle] ? findStyle : state.style;
    const fs = sel === 'all' ? state.style : sel;
    const links = searchLinks(STYLES[fs].search, STYLES[fs].tag);
    const recipes = LIBRARY.filter(tp => sel === 'all' || tp.style === sel);
    return `<label class="inline-field lib-filter" for="find-style">${tx('Show recipes for')}<select id="find-style">
      <option value="all" ${sel === 'all' ? 'selected' : ''}>${tx('All styles')}</option>
      ${Object.entries(STYLES).map(([k, st]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${tx(st.name)}</option>`).join('')}</select></label>
    <p class="note">${tx('Proven recipes to start from. Loading one replaces the values for its style; your other styles stay as they are.')}</p>
    ${recipes.length ? '' : `<p class="note">${esc(t('No library recipes for {style} yet. Use Find recipes online below.', { style: t(STYLES[sel].name) }))}</p>`}
    <div class="library">${recipes.map(tp => `<article class="card recipe">
      <p class="eyebrow">${tx(STYLES[tp.style].name)}</p><h3>${tx(tp.name)}</h3>
      <p class="muted">${tx(tp.summary)}</p>
      <details><summary>${tx('Method')}</summary><ol>${tp.method.map(m => `<li>${tx(m)}</li>`).join('')}</ol>
        ${tp.assumed?.length ? `<p class="note">${esc(t('Not in the original, filled in by Prozimi: {list}.', { list: tp.assumed.map(a => t(a)).join('; ') }))}</p>` : ''}</details>
      <p class="note">${tx(tp.source)}</p>
      <button class="btn primary" data-template="${tp.id}">${tx('Load recipe')}</button></article>`).join('')}</div>

    <h3>${esc(t('Find {style} recipes online', { style: t(STYLES[fs].name) }))}</h3>
    <div class="card find">
      <div class="links">${links.map(l => `<a class="btn" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${ICON.link}${tx(l.name)}${l.extra ? ` <span class="muted">${esc(l.extra)}</span>` : ''}</a>`).join('')}</div>
      <p class="note">${tx('These open in your browser. Found a recipe with gram weights? Copy it and paste it below to load it into the calculator.')}</p>
    </div>

    <h3>${tx('Paste a recipe')}</h3>
    <div class="card import">
      <label for="imp-text" class="label">${tx('Recipe text (a caption, comment or web page)')}</label>
      <textarea id="imp-text" rows="7" placeholder="${tx('1000 g flour\n700 g water\n25 g salt\n2 g dry yeast')}">${esc(imported?.text || '')}</textarea>
      <div class="btns"><button class="btn primary" data-act="import-read">${tx('Read recipe')}</button></div>
      ${importPreviewHTML()}
    </div>`;
  },

  open: () => {
    const list = savedList();
    const form = `<form class="list" id="save-form"><div class="row">
      <input type="text" id="save-name" aria-label="${tx('Recipe name')}" value="${esc(`${t(ST().name)} ${new Date().toLocaleDateString(getLang())}`)}" class="grow">
      <button class="btn primary" type="submit">${tx('Save current recipe')}</button></div></form>`;
    if (!list.length) return `${form}<p class="note">${tx('No saved recipes yet. Saved recipes are templates you reuse. Each actual bake goes in the Bake log.')}</p>`;
    return `${form}<div class="list">${list.map((it, i) => `<div class="row"><span><b>${esc(it.name)}</b><small>${tx(STYLES[it.style]?.name || '')} · ${new Date(it.at).toLocaleDateString(getLang())}</small></span>
      <span class="btns"><button class="btn" data-load="${i}">${tx('Open')}</button><button class="btn danger" data-del="${i}" aria-label="${esc(t('Delete {name}', { name: it.name }))}">${tx('Delete')}</button></span></div>`).join('')}</div>`;
  },

  guide: () => guidePageHTML(),

  bake: () => bakePageHTML(),

  shared: () => `<p>${tx('Copy this text to share the recipe:')}</p><textarea id="share-text" rows="10" aria-label="${tx('Recipe to share')}"></textarea>`,
};

// ---------- Guided bake mode ----------
function startBake() {
  const out = computeDough(calcInput(), S());
  const steps = scheduleSteps(out).map(([label, hours, bake, kind, preheat]) => ({ label, hours, bake: !!bake, kind, preheat: !!preheat }));
  const total = steps.reduce((a, s) => a + s.hours, 0) * 3600e3;
  const pl = PL();
  const start = pl.bakeAt && pl.bakeAt - total > Date.now() ? pl.bakeAt - total : Date.now();
  state.session = {
    id: newId(), style: state.style, created: Date.now(),
    steps: timeSteps(steps, start), checks: {}, guide: guideContext(),
    rows: ingredientRows(out, R(), ST()).map(x => ({ name: t(x.name), g: x.g, kind: x.kind })),
    pre: out.preferment ? prefermentLine(out.preferment) : null,
    water: tempStr(Math.max(0, waterNeeded(out))), waterWarning: waterWarning(waterNeeded(out)), ddt: tempStr(R().ddt ?? 23),
  };
  persist(); scheduleNotifications();
}

function bakePageHTML() {
  const ss = state.session;
  if (!ss) return `<p class="note">${tx('No bake in progress. Start one from the Bake planner on the calculator.')}</p>`;
  const now = Date.now();
  const cur = currentStep(ss.steps);
  const step = ss.steps[cur];
  let hero;
  if (cur === -1) {
    hero = `<section class="hero bm-hero"><p class="eyebrow">${tx(STYLES[ss.style]?.name || '')}</p><p class="total"><span>${tx('Done')}</span></p>
      <p>${tx('Enjoy your bake! Log it now so you can compare next time.')}</p>
      <div class="actions"><button class="btn primary" data-act="log-new">${tx('Log this bake')}</button><button class="btn" data-act="bake-end">${tx('End bake')}</button></div></section>`;
  } else {
    const waiting = cur === 0 && now < step.start;
    const target = waiting ? step.start : step.start + step.hours * 3600e3;
    hero = `<section class="hero bm-hero"><p class="eyebrow">${tx(STYLES[ss.style]?.name || '')} · ${esc(t('Step {n} of {total}', { n: cur + 1, total: ss.steps.length }))}</p>
      <h2 class="bm-step">${esc(waiting ? t('Next: {step}', { step: step.label }) : step.label)}</h2>
      ${step.bake && !waiting ? `<p class="bm-sub">${tx('Bake now. Tap Done when it is out of the oven.')}</p>` : `<p class="bm-sub">${esc(waiting ? t('Starts at {when}', { when: fmtWhen(new Date(step.start)) }) : t('Until {when}', { when: fmtWhen(new Date(target)) }))}</p>
      <p class="total"><span id="bm-count" data-target="${target}">${countdown(target, now)}</span></p>`}
      <div class="actions">${waiting ? `<button class="btn primary" data-act="bake-now">${tx('Start now')}</button>`
        : `<button class="btn primary" data-act="bake-next">${step.bake ? tx('Done') : tx('Done, next step')}</button>`}</div></section>`;
  }
  // Bakes started before the guide existed have no stage kinds, so they show no pictures.
  const how = step?.kind ? guideCards(ss.style, step.kind, step.preheat, ss.guide) : [];
  const list = `<ol class="timeline timed bm-list">${ss.steps.map((s, i) => `<li class="${s.done ? 'done' : i === cur ? 'now' : ''}${!s.done && atNight(new Date(s.start)) && !s.bake ? ' night' : ''}">
      <span class="when">${fmtWhen(new Date(s.start))}</span><span>${s.done ? '✓ ' : ''}${esc(s.label)}${s.hours ? ` <span class="muted">${fmtStep(s.hours)}</span>` : ''}</span></li>`).join('')}</ol>`;
  const checks = `<ul class="checklist">${ss.rows.map((x, i) => `<li><label><input type="checkbox" data-check="${i}" ${ss.checks[i] ? 'checked' : ''}><span>${esc(x.name)}</span><b>${typeof x.g === 'number' ? amountHTML(x.g, x.kind) : esc(x.g)}</b></label></li>`).join('')}</ul>
    <p class="note">${esc(t('Use water at {w} to reach {t} dough.', { w: ss.water, t: ss.ddt }))}${ss.pre ? ` ${esc(ss.pre)}` : ''}</p>${ss.waterWarning ? `<p class="warn">${tx(ss.waterWarning)}</p>` : ''}`;
  return `${hero}
    ${how.length ? `<section class="card"><h3>${tx('How to do this step')}</h3>${guideCardsHTML(how)}</section>` : ''}
    <section class="card"><h3>${tx('Steps')}</h3>${list}
      <div class="btns"><button class="btn" data-act="bake-ics">${tx('Add to calendar')}</button><button class="btn" data-act="bake-notify">${tx('Remind me while the app is open')}</button></div>
      <p class="note">${tx('The calendar reminds you at each step even when Prozimi is closed. Tapping Done re-times the steps after it.')}</p></section>
    <section class="card"><h3>${tx('Ingredients checklist')}</h3>${checks}</section>
    <p><button class="btn danger" data-act="bake-end">${tx('End bake')}</button></p>`;
}

function downloadIcs() {
  const ss = state.session; if (!ss) return;
  const ics = buildIcs(ss.steps, { title: `Prozimi · ${t(STYLES[ss.style]?.name || '')}`, uid: ss.id });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = 'prozimi-bake.ics';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast(t('Calendar file ready: open it to add the steps'));
}

// Best-effort reminders while the app is open (browsers cannot run timers once a web app is closed).
let noteTimers = [];
// Show a reminder through the service worker when there is one, else directly.
// (Some mobile browsers only allow the service-worker way; then the calendar export is the backup.)
async function showReminder(body, tag) {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) { await reg.showNotification('Prozimi', { body, tag }); return; }
  } catch {}
  try { new Notification('Prozimi', { body, tag }); } catch {}
}
function scheduleNotifications() {
  noteTimers.forEach(clearTimeout); noteTimers = [];
  const ss = state.session;
  if (!ss || !('Notification' in window) || Notification.permission !== 'granted') return;
  const now = Date.now();
  ss.steps.forEach(s => {
    if (s.done || s.start <= now || s.start - now > 2 ** 31 - 1) return;
    noteTimers.push(setTimeout(() => {
      showReminder(s.label, `prozimi-${s.start}`);
    }, s.start - now));
  });
}
setInterval(() => {
  const el = document.getElementById('bm-count');
  if (!el) return;
  const target = Number(el.dataset.target);
  el.textContent = countdown(target, Date.now());
  el.classList.toggle('late', Date.now() > target);
}, 1000);

// ---------- Recipe import ----------
function importPreviewHTML() {
  if (!imported) return '';
  const p = imported.result;
  if (!p.found) return `<p class="warn">${tx('No ingredient weights found. Paste a list with grams, for example 1000 g flour, 700 g water.')}</p>`;
  const g = p.grams;
  const rows = [['Flour', g.flour], ['Water', g.water], ['Salt', g.salt], ['Oil / fat', g.oil], ['Sugar / malt', g.sugar], ['Levain', g.levain],
    ['Fresh yeast', g.CY], ['Active dry yeast', g.ADY], ['Instant dry yeast', g.IDY]].filter(([, v]) => v > 0);
  const ignored = p.lines.filter(l => l.kind === 'ignore' || l.kind === 'unknown');
  const ts = imported.style || state.style;
  return `<table class="imp-table">${rows.map(([k, v]) => `<tr><td>${tx(k)}</td><td>${grams(v)}</td><td class="muted">${k === 'Flour' ? '100' : round(v / p.flourTotal * 100, 2)}%</td></tr>`).join('')}
    <tr><td><b>${tx('Total')}</b></td><td><b>${grams(p.total)}</b></td><td class="muted">${esc(t('{v}% water', { v: round(p.hydration, 1) }))}</td></tr></table>
    ${ignored.length ? `<p class="note">${tx('Not used:')} ${ignored.map(l => esc(l.line)).join(' · ')}</p>` : ''}
    <p class="note">${tx('Biga, poolish and levain lines are added into the totals; switch on Biga or Poolish in Settings if you want them as a separate stage.')}</p>
    <label class="inline-field" for="imp-style">${tx('Load as')}<select id="imp-style">${Object.entries(STYLES).map(([k, st]) => `<option value="${k}" ${k === ts ? 'selected' : ''}>${tx(st.name)}</option>`).join('')}</select></label>
    <div class="btns"><button class="btn primary" data-act="import-apply">${tx('Load into calculator')}</button></div>`;
}

function applyImport() {
  const p = imported?.result; if (!p?.found) return;
  const style = $('#imp-style')?.value || state.style;
  const st = STYLES[style];
  const r = { ...state.recipes[style] };
  r.ballWeight = Math.round(p.total / Math.max(1, r.balls));
  r.hydration = round(p.hydration, 1);
  r.salt = round(p.salt, 2);
  if (p.oil > 0) r.fat = round(p.oil, 1);
  if (p.sugar > 0) r.sugar = round(p.sugar, 1);
  if (p.grams.levain > 0 && !p.yeastType) Object.assign(r, { yeastType: 'LSD', starterHydration: 100, levainManual: true, levainPct: round(p.levainPct, 1) });
  else if (p.yeastPct > 0) Object.assign(r, { yeastType: p.yeastType, yeastManual: true, yeastPct: round(p.yeastPct, 2) });
  Object.assign(r, { method: null, source: null, recipeName: 'Imported recipe' });
  const s = { ...S(), biga: false, poolish: false, fats: p.oil > 0 || S().fats, sugar: p.sugar > 0 };
  applyRecipe(style, r, s);
  go('calc');
  toast(t('Recipe loaded into {style}', { style: t(st.name) }));
}

// ---------- Bake log ----------
function summarize(r, st, s) {
  const out = computeDough(calcInput(r, st, s), s);
  return {
    dough: out.dough, hours: out.hours, yeastPctCY: out.yeastPctCY,
    rows: ingredientRows(out, r, st).map(x => ({ name: x.name, g: x.g, kind: x.kind, pct: x.pct })),
    preferment: out.preferment, levain: out.levain,
  };
}

function newBakeFromCurrent() {
  const st = ST(), r = structuredClone(R()), s = structuredClone(S());
  const now = PL().bakeAt || Date.now();
  const rep = leopardFor(r, st, s);
  return {
    id: newId(), createdAt: Date.now(), bakedAt: now, style: state.style, styleName: st.name,
    name: `${t(st.name)} · ${new Date(now).toLocaleDateString(getLang(), { day: 'numeric', month: 'short' })}`,
    recipe: r, settings: s, summary: summarize(r, st, s),
    leopardScore: rep ? rep.score : null, rating: 0, leopardRating: 0, ovenActual: st.pizza ? r.ovenTemp : null,
    notes: '', photo: null,
  };
}

const stars = (name, value, label) => `<fieldset class="stars"><legend>${esc(label)}</legend>${[1, 2, 3, 4, 5].map(n =>
  `<label><input type="radio" name="${name}" value="${n}" ${value === n ? 'checked' : ''}><span aria-hidden="true">★</span><span class="sr">${esc(t('{n} of 5', { n }))}</span></label>`).join('')}</fieldset>`;
const starText = n => n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '';

function recipeFacts(b) {
  const r = b.recipe, s = { ...DEFAULT_SETTINGS, ...(b.settings || {}) }, st = STYLES[b.style] || {};
  const lv = LEAVENERS[r.yeastType] || LEAVENERS.CY;
  const cold = !!(st.forceCold || s.ct);
  const at = (h, c) => t('{h} at {t}', { h: fmtHours(h), t: tempStr(c) });
  const facts = [
    [t('Pieces'), `${r.balls} × ${pieceW(r.ballWeight)}${s.twoSizes && r.balls2 ? ` + ${r.balls2} × ${pieceW(r.ballWeight2)}` : ''}`],
    [t('Hydration'), `${r.hydration}%`], [t('Salt'), `${r.salt}%`],
    [t('Leavening'), t(lv.label) + (lv.sourdough ? ` (${t('starter {v}%', { v: r.starterHydration })})` : '')],
    [t(st.rt1 || 'Room temp rise'), at(r.rt1Hours, r.rtTemp)],
  ];
  if (s.fats || st.forceFat) facts.splice(3, 0, [t(st.fatLabel || 'Fat'), `${r.fat}%`]);
  if (s.sugar) facts.splice(3, 0, [t('Sugar'), `${r.sugar}%`]);
  if (cold) facts.push([t('Fridge'), at(r.ctHours, r.ctTemp)]);
  if (st.rt2 && (!st.rt2OnlyWithCold || cold) && r.rt2Hours) facts.push([t(st.rt2), fmtHours(r.rt2Hours)]);
  if (s.poolish) facts.push([t('Poolish'), t('{pct}% of flour, {h}', { pct: r.poolishPct, h: fmtHours(r.poolishHours) })]);
  else if (s.biga) facts.push([t('Biga'), t('{pct}% of flour at {hyd}% water, {time}', { pct: r.bigaPct, hyd: r.bigaHydration, time: at(r.bigaHours ?? 16, r.bigaTemp ?? 18) })]);
  if (r.yeastManual && !lv.sourdough) facts.push([t('Yeast (set by hand)'), `${r.yeastPct}% · ${t(lv.label)}`]);
  if (r.recipeName) facts.unshift([t('Recipe'), t(r.recipeName)]);
  const flour1 = s.floursCount > 1 ? null : flourById((r.flourIds || [])[0], state.myFlours);
  if (flour1) facts.push([t('Flour'), t(flour1.name)]);
  const starter = lv.sourdough && state.starters.find(x => x.id === r.starterId);
  if (starter) facts.push([t('Starter'), starter.name]);
  if (s.floursCount > 1) facts.push([t('Flour blend'), r.flours.slice(0, s.floursCount).map(f => `${t(f.name)} ${f.pct}%`).join(', ')]);
  if (st.pizza) facts.push([t('Oven (planned)'), tempStr(r.ovenTemp)], [t('Bake time'), fmtSec(r.bakeSeconds)], [t('Flour strength'), `W ${r.flourW}`]);
  return facts;
}

const LOG_PAGES = {
  log: async () => {
    const all = await listBakes();
    const q = logQuery.trim().toLowerCase();
    const list = q ? all.filter(b => `${b.name} ${t(b.styleName)} ${b.notes}`.toLowerCase().includes(q)) : all;
    const tools = `<div class="log-tools">
      <input type="search" id="log-q" placeholder="${tx('Search bakes and notes')}" value="${esc(logQuery)}" aria-label="${tx('Search bakes')}">
      ${backupTools()}</div>`;
    if (!all.length) return `${tools}<div class="empty"><p><b>${tx('No bakes yet.')}</b></p><p class="note">${tx('On the calculator, choose Log this bake when you make a dough. Prozimi saves the exact recipe, your notes, ratings and a photo, so you can see later what worked.')}</p>
      <button class="btn primary" data-go="calc">${tx('Go to the calculator')}</button></div>`;
    return `${tools}<p class="note">${esc(t('Bakes saved on this device: {n}', { n: all.length }))}</p>
      <div class="bakes">${list.map(b => `<button class="bake" data-open-bake="${esc(b.id)}">
        ${b.photo ? `<img src="${b.photo}" alt="">` : `<span class="ph" aria-hidden="true">${ICON.flame}</span>`}
        <span class="meta"><b>${esc(b.name)}</b><small>${esc(fmtDate(b.bakedAt))}</small>
        <small>${tx(b.styleName)} · ${b.recipe.hydration}% · ${grams(b.summary.dough)}${b.rating ? ` · <span class="stars-txt">${starText(b.rating)}</span>` : ''}</small></span>
        ${b.leopardScore != null ? `<span class="badge-score" title="${tx('Leopard score when logged')}">${b.leopardScore}</span>` : ''}
      </button>`).join('') || `<p class="note">${tx('No bakes match your search.')}</p>`}</div>`;
  },

  'log-edit': async () => {
    const b = logDraft;
    if (!b) return `<p class="note">${tx('Nothing to edit.')}</p>`;
    const st = STYLES[b.style] || {};
    return `<form id="log-form" class="log-form">
      <div class="list">
        <div class="row"><label for="lg-name">${tx('Name')}</label><input type="text" id="lg-name" class="grow" value="${esc(b.name)}" required></div>
        <div class="row"><label for="lg-when">${tx('Baked')}</label><input type="datetime-local" id="lg-when" value="${toLocalInput(new Date(b.bakedAt))}"></div>
        ${st.pizza ? `<div class="row"><label for="lg-oven">${tx('Oven temp you actually used')} (${tUnit()})</label><input type="number" id="lg-oven" value="${b.ovenActual != null ? Math.round(toDisp(b.ovenActual)) : ''}"></div>` : ''}
      </div>
      <div class="list pad">${stars('lg-rating', b.rating, t('How did it turn out?'))}${st.pizza ? stars('lg-leopard', b.leopardRating, t('Leoparding')) : ''}</div>
      <div class="list pad"><label for="lg-notes" class="label">${tx('Notes')}</label>
        <textarea id="lg-notes" rows="5" placeholder="${tx('Flour brand, how the dough felt, oven behaviour, what you would change…')}">${esc(b.notes)}</textarea></div>
      <div class="list pad"><span class="label">${tx('Photo')}</span>
        ${b.photo ? `<img class="photo" src="${esc(b.photo)}" alt="${tx('Photo of this bake')}">` : ''}
        <div class="btns"><label class="btn" for="lg-photo">${b.photo ? tx('Replace photo') : tx('Add photo')}</label>${b.photo ? `<button type="button" class="btn danger" data-act="photo-remove">${tx('Remove')}</button>` : ''}</div>
        <input type="file" id="lg-photo" accept="image/*" hidden></div>
      <h3>${tx('Recipe saved with this bake')}</h3>${factsHTML(b)}
      <div class="btns sticky-actions"><button class="btn primary" type="submit">${tx('Save bake')}</button><button type="button" class="btn" data-go="${logId ? 'log-detail' : 'calc'}">${tx('Cancel')}</button></div>
    </form>`;
  },

  'log-detail': async () => {
    const b = await getBake(logId);
    if (!b) return `<p class="note">${tx('This bake no longer exists.')}</p>`;
    return `<article class="bake-detail">
      ${b.photo ? `<img class="photo" src="${b.photo}" alt="${esc(t('Photo of {name}', { name: b.name }))}">` : ''}
      <h2>${esc(b.name)}</h2>
      <p class="muted">${esc(fmtDate(b.bakedAt))} · ${tx(b.styleName)}</p>
      <div class="pills-row">${b.rating ? `<span class="pill-s">${tx('Result')} <b class="stars-txt">${starText(b.rating)}</b></span>` : ''}
        ${b.leopardRating ? `<span class="pill-s">${tx('Leoparding')} <b class="stars-txt">${starText(b.leopardRating)}</b></span>` : ''}
        ${b.leopardScore != null ? `<span class="pill-s">${tx('Coach score')} <b>${b.leopardScore}</b></span>` : ''}
        ${b.ovenActual != null ? `<span class="pill-s">${tx('Oven')} <b>${tempStr(b.ovenActual)}</b></span>` : ''}</div>
      ${b.notes ? `<section class="card"><h3>${tx('Notes')}</h3><p class="pre">${esc(b.notes)}</p></section>` : ''}
      <h3>${tx('Recipe')}</h3>${factsHTML(b)}
      <div class="btns"><button class="btn primary" data-act="bake-use">${tx('Use this recipe')}</button><button class="btn" data-act="bake-edit">${tx('Edit')}</button>
        <button class="btn danger" data-act="bake-delete">${tx('Delete')}</button></div>
    </article>`;
  },
};

function prefermentLine(pf) {
  const p = { f: grams(pf.flour), w: grams(pf.water), y: grams(pf.yeast) };
  return pf.kind === 'poolish' ? t('Poolish: {f} flour, {w} water, {y} yeast.', p) : t('Biga: {f} flour, {w} water, {y} yeast.', p);
}

function factsHTML(b) {
  const sum = b.summary;
  const pf = sum.preferment;
  return `<section class="card"><h3>${esc(t('Ingredients · {g}', { g: grams(sum.dough) }))}</h3><table>${sum.rows.map(x =>
    `<tr><td>${tx(x.name)} <span class="muted">${round(x.pct, x.pct < 1 ? 2 : 1)}%</span></td><td>${amountHTML(x.g, x.kind)}</td></tr>`).join('')}</table>
    ${pf ? `<p class="note">${esc(prefermentLine(pf))}</p>` : ''}
    ${sum.levain ? `<p class="note">${esc(t('Levain: {f} flour, {w} water.', { f: grams(sum.levain.flour), w: grams(sum.levain.water) }))}</p>` : ''}</section>
    <section class="card"><h3>${tx('Process')}</h3><table>${recipeFacts(b).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table></section>`;
}

async function saveLogForm() {
  const b = logDraft;
  b.name = $('#lg-name').value.trim() || b.name;
  if ($('#lg-when').value) b.bakedAt = new Date($('#lg-when').value).getTime();
  const oven = $('#lg-oven');
  if (oven && oven.value !== '') b.ovenActual = round(fromDisp(Number(oven.value)), 1);
  b.rating = Number(document.querySelector('input[name="lg-rating"]:checked')?.value || 0);
  b.leopardRating = Number(document.querySelector('input[name="lg-leopard"]:checked')?.value || 0);
  b.notes = $('#lg-notes').value;
  try { await putBake(b); toast(t('Bake saved')); }
  catch (e) {
    toast(t(e.message));
    if (!e.saved) return; // stay on the form so nothing typed is lost
  }
  logId = b.id; logDraft = null; view = 'log-detail'; render(); window.scrollTo(0, 0);
}

// Ask the browser not to clear this site's data on its own. Called when something is saved.
function keepStorage() { navigator.storage?.persist?.().catch(() => {}); }
const backupTools = () => `<button class="btn" data-act="export">${tx('Export')}</button>
      <label class="btn" for="log-import">${tx('Import')}</label><input type="file" id="log-import" accept="application/json,.json" hidden>`;
const countText = n => t('bakes {bakes}, recipes {recipes}, starters {starters}, flours {flours}', n);
async function importBackup(data) {
  const add = readBackup(data);
  // Small lists first: they matter even if the bakes (with photos) don't fit.
  const m = mergeBackup({ recipes: savedList(), starters: state.starters, flours: state.myFlours }, add);
  if (m.added.recipes && !setSaved(m.recipes)) m.added.recipes = 0;
  state.starters = m.starters; state.myFlours = m.flours; persist();
  try {
    const n = await importBakes(add.bakes);
    const total = { bakes: n, ...m.added };
    if (Object.values(total).some(Boolean)) keepStorage();
    toast(Object.values(total).some(Boolean) ? t('Imported: {list}', { list: countText(total) }) : t('Nothing new in that file'));
  } catch (e) {
    toast(t('Imported {n} bakes, then stopped: {reason}', { n: e.imported || 0, reason: t(e.message) }));
  }
  render();
}
async function exportBackup() {
  const all = await listBakes();
  const data = { bakes: all, recipes: savedList(), starters: state.starters, flours: state.myFlours };
  const n = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length]));
  if (!Object.values(n).some(Boolean)) { toast(t('Nothing to export yet')); return; }
  const blob = new Blob([JSON.stringify(makeBackup(data), null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `prozimi-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast(t('Exported: {list}', { list: countText(n) }));
}

// ---------- Tools & lab ----------
const num = id => Number(document.getElementById(id)?.value);
function updateTools() {
  const from = $('#ty-from').value, g = num('ty-g');
  $('#ty-out').textContent = Object.values(LEAVENERS).filter(l => !l.sourdough && l.short !== from)
    .map(l => `${t(l.label)}: ${grams(convertYeast(g, from, l.short))}`).join(' · ');
  const shape = $('#tp-shape').value;
  $('#tp-rect').hidden = shape !== 'rect'; $('#tp-round').hidden = shape !== 'round';
  const p = panDough({ shape, length: num('tp-l'), width: num('tp-w'), diameter: num('tp-d'), factor: num('tp-f') });
  $('#tp-out').textContent = `${Math.round(p.grams)} g (${Math.round(p.area)} cm²)`;
  $('#tp-out').dataset.g = Math.round(p.grams);
  const fr = S().unit === 'F' ? num('tw-x') * 5 / 9 : num('tw-x');
  const w = waterTemp({ target: fromDisp(num('tw-t')), room: fromDisp(num('tw-r')), flour: fromDisp(num('tw-f')), friction: fr });
  $('#tw-out').textContent = tempStr(w);
}
function updateLab() {
  const ratio = [num('lb-a') || 1, num('lb-b') || 0, num('lb-c') || 0];
  const b = levainBuild({ target: num('lb-t'), ratio, starterHydration: num('lb-h'), temp: fromDisp(num('lb-temp')) });
  $('#lb-out').innerHTML = `<tr><td>${tx('Starter')}</td><td>${grams(b.starter)}</td></tr><tr><td>${tx('Flour')}</td><td>${grams(b.flour)}</td></tr>
    <tr><td>${tx('Water')}</td><td>${grams(b.water)}</td></tr><tr><td>${tx('Levain hydration')}</td><td>${Math.round(b.hydration)}%</td></tr>
    <tr><td>${tx('Ready (at peak) in about')}</td><td>${fmtHours(b.peakHours)}</td></tr>`;
  const tmp = fromDisp(num('bk-t'));
  $('#bk-out').innerHTML = `<tr><td>${tx('Bulk fermentation')}</td><td>≈ ${fmtHours(bulkHours({ levainPct: num('bk-l'), doughTemp: tmp }))}</td></tr>
    <tr><td>${tx('Aliquot jar target rise')}</td><td>${aliquotRise(tmp)}%</td></tr>`;
  const sc = convertStarter({ mass: num('sc-m'), from: num('sc-f'), to: num('sc-t') });
  $('#sc-out').textContent = sc.addFlour ? t('{g} flour → {total}', { g: grams(sc.addFlour), total: grams(sc.total) }) : t('{g} water → {total}', { g: grams(sc.addWater), total: grams(sc.total) });
}

// ---------- Save / share recipes ----------
function encodeRecipe() {
  const payload = { v: 1, style: state.style, r: R(), s: S() };
  return btoa(unescape(encodeURIComponent(JSON.stringify(payload)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/**
 * Copy only the fields of `src` that match the type of the same field in `base`
 * (numbers must be finite), so a damaged link or file can't break the app.
 */
function cleanInto(base, src) {
  const out = structuredClone(base);
  if (!src || typeof src !== 'object') return out;
  for (const [k, v] of Object.entries(src)) {
    const b = base[k];
    if (typeof v === 'number' && !Number.isFinite(v)) continue;
    if (b === undefined || b === null) {
      // Fields without a default (e.g. a library recipe's method): plain values or a list of text.
      if (v === null || ['number', 'string', 'boolean'].includes(typeof v)) out[k] = v;
      else if (Array.isArray(v) && v.every(x => typeof x === 'string')) out[k] = [...v];
      continue;
    }
    if (Array.isArray(b)) { if (Array.isArray(v)) out[k] = structuredClone(v); continue; }
    if (typeof v === typeof b) out[k] = typeof v === 'object' ? structuredClone(v) : v;
  }
  return out;
}
function applyRecipe(style, r, s) {
  if (!STYLES[style] || !r || typeof r !== 'object') return false;
  const recipe = cleanInto(freshRecipe(style), r);
  recipe.flours = (Array.isArray(recipe.flours) ? recipe.flours : []).filter(f => f && typeof f === 'object')
    .map((f, i) => ({ name: typeof f.name === 'string' ? f.name : `Flour ${i + 1}`, pct: Number.isFinite(Number(f.pct)) ? Number(f.pct) : 0 }));
  if (!recipe.flours.length) recipe.flours = structuredClone(BASE.flours);
  recipe.flourIds = recipe.flourIds.map(x => (typeof x === 'string' ? x : null));
  // Display and equipment choices stay the user's own.
  const keep = { theme: S().theme, keepAwake: S().keepAwake, unit: S().unit, weightUnit: S().weightUnit, lang: S().lang, oven: S().oven, mixer: S().mixer };
  const settings = { ...cleanInto(DEFAULT_SETTINGS, s), ...keep };
  settings.floursCount = Math.min(4, Math.max(1, Math.round(settings.floursCount) || 1));
  recipe.flours = normalizeFlours(recipe.flours, settings.floursCount);
  state.style = style; state.recipes[style] = recipe; state.settings = settings;
  persist(); return true;
}
function decodeRecipe(str) {
  try {
    const p = JSON.parse(decodeURIComponent(escape(atob(str.replace(/-/g, '+').replace(/_/g, '/')))));
    return applyRecipe(p.style, p.r, p.s);
  } catch { return false; }
}
function shareText() {
  const out = computeDough(calcInput(), S());
  const lines = [t('{style}: {pieces} · {hyd}% water · {salt}% salt', { style: t(ST().name), pieces: `${R().balls} × ${pieceW(R().ballWeight)}`, hyd: R().hydration, salt: R().salt })];
  if (out.preferment) lines.push(prefermentLine(out.preferment));
  ingredientRows(out, R(), ST()).forEach(x => {
    const v = S().weightUnit === 'cups' && x.kind ? volume(x.g, x.kind) : null;
    lines.push(`${t(x.name)}: ${v ? `${volumeText(v)} (${grams(x.g)})` : grams(x.g)}`);
  });
  return lines.join('\n');
}
async function share() {
  const url = `${location.origin}${location.pathname}?r=${encodeRecipe()}`;
  const text = shareText();
  try { if (navigator.share) { await navigator.share({ title: t('{app} recipe', { app: APP }), text, url }); return; } }
  catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); toast(t('Recipe and link copied')); }
  catch { view = 'shared'; await render(); const ta = $('#share-text'); ta.value = `${text}\n${url}`; ta.focus(); ta.select(); }
}

// ---------- Events ----------
function go(v) { view = v; applyWakeLock(); $('#menu').hidden = true; $('#btn-menu').setAttribute('aria-expanded', 'false'); render(); window.scrollTo(0, 0); }

document.addEventListener('click', async e => {
  const el = e.target.closest('button, a');
  const menu = $('#menu');
  if (!e.target.closest('#menu') && !e.target.closest('#btn-menu') && !menu.hidden) { menu.hidden = true; $('#btn-menu').setAttribute('aria-expanded', 'false'); }
  if (!el) return;
  if (el.id === 'btn-menu') { menu.hidden = !menu.hidden; el.setAttribute('aria-expanded', String(!menu.hidden)); return; }
  if (el.id === 'btn-theme') { S().theme = THEMES[(THEMES.indexOf(S().theme) + 1) % THEMES.length]; persist(); applyTheme(); toast(themeName(S().theme)); return; }
  if (el.id === 'peek') { $('#results .hero').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
  if (el.id === 'brand') { e.preventDefault(); go('calc'); return; }
  if (el.dataset.go) { e.preventDefault(); if (el.dataset.go === 'calc' || el.dataset.go === 'log') logDraft = null; if (el.dataset.go === 'library') findStyle = null; go(el.dataset.go); return; }
  if (el.dataset.style) { state.style = el.dataset.style; persist(); render(); return; }
  if (el.dataset.yeast) { R().yeastType = el.dataset.yeast; persist(); renderCalc(); return; }
  if (el.dataset.unit) { S().unit = el.dataset.unit; persist(); render(); return; }
  if (el.dataset.wunit) { S().weightUnit = el.dataset.wunit; persist(); render(); return; }
  if (el.dataset.bakeAt) { PL().bakeAt = Number(el.dataset.bakeAt); persist(); renderResults(); return; }
  if (el.dataset.plan != null) {
    const out = computeDough(calcInput(), S());
    const start = PL().startAt || Date.now();
    const p = recommendPlans({ style: state.style, hours: (PL().bakeAt - start) / 3600e3, lead: leadHours(out) }).plans[+el.dataset.plan];
    if (!p) return;
    Object.assign(R(), { rt1Hours: p.rt1Hours, ctHours: p.ctHours, rt2Hours: p.rt2Hours });
    if (!ST().forceCold) S().ct = p.ctHours > 0;
    persist(); renderCalc(); toast(t('Plan applied: {name}', { name: t(p.title) })); return;
  }
  if (el.dataset.setsize) {
    const c = JSON.parse(el.dataset.setsize);
    R().ballWeight = weightFor(state.style, c); persist(); renderCalc();
    toast(t('Weight set to {g}', { g: pieceW(R().ballWeight) })); return;
  }
  if (el.dataset.sethyd) { setValue('hydration', el.dataset.sethyd); toast(t('Water set to {v}%', { v: el.dataset.sethyd })); return; }
  if (el.dataset.load != null) {
    const it = savedList()[+el.dataset.load];
    if (it && decodeRecipe(it.data)) { go('calc'); toast(t('Opened “{name}”', { name: it.name })); }
    else toast(t('This saved recipe is damaged and could not be opened.'));
    return;
  }
  if (el.dataset.del != null) { const l = savedList(); const [it] = l.splice(+el.dataset.del, 1); setSaved(l); render(); toast(t('Deleted “{name}”', { name: it.name })); return; }
  if (el.dataset.template) {
    const tpl = LIBRARY.find(x => x.id === el.dataset.template); if (!tpl) return;
    const s = { ...S(), biga: false, poolish: false, ct: false, oldDoughIn: false, oldDoughOut: false, twoSizes: false, floursCount: 1, ...tpl.s };
    const r = { ...freshRecipe(tpl.style), ...tpl.r, method: tpl.method, source: tpl.source, recipeName: tpl.name, templateId: tpl.id };
    applyRecipe(tpl.style, r, s); go('calc'); toast(t('Loaded “{name}”', { name: t(tpl.name) })); return;
  }
  if (el.dataset.feed) {
    state.starters = state.starters.map(x => x.id === el.dataset.feed ? feedStarter(x, { at: Date.now(), temp: R().rtTemp }) : x);
    const fed = state.starters.find(x => x.id === el.dataset.feed);
    persist(); render(); toast(t('Feeding logged: peak about {when}', { when: fmtWhen(new Date(peakOf(fed.feedings[0]))) })); return;
  }
  if (el.dataset.peakIcs) {
    const x = state.starters.find(s => s.id === el.dataset.peakIcs); if (!x?.feedings[0]) return;
    const ics = buildIcs([{ label: t('{name} at peak', { name: x.name }), hours: 1, start: peakOf(x.feedings[0]) }], { title: 'Prozimi', uid: `${x.id}-${x.feedings[0].at}` });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'prozimi-starter-peak.ics';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(t('Calendar file ready: open it to add the steps')); return;
  }
  if (el.dataset.delFlour) { state.myFlours = state.myFlours.filter(f => f.id !== el.dataset.delFlour); persist(); render(); return; }
  if (el.dataset.delStarter) {
    if (!el.dataset.armed) { const label = el.textContent; el.dataset.armed = '1'; el.textContent = t('Tap again to delete'); setTimeout(() => { if (el.isConnected) { delete el.dataset.armed; el.textContent = label; } }, 4000); return; }
    state.starters = state.starters.filter(x => x.id !== el.dataset.delStarter);
    for (const r of Object.values(state.recipes)) if (r.starterId === el.dataset.delStarter) r.starterId = null;
    persist(); render(); toast(t('Starter deleted')); return;
  }
  if (el.dataset.openBake) { logId = el.dataset.openBake; go('log-detail'); return; }
  if (el.id === 'tp-use') { R().ballWeight = Number($('#tp-out').dataset.g) || R().ballWeight; persist(); go('calc'); toast(t('Weight applied')); return; }
  const act = el.dataset.act;
  if (!act) return;
  menu.hidden = true;
  if (act === 'save') { go('open'); const n = $('#save-name'); n.focus(); n.select(); }
  else if (act === 'share') share();
  else if (act === 'import-read') { const text = $('#imp-text').value; imported = { text, result: parseRecipe(text), style: $('#imp-style')?.value || state.style }; render(); }
  else if (act === 'import-apply') applyImport();
  else if (act === 'bake-start') { startBake(); go('bake'); }
  else if (act === 'bake-now') { const ss = state.session; ss.steps = timeSteps(ss.steps, Date.now()); persist(); scheduleNotifications(); render(); }
  else if (act === 'bake-next') { const ss = state.session; const i = currentStep(ss.steps); if (i >= 0) { ss.steps = completeStep(ss.steps, i, Date.now()); persist(); scheduleNotifications(); render(); } }
  else if (act === 'bake-ics') downloadIcs();
  else if (act === 'bake-notify') {
    if (!('Notification' in window)) { toast(t('This browser cannot show notifications. Use Add to calendar instead.')); return; }
    const p = await Notification.requestPermission();
    if (p === 'granted') { scheduleNotifications(); toast(t('You will be reminded at each step while Prozimi is open')); }
    else toast(t('Notifications are blocked. Use Add to calendar instead.'));
  }
  else if (act === 'clear-method') { Object.assign(R(), { method: null, source: null, recipeName: null, templateId: null }); persist(); renderResults(); }
  else if (act === 'start-now') { PL().startAt = null; persist(); renderResults(); }
  else if (act === 'log-new') { logDraft = newBakeFromCurrent(); logId = null; go('log-edit'); }
  else if (act === 'export') exportBackup();
  else if (act === 'photo-remove') { logDraft.photo = null; render(); }
  else if (act === 'bake-edit') { logDraft = structuredClone(await getBake(logId)); go('log-edit'); }
  else if (act === 'bake-use') {
    const b = await getBake(logId);
    if (b && applyRecipe(b.style, b.recipe, b.settings)) { go('calc'); toast(t('Loaded the recipe from “{name}”', { name: b.name })); }
  } else if (act === 'bake-end') {
    if (!el.dataset.armed) { const label = el.textContent; el.dataset.armed = '1'; el.textContent = t('Tap again to end the bake'); setTimeout(() => { if (el.isConnected) { delete el.dataset.armed; el.textContent = label; } }, 4000); return; }
    state.session = null; persist(); scheduleNotifications(); go('calc'); toast(t('Bake ended'));
  } else if (act === 'bake-delete' || act === 'reset') {
    if (!el.dataset.armed) {
      const label = el.textContent; el.dataset.armed = '1';
      el.textContent = act === 'reset' ? t('Tap again to reset {style}', { style: t(ST().name) }) : t('Tap again to delete');
      setTimeout(() => { if (el.isConnected) { delete el.dataset.armed; el.textContent = label; } }, 4000);
      return;
    }
    if (act === 'reset') { state.recipes[state.style] = freshRecipe(state.style); persist(); render(); toast(t('{style} reset to defaults', { style: t(ST().name) })); }
    else { await deleteBake(logId); logId = null; go('log'); toast(t('Bake deleted')); }
  }
});

document.addEventListener('pointerdown', e => {
  const b = e.target.closest('.steps button, button.fc-step'); if (!b) return;
  e.preventDefault();
  const st = b.closest('.steps') || b; const dir = Number(b.dataset.dir);
  const fire = () => st.dataset.flour != null ? bumpFlour(+st.dataset.flour, dir) : bump(st.dataset.key, dir);
  fire(); stopHold();
  if (st.dataset.flour == null) holdTimer = setTimeout(() => { holdTimer = setInterval(fire, 70); }, 420);
});
document.addEventListener('keydown', e => {
  const b = e.target.closest?.('.steps button, button.fc-step');
  if (b && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault(); const st = b.closest('.steps') || b; const dir = Number(b.dataset.dir);
    st.dataset.flour != null ? bumpFlour(+st.dataset.flour, dir) : bump(st.dataset.key, dir);
  }
  const inp = e.target.closest?.('input.val[data-key]');
  if (inp && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); bump(inp.dataset.key, e.key === 'ArrowUp' ? 1 : -1); }
  if (inp && e.key === 'Enter') inp.blur();
  if (e.key === 'Escape') $('#menu').hidden = true;
});
// Remember a folded style description (toggle events don't bubble, so listen while capturing).
document.addEventListener('toggle', e => {
  if (!e.target.matches?.('.style-intro') || state.introClosed === !e.target.open) return;
  state.introClosed = !e.target.open; persist();
}, true);
document.addEventListener('focusin', e => { if (e.target.matches('input.val')) e.target.select(); });

document.addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'save-form') {
    const name = $('#save-name').value.trim() || t(ST().name);
    const l = savedList(); l.unshift({ name, style: state.style, at: Date.now(), data: encodeRecipe() }); setSaved(l); keepStorage();
    render(); toast(t('Saved “{name}”', { name }));
  } else if (e.target.id === 'log-form') saveLogForm();
  else if (e.target.id === 'flour-form') {
    const p = Number($('#mf-p').value), w = Number($('#mf-w').value);
    const lo = Number($('#mf-w1').value) || 60, hi = Number($('#mf-w2').value) || 70;
    state.myFlours.push({ id: `my-${newId()}`, group: 'My flours', custom: true, name: $('#mf-name').value.trim(), protein: [p, p], W: w ? [w, w] : null, water: [Math.min(lo, hi), Math.max(lo, hi)] });
    persist(); keepStorage(); render(); toast(t('Flour added'));
  } else if (e.target.id === 'starter-form') {
    const ratio = [Number($('#ns-a').value) || 1, Number($('#ns-b').value) || 0, Number($('#ns-c').value) || 0];
    const stn = newStarter({ id: `st-${newId()}`, name: $('#ns-name').value.trim(), hydration: Number($('#ns-h').value) || 100, ratio });
    state.starters.push(stn);
    // Use it in every style that has no starter chosen yet.
    for (const r of Object.values(state.recipes)) if (!r.starterId) Object.assign(r, { starterId: stn.id, starterHydration: stn.hydration });
    persist(); keepStorage(); render(); toast(t('Starter saved'));
  }
});

document.addEventListener('change', async e => {
  const el = e.target;
  if (el.matches('input.val[data-key]')) { setValue(el.dataset.key, el.value); return; }
  if (el.matches('input.val[data-flour]')) {
    const text = el.value.replace(',', '.').replace(/[^\d.]/g, '');
    const v = Number(text);
    if (text === '' || !Number.isFinite(v)) { el.value = `${R().flours[+el.dataset.flour].pct}%`; toast(t('Enter a percentage from 0 to 100.')); return; }
    setFlour(+el.dataset.flour, v); return;
  }
  if (el.dataset.flourPick != null) { pickFlour(+el.dataset.flourPick, el.value); return; }
  if (el.dataset.starterPick != null) {
    const stp = state.starters.find(x => x.id === el.value);
    Object.assign(R(), { starterId: stp ? stp.id : null }, stp ? { starterHydration: stp.hydration } : {});
    persist(); renderCalc(); return;
  }
  if (el.dataset.flourName != null) { R().flours[+el.dataset.flourName].name = el.value.trim() || `Flour ${+el.dataset.flourName + 1}`; persist(); renderResults(); return; }
  if (el.dataset.rtoggle) { R()[el.dataset.rtoggle] = el.checked; persist(); renderCalc(); return; }
  if (el.id === 'bake-at') { PL().bakeAt = el.value ? new Date(el.value).getTime() : null; persist(); renderResults(); return; }
  if (el.id === 'plan-start') { PL().startAt = el.value ? new Date(el.value).getTime() : null; persist(); renderResults(); return; }
  if (el.id === 'find-style') { findStyle = el.value; render(); return; }
  if (el.dataset.check != null && state.session) { state.session.checks[el.dataset.check] = el.checked; persist(); return; }
  if (el.id === 'imp-style' && imported) { imported.style = el.value; return; }
  if (el.id === 'lg-photo' && el.files[0]) {
    try {
      // keep typed edits before re-rendering
      logDraft.name = $('#lg-name').value; logDraft.notes = $('#lg-notes').value;
      logDraft.rating = Number(document.querySelector('input[name="lg-rating"]:checked')?.value || 0);
      logDraft.leopardRating = Number(document.querySelector('input[name="lg-leopard"]:checked')?.value || 0);
      logDraft.photo = await shrinkPhoto(el.files[0]); render();
    } catch (err) { toast(t(err.message)); }
    return;
  }
  if (el.id === 'log-import' && el.files[0]) {
    let data;
    try { data = JSON.parse(await el.files[0].text()); }
    catch { toast(t('That file is not a Prozimi backup. Pick the .json file made by Export.')); el.value = ''; return; }
    el.value = '';
    await importBackup(data);
    return;
  }
  if (el.dataset.setting) {
    const k = el.dataset.setting;
    S()[k] = el.type === 'checkbox' ? el.checked : (k === 'oven' || k === 'lang' || k === 'mixer' ? el.value : Number(el.value));
    if (k === 'lang') { setLang(el.value); persist(); render(); return; }
    if (k === 'oven') {
      const o = OVENS[el.value];
      for (const [style, p] of Object.entries(o.presets)) Object.assign(state.recipes[style], p);
      toast(t('Oven set: {name}', { name: t(o.name) }));
    }
    if (k === 'floursCount') for (const key of Object.keys(state.recipes)) state.recipes[key].flours = normalizeFlours(state.recipes[key].flours, S().floursCount);
    if (k === 'biga' && el.checked) S().poolish = false;
    if (k === 'poolish' && el.checked) S().biga = false;
    persist();
    if (k === 'keepAwake') applyWakeLock();
    if (k === 'biga' || k === 'poolish') render();
  }
});
let qTimer = null;
document.addEventListener('input', e => {
  if (view === 'tools' && e.target.closest('.page')) updateTools();
  if (view === 'sourdough' && e.target.closest('.page')) updateLab();
  if (e.target.id === 'log-q') {
    logQuery = e.target.value; clearTimeout(qTimer);
    qTimer = setTimeout(async () => { await render(); const q = $('#log-q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 200);
  }
});

// ---------- Boot ----------
const params = new URLSearchParams(location.search);
if (params.get('r')) {
  const ok = decodeRecipe(params.get('r'));
  setTimeout(() => toast(ok ? t('Shared recipe loaded') : t('This recipe link is damaged or incomplete. Ask for the link again.')), 300);
  history.replaceState(null, '', location.pathname);
}
render();
applyWakeLock();
scheduleNotifications();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
