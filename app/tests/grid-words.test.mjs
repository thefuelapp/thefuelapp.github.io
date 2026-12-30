// A cell in the week grid has room for about ten small letters on a phone (58px on a small iPhone). The words come from the real grid; whether a line may wrap is read from the styles.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { openApp } from './helpers/app-in-node.mjs';
test('an eaten meal and a skipped one say so without being cut', async () => {
  const none = { breakfast: null, lunch: null, dinner: null }, grid = Array.from({ length: 7 }, () => ({ ...none })); grid[0].dinner = 'tuna_pasta'; grid[4].dinner = 'out';
  const app = await openApp({ at: '2026-12-30T12:00', state: { monFirst: true, activeWeek: '2026-12-28', weeks: { '2026-12-28': { portions: { tuna_pasta: 1 }, grid, days: Array(7).fill(true), ticks: {}, cookDay: 0 } }, customRecipes: [], customIngredients: [], settings: { onboarded: true, avoid: [], budget: 30, weight: 80, goal: 'build', portion: 1, proteinTarget: 160, snackProtein: 24 }, tab: 'plan' } });
  app.S.tab = 'plan'; app.run('render()'); const html = app.page.view.innerHTML, tag = (cls) => html.match(new RegExp(`class="cell ${cls}"[^>]*>.*?<span class="ctag">([^<]+)`))?.[1];
  assert.ok(tag('past'), 'there is an eaten meal'); assert.ok(tag('past').length <= 10, tag('past')); assert.match(tag('past'), /eaten/);
  const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8'); assert.ok(tag('out'), 'there is a skipped meal'); assert.ok(tag('out').split(' ').every((w) => w.length <= 10)); assert.match(css, /\.grid2 \.cell\.out \.ctag \{ white-space: normal/);
});
