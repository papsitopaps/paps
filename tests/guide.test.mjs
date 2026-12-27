import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ART, art } from '../web/art.js';
import { GUIDE, stageCards, stageZone } from '../web/guide.js';
import { STYLES } from '../web/presets.js';
import { doughStages } from '../web/bakemode.js';

const ctx = style => ({ pizza: !!STYLES[style].pizza, ovenTemp: 450, bakeSeconds: 75 });

test('every stage of every style has cards, and every card has a drawing', () => {
  assert.deepEqual(Object.keys(GUIDE).sort(), Object.keys(STYLES).sort());
  const used = new Set();
  for (const style of Object.keys(STYLES)) for (const homeOven of [false, true]) for (const ct of [0, 24]) for (const rt2 of [0, 2]) {
    const kinds = ['levain', 'poolish', 'biga', ...doughStages({ rt1: 6, ct, rt2, shapeFirst: STYLES[style].shapeFirst, preheat: 0.5 }).map(g => g.kind)];
    for (const kind of kinds) {
      const cards = stageCards(style, kind, { ...ctx(style), homeOven });
      assert.ok(cards.length, `${style} ${kind}`);
      assert.ok(['prep', 'warm', 'cold', 'oven'].includes(stageZone(kind)));
      for (const c of cards) { assert.ok(ART.includes(c.art), c.art); used.add(c.art); }
    }
  }
  assert.deepEqual(ART.filter(a => !used.has(a)), [], 'unused drawings');
  assert.equal(art('nope'), '');
});

test('the launch card uses the recipe’s own oven temperature and time', () => {
  const last = stageCards('neapolitan', 'bake', ctx('neapolitan')).at(-1);
  assert.deepEqual(last.text.p, { t: 450, s: 75 });
  const home = stageCards('neapolitan', 'bake', { pizza: true, homeOven: true, ovenTemp: 290, bakeSeconds: 300 }).at(-1);
  assert.deepEqual(home.text.p, { t: 290, m: 5 });
});
