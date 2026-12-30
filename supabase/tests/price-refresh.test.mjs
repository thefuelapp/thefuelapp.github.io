// Tests the weekly price refresh (supabase/functions/price-refresh/lib.mjs) against made-up shop answers. No live calls, no database.
// Run:  node supabase/tests/price-refresh.test.mjs
import { PARSE, sizeOf, packSize, matchPack, decide, refusal, runSlice, ORDER } from '../functions/price-refresh/lib.mjs';
let ok = 0, bad = 0; const expect = (name, cond, got) => { if (cond) ok++; else { bad++; console.log('FAIL', name, JSON.stringify(got)); } };
const eq = (name, a, b) => expect(name, JSON.stringify(a) === JSON.stringify(b), a);

// ---- sizes
eq('1kg', sizeOf('Tesco Penne 1Kg'), { size: 1000, unit: 'g', count: null });
eq('4x145g', sizeOf('Tuna 4x145g'), { size: 580, unit: 'g', count: 4 });
eq('pints', sizeOf('Semi Skimmed Milk 4 Pints'), { size: 2272, unit: 'ml', count: null });
eq('6 pack', sizeOf('Free Range Eggs 6 Pack').count, 6);
eq('each from weight', packSize({ size: 454, unit: 'g', count: null }, 'each', 'sausages'), 8);

// ---- each shop's answer
const hit = (NAME, PRICE, extra = {}) => ({ NAME, BRAND: 'ASDA', STATUS: 'A', DISPLAY_ONLINE: true, PRICES: { EN: { PRICE } }, ...extra });
const asda = (...hits) => ({ status: 200, body: JSON.stringify({ hits }) });
eq('asda', PARSE.asda(asda(hit('Penne 500g', 0.71), hit('Gone 1kg', 1, { STATUS: 'I' }), hit('Penne', 0.8, { PACK_SIZE: '1KG' })).body).map((p) => [p.name, p.price, p.size, p.own]), [['ASDA Penne 500g', 0.71, 500, true], ['ASDA Penne 1kg', 0.8, 1000, true]]);
eq('sainsburys', PARSE.sainsburys(JSON.stringify({ products: [{ name: "Sainsbury's Penne 500g", retail_price: { price: 0.75 } }, { name: 'No price' }] })).map((p) => [p.name, p.price, p.own]), [["Sainsbury's Penne 500g", 0.75, true]]);
const tile = '<div class="product-tile" id="a"><a class="product-tile__link"><p>CUCINA</p><p>Penne Pasta</p><p>500 G</p><span>£0.82/KG</span><span>£0.41</span></a></div>';
eq('aldi', PARSE.aldi('<main>' + tile + tile.replace('0.41', '0.55') + '</main>').map((p) => [p.name, p.price, p.size, p.own]), [['Cucina Penne Pasta 500g', 0.41, 500, true], ['Cucina Penne Pasta 500g', 0.55, 500, true]]);
eq('tesco', PARSE.tesco('<ul><li><a href="/groceries/en-GB/products/1">Tesco Penne Pasta 500G</a><p>£0.75</p><p>£1.50/kg</p></li><li>£1 menu</li></ul>').map((p) => [p.name, p.price]), [['Tesco Penne Pasta 500G', 0.75]]);
const page = (o) => ({ status: 200, body: '<script type="application/ld+json">' + JSON.stringify({ '@type': 'Product', name: 'M&S Penne Pasta', brand: 'M&S', size: '1kg', offers: { price: '1.35', priceCurrency: 'GBP', availability: 'https://schema.org/InStock' }, ...o }) + '</script>' });
eq('mands', PARSE.mands(page().body).map((p) => [p.name, p.price, p.size]), [['M&S Penne Pasta 1kg', 1.35, 1000]]);
eq('another Ocado brand is not M&S', PARSE.mands(page({ brand: 'Barilla' }).body), []);
eq('refusals', [refusal(403, 'x'), refusal(429, 'x'), refusal(202, ''), refusal(200, ''), refusal(200, '<h1>Access Denied</h1>'), refusal(200, '{"hits":[]}')], ['HTTP 403', 'HTTP 429', 'HTTP 202', 'an empty page', 'a block page', '']);

