// Words for the people who make FU£L do not belong on a customer's screen. The New ingredient form said a price is missing "until Claude adds a price"; nobody was going to.
// app.js needs a browser, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const MON = '2026-12-28', grid = Array.from({ length: 7 }, () => ({ breakfast: null, lunch: null, dinner: 'c_bowl' }));
const app = await openApp({ at: `${MON}T12:00`, state: { monFirst: true, activeWeek: MON, weeks: { [MON]: { grid, portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [] } }, library: ['c_bowl'],
  customRecipes: [{ id: 'c_bowl', name: 'Bowl', slots: ['dinner'], cookMinutes: 20, reheat: 'hob', source: 'yours', notes: '', ingredients: [{ id: 'c_seitan', qty: 150 }, { id: 'basmati', qty: 75 }], method: ['Fry.'] }], customIngredients: [{ id: 'c_seitan', name: 'Seitan', unit: 'g', protein: 25, category: 'protein', store: 'fridge', packs: [] }], inbox: [{ url: 'https://example.com/reel', note: '', added: '2026-12-01' }], settings: { onboarded: true } } });
app.page['ing-row-t'] = { content: { cloneNode: () => ({}) } }; app.page['ing-rows'] = { appendChild() {} }; app.press('add-recipe'); app.page['sheet-inner'].childNodes = []; // the sheet that is open, which a half-typed recipe is put aside from
const sheet = () => app.page['sheet-inner'].innerHTML;

test('the New ingredient form says what really happens to a food with no price', () => {
  app.press('new-ingredient'); assert.match(sheet(), /New ingredient/); assert.doesNotMatch(sheet(), /claude/i); assert.match(sheet(), /no price/i); assert.match(sheet(), /left out of the total/i);
  app.press('go-tab', { to: 'shop' }); assert.match(app.page.view.innerHTML, /No [\w' ]+ price on file for: [^<]*Seitan/); // and so it is on Shop
});
test('no screen or sheet names Claude', () => {
  for (const to of ['home', 'plan', 'shop', 'cook', 'more', 'recipes', 'pantry', 'settings', 'lockin']) { app.press('go-tab', { to }); assert.doesNotMatch(app.page.view.innerHTML, /claude/i, to); }
  for (const a of ['add-recipe', 'account', 'cookday-sheet']) { app.press(a); assert.doesNotMatch(sheet(), /claude/i, a); } for (const kind of ['milk', 'avoid', 'allergens', 'targets', 'goal', 'weight', 'budget']) { app.press('set-sheet', { sheet: kind }); assert.doesNotMatch(sheet(), /claude/i, kind); }
});
