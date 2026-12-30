// A tick on the shopping list covers what was bought. Swap in a meal that needs more of it and the line opens again with the extra; eating meals or new targets never open it.
// The list lives in app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs), its own buttons are pressed and its own tick boxes ticked.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const MON = '2026-12-28', NOON = '2026-12-28T12:00', A = 'soy_honey_chicken', B = 'egg_fried_rice';
const grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: null, lunch: B, dinner: i < 4 ? A : B }));
const fresh = () => ({ activeWeek: MON, monFirst: true, tab: 'shop', tubs: {}, weeks: { [MON]: { grid: structuredClone(grid), portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], shop: 'aldi' } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], budget: 50 } });
const T = (app) => app.run('shopTotals(W())').chosen, line = (app) => T(app).lines.find((l) => l.id === 'chicken_breast'), open = (app) => [...app.run('renderShop()').matchAll(/data-tick="aldi:(\w+)"[^>]*?(checked)?>/g)].filter((m) => !m[2]).map((m) => m[1]), CH = 'chicken_breast', left = (app) => +app.run('renderShop()').match(/class="leftn"><b>(\d+)</)[1], log = (app) => app.S.spendLog?.[MON]?.total;
const tick = (app, id, on = true) => app.run('onChange')({ target: { dataset: { tick: `aldi:${id}`, what: id }, checked: on, closest: () => null } });
const swapIn = (app, cells = ['5', '6'], id = A) => { for (const day of cells) { app.press('cell', { day, slot: 'dinner' }); app.fill('cell-pick', id); app.press('cell-set', { day, slot: 'dinner' }); } };
async function done() { const app = await openApp({ at: NOON, state: fresh() }); for (const l of T(app).lines) tick(app, l.id); assert.equal(left(app), 0); return app; }
const reopen = (app, at) => openApp({ at, state: JSON.parse(JSON.stringify(app.S)) });

test('a swap that needs more of something ticked opens its line again, with only the extra', async () => {
  const app = await done(), before = line(app), paid = log(app); swapIn(app); const l = line(app); assert.ok(l.n > before.n, 'the swap needs another pack');
  const html = app.run('renderShop()'); assert.equal(left(app), T(app).lines.filter((x) => !app.week().ticks[`aldi:${x.id}`]).length + 1); assert.doesNotMatch(html, /Shop done ✓|All done/); assert.match(html, /More, on top of what you ticked/);
  assert.equal(l.more.n, l.n - before.n); assert.match(app.run('homeTop(W())'), /to get/); assert.equal(log(app), paid, 'nothing more is paid yet');
  tick(app, 'chicken_breast'); assert.ok(!open(app).includes(CH)); assert.equal(log(app).toFixed(2), (paid + l.more.cost).toFixed(2));
});
test('halfway round the shop it opens again too', async () => {
  const app = await openApp({ at: NOON, state: fresh() }); tick(app, 'chicken_breast'); const n = left(app); swapIn(app); assert.ok(left(app) > n); assert.ok(open(app).includes(CH));
  tick(app, CH, false); assert.doesNotMatch(app.run('renderShop()'), /More, on top/, 'put back: all of it is to get'); tick(app, CH); assert.ok(!open(app).includes(CH));
});
test('a swap the spare in the pack covers opens nothing', async () => {
  const app = await done(), l = line(app), spare = l.n * l.pack.size - l.need; assert.ok(spare > 0); (app.week().extras ||= []).push({ id: 'chicken_breast', qty: Math.floor(spare * 0.9) }); assert.deepEqual(open(app), []); app.week().extras[0].qty = Math.ceil(spare * 1.2); assert.deepEqual(open(app), [CH]);
});
test('days going by, new targets and a meal taken out open nothing', async () => {
  const app = await done(); for (const at of ['2026-12-30T12:00', '2027-01-02T12:00', '2027-01-03T12:00']) { const a = await reopen(app, at); assert.deepEqual(open(a), [], at); a.run('setTargets(3400, 200)'); assert.deepEqual(open(a), [], `${at}, bigger portions`); }
  app.press('cell', { day: '1', slot: 'dinner' }); app.fill('cell-pick', 'out'); app.press('cell-set', { day: '1', slot: 'dinner' }); assert.deepEqual(open(app), []);
});
test('later in the week, what was eaten is not taken for spare', async () => {
  const a = await reopen(await done(), '2026-12-31T12:00'); swapIn(a); assert.ok(open(a).includes(CH));
});
test('ticks from before this update still count, and are never opened by themselves', async () => {
  const app = await done(); delete app.week().bought; assert.deepEqual(open(app), []); assert.equal(left(app), 0);
});
test('a week cleared and planned again starts with nothing ticked', async () => {
  const app = await done(); app.week().ticks = {}; swapIn(app); assert.equal(open(app).length, T(app).lines.length); assert.doesNotMatch(app.run('renderShop()'), /More, on top/); tick(app, CH); assert.ok(!open(app).includes(CH));
});
