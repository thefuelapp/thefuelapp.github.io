// Cooked rice is the one batch food that must not sit about. Cook says so under the list; that line has to be there for every dish with rice in it.
// The page is drawn inside app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { openApp } from './helpers/app-in-node.mjs';
const json = (f) => JSON.parse(fs.readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8')).items, RECIPES = json('recipes.json'), INGREDIENTS = json('ingredients.json');
const RICE = INGREDIENTS.filter((i) => /basmati|\brice\b/i.test(i.name) && !/noodle|cake|vinegar|paper/i.test(i.name)).map((i) => i.id); // rice you cook, whatever its id is
const MON = '2026-12-28', LINE = /Rice: freeze cooked rice the same day/;
// Monday, so it is a tub from the Sunday cook: later in the week a rice dish that does not freeze is cooked on the day, not batched (rice-one-day.test.mjs)
const cookWith = (app, id) => { const r = RECIPES.find((x) => x.id === id), slot = r.slots.find((s) => s !== 'snack') || 'lunch', w = app.week(); w.grid.forEach((d) => { d.breakfast = d.lunch = d.dinner = null; }); w.grid[0][slot] = id; w.cookDay = 6; w.portions = { [id]: 1 }; return app.run('renderCook()'); };

test('Cook gives the rice advice for every batch-cooked dish with rice in it', async () => {
  const app = await openApp({ at: `${MON}T12:00`, state: { activeWeek: MON, monFirst: true, tab: 'cook', settings: { onboarded: true } } });
  assert.ok(RICE.includes('basmati') && RICE.length >= 5, RICE.join()); const withRice = RECIPES.filter((r) => r.cookMinutes > 0 && r.ingredients.some((x) => RICE.includes(x.id)));
  assert.ok(withRice.length > 40, `${withRice.length} dishes`); assert.deepEqual(withRice.filter((r) => !LINE.test(cookWith(app, r.id))).map((r) => r.id), []);
});
test('and not for a dish with nothing like rice in it', async () => {
  const app = await openApp({ at: `${MON}T12:00`, state: { activeWeek: MON, monFirst: true, tab: 'cook', settings: { onboarded: true } } });
  const none = RECIPES.filter((r) => r.cookMinutes > 0 && !r.ingredients.some((x) => /rice/i.test(`${x.id} ${INGREDIENTS.find((i) => i.id === x.id)?.name}`))); assert.ok(none.length > 40);
  assert.deepEqual(none.filter((r) => LINE.test(cookWith(app, r.id))).map((r) => r.id), []);
});
