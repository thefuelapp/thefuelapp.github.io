// A finished shop is money already spent. A new day, new targets, a new budget or a tick at another shop must not change what was logged; something bought at that shop afterwards must.
// shopDone lives in app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs), its own buttons are pressed and its own tick boxes ticked.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const MON = '2026-12-28', FRI = '2027-01-01T12:00', SUN = '2027-01-03T12:00', NEXT_MON = '2027-01-04T12:00', A = 'soy_honey_chicken', B = 'bacon_chicken_ranch_pasta';
const grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: null, lunch: i % 2 ? A : B, dinner: i % 2 ? B : A }));
const fresh = () => ({ activeWeek: MON, monFirst: true, tab: 'shop', tubs: {}, weeks: { [MON]: { grid: structuredClone(grid), portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], shop: 'aldi' } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], budget: 50 } });
const T = (app) => app.run('shopTotals(W())').chosen, log = (app) => app.S.spendLog?.[MON]?.total, near = (a, b, m) => assert.equal(a?.toFixed(2), b?.toFixed(2), m);
const tick = (app, id, on = true, shop = T(app).shop) => app.run('onChange')({ target: { dataset: { tick: `${shop}:${id}`, what: id }, checked: on, closest: () => null } });
async function done(at = '2026-12-28T12:00') { const a = await openApp({ at, state: fresh() }); for (const l of T(a).lines) tick(a, l.id); const paid = a.week().done.total; near(log(a), paid); return { a, paid }; }
async function later(at) { const { a, paid } = await done(), app = await openApp({ at, state: JSON.parse(JSON.stringify(a.S)) }); app.S.activeWeek = MON; app.S.tab = 'shop'; return { app, paid }; }
const loo = (app) => { app.S.customIngredients.push({ id: 'custom_loo_roll', name: 'Loo roll', unit: 'each', protein: 0, kcal: 0, category: 'cupboard', packs: [{ shop: 'any', name: 'Loo roll', size: 1, price: 4.5 }] }); app.run('bustCaches()'); (app.week().extras ||= []).push({ id: 'custom_loo_roll', qty: 1 }); app.run('shopDone(W()); save()'); };

test('the receipt typed at the check-in stays when the portions change, on Sunday and on Monday', async () => {
  for (const at of [SUN, NEXT_MON]) for (const p of ['more', 'less']) { const { app } = await later(at); app.press('checkin-start', { week: MON }); app.press('checkin-next'); app.run('CI').till = 40; app.press('checkin-next'); app.press('checkin-portions', { p }); app.press('checkin-plan'); near(log(app), 40, `${at} ${p}`); }
});
test('a receipt typed at the check-in is not changed by a tick afterwards', async () => {
  const { app } = await later(SUN); app.press('checkin-start', { week: MON }); app.press('checkin-next'); app.run('CI').till = 40; app.press('checkin-next'); app.press('checkin-plan'); app.S.activeWeek = MON;
  const id = T(app).lines[0].id; tick(app, id, false); near(log(app), 40); tick(app, id); near(log(app), 40);
});
test('on Friday the green box and the log still say what was paid on Monday', async () => {
  const { app, paid } = await later(FRI); assert.ok(T(app).comparable < paid - 1, 'the list for the days left is smaller'); assert.match(app.run('renderShop()'), new RegExp(`Shop done ✓</b> £${paid.toFixed(2)} `));
  app.run('setTargets(2000, 150)'); near(log(app), paid); near(app.week().done.total, paid);
});
test('a tick at a second shop does not take the first one out of the log', async () => {
  const { a, paid } = await done(); a.week().shop = 'sainsburys'; tick(a, T(a).lines[0].id); near(log(a), paid); assert.equal(a.week().done.shop, 'aldi'); assert.equal(a.S.spendLog[MON].shop, 'aldi');
});
test('on the last days, with little left on the list, a tick elsewhere or a new budget still changes nothing', async () => {
  for (const at of [SUN, NEXT_MON]) { const { app, paid } = await later(at); app.run('shopDone(W())'); near(log(app), paid, at); app.week().shop = 'tesco'; for (const l of T(app)?.lines || []) tick(app, l.id); near(log(app), paid, at); assert.equal(app.S.spendLog[MON].shop, 'aldi'); }
});
test('something added after the shop counts once it is in the trolley, and Home sends you back for it', async () => {
  for (const at of ['2026-12-28T12:00', FRI]) { const { app, paid } = await later(at); loo(app); near(log(app), paid); assert.match(app.run('homeTop(W())'), /1 to get/); tick(app, 'custom_loo_roll'); near(log(app), paid + 4.5); assert.doesNotMatch(app.run('homeTop(W())'), /to get/);
    app.week().extras[0].qty = 2; app.run('shopDone(W())'); near(log(app), paid + 4.5); assert.match(app.run('homeTop(W())'), /1 to get/); tick(app, 'custom_loo_roll'); near(log(app), paid + 9); tick(app, 'custom_loo_roll', false); near(log(app), paid); }
});
test('a line put back comes off, and ticked again it costs what it did, even days later', async () => {
  const { app, paid } = await later(FRI), l = T(app).lines.find((x) => x.id.startsWith('chicken')); tick(app, l.id, false); assert.ok(log(app) < paid); assert.match(app.run('homeTop(W())'), /1 to get/); tick(app, l.id); near(log(app), paid);
});
test('put everything back and the shop is not done; shop somewhere else and that one is logged', async () => {
  const { a } = await done(); for (const l of T(a).lines) tick(a, l.id, false); assert.equal(log(a), undefined); assert.equal(a.week().done, undefined);
  a.week().shop = 'tesco'; for (const l of T(a).lines) tick(a, l.id); near(log(a), T(a).comparable); assert.equal(a.S.spendLog[MON].shop, 'tesco');
});
test('a week cleared and shopped again is priced afresh', async () => {
  const { a } = await done(); a.week().ticks = {}; for (const l of T(a).lines) tick(a, l.id); near(log(a), T(a).comparable);
});
test('a shop finished before this update keeps its price too', async () => {
  const { app, paid } = await later(FRI); delete app.week().done.got; delete app.week().done.rest; app.run('setTargets(2000, 150)'); near(log(app), paid); loo(app); tick(app, 'custom_loo_roll'); near(log(app), paid + 4.5);
  const b = (await done()).a, l = T(b).lines[0]; delete b.week().done.got; delete b.week().done.rest; tick(b, l.id, false); near(log(b), paid - l.cost, 'put back first'); tick(b, l.id); near(log(b), paid);
});
