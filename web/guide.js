// Illustrated guide: for each stage of a dough schedule, the things to do with your hands.
// Pure data and functions, no DOM. Texts are English message keys, translated by the UI.
// Each card is { art, title, text }; `art` names a drawing in art.js.

const card = (art, title, text) => ({ art, title, text });

const LEVAIN = card('starter', 'Build the levain', 'Mix starter, flour and water in a jar and mark the level. Use it at its peak: doubled, domed and full of bubbles.');
const POOLISH = card('preferment', 'Make the poolish', 'Stir equal weights of flour and water with a pinch of yeast. Cover. It is ready when it is full of bubbles and the top just starts to sink.');
const BIGA = card('preferment', 'Make the biga', 'Mix the flour, water and yeast only until shaggy lumps form. Do not knead. Cover and leave it cool.');

const MIX = {
  plain: card('mix', 'Mix the dough', 'Dissolve the yeast in the water and mix in the flour until none is dry. Rest 20 min, then add the salt and any oil.'),
  levain: card('mix', 'Mix the dough', 'Stir the levain into the water and mix in the flour until none is dry. Rest 30 min, then add the salt and any oil.'),
  pre: card('mix', 'Mix the dough', 'Break up the poolish or biga in the water, then add the rest of the yeast and flour. Rest 20 min, then add the salt and any oil.'),
};
const KNEAD = card('knead', 'Knead until smooth', 'Push the dough away, fold it back and turn it. About 10 min by hand, until it is smooth and stretches without tearing.');
const FOLD = card('fold', 'Stretch and fold', 'With wet hands, pull one side up and fold it over the middle. Turn the bowl and repeat on all sides. Do 3–4 rounds, 20–30 min apart.');
const RISE = card('rise', 'Let it rise, covered', 'Cover the bowl so the surface does not dry. The dough should grow and show bubbles.');
const FRIDGE = card('fridge', 'Rest it in the fridge', 'Use an airtight box. The cold slows the yeast while flavour builds.');
const BALLS = card('balls', 'Shape the balls', 'Weigh each piece. Fold the edges underneath, then roll it on the table until the top is tight and smooth.');
const BALLS_REST = card('ballsrest', 'Let the balls relax', 'Keep them covered, with space between them. They are ready when soft and slightly domed.');
const PROOF = card('proof', 'Final proof', 'Press gently with a floured finger. It is ready when the mark springs back slowly.');
const PAN_REST = card('panrise', 'Proof in the pan', 'Cover the pan. It is ready when the dough is puffy and wobbles when you shake it.');
const HOT_HOME = card('preheathome', 'Preheat the oven', 'Set it to its hottest setting for this bake and give it time, so the steel, stone or pot heats through too.');
const COOL = card('cool', 'Let it cool', 'Leave it on a rack before slicing. The inside is still setting while it is warm.');
const PRESS_PAN = card('pan', 'Press it into the pan', 'Oil the pan well and press the dough toward the corners. If it springs back, wait 15 min and press again.');

