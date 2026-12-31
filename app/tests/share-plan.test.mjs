import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { planIdFrom, planLink, planPayload, readPlan, importPlan, planScreens } from '../share-plan.js';
const d = (breakfast = null, lunch = null, dinner = null) => ({ breakfast, lunch, dinner });
const week = () => ({ grid: [d('skyr_bowl', 'chilli', 'c_stew'), d('skyr_bowl', 'tub:chilli', 'out'), d(), d(null, 'chilli'), d(), d(), d(null, null, 'curry')], days: [true, true, true, true, true, true, true], cookDay: 6, snacks: { nuts: 7 },
  portions: { skyr_bowl: 2 }, pantry: { rice: true, SECRET_PANTRY: 500 }, extras: [{ id: 'SECRET_EXTRA', qty: 1 }], done: { total: 41.23 }, ticks: { 'aldi:SECRET_TICK': true }, shop: 'aldi' });
const stew = { id: 'c_stew', name: 'My stew', slots: ['dinner'], reheat: 'hob', fridgeDays: 3, freezer: true, cookMinutes: 40, equipment: ['hob'], ingredients: [{ id: 'beef', qty: 150 }, { id: 'c_bone_broth', qty: 100 }], method: ['Cook it.'], notes: 'SECRET_NOTE', source: 'SECRET_SOURCE', photo: 'x" onerror="alert(1)' };
const broth = { id: 'c_bone_broth', name: 'Bone broth', unit: 'ml', category: 'cupboard', store: 'cupboard', protein: 4, packs: [{ shop: 'any', name: 'SECRET_PACK', price: 9 }] };
const served = (payload, o = {}) => ({ ok: true, id: 'Ab3dEf7h', title: null, display_name: 'Sam', payload: JSON.parse(JSON.stringify(payload)), week_cost: 31.4, protein_day: 160, kcal_day: 2400, meals: 7, created_at: '2026-12-27T10:00:00+00:00', ...o });
const build = (w = week()) => planPayload(w, { recipes: [stew, { ...stew, id: 'c_unused', name: 'SECRET_UNUSED' }], ingredients: [broth], shop: 'aldi' });
const known = new Set(['skyr_bowl', 'chilli', 'curry', 'nuts', 'c_stew']);

