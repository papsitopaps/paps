// Full backup: bakes, saved recipes, starters and the user's own flours in one JSON file.
// Pure functions, no DOM or storage. Settings stay with the device and are not included.

export const BACKUP_VERSION = 2;

export const makeBackup = ({ bakes = [], recipes = [], starters = [], flours = [] }, now = Date.now()) =>
  ({ app: 'prozimi', version: BACKUP_VERSION, exportedAt: now, bakes, recipes, starters, flours });

const text = (v, fallback = '') => (typeof v === 'string' ? v : fallback);
const fin = (v, fallback) => (Number.isFinite(v) ? v : fallback);
const objects = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object');
const pair = v => (Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) ? [Math.min(...v), Math.max(...v)] : null);
const ratio = v => (Array.isArray(v) && v.length === 3 && v.every(n => Number.isFinite(n) && n >= 0) && v[0] > 0 ? [...v] : null);

/**
 * Read a backup, or an older bake-log export, keeping only well-formed entries.
 * Bakes are passed through: importBakes checks them.
 */
export function readBackup(data) {
  const d = Array.isArray(data) ? { bakes: data } : (data && typeof data === 'object' ? data : {});
  return {
    bakes: objects(d.bakes),
    recipes: objects(d.recipes).filter(r => typeof r.data === 'string' && r.data)
      .map(r => ({ name: text(r.name, 'Recipe'), style: text(r.style), at: fin(r.at, 0), data: r.data })),
    starters: objects(d.starters).filter(s => typeof s.id === 'string' && s.id)
      .map(s => ({
        id: s.id, name: text(s.name, 'Starter'), hydration: fin(s.hydration, 100), ratio: ratio(s.ratio) || [1, 2, 2],
        flour: text(s.flour, 'g-bread'), notes: text(s.notes),
        feedings: objects(s.feedings).filter(f => Number.isFinite(f.at))
          .map(f => ({ at: f.at, ratio: ratio(f.ratio) || [1, 2, 2], temp: fin(f.temp, 22) })).sort((a, b) => b.at - a.at).slice(0, 60),
      })),
    flours: objects(d.flours).filter(f => typeof f.id === 'string' && f.id && pair(f.protein) && pair(f.water))
      .map(f => ({ id: f.id, group: 'My flours', custom: true, name: text(f.name, 'Flour'), protein: pair(f.protein), W: pair(f.W), water: pair(f.water) })),
  };
}

const lastFed = s => s.feedings?.[0]?.at ?? 0;

/**
 * Merge a backup into what is on this device. Nothing here is removed: known flours and
 * recipes are left alone, and a starter is replaced only when the backup has a newer feeding.
 */
export function mergeBackup(have, add) {
  const key = r => `${r.at}|${r.name}|${r.data}`;
  const seen = new Set(have.recipes.map(key));
  const recipes = [...have.recipes];
  let nRecipes = 0, nStarters = 0, nFlours = 0;
  for (const r of add.recipes) if (!seen.has(key(r))) { seen.add(key(r)); recipes.push(r); nRecipes++; }
  recipes.sort((a, b) => (b.at || 0) - (a.at || 0));
  const starters = [...have.starters];
  for (const s of add.starters) {
    const i = starters.findIndex(x => x.id === s.id);
    if (i < 0) starters.push(s);
    else if (lastFed(s) > lastFed(starters[i])) starters[i] = s;
    else continue;
    nStarters++;
  }
  const flours = [...have.flours];
  for (const f of add.flours) if (!flours.some(x => x.id === f.id)) { flours.push(f); nFlours++; }
  return { recipes, starters, flours, added: { recipes: nRecipes, starters: nStarters, flours: nFlours } };
}
