// "Plan my week for me" (autoplan.js): the week it picks must be full, on target, within budget and priced, for typical students.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../planner.js';
import { run } from './helpers/plan-week.mjs';

for (const c of [{ goal: 'build', weight: 85, budget: 40 }, { goal: 'lose', weight: 70, budget: 30 }, { goal: 'build', weight: 95, budget: 50 }, { goal: 'eatwell', weight: 65, budget: 30, all: true }]) {
  test(`a full week for ${c.weight} kg, ${c.goal}, £${c.budget}`, () => {
    const r = run(c);
    assert.ok(r && r.ok, `no week passed: ${JSON.stringify(r?.problems)}`);
    const counts = Object.values(r.portions).reduce((t, n) => t + n, 0);
    assert.equal(counts, 21, '21 meals');
    assert.ok(r.weekly <= c.budget + 1e-9, `food £${r.weekly} over £${c.budget}`);
    assert.ok(r.protein >= P.proteinTargetFor(c.weight, c.goal), 'protein on target');
    for (const n of Object.values(r.portions)) assert.ok(n >= 2, 'nothing cooked for one portion (breakfasts can be 3 or 4)');
  });
}
