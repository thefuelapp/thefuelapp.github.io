// "Plan my week for me" (autoplan.js) when something is asked of it: a part week, foods left out, a different week from the one shown.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, RAW } from './helpers/plan-week.mjs';

test('a part week (Thursday on) fills only the days left', () => {
  const days = [false, false, false, true, true, true, true];
  const r = run({ goal: 'build', weight: 85, budget: 40, days });
  assert.ok(r && r.ok);
  assert.equal(Object.values(r.portions).reduce((t, n) => t + n, 0), 12);
});
test('respects what someone does not eat (the pool it is given)', () => {
  const noFish = RAW.filter((r) => r.core && !r.slots.includes('snack') && !r.ingredients.some((x) => ['tuna', 'salmon', 'prawns'].includes(x.id)));
  const r = run({ goal: 'build', weight: 85, budget: 45, pool: noFish, seed: 3 });
  assert.ok(r);
  for (const id of Object.keys(r.portions)) assert.ok(noFish.some((x) => x.id === id), id);
});
test('"Try another week" steers away from the week shown', () => {
  // The same search twice, so the only thing that can change the answer is differentFrom.
  const search = { goal: 'lose', weight: 72, budget: 30 };
  const a = run(search), b = run({ ...search, differentFrom: a.portions });
  assert.ok(a.ok && b.ok, JSON.stringify([a.problems, b.problems]));
  assert.notDeepEqual(a.portions, b.portions);
});
