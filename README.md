# Prozimi — dough calculator

**Prozimi** (Greek *προζύμι*, sourdough starter) is a dough calculator for **pizza (Neapolitan, contemporary, Detroit, Roman pan), focaccia, baguettes and sourdough bread**, made for home bakers with a high-temperature pizza oven.
It is available in **English, Greek (Ελληνικά), Spanish (Español) and Japanese (日本語)**.
It is an installable web app (PWA), so one codebase runs:

- **in the browser**
- **on macOS**: Safari → File → *Add to Dock*, or Chrome → *Install*
- **on iPhone and iPad**: Share → *Add to Home Screen*

It works offline.

How the numbers are worked out is in [`docs/formulas.md`](docs/formulas.md) and [`docs/leoparding.md`](docs/leoparding.md).

## Features

- **Styles:** Neapolitan, Contemporary (canotto), Detroit, Roman pan, Focaccia, Baguette and Sourdough loaf. Each has a short description and its main characteristics at the top, plus its own defaults and fermentation stages.
- **Pizza and pan size:** the ball weight shows the pizza diameter it makes (in cm and inches), or the pan size it fills for Detroit, Roman pan and focaccia. One-tap buttons set the weight for common sizes (e.g. 30 cm / 12″, or a 25 × 35 cm / 10 × 14″ Detroit pan).
- **Amounts:** pieces × weight, two piece sizes, wastage, and a blend of up to 4 flours that always adds up to 100% (2 or 3 flours side by side, 4 as a 2 × 2 grid).
- **Units:** grams, ounces or cups. In cups mode, flour, water, salt, dry yeast, oil, sugar and levain are shown in cups, tablespoons and teaspoons, with the weight underneath. Small amounts such as yeast are also shown in grams. Recipes are always stored in grams.
- **Ingredients:** water, salt, oil/fat, sugar/malt.
- **Fermentation:** room temperature, fridge and after-fridge stages, each at its own temperature. The yeast amount follows a temperature model of baker's yeast (see [`docs/formulas.md`](docs/formulas.md)).
- **Flour library:** pick each flour from a list of common types (00, Type 0/1, Manitoba, bread, T65, wholemeal, semola, rye) and brands (Caputo Pizzeria, Saccorosso, Nuvola, Nuvola Super and Manitoba Oro; Molino Pasini; Le 5 Stagioni; Dallagiovanna; King Arthur), or add your own. Prozimi fills in the strength (W) and shows the usual water range for the blend.
- **Starter profiles:** save your starters (hydration, feeding ratio, flour), log each feeding and see when it peaks, whether it is ready, or hungry. The peak can be added to your calendar, and the sourdough lab uses the chosen starter.
- **Leaveners:** fresh, active dry and instant yeast, plus firm and liquid sourdough with adjustable starter hydration.
  - Levain can be set automatically or by hand, and then shows the hours it supports.
- **Pre-ferments and old dough:** poolish, biga, and old dough in or out.
- **Step-by-step guide:** an illustrated guide for each style, from mixing to baking, using your own amounts, times and oven temperature. The same pictures appear on each bake mode step, and a coloured bar shows the time at room temperature, in the fridge and near the oven.
- **Bake mode:** start a bake and get a step-by-step screen with a live countdown, an ingredient checklist, and steps for shaping and preheating, which re-time when you tap Done. **Add to calendar** exports every step with an alert (`.ics`), so you are reminded even with the app closed. The screen stays on while baking.
- **Water temperature:** each style has a target dough temperature, and the recipe shows the water temperature to hit it for your room and mixer (by hand, stand or spiral).
- **Bake planner:** enter when you can start and when you want to bake. Prozimi suggests plans that fit (long cold ferment, room temperature only, or rushed). Each shows the time split, yeast amount, leoparding score and a clock-time timeline with night steps flagged. One tap applies a plan. See [`docs/planner.md`](docs/planner.md).
- **Sourdough lab:** levain build (ratio, hydration, time to peak), bulk fermentation estimate with aliquot-jar target, and starter hydration converter.
- **Tools:** yeast converter, dough weight for a pan, and water temperature for a target dough temperature.
- **Recipes:** save, open and share as a link. A **Recipe library** has proven recipes (contemporary Neapolitan with 50% biga, focaccia with 50% biga, Detroit-style pan pizza) with their method. One tap loads them.
- **Biga and yeast control:** biga yeast %, time and temperature, and **Set yeast by hand** for recipes that give exact yeast amounts.
- **Made for high-temperature pizza ovens:** the default is a gas pizza oven reaching about 500 °C (such as an Ooni Koda or a Gozney Roccbox or Dome). Wood or pellet, electric and home-oven presets are also available. Each preset sets the stone temperature, bake time and technique tips.
- **Leoparding coach:** scores Neapolitan and Contemporary recipes and bake setups for leopard spotting, lists the biggest fixes, and adds technique tips. See [`docs/leoparding.md`](docs/leoparding.md).
- **Hydration advisor:** suggests a hydration from your oven temperature, kitchen temperature, flour strength and fermentation time, starting from the AVPN guideline.
- **Bake log:** saves each bake with its exact recipe, process, notes, ratings, the oven temperature you actually used and a photo. Search past bakes, or load one back into the calculator.
- **Backup:** one JSON file with your bakes, saved recipes, starters and own flours (Settings, or the bake log). Importing adds to what is on the device and removes nothing.
- **Find and import recipes:** search Ooni, Gozney, Reddit, 50 Top Pizza, Instagram and YouTube for the current style, then paste any recipe with grams, ounces, pounds, cups or spoons (in English, Italian, Spanish, Greek or Japanese) to load it into the calculator.
- **Languages:** English, Greek, Spanish and Japanese, picked from the device language and changeable in Settings.
- **Display:** light/dark/automatic switch in the top bar, °C/°F, keep screen on, glossary.

## Translations

All text is written in English with `{placeholders}` and translated in `web/locales/el.js`, `es.js` and `ja.js` (see `web/i18n.js`). `npm test` fails if any text the app can show is missing from a language, or if a translation's placeholders differ from the English.
To list missing keys for a language, run:

```bash
node tests/i18n-keys.mjs el
```

## Run

```bash
npm start
```

Then open http://localhost:8080.

## Test

```bash
npm test
```

## Deploy

`.github/workflows/pages.yml` publishes `web/` to GitHub Pages on every push to `main`.
Enable it in the repository under **Settings → Pages → Source: GitHub Actions**.
