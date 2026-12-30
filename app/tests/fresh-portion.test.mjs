// A meal made fresh is cooked one portion at a time. Its page says so, but Start cooking used the whole week: eggs on toast asked for 31.5 eggs.
// app.js needs a browser, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const E = 'eggs_toast', T = 'tuna_pasta', MON = '2026-12-28';
const open = (more = {}) => { const grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: E, lunch: i < 3 ? T : null, dinner: null })); return openApp({ at: `${MON}T12:00`, state: { activeWeek: MON, monFirst: true, tab: 'cook', tubs: {}, weeks: { [MON]: { grid, portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [] } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [] }, ...more } }); };
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const steps = (app, id) => { app.press('cook-view', { id }); const page = plain(app.page.view.innerHTML); app.press('cm-open', { id }); let all = ''; for (let i = 0; i < 12; i++) { const s = plain(app.page.cookmode.innerHTML); all += s; if (/ Done /.test(s)) break; app.press('cm-next'); } return { page, all }; };

test('a quick breakfast on every day is cooked one portion at a time, as its page says', async () => {
  const app = await open(), { page, all } = steps(app, E); assert.match(page, /Get out, for each portion/); assert.match(all, / 1 portion /); assert.doesNotMatch(all, /\d portions/);
  const eggs = page.match(/Eggs ([\d.]+)/)[1]; assert.match(all, new RegExp(`You need [^S]*\\b${eggs.replace('.', '\\.')} eggs`));
});
test('so is a batch recipe set to "Make fresh each time"', async () => { const { page, all } = steps(await open({ freshDefault: { [T]: true } }), T); assert.match(page, /for each portion/); assert.match(all, / 1 portion /); assert.doesNotMatch(all, /\d portions|Box it up/); });
test('a batch still cooks the whole batch', async () => { const { page, all } = steps(await open(), T); assert.match(page, /Get out, for 3/); assert.match(all, / 3 portions /); });
