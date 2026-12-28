// Shared by the two autoplan test files. They are two files so that node runs them side by side: the week search is nearly all of the suite's time.
import fs from 'node:fs';
import * as P from '../../planner.js';
import { planWeek } from '../../autoplan.js';
const read = (f) => JSON.parse(fs.readFileSync(new URL('../../data/' + f, import.meta.url))).items;
export const ING = read('ingredients.json'), RAW = read('recipes.json');
export const ALL = [true, true, true, true, true, true, true];
const core = new Set(RAW.filter((r) => r.core).map((r) => r.id));
const choiceOf = (id) => { const it = ING.find((i) => i.id === id); return it?.choices?.length ? [it.choices[0]] : null; };
// budgetMs: the app stops searching after 1.6 s of real time. With that limit left on, these tests failed on a slow or busy machine with nothing
// wrong in the app. 30 s is far more than a full search needs, so the week is the same everywhere, and a search that never ends still stops.
export const run = (o) => planWeek({ P, ING, pool: o.pool || RAW.filter((r) => !r.slots.includes('snack') && (o.all || r.core)), core, days: o.days || ALL, cookDay: 6, kcal: P.kcalTargetFor(o.weight, o.goal), protein: P.proteinTargetFor(o.weight, o.goal), budget: o.budget, pantry: {}, choiceOf, seed: o.seed || 1, differentFrom: o.differentFrom || null, budgetMs: 30000 });
