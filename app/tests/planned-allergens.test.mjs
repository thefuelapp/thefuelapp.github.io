// A planned meal with one of your allergens says so wherever you see it: Plan (the box from still-planned), Home, Cook, its own page on Cook, and the recipe.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/open-app.mjs';

async function week(allergens) {
  const a = await openApp({ tab: 'home', seenVersion: 'v110', settings: { onboarded: true, avoid: [], allergens } }), w = a.S.weeks[a.S.nextMon]; a.S.activeWeek = a.S.nextMon;
  w.grid[0].lunch = 'tuna_pasta'; w.grid[1].lunch = 'chicken_curry'; w.grid[0].breakfast = 'eggs_toast'; w.snacks = { snack_protein_yogurt: 1 }; a.run('portionsFromGrid')(w); return a;
}
const near = (html, name, words) => { const at = html.indexOf(name, html.indexOf('class="mt-name">' + name) + 1); return new RegExp(words).test(html.slice(at, at + 220)); }; // said beside that meal, not somewhere else on the page
test('Home and Cook mark the meals with your allergens, and only those', async () => {
  const a = await week(['fish', 'milk']), name = (id) => a.run('recById')(id).name.replace(/&/g, '&amp;'), tuna = name('tuna_pasta'), home = a.run('renderHome()'), cook = a.run('renderCook()');
  assert.ok(a.run('flagged')(a.run('recById')('tuna_pasta')).includes('fish')); assert.deepEqual(a.run('flagged')(a.run('recById')('chicken_curry')), []);
  assert.ok(near(home, tuna, 'has [a-z, ]*fish'), 'Home'); assert.ok(near(cook, tuna, 'has [a-z, ]*fish'), 'Cook'); assert.match(cook, /High-protein yogurt[^]{0,200}has milk/i, 'a snack on Cook');
  assert.ok(!near(home, name('chicken_curry'), 'has [a-z, ]*(fish|milk)')); assert.ok(!near(cook, name('chicken_curry'), 'has [a-z, ]*(fish|milk)'));
});
test('its page on Cook and the recipe say it before the amounts', async () => {
  const a = await week(['fish']); a.run('cookView = "tuna_pasta"'); const page = a.run('renderCook()'), sheet = a.run('recipeDetail(recById("tuna_pasta"))');
  for (const [html, amounts] of [[page, 'Get out'], [sheet, 'Per portion']]) { assert.match(html, /<div class="warn-box"><b>Has fish\.<\/b>/); assert.ok(html.indexOf('Has fish') < html.indexOf(amounts)); }
  a.run('cookView = null'); assert.doesNotMatch(a.run('recipeDetail(recById("chicken_curry"))'), /warn-box/);
});
test('no allergens picked, nothing said', async () => {
  const a = await week([]); assert.doesNotMatch(a.run('renderHome()') + a.run('renderCook()') + a.run('recipeDetail(recById("tuna_pasta"))'), /has fish/i);
});
