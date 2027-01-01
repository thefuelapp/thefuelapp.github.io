// A food ticked, typed or put on the allergen list AFTER the week is planned. The app's own functions, run through helpers/open-app.mjs.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/open-app.mjs';

const tap = (a, dataset) => a.run('onAction')({ target: { closest: () => ({ dataset, closest: () => null }) }, preventDefault() {} }), sheet = (a) => a.el('sheet-inner').innerHTML;
// This week: tuna pasta on Sunday lunch and a freezer tub of it for Sunday dinner. Next week: tuna pasta, bolognese and a yogurt snack.
async function planned() {
  const a = await openApp({ tab: 'settings', settings: { onboarded: true, avoid: [] } }), now = a.S.weeks[a.S.thisMon], next = a.S.weeks[a.S.nextMon];
  now.grid[6].lunch = 'tuna_pasta'; now.grid[6].dinner = 'tub:tuna_pasta'; next.grid[0].lunch = 'tuna_pasta'; next.grid[0].dinner = 'bolognese'; next.fresh = { '0-lunch': true }; next.snacks = { snack_protein_yogurt: 7 };
  a.run('portionsFromGrid')(now); a.run('portionsFromGrid')(next); return { a, now, next };
}
test('ticking a food says which planned meals have it, this week and next, and changes nothing by itself', async () => {
  const { a } = await planned(), was = JSON.stringify(a.S.weeks); a.run('openSet')('avoid'); assert.doesNotMatch(sheet(a), /Still in your plan/);
  tap(a, { action: 'avoid', id: 'fish' });
  assert.match(sheet(a), /Still in your plan.*This week:<\/b> [^<]*tuna[^<]*<b>Next week:<\/b> [^<]*tuna/i); assert.doesNotMatch(sheet(a), /bolognese/i); assert.equal(JSON.stringify(a.S.weeks), was);
});
test('so do a typed word and the allergen list, snacks included, and Plan keeps saying it', async () => {
  let { a } = await planned(); a.run('openSet')('avoid'); a.el('settings-avoid-text').value = 'lactose'; tap(a, { action: 'settings-avoid-add' }); assert.match(sheet(a), /Still in your plan.*Next week:.*yogurt/i);
  ({ a } = await planned()); a.run('openSet')('allergens'); tap(a, { action: 'allergen', id: 'fish' }); assert.match(sheet(a), /Still in your plan.*tuna[^·]*\(fish\)/i);
  a.run('planAdd = false'); assert.match(a.run('planTop(W())'), /Still in your plan/);
});
test('the button takes only those meals out, a tub goes back in the freezer, and Undo puts it all back', async () => {
  let undo; const { a, now, next } = await planned(); a.run('(f) => { showUndo = f; }')((text, fn) => { undo = fn; }); tap(a, { action: 'avoid', id: 'fish' }); const was = JSON.stringify([a.S.weeks, a.S.tubs]);
  tap(a, { action: 'clash-out' });
  assert.equal(now.grid[6].lunch, null); assert.equal(now.grid[6].dinner, null); assert.equal(next.grid[0].lunch, null); assert.equal(a.S.tubs.tuna_pasta, 1); assert.deepEqual(next.fresh, {});
  assert.deepEqual(next.portions, { bolognese: 1 }); assert.deepEqual(next.snacks, { snack_protein_yogurt: 7 }); assert.equal(a.run('clashNote()'), '');
  undo(); assert.equal(JSON.stringify([a.S.weeks, a.S.tubs]), was);
});
test('days that have gone keep their meals', async () => {
  const { a } = await planned(), M = a.run('M'), w = { grid: [{ lunch: 'x' }, { lunch: 'x' }, { lunch: 'y' }], snacks: { x: 7 } };
  assert.deepEqual(M.plannedThat(w, (id) => id === 'x', 1), ['x']); assert.deepEqual(M.takeOut(w, ['x'], 1), []); assert.deepEqual(w, { grid: [{ lunch: 'x' }, { lunch: null }, { lunch: 'y' }], snacks: {} });
});
test('"Thigh fillets instead of breast" never buys thighs for someone who does not eat them', async () => {
  const { a, next } = await planned(); next.grid[1].lunch = 'chicken_curry'; a.S.settings.preferThigh = true; const buys = () => Object.keys(a.run('shopTotals')(next).needsAll).filter((id) => /^chicken_(breast|thigh)$/.test(id));
  assert.deepEqual(buys(), ['chicken_thigh']); a.S.settings.avoid = ['thigh']; assert.deepEqual(buys(), ['chicken_breast']); a.S.settings.avoid = []; a.S.settings.avoidText = ['chicken thighs']; assert.deepEqual(buys(), ['chicken_breast']);
});
