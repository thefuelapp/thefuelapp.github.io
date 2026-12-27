import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { applyLivePrices, isStale, readPrice, shopChecked } from '../prices-live.js';
import * as P from '../planner.js';
const real = JSON.parse(fs.readFileSync(new URL('../data/ingredients.json', import.meta.url))).items;
const pack = (shop, name, size, price, checked = '2026-09-20') => ({ shop, name, size, price, checked });
const base = () => [{ id: 'penne', name: 'Penne', unit: 'g', packs: [pack('aldi', 'Penne 500g', 500, 1), pack('aldi', 'Penne 1kg', 1000, 1.8), pack('tesco', 'Tesco Penne 500g', 500, 1), pack('lidl', 'Penne 500g', 500, 0.9)] }, { id: 'rice', name: 'Rice', unit: 'g', packs: [] }];
const row = (o) => ({ id: 'penne', shop: 'aldi', pack: 'Penne 500g', size: 500, price: 1.1, checked: '2026-12-22', ...o });
const priceOf = (items, shop, name) => items[0].packs.find((p) => p.shop === shop && p.name === name);

test('a newer price within 25% replaces the bundled one, and nothing else moves', () => {
  const b = base(), { items, changed } = applyLivePrices(b, [row()]);
  assert.equal(changed, 1); assert.deepEqual(priceOf(items, 'aldi', 'Penne 500g'), pack('aldi', 'Penne 500g', 500, 1.1, '2026-12-22'));
  assert.equal(priceOf(items, 'aldi', 'Penne 1kg').price, 1.8); assert.equal(b[0].packs[0].price, 1, 'the bundle itself is not edited'); assert.equal(items[1], b[1]);
});
test('older, same-day, over-25% and nonsense rows are ignored', () => {
  for (const o of [{ checked: '2026-09-13' }, { checked: '2026-09-20' }, { price: 1.26 }, { price: 0.74 }, { price: 0 }, { price: -1 }, { price: 'x' }, { size: 0 }, { checked: 'soon' }, { checked: null }, { id: 'nope' }, { shop: 'spar' }, { pack: null }, { size: 400 }]) assert.equal(applyLivePrices(base(), [row(o)]).changed, 0, JSON.stringify(o));
  for (const bad of [null, undefined, {}, 'x', [null, 3, 'x']]) assert.equal(applyLivePrices(base(), bad).changed, 0);
  assert.equal(applyLivePrices(base(), [row({ price: 1.25 })]).changed, 1, 'exactly 25% is allowed');
});
test('a change of more than 25% needs the owner’s yes, and that yes covers later small moves only', () => {
  const at = (o) => priceOf(applyLivePrices(base(), [row(o)]).items, 'aldi', 'Penne 500g').price;
  assert.equal(at({ price: 1.6, approved: 1.6 }), 1.6, 'approved, up 60%'); assert.equal(at({ price: 0.5, approved: 0.5 }), 0.5, 'approved, down 50%');
  assert.equal(at({ price: 1.7, approved: 1.6 }), 1.7, 'a later automatic price near the approved one'); assert.equal(at({ price: 2.4, approved: 1.6 }), 1, 'too far from both'); assert.equal(at({ price: 1.1, approved: 1.6 }), 1.1, 'back near the bundled price');
  for (const approved of [undefined, null, 0, -1, 'yes', NaN]) assert.equal(at({ price: 1.6, approved }), 1, `not approved: ${approved}`);
  assert.equal(at({ price: 1.6, approved: 1.6, checked: '2026-09-01' }), 1, 'older than the bundle'); assert.equal(at({ price: 1.6, approved: 1.6, size: 400 }), 1, 'another pack size');
  assert.deepEqual(priceOf(applyLivePrices(base(), [row({ price: 1.6, approved: 1.6 })]).items, 'aldi', 'Penne 500g'), pack('aldi', 'Penne 500g', 500, 1.6, '2026-12-22'), 'nothing extra on the pack');
});
test('a renamed pack is found by shop and size when only one pack fits', () => {
  assert.equal(priceOf(applyLivePrices(base(), [row({ pack: 'Cucina Penne 500g' })]).items, 'aldi', 'Penne 500g').price, 1.1);
  const two = base(); two[0].packs.push(pack('aldi', 'Wholewheat Penne 500g', 500, 1)); assert.equal(applyLivePrices(two, [row({ pack: 'Cucina Penne 500g' })]).changed, 0, 'two packs of that size: no guess');
});
test('Lidl is left alone, and the four shops never gain a pack', () => {
  assert.equal(applyLivePrices(base(), [row({ shop: 'lidl', price: 0.95 })]).changed, 0);
  for (const shop of ['aldi', 'asda', 'tesco', 'sainsburys']) assert.equal(applyLivePrices(base(), [row({ shop, pack: 'New 750g', size: 750 })]).items[0].packs.length, 4);
});
test('approved Waitrose and M&S packs are added', () => {
  const { items } = applyLivePrices(base(), [row({ shop: 'mands', pack: 'M&S Penne 1kg', size: 1000, price: 1.35 }), row({ id: 'rice', shop: 'waitrose', pack: 'Essential Rice 1kg', size: 1000, price: 2 }), row({ id: 'nope', shop: 'mands' })]);
  assert.deepEqual(items[0].packs.at(-1), pack('mands', 'M&S Penne 1kg', 1000, 1.35, '2026-12-22')); assert.equal(items[1].packs.length, 1); assert.equal(items.length, 2);
});
test('with nothing from the server every basket is exactly the bundle', () => {
  const needs = Object.fromEntries(real.filter((i) => !i.hidden).map((i) => [i.id, i.unit === 'each' ? 3 : 700]));
  assert.equal(applyLivePrices(real, []).items.every((x, i) => x === real[i]), true);
  assert.deepEqual(P.compareShops(needs, applyLivePrices(real, []).items), P.compareShops(needs, real));
});
test('a new shop shows at 80% cover and hides below it', () => {
  const core = real.filter((i) => !i.staple && !i.hidden && !(i.choices || []).length), rows = (n) => core.slice(0, n).map((i) => ({ id: i.id, shop: 'mands', pack: 'M&S ' + i.name, size: 500, price: 2, checked: '2026-12-22' }));
  const enough = Math.ceil(core.length * P.SHOP_COVERAGE), four = ['aldi', 'asda', 'tesco', 'sainsburys'];
  assert.deepEqual([...P.offerShops(real)], four, 'as bundled');
  assert.deepEqual([...P.offerShops(applyLivePrices(real, rows(enough - 1)).items)], four);
  const items = applyLivePrices(real, rows(enough)).items; assert.deepEqual([...P.offerShops(items)], [...four, 'mands']);
  const b = P.compareShops({ [core[0].id]: 900 }, items); assert.equal(b.length, 5); assert.equal(b.find((x) => x.shop === 'mands').total, 4);
  assert.deepEqual([...P.offerShops(real)], four, 'and goes again');
});
test('stale after 30 days, per shop', () => {
  assert.equal(shopChecked(base(), 'aldi'), '2026-09-20'); assert.equal(shopChecked(base(), 'asda'), '');
  assert.equal(isStale('2026-09-20', '2026-10-20'), false); assert.equal(isStale('2026-09-20', '2026-10-21'), true); assert.equal(isStale('', '2026-10-21'), false);
});
test('readPrice', () => { assert.deepEqual(['1.45', '£1.45', ' £ 2 ', '1,45', '0', '-1', '200', '1.455', '1e2', 'abc', '', null].map(readPrice), [1.45, 1.45, 2, 1.45, null, null, null, null, null, null, null, null]); });