// ---- matching: refresh.py's rules, no looser
const prod = (name, price, own = true) => ({ name, price, own, ...sizeOf(name) }), pack = { name: 'ASDA Penne 500g', size: 500, price: 0.7 };
const how = (list, p = pack) => { const r = matchPack(p, list, 'g', 'penne'); return r.how || (r.ambiguous ? 'ambiguous' : 'none'); };
eq('same words', how([prod('ASDA Penne 500g', 0.71), prod('ASDA Penne 1kg', 1.2)]), 'exact');
eq('old words all in the new name', how([prod('ASDA Dried Italian Penne 500g', 0.71)]), 'subset');
eq('another size is not a match', how([prod('ASDA Penne 1kg', 0.7)]), 'none');
eq('another brand is not a match', how([prod('Napolina Penne 500g', 0.7, false)]), 'none');
eq('missing words are not a match', how([prod('ASDA Pasta 500g', 0.7)]), 'none');
eq('two equally likely', how([prod('ASDA Italian Penne 500g', 0.8), prod('ASDA Quick Penne 500g', 0.9)]), 'ambiguous');
eq('same price settles it', how([prod('ASDA Italian Penne 500g', 0.7), prod('ASDA Quick Penne 500g', 0.9)]), 'price');

// ---- what happens to it
const item = { id: 'penne', name: 'Penne', unit: 'g', packs: [{ shop: 'asda', name: 'ASDA Penne 500g', size: 500, price: 1, checked: '2026-09-20' }] };
const act = (products, stored = [], it = item, shop = 'asda') => decide({ item: it, shop, term: 'penne', products, stored, today: '2026-12-29' });
const first = (...a) => { const r = act(...a).rows[0]; return r && [r.status, r.price, r.prev_price, r.source]; };
eq('small change goes live', first([prod('ASDA Penne 500g', 1.1)]), ['live', 1.1, 1, 'auto']);
eq('exactly 25% goes live', first([prod('ASDA Penne 500g', 1.25)]), ['live', 1.25, 1, 'auto']);
eq('26% waits', first([prod('ASDA Penne 500g', 1.26)]), ['pending', 1.26, 1, 'auto']);
eq('a big drop waits', first([prod('ASDA Penne 500g', 0.7)]), ['pending', 0.7, 1, 'auto']);
eq('two equally likely waits', first([prod('ASDA Italian Penne 500g', 1.1), prod('ASDA Quick Penne 500g', 1.2)])[0], 'pending');
const shrunk = act([prod('ASDA Penne 400g', 1)]).rows[0]; eq('a new size waits, with the new size', [shrunk.status, shrunk.size, shrunk.pack_name], ['pending', 400, 'ASDA Penne 400g']);
const twoSizes = { ...item, packs: [item.packs[0], { ...item.packs[0], name: 'ASDA Penne 1kg', size: 1000, price: 1.8 }] };
eq('a size we already price is not a resize of the other', act([prod('ASDA Penne 1kg', 1.8)], [], twoSizes).rows.map((x) => x.pack_name), ['ASDA Penne 1kg']);
eq('no match leaves it alone', act([prod('ASDA Fusilli 500g', 1)]), { expected: 1, seen: 0, rows: [] });
eq('the pack keeps the name the app knows', act([prod('ASDA Dried Italian Penne 500g', 1)]).rows[0].pack_name, 'ASDA Penne 500g');
const old = (o) => ({ ingredient_id: 'penne', shop: 'asda', pack_name: 'ASDA Penne 500g', size: 500, price: 1.2, checked_at: '2026-12-22', status: 'live', ...o });
eq('compared with last week, not the bundle', first([prod('ASDA Penne 500g', 1.45)], [old()]), ['live', 1.45, 1.2, 'auto']);
eq('a refused price is not asked again', act([prod('ASDA Penne 500g', 2)], [old({ status: 'rejected', price: 2 })]).rows, []);
eq('a different price is', first([prod('ASDA Penne 500g', 2.1)], [old({ status: 'rejected', price: 2 })])[0], 'pending');
const bare = { ...item, packs: [] };
eq('a new shop only ever suggests', first([prod('M&S Penne 500g', 1.1)], [], bare, 'mands'), ['pending', 1.1, null, 'seed']);
eq('once approved it updates like the rest', first([prod('M&S Penne 500g', 1.2)], [old({ shop: 'mands', pack_name: 'M&S Penne 500g', price: 1.1 })], bare, 'mands'), ['live', 1.2, 1.1, 'auto']);
for (const silly of [200, 250, 199.996, -1, 0.004, 'POA']) eq(`a price the database would refuse (${silly}) is left out, and not counted as found`, act([prod('ASDA Penne 500g', +silly)]), { expected: 1, seen: 0, rows: [] });
eq('nor suggested for a new shop', act([prod('M&S Penne 500g', 250)], [], bare, 'mands').rows, []); eq('199.99 still waits for the owner', first([prod('ASDA Penne 500g', 199.99)]), ['pending', 199.99, 1, 'auto']);
eq('the four shops never gain packs', act([prod('ASDA Penne 500g', 1)], [], bare).rows, []);

