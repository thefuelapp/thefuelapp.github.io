// Someone new copies a shared week first and says what they do not eat afterwards, in set-up. The real app.js, run through helpers/open-app.mjs.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/open-app.mjs';

const tap = (a, dataset) => a.run('onAction')({ target: { closest: () => ({ dataset, closest: () => null, classList: { toggle() {} } }) }, preventDefault() {} });
const day = () => ({ breakfast: 'eggs_toast', lunch: 'tuna_pasta', dinner: 'bolognese' }), week = () => ({ grid: Array.from({ length: 7 }, day), days: Array(7).fill(true), cookDay: 6, portions: { eggs_toast: 7, tuna_pasta: 7, bolognese: 7 }, snacks: {}, recipes: [], foods: [], dropped: 0 });
const pages = (a) => Object.fromEntries(['renderHome', 'renderPlan', 'renderShop'].map((p) => [p, a.run(p)()]));

test('a week copied before set-up: Home, Plan and Shop all say which meals have a food ticked afterwards', async () => {
  const a = await openApp({}); a.run('putSharedWeek')(a.S.nextMon, week(), 'Next week'); a.S.settings.onboarded = false; a.S.setupFirst = true;
  for (const [name, html] of Object.entries(pages(a))) assert.doesNotMatch(html, /Still in your plan/, name);
  for (const id of ['fish', 'eggs']) tap(a, { action: 'intro-avoid', id }); tap(a, { action: 'intro-done' }); assert.equal(a.S.weeks[a.S.nextMon].portions.tuna_pasta, 7, 'the week itself is kept as it was');
  for (const [name, html] of Object.entries(pages(a))) assert.match(html, /Still in your plan.*Next week:<\/b> Eggs on toast · Tuna pasta[^·]*They have something you do not eat/s, name);
  a.run('takeOutClashes')(); assert.deepEqual(a.S.weeks[a.S.nextMon].portions, { bolognese: 7 });
  for (const [name, html] of Object.entries(pages(a))) assert.doesNotMatch(html, /Still in your plan/, name);
});
