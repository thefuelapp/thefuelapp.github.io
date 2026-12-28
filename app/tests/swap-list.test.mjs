// "Or swap it for" offers what the other lists offer: on the free iPhone version its own recipes, with the rest behind the locked "More ideas" button.
// The sheet is drawn by app.js, run here with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { openApp } from './helpers/app-in-node.mjs';
const MON = '2026-12-28', AT = `${MON}T12:00`, FREE = { iapWanted: () => true, storePremium: () => null };
const file = JSON.parse(fs.readFileSync(new URL('../data/recipes.json', import.meta.url))), ALL = Array.isArray(file) ? file : Object.values(file).find(Array.isArray), core = new Set(ALL.filter((r) => r.core).map((r) => r.id)), dear = ALL.find((r) => !r.core && r.slots.includes('dinner')).id;
const saved = (more = {}, dinner = 'chilli') => ({ activeWeek: MON, monFirst: true, tab: 'plan', tubs: {}, weeks: { [MON]: { grid: Array.from({ length: 7 }, () => ({ breakfast: null, lunch: null, dinner })), portions: { [dinner]: 7 }, cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [] } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], ...more } });
const sheet = async (state, swap = {}, slot = 'dinner') => { const app = await openApp({ at: AT, state, swap }); app.press('cell', { day: '1', slot }); const html = app.page['sheet-inner'].innerHTML; return { app, html, ids: [...html.matchAll(/<option value="([a-z]\w+)"/g)].map((m) => m[1]).filter((id) => id !== 'out') }; };

test('free: only its own recipes are on the list, and the rest sit behind the locked button', async () => {
  const { ids, html } = await sheet(saved(), FREE); assert.deepEqual(ids.filter((id) => !core.has(id)), []); assert.ok(ids.length > 30); assert.match(html, /data-action="paywall" data-why="library"[^>]*>More ideas · \d+/);
});
test('free: a Premium recipe already in the week stays there and stays on the list', async () => {
  const { ids, app } = await sheet(saved({}, dear), FREE); assert.ok(ids.includes(dear)); assert.equal(app.week().portions[dear], 7);
});
test('free, no dairy: every free breakfast is out, so the others can be picked, as "Plan my week for me" does', async () => {
  const { ids } = await sheet(saved({ avoid: ['dairy'] }), FREE, 'breakfast'); assert.ok(ids.some((id) => ALL.find((r) => r.id === id).slots[0] === 'breakfast'));
});
test('free: having the only free breakfast you eat in the week already does not open the Premium ones', async () => {
  const own = ALL.filter((r) => r.core && r.slots[0] === 'breakfast').map((r) => r.id), s = saved({}, 'chilli'), w = s.weeks[MON]; w.grid.forEach((d, i) => { d.breakfast = own[i % own.length]; }); for (const id of own) w.portions[id] = w.grid.filter((d) => d.breakfast === id).length;
  const { ids } = await sheet(s, FREE, 'breakfast'); assert.deepEqual(ids.filter((id) => !core.has(id)), []);
});
test('with Premium, and on the website, every recipe is on the list and there is no locked button', async () => {
  for (const swap of [{}, { ...FREE, storePremium: () => ({ active: true }) }]) { const { ids, html } = await sheet(saved(), swap); assert.ok(ids.includes(dear)); assert.ok(ids.length > 100); assert.ok(!html.includes('More ideas')); }
});
