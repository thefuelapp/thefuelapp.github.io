// Cook mode, "You need": it looked for one word per food ("basmati") that the steps often do not use ("rice"). 355 of 1,012 amounts were on no step at all, in 127 of 130 recipes.
// app.js needs a browser, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { openApp } from './helpers/app-in-node.mjs';
const RECIPES = JSON.parse(fs.readFileSync(new URL('../data/recipes.json', import.meta.url), 'utf8')).items;
const app = await openApp({ at: '2026-12-28T12:00', state: { settings: { onboarded: true } } });
/** what each step of a recipe lists: { need, also } in the words on the screen */
const steps = (id) => { const out = []; app.press('cm-open', { id }); for (;;) { const h = app.page.cookmode.innerHTML, line = (b) => h.match(new RegExp(`<p class="cm-need"><b>${b}</b> (.*?)</p>`))?.[1] || ''; out.push({ need: line('You need'), also: line('Also get out') }); if (!/data-action="cm-next"/.test(h)) break; app.press('cm-next'); } app.press('cm-close'); return out; };
const shown = (x) => app.run('esc')(x.name.replace(/\s*\([^)]*\)/g, '').toLowerCase());

test('every food in every recipe is on a step, with its amount', () => {
  const missing = []; for (const r of RECIPES) { const text = steps(r.id).flatMap((s) => [s.need, s.also]).join(' · ').split(' · '); for (const x of app.run(`P.scaleIngredients(recById('${r.id}'), 1, ING())`)) if (!text.includes(`${app.run('P').fmtQty(x.qty, x.unit)} ${shown(x)}`)) missing.push(`${r.id}: ${x.name}`); }
  assert.deepEqual(missing, []);
});
test('a food is on the step that uses it, by whatever word the step has for it', () => {
  const [fry] = steps('egg_fried_rice'); for (const food of [/basmati rice/, /soy sauce/, /eggs/, /garlic paste/]) assert.match(fry.need, food); // "add rice and soy"
  assert.match(fry.also, /mixed vegetables/); // "the veg"
  const [pasta, sauce, mix] = steps('tuna_pasta'); assert.match(pasta.need, /penne/); assert.match(sauce.need, /chopped tomatoes/); assert.match(mix.need, /tuna/); assert.doesNotMatch(mix.need, /cottage/, '"cheese grated on top" is not the cottage cheese');
});
test('whole words only, and what no step names is said once, at the start', () => {
  const [first, ...rest] = steps('tuna_pasta'); assert.doesNotMatch(first.need, /oil/, '"Boil the penne" is not oil'); assert.match(first.also, /mature cheddar/); for (const s of rest) assert.equal(s.also, '');
});
