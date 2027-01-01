// Recipes, with "Find more meal ideas" open: typing in "Search your recipes" filtered the ideas and left your own list as it was.
// app.js needs a browser, so the real app is run with a stand-in page (helpers/app-in-node.mjs). The page here is only the list of cards the screen is made of.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const cards = (html) => html.split('<div class="card').slice(1).map((innerHTML) => ({ innerHTML })), names = (c) => [...c.innerHTML.matchAll(/class="name">([^<]+)</g)].map((m) => m[1]);
async function recipes(ideasOpen) {
  const app = await openApp({ at: '2026-12-28T12:00', state: { tab: 'recipes', ideasOpen, library: ['tuna_pasta', 'bolognese', 'chilli'], settings: { onboarded: true, avoid: [] } } }), shown = cards(app.page.view.innerHTML);
  const box = (list) => ({ querySelector: () => list()[0] || null, querySelectorAll: () => list() }); Object.assign(app.page.view, box(() => shown));
  app.run('document').createElement = () => { let made = []; return { ...box(() => made), set innerHTML(v) { made = cards(v); } }; };
  return { shown, mine: () => names(shown[ideasOpen ? 1 : 0]), ideas: () => names(shown[0]), search: (value) => app.run('onInput')({ target: { value, dataset: { search: '' } } }) };
}

test('with meal ideas open, the search filters your recipes as well as the ideas', async () => {
  const { shown, mine, ideas, search } = await recipes(true); const own = mine().length, all = ideas().length; assert.ok(own > 1); search('tuna'); assert.equal(mine().length, 1); assert.match(mine()[0], /tuna/i);
  assert.ok(ideas().length < all && ideas().every((n) => /tuna/i.test(n))); assert.match(shown[2].innerHTML, /Back to Plan/); search(''); assert.equal(mine().length, own); assert.equal(ideas().length, all);
});
test('with them closed it works as it did', async () => { const { mine, search } = await recipes(false), own = mine().length; search('chilli'); assert.equal(mine().length, 1); search(''); assert.equal(mine().length, own); });
