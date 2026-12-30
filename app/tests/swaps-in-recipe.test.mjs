// Settings, Milk: "Every recipe and shop line switches." Shop bought oat milk and thighs; the recipe and Cook still said semi-skimmed milk and chicken breast.
// app.js needs a browser, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const O = 'protein_porridge', H = 'soy_honey_chicken', MON = '2026-12-28';
const open = (settings) => { const grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: O, lunch: null, dinner: i < 3 ? H : null })); return openApp({ at: `${MON}T12:00`, state: { activeWeek: MON, monFirst: true, tab: 'cook', tubs: {}, weeks: { [MON]: { grid, portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [] } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], ...settings } } }); };
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const seen = (app, id) => { app.press('cook-view', { id }); const page = plain(app.page.view.innerHTML), out = page.slice(page.indexOf('Get out,'), page.indexOf(' Method ')); app.press('open-recipe', { id }); const card = plain(app.page['sheet-inner'].innerHTML), sheet = card.slice(card.indexOf('Per portion'), card.indexOf(' Method ')); app.press('cm-open', { id }); let steps = ''; for (let i = 0; i < 12; i++) { const s = plain(app.page.cookmode.innerHTML); steps += (s.match(/You need .*?(?= Back | Close )/) || [''])[0]; if (/ Done /.test(s)) break; app.press('cm-next'); } return { out, sheet, steps }; };

test('the recipe, Cook and every step name the milk and the chicken that Shop buys', async () => {
  const app = await open({ milk: 'oat_milk', preferThigh: true }), buys = app.run('shopTotals(W()).needsAll'); assert.ok(buys.oat_milk && buys.chicken_thigh && !buys.milk && !buys.chicken_breast);
  const { steps, ...porridge } = seen(app, O); assert.doesNotMatch(steps, /semi-skimmed/i); // (a step's "You need" misses milk altogether: it looks for the word "semi")
  for (const [where, text] of Object.entries(porridge)) { assert.match(text, /oat milk/i, where); assert.doesNotMatch(text, /semi-skimmed/i, where); }
  for (const [where, text] of Object.entries(seen(app, H))) { assert.match(text, /chicken thigh/i, where); assert.doesNotMatch(text, /breast/i, where); }
});
test('with neither switched on they read as they always have', async () => { const app = await open({}), { out, sheet } = seen(app, O); for (const text of [out, sheet]) assert.match(text, /semi-skimmed milk/i); for (const text of Object.values(seen(app, H))) assert.match(text, /chicken breast/i); });
