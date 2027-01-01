import test from 'node:test'; import assert from 'node:assert/strict';
import { shopSwitcher, switcherLine } from '../shop-switcher.js';
const shop = (s, weekly, o = {}) => ({ shop: s, weekly, comparable: weekly, lines: [{}], unpriced: [], notSold: [], ...o });
const totals = (list, chosen) => ({ ranked: list, byShop: Object.fromEntries(list.map((b) => [b.shop, b])), chosen: list.find((b) => b.shop === chosen) });
const T = (chosen = 'tesco') => totals([shop('aldi', 31.4), shop('asda', 33, { notSold: [{}, {}] }), shop('tesco', 35.5), shop('sainsburys', 36)], chosen);
const pills = (html) => [...html.matchAll(/<button.*?<\/button>/g)].map((m) => m[0]);

test('one pill a shop, with its week total, and only the chosen one pressed', () => {
  const p = pills(shopSwitcher(T())); assert.equal(p.length, 4);
  assert.match(p[0], /data-action="pick-shop" data-shop="aldi" aria-pressed="false"/); assert.match(p[0], /£31\.40/); assert.match(p[0], /Cheapest/); assert.match(p[1], /2 not sold/);
  assert.equal(p.filter((x) => x.includes('aria-pressed="true"')).length, 1); assert.match(p[2], /shoppill on.*tesco/);
});
test('the line under it', () => {
  assert.equal(switcherLine(T()), 'Shopping at Tesco · £4.10 more than Aldi'); assert.equal(switcherLine(T('aldi')), 'Shopping at Aldi · cheapest this week');
  assert.equal(switcherLine(T('aldi'), { checked: '2026-09-13', today: '2026-12-27' }), 'Shopping at Aldi · cheapest this week · prices checked 13 Sep');
  assert.equal(switcherLine(T('aldi'), { checked: '2026-12-20', today: '2026-12-27' }), 'Shopping at Aldi · cheapest this week');
});
test('a shop with something unpriced is never the cheapest', () => assert.equal(switcherLine(totals([shop('aldi', 20), shop('tesco', 10, { unpriced: [{}] })], 'aldi')), 'Shopping at Aldi · cheapest this week'));
test('the free version shows no other shop\'s price and does not say which is cheapest', () => {
  const html = shopSwitcher(T(), { locked: true, lockMark: '<i>lock</i>' }), p = pills(html);
  assert.equal((html.match(/£/g) || []).length, 1); assert.equal(p.filter((x) => x.includes('data-lock="compare"')).length, 3); assert.doesNotMatch(html, /Cheapest|cheapest|more than/);
  assert.deepEqual(p.map((x) => /data-shop="(\w+)"/.exec(x)[1]), ['aldi', 'asda', 'tesco', 'sainsburys']);
});
test('six shops, M&S written safely, and nothing at all without a basket', () => {
  const six = totals([...T().ranked, shop('waitrose', 40), shop('mands', 42)], 'mands'), html = shopSwitcher(six, { compact: true });
  assert.equal(pills(html).length, 6); assert.match(html, /M&amp;S/); assert.doesNotMatch(html, /M&S/); assert.equal(shopSwitcher({ chosen: null }), '');
});