// ---- whole runs, with a pretend clock and database
function world(answer, { shops = ['asda'], n = 10, stored = [], budgetMs = 1e9, runs = [] } = {}) {
  let t = 0; const asked = [], written = [], items = Array.from({ length: n }, (_, i) => ({ id: 'item' + i, name: 'Penne', unit: 'g', packs: [{ shop: 'asda', name: 'ASDA Penne 500g', size: 500, price: 1, checked: '2026-09-20' }] }));
  const store = { runs: async () => runs, start: async (shop) => { const r = { id: runs.length + 1, shop }; runs.push(r); return r; }, claim: async (r) => !r.busy, save: async (r, p) => { Object.assign(r, structuredClone(p)); }, prices: async () => stored, write: async (rows) => { written.push(...rows); } };
  const call = () => runSlice({ shops, items, terms: {}, pages: Object.fromEntries(items.map((i) => [i.id, ['https://x/' + i.id]])), store, today: '2026-12-29', budgetMs, now: () => t, sleep: async (ms) => { t += ms; }, request: async (shop, ask) => { asked.push([shop, t, ask]); return answer(asked.length, shop); } });
  return { call, asked, written, runs };
}
const good = () => asda(hit('Penne 500g', 1.1));
let w = world(good); await w.call();
eq('a clean run writes every pack and logs it', [w.written.length, w.runs[0].ok, w.runs[0].changed, w.runs[0].pending, !!w.runs[0].finished_at], [10, true, 10, 0, true]);
expect('one at a time, at least 2 seconds apart', w.asked.every((a, i) => !i || a[1] - w.asked[i - 1][1] >= 2000), w.asked);
eq('nothing more to do that day', await w.call(), { done: true });
w = world((n) => n < 9 ? good() : { status: 403, body: 'Access Denied' }); await w.call();
eq('a refusal stops at once and writes nothing', [w.asked.length, w.written.length, w.runs[0].ok, /HTTP 403/.test(w.runs[0].note)], [9, 0, false, true]);
w = world((n) => n <= 5 ? good() : asda()); await w.call();
eq('5 of 10 packs: nothing written', [w.written.length, w.runs[0].ok, w.runs[0].seen], [0, false, 5]);
w = world((n) => n <= 6 ? good() : asda()); await w.call(); eq('6 of 10 is enough', [w.written.length, w.runs[0].ok], [6, true]);
w = world((n) => n === 9 ? asda(hit('Penne 500g', 250)) : good()); await w.call(); eq('one silly price: the other nine are still written', [w.written.length, w.runs[0].ok, w.runs[0].seen], [9, true, 9]);
w = world(() => { throw new Error('network'); }); await w.call(); eq('an error writes nothing and is logged', [w.written.length, w.runs[0].ok, w.runs[0].note], [0, false, 'Error: network']);
w = world(good, { budgetMs: 7000 }); const part = await w.call();
eq('a long shop is split across calls', [part.next, w.written.length, !!w.runs[0].finished_at], [5, 0, false]);
await w.call(); await w.call(); eq('and written once, at the end', [w.asked.length, w.written.length, w.runs.length], [10, 10, 1]);
w = world(good, { runs: [{ id: 1, shop: 'asda', busy: true }] }); eq('two calls never overlap', [(await w.call()).busy, w.asked.length], [true, 0]);
w = world((n, shop) => shop === 'asda' ? { status: 429, body: '' } : page(), { shops: ['mands', 'asda'], n: 2 }); await w.call(); await w.call();
eq('one shop refusing does not stop the next', w.runs.map((r) => [r.shop, r.ok]), [['asda', false], ['mands', true]]);
eq('a new shop only queues, with seed as its source', w.written.map((r) => [r.status, r.source]), [['pending', 'seed'], ['pending', 'seed']]);
eq('order', ORDER, ['asda', 'sainsburys', 'aldi', 'waitrose', 'mands', 'tesco']);
eq('a shop left out of PRICE_SHOPS is never asked', (w = world(good, { shops: [] }), [await w.call(), w.asked.length]), [{ done: true }, 0]);
console.log(`${ok} passed, ${bad} failed`); if (bad) process.exit(1);
