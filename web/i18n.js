// Tiny i18n: messages are written in English with {placeholders}; the English text is the key.
// Locale files map English keys to translations. Missing keys fall back to English.
import el from './locales/el.js';
import es from './locales/es.js';
import ja from './locales/ja.js';

export const LANGS = { en: 'English', el: 'Ελληνικά', es: 'Español', ja: '日本語' };
export const DICTS = { el, es, ja };

let lang = 'en';
export const getLang = () => lang;
export function setLang(l) { lang = LANGS[l] ? l : 'en'; }

/** Pick a supported language from a browser language list, e.g. navigator.languages. */
export function detectLang(list = []) {
  for (const l of list) { const k = String(l).slice(0, 2).toLowerCase(); if (LANGS[k]) return k; }
  return 'en';
}

// Texts are written in °C. When the user picks °F, temperatures inside them are converted on
// the way out: "430–485 °C" → "810–910 °F". `coarse` rounds oven temperatures written into a
// text to 10 °F; values the user set (placeholders) are converted exactly.
let tempUnit = () => 'C';
export function setTempUnit(get) { tempUnit = get; }
const TEMPS = /(\d+(?:\.\d+)?)(?:(\s?[–〜-]\s?)(\d+(?:\.\d+)?))?(\s?)°C/g;
export function toFahrenheitText(s, coarse = false) {
  const f = v => { const x = v * 9 / 5 + 32; return coarse && v >= 100 ? Math.round(x / 10) * 10 : Math.round(x); };
  return s.replace(TEMPS, (m, a, dash, b, gap) => `${f(+a)}${b ? `${dash}${f(+b)}` : ''}${gap}°F`);
}

const fill = (s, p) => p ? s.replace(/\{(\w+)\}/g, (m, k) => (p[k] ?? m)) : s;

/**
 * Translate a message. `m` is an English key, or a message object { k, p } produced by the
 * pure modules (engine, leopard, planner). `p` holds placeholder values.
 */
export function t(m, p) {
  if (m == null) return '';
  if (typeof m === 'object') return t(m.k, m.p);
  const d = DICTS[lang];
  const s = (d && d[m]) || m;
  if (tempUnit() !== 'F' || !s.includes('°C')) return fill(s, p);
  return toFahrenheitText(fill(toFahrenheitText(s, true), p));
}

/** Message object helper for pure modules: keeps text translatable without importing locales. */
export const msg = (k, p) => (p ? { k, p } : k);