test('the id in the address', () => { assert.equal(planIdFrom('?r=tt'), ''); assert.equal(planIdFrom('?plan=Ab3dEf7h&c=SAM'), 'Ab3dEf7h'); assert.equal(planIdFrom('?plan=abc'), null); assert.equal(planIdFrom('?plan=<script>'), null); });
test('the link, with a mate code when there is one', () => { assert.equal(planLink('Ab3dEf7h'), 'https://thefuelapp.github.io/app/?plan=Ab3dEf7h'); assert.equal(planLink('Ab3dEf7h', 'SAM123'), 'https://thefuelapp.github.io/app/?plan=Ab3dEf7h&c=SAM123'); });
test('the payload is the meals and nothing personal', () => {
  const p = build(), text = JSON.stringify(p);
  assert.deepEqual(Object.keys(p).sort(), ['cookDay', 'customIngredients', 'customRecipes', 'days', 'grid', 'portions', 'shop', 'snacks', 'v']);
  assert.doesNotMatch(text, /SECRET|41\.23|pantry|weight|spend|email|onerror/i); assert.deepEqual(p.portions, { skyr_bowl: 2, chilli: 2, c_stew: 1, curry: 1 }); assert.equal(p.customRecipes.length, 1); assert.equal('packs' in p.customIngredients[0], false);
});
test('an empty week has nothing to share, and a day that is off is left out', () => {
  assert.equal(planPayload({ grid: Array(7).fill(d()), days: [] }), null); assert.equal(planPayload({}), null);
  const w = week(); w.days[0] = false; const p = build(w); assert.deepEqual(p.grid[0], d()); assert.equal(p.portions.c_stew, undefined);
});
test('a payload over the limit loses the methods first, then is refused', () => {
  const many = Array.from({ length: 12 }, (_, i) => ({ ...stew, id: `c_r${i}`, method: Array(10).fill('x'.repeat(500)) })), w = week(); w.grid = Array.from({ length: 7 }, (_, i) => d(null, `c_r${i}`, `c_r${(i + 5) % 12}`));
  const p = planPayload(w, { recipes: many }); assert.ok(JSON.stringify(p).length < 20000); assert.deepEqual(p.customRecipes[0].method, []);
  assert.equal(planPayload(w, { recipes: many.map((r) => ({ ...r, ingredients: Array.from({ length: 40 }, (_, i) => ({ id: 'z'.repeat(80) + i, qty: 1 })) })) }), null);
});
test('share then import into an empty next week gives the same grid and portions', () => {
  const w = week(); w.grid[1].lunch = 'chilli'; const p = readPlan(served(build(w))), m = importPlan(p, { known });
  assert.deepEqual(m.grid, w.grid); assert.deepEqual(m.portions, { skyr_bowl: 2, chilli: 3, c_stew: 1, curry: 1 }); assert.deepEqual(m.days, w.days); assert.equal(m.cookDay, 6); assert.deepEqual(m.snacks, { nuts: 7 }); assert.equal(m.dropped, 0);
  assert.equal(p.cost, 31.4); assert.equal(p.date, '2026-12-27'); assert.equal(p.meals, 7);
});
test('someone else\'s freezer tub becomes a portion to cook', () => { const m = importPlan(readPlan(served(build())), { known }); assert.equal(m.grid[1].lunch, 'chilli'); assert.equal(m.portions.chilli, 3); });
test('recipes this app no longer has are dropped and counted once each', () => { const m = importPlan(readPlan(served(build())), { known: new Set(['skyr_bowl', 'curry']) }); assert.equal(m.dropped, 2); assert.equal(m.grid[0].lunch, null); assert.equal(m.portions.chilli, undefined); assert.deepEqual(m.snacks, {}); });
test('into this week: the days that have gone stay empty and the cook moves to today', () => { const m = importPlan(readPlan(served(build())), { known, from: 3 }); assert.deepEqual(m.grid[0], d()); assert.deepEqual(m.days, [false, false, false, true, true, true, true]); assert.equal(m.cookDay, 3); assert.deepEqual(m.portions, { chilli: 1, curry: 1 }); assert.deepEqual(m.recipes, []); });
test('a shared recipe never replaces one of yours with the same name', () => {
  const p = readPlan(served(build())), mine = { recipes: [{ ...stew, name: 'My own stew' }], foods: [{ ...broth, protein: 10 }] }, m = importPlan(p, { known, mine });
  assert.equal(m.grid[0].dinner, 'c_stew_Ab3dEf7h'); assert.equal(m.recipes[0].id, 'c_stew_Ab3dEf7h'); assert.ok(m.recipes[0].ingredients.some((x) => x.id === 'c_bone_broth_Ab3dEf7h')); assert.equal(m.foods[0].id, 'c_bone_broth_Ab3dEf7h');
  const again = importPlan(p, { known, mine: { recipes: importPlan(p, { known }).recipes, foods: importPlan(p, { known }).foods } }); assert.equal(again.grid[0].dinner, 'c_stew', 'importing the same week twice does not make copies');
});
test('a hostile payload is cut down to safe parts', () => {
  const bad = { v: 1, portions: {}, days: 'x', cookDay: 99, shop: 'constructor', snacks: { '"><img>': 3, nuts: 1e9 }, grid: [d('"><img src=x onerror=alert(1)>', { a: 1 }, 'chilli'), d('__proto__', 'c_evil', 'tub:<b>'), d(), d(), d(), d(), d()], pantry: { a: 1 },
    customRecipes: [{ id: 'chilli', name: 'Pretends to be ours', slots: ['dinner'] }, { id: 'c_evil', name: '<img src=x onerror=alert(1)>', slots: ['lunch', '<b>'], reheat: '"><b>', photo: '" onerror="alert(1)', cookMinutes: '<b>', ingredients: [{ id: '<b>', qty: 1 }, { id: 'rice', qty: '1e99' }] }, null, 'x'] };
  const p = readPlan(served(bad, { week_cost: '<b>', title: { a: 1 }, created_at: '<b>' })); assert.equal(p.cost, 0); assert.equal(p.title, ''); assert.equal(p.date, ''); assert.equal(p.shop, ''); assert.equal(p.cookDay, 6); assert.deepEqual(p.snacks, { nuts: 28 });
  assert.equal(p.grid[0].breakfast, null); assert.equal(p.grid[0].lunch, null); assert.equal(p.grid[1].dinner, null); assert.equal(p.recipes.length, 1); const [r] = p.recipes; assert.equal('photo' in r, false); assert.equal(r.reheat, 'microwave'); assert.equal(r.cookMinutes, 0); assert.deepEqual(r.slots, ['lunch']); assert.deepEqual(r.ingredients, [{ id: 'rice', qty: 20000 }]);
  const m = importPlan(p, { known }); assert.equal(m.grid[1].breakfast, null, '__proto__ is not a recipe'); assert.equal(Object.getPrototypeOf(m.portions), Object.prototype); assert.equal(m.recipes[0].source, 'a shared week');
});
test('the page a link opens warns about the snacks too, each recipe once', async (t) => {
  const page = {}, seen = [], had = [globalThis.document, globalThis.fetch]; t.after(() => { [globalThis.document, globalThis.fetch] = had; });
  const w = week(); w.grid[2].lunch = 'nuts'; globalThis.document = { getElementById: () => page }; globalThis.fetch = async () => ({ ok: true, text: async () => JSON.stringify(served(build(w))) }); // no request leaves the machine
  const screens = planScreens({ S: {}, esc: String, ic: () => '', photo: () => '', short: (r) => r.name, recipe: (id) => ({ id, name: id }), warn: (list) => { seen.push(...list.map((r) => r.id)); return list.some((r) => r.id === 'nuts') ? 'On your allergen list: nuts' : ''; } });
  await screens.openPlan('Ab3dEf7h'); assert.deepEqual([...seen].sort(), ['c_stew', 'chilli', 'curry', 'nuts', 'skyr_bowl']); assert.match(page.innerHTML, /<h1>[^<]*<\/h1>\s*<p class="labelnote">On your allergen list: nuts/, 'straight under the title: further down, the Import button covers it on a small phone');
  seen.length = 0; globalThis.fetch = async () => ({ ok: true, text: async () => JSON.stringify(served(build())) }); await screens.openPlan('Ab3dEf7h'); assert.ok(seen.includes('nuts'), 'nuts is only a snack here'); assert.match(page.innerHTML, /labelnote">On your allergen list: nuts/);
});
test('answers that are not a plan', () => { for (const raw of [null, {}, { ok: false }, served(null), served({ grid: [] }), served({ grid: Array(7).fill(d()) }), served(build(), { id: '<b>' })]) assert.equal(readPlan(raw), null); });
test('the front page sends a plan link into the app, with its codes, and leaves every other visit alone', () => {
  const js = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8').match(/<script>(\/\* a shared week.*?)<\/script>/s)[1];
  const go = (search) => { let to = ''; new Function('location', js)({ search, replace: (u) => { to = u; } }); return to; };
  assert.equal(go('?plan=abc'), '/app/?plan=abc'); assert.equal(go('?c=SAM&x=1&plan=abc&r=tt'), '/app/?plan=abc&r=tt&c=SAM'); assert.equal(go('?c=SAM'), ''); assert.equal(go(''), ''); assert.equal(go('?plan=//evil.com'), '/app/?plan=%2F%2Fevil.com');
});
test('the front page keeps a creator or friend code from its first moment, by the same rules as the app', async () => {
  const js = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8').slice(0, 5000).match(/<script>(\/\* a friend.*?)<\/script>/s)?.[1]; assert.ok(js, 'the script is in the first few lines, so it runs before there is anything to tap');
  const { captureAttribution } = await import('../growth.js'); const real = { location: globalThis.location, localStorage: globalThis.localStorage };
  const visit = (search, kept, run) => { const box = kept ? { 'fuel:attr': JSON.stringify(kept) } : {}; run(search, { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } }); const a = JSON.parse(box['fuel:attr'] || '{}'); return { src: a.src, code: a.code }; };
  let tap; const page = (search, localStorage) => new Function('location', 'localStorage', 'document', js)({ search }, localStorage, { addEventListener: (k, f) => { tap = f; } });
  const app = (search, localStorage) => { Object.defineProperty(globalThis, 'localStorage', { value: localStorage, configurable: true }); globalThis.location = { href: 'https://fuel.test/' + search }; captureAttribution(); };
  try { for (const [q, kept] of [['?c=SAMFIT&r=tt'], ['?c=sam-fit!'], ['?r=TikTok%20Ad'], ['?c=%3Cb%3E'], ['?c=NEW&r=ig', { src: '', code: 'OLD', at: 'x' }], ['?x=1'], ['']]) assert.deepEqual(visit(q, kept, page), visit(q, kept, app), q); }
  finally { for (const k in real) Object.defineProperty(globalThis, k, { value: real[k], configurable: true, writable: true }); }
  const click = (search, href, store) => { tap = null; page(search, store || { getItem: () => null, setItem() {} }); const a = { href, getAttribute: () => a.href, closest: () => a }; tap?.({ target: a }); return a.href; };
  assert.equal(click('?c=SAMFIT&r=tt', 'https://x/app/'), 'https://x/app/?r=tt&c=SAMFIT'); assert.equal(click('?c=SAMFIT', 'https://x/app/terms.html'), 'https://x/app/terms.html'); assert.equal(click('?c=SAMFIT', 'https://x/app/?c=SAMFIT'), 'https://x/app/?c=SAMFIT'); assert.equal(click('', 'https://x/app/'), 'https://x/app/');
  assert.equal(click('?c=SAMFIT', 'https://x/app/', { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }), 'https://x/app/?c=SAMFIT', 'the link still carries it when the phone keeps nothing');
});
test('the week in the address is asked for as soon as the file is here, once; a failed answer is an error, and "Try again" asks again', async (t) => {
  const had = [globalThis.location, globalThis.fetch]; t.after(() => { Object.defineProperty(globalThis, 'location', { value: had[0], configurable: true, writable: true }); globalThis.fetch = had[1]; }); let asked = [], up = true;
  globalThis.fetch = async (u, o) => { asked.push(JSON.parse(o.body).p_id); if (!up) throw new TypeError('no signal'); return { ok: true, text: async () => JSON.stringify(served(build())) }; };
  const open = async (search, k) => { asked = []; Object.defineProperty(globalThis, 'location', { value: { search, href: 'https://x/app/' + search }, configurable: true, writable: true }); return import(`../share-plan.js?${k}`); };
  const a = await open('?plan=Ab3dEf7h', 'a'); assert.deepEqual(asked, ['Ab3dEf7h'], 'before the app asks'); assert.ok(await a.fetchPlan('Ab3dEf7h')); assert.equal(asked.length, 1); assert.ok(await a.fetchPlan('Ab3dEf7h')); assert.equal(asked.length, 2, 'the early answer is used once');
  const b = await open('?plan=Ab3dEf7h', 'b'); await b.fetchPlan('Zz9yXw8v'); assert.deepEqual(asked, ['Ab3dEf7h', 'Zz9yXw8v'], 'another week is never answered with this one');
  up = false; const c = await open('?plan=Ab3dEf7h', 'c'); await assert.rejects(c.fetchPlan('Ab3dEf7h')); up = true; assert.ok(await c.fetchPlan('Ab3dEf7h'));
  for (const [q, k] of [['', 'd'], ['?plan=%3Cb%3E', 'e'], ['?c=JESS', 'f']]) { await open(q, k); assert.deepEqual(asked, [], q); }
});
