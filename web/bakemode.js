// Guided bake mode helpers: step timing, calendar export, water temperature. Pure functions.

/**
 * Break a fermentation into the things a baker does: mix, shape, chill, preheat, bake.
 * The total time never changes: shaping starts a stage, and preheating takes the end of the last one.
 * @param rt1,ct,rt2   hours before the fridge, in it, and after it (0 = stage not used)
 * @param shapeFirst   shape before the fridge (balls, loaves) instead of after it
 * @param preheat      hours the oven needs
 * @returns [{ kind, hours, preheat? }]; kind: mix | shapeRest | shapeChill | chill | shapeLast | last | preheat | bake.
 *          `preheat: true` on a stage means it is too short to split: start the oven with it.
 */
export function doughStages({ rt1, ct = 0, rt2 = 0, shapeFirst = false, preheat = 0 }) {
  const half = h => Math.round(h * 2) / 2;
  const out = [];
  if (!ct && !rt2) {
    // One stage at room temperature: bulk first, then the shaped pieces rest for up to 6 h.
    const rest = Math.min(rt1, 6, Math.max(0.5, half(rt1 * 0.6)));
    if (rt1 > rest) out.push({ kind: 'mix', hours: rt1 - rest });
    out.push({ kind: rt1 > rest ? 'shapeRest' : 'mix', hours: rest });
  } else {
    const early = ct > 0 && (shapeFirst || !rt2);
    out.push({ kind: 'mix', hours: rt1 });
    if (ct) out.push({ kind: early ? 'shapeChill' : 'chill', hours: ct });
    if (rt2) out.push({ kind: early ? 'last' : 'shapeLast', hours: rt2 });
  }
  if (preheat > 0) {
    const last = out[out.length - 1];
    if (last.hours > preheat) { last.hours -= preheat; out.push({ kind: 'preheat', hours: preheat }); }
    else last.preheat = true;
  }
  out.push({ kind: 'bake', hours: 0 });
  return out;
}

/**
 * Lay out steps one after another from `startMs`.
 * @param steps [{ label, hours, bake? }]
 * @returns the same steps with `start` (ms) added
 */
export function timeSteps(steps, startMs) {
  let t = startMs;
  return steps.map(s => { const out = { ...s, start: t }; t += (s.hours || 0) * 3600e3; return out; });
}

/**
 * Mark step `i` as done at `nowMs` and re-time everything after it from now,
 * so the plan follows what really happened (a dough that was ready early or late).
 */
export function completeStep(steps, i, nowMs) {
  const out = steps.map(s => ({ ...s }));
  out[i].done = true;
  out[i].doneAt = nowMs;
  let t = nowMs;
  for (let j = i + 1; j < out.length; j++) { out[j].start = t; t += (out[j].hours || 0) * 3600e3; }
  return out;
}

/** Index of the step in progress: the first one not done (or -1 when all are done). */
export const currentStep = steps => steps.findIndex(s => !s.done);

const pad = n => String(n).padStart(2, '0');
const icsDate = ms => { const d = new Date(ms); return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`; };
const icsText = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/**
 * Calendar file (iCalendar, RFC 5545) with one event per step and an alert at its start.
 * Works with Apple Calendar, Google Calendar and Outlook, so reminders arrive with the app closed.
 */
export function buildIcs(steps, { title = 'Prozimi', nowMs = Date.now(), uid = 'prozimi' } = {}) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Prozimi//Bake plan//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  steps.forEach((s, i) => {
    if (s.done) return;
    const end = s.start + Math.max((s.hours || 0) * 3600e3, 15 * 60e3);
    lines.push('BEGIN:VEVENT', `UID:${uid}-${i}@prozimi`, `DTSTAMP:${icsDate(nowMs)}`,
      `DTSTART:${icsDate(s.start)}`, `DTEND:${icsDate(end)}`, `SUMMARY:${icsText(`${title}: ${s.label}`)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(s.label)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

/** Countdown text h:mm:ss (or m:ss) until `targetMs`; negative values are shown as overdue with a leading "+". */
export function countdown(targetMs, nowMs) {
  const late = nowMs > targetMs;
  let s = Math.round(Math.abs(targetMs - nowMs) / 1000);
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  return `${late ? '+' : ''}${h ? `${h}:${pad(m)}` : m}:${pad(s)}`;
}

// ---------- Water temperature ----------
/** Warning (message key) for water that is too cold to get from a tap, or hot enough to harm yeast. */
export const waterWarning = w => (w < 2 ? 'That is colder than tap water: chill the flour or use ice water.'
  : w > 40 ? 'Water this hot can harm yeast: warm the room or the flour instead.' : null);

// Mixer heat added during kneading (°C), used for the desired-dough-temperature rule.
export const MIXERS = { hand: 1, stand: 6, spiral: 11 };

/**
 * Water temperature to reach a target dough temperature: 3 × target − room − flour − friction,
 * or with a levain 4 × target − room − flour − friction − levain (levain at room temperature).
 */
export function waterFor({ target, room, flour = room, mixer = 'hand', levain = null }) {
  const friction = MIXERS[mixer] ?? MIXERS.hand;
  return levain == null ? 3 * target - room - flour - friction : 4 * target - room - flour - friction - levain;
}
