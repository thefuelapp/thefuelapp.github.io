// v112: "What do you like?" in set-up, and what it does to the week.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as M from '../memory.js'; import * as P from '../planner.js'; import { planWeek } from '../autoplan.js'; import { openApp } from './helpers/app-in-node.mjs'; import { ING, RAW, ALL } from './helpers/plan-week.mjs';
const by = Object.fromEntries(ING.map((i) => [i.id, i])), core = new Set(RAW.filter((r) => r.core).map((r) => r.id)), rec = (id) => RAW.find((r) => r.id === id), main = (r) => r.slots.some((s) => s === 'lunch' || s === 'dinner') && !r.slots.includes('breakfast') && !r.slots.includes('snack');
const favour = (likes) => Object.fromEntries(RAW.map((r) => [r.id, M.likeScore(r, likes, by)]));
const week = (likes, o = {}) => planWeek({ P, ING, pool: (o.pool || RAW).filter((r) => !r.slots.includes('snack')), core, favour: favour(likes), days: ALL, cookDay: 6, kcal: 2500, protein: o.protein || 160, budget: o.budget || 45, pantry: {}, choiceOf: (id) => (by[id]?.choices?.length ? [by[id].choices[0]] : null), seed: 1, budgetMs: 30000 });
const count = (w, key) => Object.entries(w.portions).filter(([id]) => main(rec(id)) && M.isLiked(rec(id), key, by)).reduce((t, [, n]) => t + n, 0);

test('every choice has meals behind it and a photo the app already has', () => {
  for (const [k, l] of Object.entries(M.LIKES)) { assert.ok(RAW.filter((r) => main(r) && M.isLiked(r, k, by)).length >= 4, k); if (l.photo) assert.ok(fs.existsSync(new URL(`../img/meals/${l.photo}.jpg`, import.meta.url)), l.photo); for (const id of l.ids || []) assert.ok(by[id], `${k}: ${id}`); }
});
test('a protein counts only when it carries the meal', () => {
  assert.ok(M.isLiked(rec('egg_fried_rice'), 'eggs', by)); assert.ok(!M.isLiked(rec('chicken_fried_rice'), 'eggs', by)); assert.ok(M.isLiked(rec('chilli'), 'beef', by)); assert.ok(!M.isLiked(rec('three_bean_chilli'), 'beef', by));
});
test('a cuisine and a protein together score higher than one of them', () => {
  assert.equal(M.likeScore(rec('fajitas'), ['mexican', 'chicken'], by), 1); assert.equal(M.likeScore(rec('chilli'), ['mexican', 'chicken'], by), 0.5); assert.equal(M.likeScore(rec('bolognese'), ['mexican', 'chicken'], by), 0); assert.equal(M.likeScore(rec('chilli'), ['mexican'], by), 1); assert.equal(M.likeScore(rec('chilli'), [], by), 0);
});
test('liked food fills much of the week, and budget and protein still hold', () => {
  for (const [k, least] of [['mexican', 7], ['curry', 6], ['fakeaway', 6], ['mediterranean', 3], ['fish', 6]]) {
    const none = week([]), w = week([k]); assert.ok(w.ok, k); assert.ok(w.weekly <= 45, `${k} £${w.weekly}`); assert.ok(w.protein >= 160, k); assert.ok(count(w, k) >= least, `${k}: ${count(w, k)}`); if (count(none, k) < 6) assert.ok(count(w, k) > count(none, k), `${k}: no more than without asking`); }
});
test('a tight budget beats a favourite', () => { const w = week(['fish', 'curry'], { budget: 28 }); assert.ok(w.ok); assert.ok(w.weekly <= 28, `£${w.weekly}`); });
test('liking something they also do not eat never brings it back', async () => {
  const a = await openApp({ at: '2027-01-04T12:00', state: { settings: { onboarded: true, weight: 80, goal: 'build', kcalTarget: 2500, proteinTarget: 150, avoid: ['beef', 'fish'], avoidText: ['mushrooms'], budget: 50, likes: ['beef', 'fish', 'italian'] } } });
  assert.deepEqual(a.run("RAW().filter((r) => canSuggest(r) && (M.isLiked(r, 'beef', Object.fromEntries(ING().map((i) => [i.id, i]))) || r.ingredients.some((i) => ['tuna', 'mushrooms'].includes(i.id)))).map((r) => r.id)"), []);
  a.press('autoplan'); await new Promise((r) => setTimeout(r, 4500)); const ids = Object.keys(a.week().portions); assert.ok(ids.length >= 4); for (const id of ids) assert.ok(!rec(id).ingredients.some((i) => /beef|tuna|salmon|prawn|mushroom/.test(i.id)), id);
  assert.ok(ids.some((id) => rec(id).tags.includes('italian')), 'the like that is left still counts'); assert.match(a.page['sheet-inner'].innerHTML, /lunches and dinners are food you said you like/);
});
test('set-up asks after the budget, one tap each, and it can be skipped or changed in Settings', async () => {
  const a = await openApp({ at: '2027-01-04T12:00' }), html = () => a.page.intro.innerHTML; a.press('intro-start'); a.run('introStep(STEP.budget)'); a.press('intro-budget', { budget: 40 }); assert.match(html(), /What do you like\?/); assert.match(html(), /Surprise me/);
  a.press('intro-like', { id: 'mexican' }); a.press('intro-like', { id: 'chicken' }); a.press('intro-like', { id: 'mexican' }); assert.deepEqual(a.S.settings.likes, ['chicken']); a.press('intro-next'); assert.match(html(), /Anything you don't eat/); a.press('intro-back'); assert.match(html(), /opt like  on" data-action="intro-like" data-id="chicken"/);
  a.press('like', { id: 'chicken' }); assert.equal(a.saved().settings.likes, undefined); assert.match(a.run('renderSettings()'), /Food you like/); assert.match(a.run("settingsSheet('likes')"), /data-action="like" data-id="curry"/);
});
test('a saved copy can only hold real choices', async () => { const a = await openApp({ at: '2027-01-04T12:00', state: { settings: { onboarded: true, avoid: [], likes: ['curry', '<b>', 7, 'curry'] } } }); assert.deepEqual(a.S.settings.likes, ['curry']); const b = await openApp({ at: '2027-01-04T12:00', state: { settings: { onboarded: true, avoid: [], likes: 'curry' } } }); assert.deepEqual(b.S.settings.likes, []); });
test('fakeaways are dishes a takeaway sells, made from our own recipes', () => { const f = RAW.filter((r) => r.tags.includes('fakeaway')); assert.ok(f.length >= 20); for (const r of f) assert.match(r.name, /fried rice|noodle|satay|KBBQ|broccoli rice|curry|tikka|keema|biryani|fajita|burrito|quesadilla|burger|shawarma|BBQ/i, r.id); });
