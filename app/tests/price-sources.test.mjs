// The January 2027 price check: every price that was read again has its page, its day and the price before it in tools/prices/sources.json; every other pack keeps its old price and its old day.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { openApp } from './helpers/app-in-node.mjs';
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url))), ING = read('../data/ingredients.json'), SRC = read('../../tools/prices/sources.json'), HOME = { aldi: 'www.aldi.co.uk', asda: 'www.asda.com' };
const packs = ING.items.flatMap((i) => i.packs.map((p) => [`${p.shop}: ${i.id}: ${p.name}`, p])), by = new Map(packs), SHOPS = ['aldi', 'asda', 'tesco', 'sainsburys'];
test('every price read again matches its source, and came from the right place', () => {
  assert.ok(Object.keys(SRC).length > 450); for (const [k, s] of Object.entries(SRC)) { const p = by.get(k), shop = k.split(':')[0]; assert.ok(p, k); assert.equal(p.price, s.price, k); assert.equal(p.checked, s.read, k); assert.equal(new URL(s.url).host, HOME[shop], k); assert.match(s.read, /^2027-01-/, k); assert.ok(s.was.price > 0 && s.was.read < s.read, k); }
});
test('nothing says it was checked in January unless it has a source', () => { for (const [k, p] of packs) if (SHOPS.includes(p.shop) && p.checked >= '2027-01-01') assert.ok(SRC[k], k); });
test('no price jumped past belief', () => { for (const [k, s] of Object.entries(SRC)) { const x = s.price / s.was.price; assert.ok(x > 0.5 && (x < 1.75 || s.price - s.was.price < 0.5), `${k}: £${s.was.price} → £${s.price}`); } });
test('no price comes from a price comparison site (Trolley.co.uk does not allow automated reading), and Shop shows the oldest day on the list, not only the newest', async () => {
  assert.doesNotMatch(JSON.stringify([ING.checkedNote, SRC]), /trolley\.co/i); const a = await openApp({ at: '2027-01-04T12:00', state: { settings: { onboarded: true, weight: 80, goal: 'lean', kcalTarget: 2500, proteinTarget: 150, avoid: [], budget: 50 } } }); a.week().portions = { tuna_pasta: 4, chilli: 4, eggs_toast: 5 }; a.week().shop = 'aldi'; a.run('relayout(W())');
  const days = a.run('(() => { const T = shopTotals(W()); return listDates(T, T.chosen).filter(Boolean).sort(); })()'), foot = a.run('renderShop()').match(/Prices checked ([^<.]*)/)[1]; assert.ok(days[0] < '2027-01-01' && days.at(-1) >= '2027-01-01', String(days)); assert.match(foot, /Sep/); assert.match(foot, /Jan/); assert.match(foot, /older ones may be out of date/);
});
