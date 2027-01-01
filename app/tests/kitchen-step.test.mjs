// v112: "What's in your kitchen?" in set-up, and recipes where any one of two things will do.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as M from '../memory.js'; import { openApp } from './helpers/app-in-node.mjs'; import { RAW } from './helpers/plan-week.mjs';
const rec = (id) => RAW.find((r) => r.id === id), needs = (id, kit) => M.needsText(M.missingKit(rec(id), kit)), AT = '2027-01-04T12:00';
test('"air-fry or bake" needs one of the two, not both', () => {
  assert.equal(needs('jacket_sp_tuna', ['oven']), ''); assert.equal(needs('jacket_sp_tuna', ['air-fryer']), ''); assert.equal(needs('jacket_sp_tuna', ['hob']), 'Needs an oven or an air fryer'); assert.equal(needs('pb_chicken_wrap', ['hob']), '');
  assert.equal(needs('kbbq_chicken', ['hob', 'oven']), ''); assert.equal(needs('kbbq_chicken', ['air-fryer']), 'Needs a hob'); assert.equal(needs('kbbq_chicken', []), 'Needs a hob and an oven or an air fryer'); assert.equal(needs('beef_enchiladas', ['hob']), 'Needs an oven');
  assert.equal(M.kitText(rec('kbbq_chicken')), 'hob, oven or air fryer'); assert.equal(M.kitText(rec('chilli')), 'hob'); assert.equal(M.kitText({}), '');
});
test('the choice is always between things on the recipe\'s own list, and boiled rice, pasta or noodles always means a hob', () => {
  for (const r of RAW) { if (r.either) { assert.ok(r.either.length > 1, r.id); for (const e of r.either) assert.ok(r.equipment.includes(e), r.id); }
    if (r.ingredients.some((i) => /basmati|penne|noodles/.test(i.id)) && r.id !== 'oven_chicken_biryani') assert.ok(r.equipment.includes('hob') && !(r.either || []).includes('hob'), r.id); } // the biryani's rice cooks in the oven
});
test('set-up: everything is ticked, a tap unticks, and it is the same answer as Settings', async () => {
  const a = await openApp({ at: AT }), html = () => a.page.intro.innerHTML; a.press('intro-start'); a.run('introStep(STEP.avoid)'); a.press('intro-next'); assert.match(html(), /What's in your kitchen\?/); assert.equal((html().match(/opt kit on/g) || []).length, M.KIT.length); assert.equal(a.S.settings.kit, undefined, 'looking at it saves nothing');
  const all = a.run('fitsKit()'); a.press('intro-kit', { id: 'oven' }); a.press('intro-kit', { id: 'slow cooker' }); assert.deepEqual(a.saved().settings.kit, ['hob', 'microwave', 'air-fryer']); assert.ok(a.run('fitsKit()') < all);
  assert.match(a.run("settingsSheet('kit')"), /gr opt " data-action="kit" data-id="oven"/); a.press('intro-next'); assert.match(html(), /You're set/); a.press('intro-back'); assert.equal((html().match(/opt kit on/g) || []).length, 3);
  for (const k of ['hob', 'microwave', 'air-fryer']) a.press('intro-kit', { id: k }); a.run('introStep(STEP.avoid)'); a.press('intro-next'); assert.match(html(), /meals fit|None of our meals fit/); for (const k of M.KIT) a.press('intro-kit', { id: k }); assert.equal(a.S.settings.kit, undefined, 'all ticked again is "everything"');
});
test('the week uses only the kit they have', async () => {
  for (const kit of [['hob', 'microwave'], ['oven', 'air-fryer', 'hob']]) { const a = await openApp({ at: AT, state: { settings: { onboarded: true, weight: 75, goal: 'lean', kcalTarget: 2300, proteinTarget: 130, avoid: [], budget: 50, kit } } });
    a.press('autoplan'); await new Promise((r) => setTimeout(r, 3500)); const ids = Object.keys(a.week().portions); assert.ok(ids.length >= 4); for (const id of ids) assert.deepEqual(M.missingKit(rec(id), kit), [], `${id} with ${kit}`); }
});
