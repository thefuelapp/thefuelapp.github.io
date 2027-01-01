// The weight card only says "the right way" when the weight went the right way.
// The card is drawn in app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const MON = '2026-12-28', NOON = '2026-12-28T12:00', grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: null, lunch: i % 2 ? 'soy_honey_chicken' : 'bacon_chicken_ranch_pasta', dinner: null }));
const state = (tab) => ({ activeWeek: MON, monFirst: true, tab, tubs: {}, weeks: { [MON]: { grid, portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], shop: 'aldi' } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], budget: 50 } });
const card = async (goal, kgs) => { const s = state('home'); s.settings.goal = goal; s.weights = kgs.map((kg, i) => ({ date: ['2026-10-29', '2026-12-07', '2026-12-18', '2026-12-28'][i], kg })); const app = await openApp({ at: NOON, state: s }); return (app.run('renderHome()').match(/Weight · .*/s) || [''])[0].replace(/<svg.*?<\/svg>/gs, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 330); };

test('down over the two months on "build muscle", or up on "lose fat": the number, and no praise', async () => {
  const down = await card('build', [85.5, 79, 79.5, 80]); assert.match(down, /-5\.5 kg over 60 days\./); assert.doesNotMatch(down, /right way|Up -/);
  const up = await card('lose', [80, 83, 82.5, 82]); assert.match(up, /\+2 kg over 60 days\./); assert.doesNotMatch(up, /right way/);
});
test('the right way is still praised', async () => {
  assert.match(await card('build', [80, 81, 81.5, 82]), /Up 2 kg over 60 days: moving the right way for building muscle\./); assert.match(await card('lose', [85, 82, 81, 80]), /-5 kg over 60 days: moving the right way for losing fat\./);
});
test('the nudge says which way it went, and "flat" only when it is', async () => {
  assert.match(await card('build', [82, 81, 80.5, 80]), /has gone down over 3 weeks \(81 → 80 kg\)/); assert.match(await card('lose', [79, 80, 80.5, 81]), /has gone up over 3 weeks \(80 → 81 kg\)/);
  assert.match(await card('build', [80, 80, 80, 80.1]), /has been flat for 3 weeks/); assert.match(await card('lose', [80, 80, 80, 80.1]), /hasn't moved in 3 weeks|hasn&#39;t moved in 3 weeks/);
});
