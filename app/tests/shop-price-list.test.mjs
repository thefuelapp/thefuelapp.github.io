// "Price wrong?" is on every line of the shopping list once the server has answered about prices. Finding that out reads the whole saved price list (up to 165 KB), so the page asks once, not once a line.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const MON = '2026-12-28', grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: null, lunch: i % 2 ? 'soy_honey_chicken' : 'bacon_chicken_ranch_pasta', dinner: i % 2 ? 'bacon_chicken_ranch_pasta' : 'soy_honey_chicken' }));
const shop = async (answer) => {
  let asked = 0; const a = await openApp({ at: '2026-12-28T12:00', swap: { reportsOn: () => { asked++; return answer.now; } }, state: { activeWeek: MON, monFirst: true, tab: 'shop', tubs: {}, weeks: { [MON]: { grid, portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], shop: 'aldi' } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], budget: 50 } } });
  return () => { asked = 0; const html = a.run('renderShop()'); return { asked, lines: html.match(/data-tick="/g).length, buttons: (html.match(/data-action="price-wrong"/g) || []).length }; };
};
test('the Shop page looks once, and every line has its "Price wrong?"', async () => {
  const answer = { now: true }, draw = await shop(answer), on = draw(); assert.ok(on.lines > 8, String(on.lines)); assert.equal(on.asked, 1); assert.equal(on.buttons, on.lines);
  answer.now = false; const off = draw(); assert.equal(off.asked, 1); assert.equal(off.buttons, 0); // and it looks again the next time the page is drawn
});