// Per style: hands-on cards for kneading, shaping, the last rest and the bake.
export const GUIDE = {
  neapolitan: {
    work: KNEAD, shape: BALLS, rest: BALLS_REST,
    bake: [
      card('open', 'Open the pizza', 'Press from the centre outward to push the air into the rim. Leave the outer 1–2 cm untouched, then stretch gently.'),
      card('top', 'Top it lightly', 'Spread a thin layer of sauce, then cheese and basil. Keep the rim clean and move quickly, so the dough does not stick.'),
    ],
  },
  contemporary: {
    work: FOLD, shape: BALLS, rest: BALLS_REST,
    bake: [
      card('open', 'Open the pizza', 'Press only the centre and leave a wide border of 3–4 cm untouched, so the rim keeps its gas. Do not slap the dough.'),
      card('top', 'Top it lightly', 'Spread a thin layer of sauce, then cheese and basil. Keep the rim clean and move quickly, so the dough does not stick.'),
    ],
  },
  detroit: {
    work: FOLD, shape: PRESS_PAN, rest: PAN_REST,
    bake: [
      card('frico', 'Cheese to the edges', 'Cover the dough with cheese right up to the walls of the pan. Spoon the sauce on top in stripes.'),
      card('bakepan', 'Bake until the edges are dark', 'Bake at 250–290 °C for 12–15 min. Run a spatula around the edge and lift the pizza out straight away.'),
    ],
  },
  roman: {
    work: FOLD, shape: PRESS_PAN, rest: PAN_REST,
    bake: [
      card('dimple', 'Oil and dimple', 'Drizzle with oil and press your fingertips down to the pan, keeping the bubbles in between.'),
      card('bakepan', 'Bake until crisp', 'Bake at 250–300 °C for 15–20 min, until the base is crisp and golden. Add delicate toppings near the end.'),
    ],
  },
  focaccia: {
    work: FOLD, shape: PRESS_PAN, rest: PAN_REST,
    bake: [
      card('dimple', 'Oil and dimple', 'Pour over olive oil and press your fingertips right down to the tray. Finish with flaky salt.'),
      card('bakepan', 'Bake until golden', 'Bake at 220–250 °C for 20–30 min, until golden on top and underneath.'),
    ],
  },
  baguette: {
    work: FOLD, shape: card('baguettes', 'Shape the baguettes', 'Shape loose logs and rest them 20 min. Then fold, seal and roll from the middle outward into long, tight baguettes.'), rest: PROOF,
    bake: [
      card('score', 'Score the top', 'Slash quickly with a sharp blade held almost flat. Overlap the cuts along the length.'),
      card('bakebaguette', 'Bake with steam', 'Bake at 240–250 °C for 20–25 min. Steam in the first 10 min keeps the crust soft, so it can open.'),
      COOL,
    ],
  },
  bread: {
    work: FOLD, shape: card('loaf', 'Shape the loaves', 'Fold the edges into the middle, turn the loaf over and drag it toward you until the surface is tight. Place it seam up in a floured basket.'), rest: PROOF,
    bake: [
      card('score', 'Score the top', 'Turn the loaf onto baking paper and make one confident cut about 1 cm deep, so it opens where you want.'),
      card('bakeloaf', 'Bake in a covered pot', 'Bake in a hot Dutch oven at 240–250 °C: 20 min with the lid on, then 20–25 min without it.'),
      COOL,
    ],
  },
};

/** Launch card for pizza baked on a stone, with the user's own oven temperature and time. */
function launchCard({ ovenTemp, bakeSeconds, homeOven }) {
  return homeOven
    ? card('bakehome', 'Bake on the hot steel', { k: 'Launch onto the steel at about {t} °C and bake for about {m} min. Use the grill for the last minute to colour the rim.', p: { t: Math.round(ovenTemp), m: Math.max(1, Math.round(bakeSeconds / 60)) } })
    : card('launch', 'Launch and turn', { k: 'Launch onto the stone at about {t} °C. Turn every 15–20 s so the rim colours evenly. It is done in about {s} s.', p: { t: Math.round(ovenTemp), s: Math.round(bakeSeconds) } });
}

/**
 * Cards for one stage of the schedule.
 * @param kind  'levain', 'poolish', 'biga' or a stage kind from doughStages (bakemode.js)
 * @param ctx   { sourdough, preferment, pizza, homeOven, ovenTemp, bakeSeconds }
 */
export function stageCards(style, kind, ctx = {}) {
  const g = GUIDE[style] || GUIDE.neapolitan;
  switch (kind) {
    case 'levain': return [LEVAIN];
    case 'poolish': return [POOLISH];
    case 'biga': return [BIGA];
    case 'mix': return [ctx.sourdough ? MIX.levain : ctx.preferment ? MIX.pre : MIX.plain, g.work, RISE];
    case 'chill': return [FRIDGE];
    case 'shapeChill': return [g.shape, FRIDGE];
    case 'shapeRest': case 'shapeLast': return [g.shape, g.rest];
    case 'last': return [g.rest];
    case 'preheat': return [ctx.pizza && !ctx.homeOven
      ? card('preheat', 'Preheat the oven', { k: 'Heat the stone to about {t} °C. Check the centre with an IR thermometer, not the dial.', p: { t: Math.round(ctx.ovenTemp) } }) : HOT_HOME];
    case 'bake': return ctx.pizza ? [...g.bake, launchCard(ctx)] : g.bake;
    default: return [];
  }
}

/** What a stage does to the dough, for the colours of the schedule bar. */
export const stageZone = kind => (kind === 'chill' || kind === 'shapeChill' ? 'cold' : kind === 'preheat' || kind === 'bake' ? 'oven' : kind === 'levain' || kind === 'poolish' || kind === 'biga' ? 'prep' : 'warm');
