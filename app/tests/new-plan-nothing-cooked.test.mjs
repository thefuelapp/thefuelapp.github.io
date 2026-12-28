// A new plan has nothing cooked in it yet. After a cook, taking the meals out one by one and tapping "Plan my week for me" kept the cooked ticks, so a recipe that came up
// again was marked as cooked and left out of the cook. The real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const THIS = '2026-12-28', NEXT = '2027-01-04', wait = () => new Promise((r) => setTimeout(r, 150));
const open = (at, on) => openApp({ at, state: { activeWeek: on, monFirst: true, tab: 'plan', tubs: {}, weeks: {}, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], budget: 50 } } });
const batch = (app) => app.run('cookData(W()).rs.list.map((x) => x.recipe.id)');

test('cooked, emptied by hand and planned again: every meal in the new plan is still to cook', async () => {
  for (const [at, on] of [[`${THIS}T18:00`, THIS], ['2027-01-03T18:00', NEXT]]) {
    const app = await open(at, on); app.press('autoplan', { seed: '1' }); await wait(); assert.equal(app.S.activeWeek, on); const first = batch(app); assert.ok(first.length > 2); for (const id of first) app.press('cook-done', { id, on: '1' }); assert.equal(app.run('cookedAll(W())'), true);
    for (const [id, n] of Object.entries(app.week().portions)) for (let i = 0; i < n; i++) app.press('dec', { id }); assert.deepEqual(app.week().portions, {});
    app.press('go-tab', { to: 'plan' }); assert.match(app.page.view.innerHTML, /data-action="autoplan"/); app.press('autoplan', { seed: '1' }); await wait();
    assert.ok(batch(app).some((id) => first.includes(id)), 'a recipe comes up again'); assert.deepEqual(batch(app).filter((id) => app.week().cooked?.[id]), []); assert.equal(app.run('cookedAll(W())'), false);
  }
});
