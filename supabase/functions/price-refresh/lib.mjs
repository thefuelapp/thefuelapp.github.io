// The price refresh, minus the network and the database: how a shop's answer is read, how a product is matched to the pack we
// already price, and what happens to the result. Plain JavaScript so Node can test it (supabase/tests/price-refresh.test.mjs).
// The size, matching and wording rules are a port of tools/prices/refresh.py. Keep the two the same, and never looser here:
// anything a person would have had to look at there goes to the owner's queue here.

const EACH_G = {sausages: 57, bagels: 85, naan: 130, crumpets: 40, weetabix: 18, rice_cakes: 8, oatcakes: 10, crackers: 7, hash_browns: 45, onion: 150, red_onion: 150, spring_onion: 15, garlic: 50, chilli: 10, tomatoes: 100, courgette: 200, aubergine: 300, leek: 200, celery: 400, lettuce: 500, cabbage: 900, cauliflower: 800, butternut: 1000, lime: 60, apples: 150, oranges: 180, mango: 400, pineapple: 900, kiwi: 75, bay_leaves: 0.2, stock_pots: 28, protein_bar: 55, crackers_ryvita: 10, pizza_base: 150, tortilla_wraps_mini: 30, rice_paper: 10, nori: 3, beef_burgers: 113, chicken_burgers: 100, eggs_free_range: 60, egg: 60, fish_fingers: 28, cheese_slices: 20, bread: 40, wrap: 64, pitta: 60, cucumber: 400, avocado: 170, banana: 120, lemon: 100, pepper: 160, stock_cube: 10, corn_tortilla: 25};
const ALDI_OWN = new Set(["ALCAFE", "ASHFIELD FARM", "ASHFIELDS", "ASIA GREEN GARDEN", "ASIA SPECIALITIES", "BAKEHOUSE", "BAKERS LIFE", "BARISSIMO", "BELMONT", "BILASH", "BON APPETIT", "BRAMWELL", "BRAMWELLS", "BRIDGE", "BROOKLEA", "CARLOS", "CHEF SELECT", "CHOCEUR", "CORALE", "COWBELLE", "CRESTWOOD", "CUCINA", "DAIRYFINE", "DIPLOMAT", "EE", "EMPORIUM", "EVERYDAY ESSENTIALS", "FOODIE MARKET", "FOUR SEASONS", "GASTRO B", "GIANNI'S", "GIANNIS", "GRANDESSA", "GREYSON", "HAPPY HARVEST", "HARVEST MORN", "HIGHLAND EARL", "HOLLY LANE", "INSPIRED CUISINE", "KAVANAGHS", "LACURA", "MAMIA", "MEREVALE", "MOSER ROTH", "NATURE'S PICK", "NEWGATE", "OAKHURST", "ORGANIC", "PLANT MENU", "RAWVELO", "READY, SET…COOK!", "ROMAN ESTATE", "SAVOUR BAKES", "SEA QUEEN", "SIMPLY", "SIMPLY NATURE", "SNACK RITE", "SNACKRITE", "SOLESTA", "SPECIALLY SELECTED", "SPECIALLY SELECTED ORGANIC", "STONEMILL", "THE DELI", "THE FISHMONGER", "THE FOODIE MARKET", "THE JUICE CO", "THE JUICE COMPANY", "THE PANTRY", "TROPICAL SUN", "VEGAN", "VILLAGE BAKERY", "VIVE", "WORLDWIDE FOODS"]);
const ALDI_MARKERS = new Set(["aldi price", "new", "online exclusive", "only at aldi", "specialbuy", "super 6", "super six", "while stock lasts"]);
const STOP = new Set(["a", "aldi", "and", "asda", "boneless", "brine", "british", "by", "co", "cook", "each", "fresh", "in", "inspired", "irish", "juice", "of", "or", "pack", "pk", "sainsbury", "sainsburys", "skinless", "tesco", "the", "to", "unwaxed", "water", "with", "x"]);
const TSTOP = new Set(["added", "chunks", "cooked", "dried", "dry", "fillets", "free", "fresh", "frozen", "ground", "in", "instant", "jar", "kit", "medjool", "milled", "mini", "no", "of", "pack", "pitted", "pots", "range", "roasted", "sauce", "slices", "spring", "steaks", "sugar", "sun", "table", "tin", "tomato", "water"]);
const BAD = /\b(burger|nugget|wrap|fries|bites|ready|meal|pudding|sandwich|pie|pizza|curry|bolognese|carbonara|kiev|goujon|crisps|dip|soup|smoothie|juice|dessert|cake|cereal|ice cream|flavou?red|stuffed|coated|breaded|battered|in sauce|pasty|quiche|lasagne$|marinated|glazed|salad$|pot$|snack|bar$|bars$|toastie|melts?|balls|cookie|biscuit|muffin|pancake|drink|milkshake|yogurt drink|kit\b|seasoned|spiced|tikka|granola|sachet|organic|taste the difference|finest|exceptional|specially selected|extra special|deluxe)\b/i;
const OWN_PREFIX = /^(asda|sainsbury|stamford street|just essentials|cook by asda|bake by asda|the bakery at asda|plant based by asda|exceptional by asda|extra special|tesco|hubbard|m&s|essential |waitrose)/i;
const bare = (w) => w.replace(/s+$/, '');

// ---------------------------------------------------------------- sizes
/** { size, unit: 'g'|'ml', count } from a name like "Tesco Penne 1Kg", "Eggs 6 Pack" or "4x145g" */
export function sizeOf(name) {
  const n = name.replace(/[Ll]itre/g, 'l').replace(/,/g, '').replace(/×/g, 'x');
  let m = /(\d+(?:\.\d+)?)\s?(?:pints?|pt)\b/i.exec(n);
  if (m) return { size: Math.round(m[1] * 568), unit: 'ml', count: null };
  m = /(\d+)\s?x\s?(\d+(?:\.\d+)?)\s?(g|ml|kg|l)\b/i.exec(n);
  if (m) { const u = m[3].toLowerCase(); return { size: m[1] * m[2] * (u === 'kg' || u === 'l' ? 1000 : 1), unit: u === 'ml' || u === 'l' ? 'ml' : 'g', count: +m[1] }; }
  const c = /\bx\s?(\d+)\b|\b(\d+)\s?x\b|\b(\d+)\s?(?:pack|pk|pieces|sheets|each|pcs)\b|\b(\d+)\s(?:sausages|bagels|naan|crumpets|eggs|rolls|slices|pitta|pittas|wraps|tortillas|burgers|fingers|bags|nori|large|medium|mixed|bananas|avocados|lemons|limes|peppers|steaks|fillets)\b/i.exec(n);
  const count = c ? +c.slice(1).find(Boolean) : null;
  m = /(\d+(?:\.\d+)?)\s?(kg|g|l|ml|ltr)\b/i.exec(n);
  if (!m) return { size: null, unit: null, count };
  const u = m[2].toLowerCase(), big = u === 'kg' || u === 'l' || u === 'ltr';
  return { size: m[1] * (big ? 1000 : 1), unit: u === 'kg' || u === 'g' ? 'g' : 'ml', count };
}
const sameKind = (a, b) => a === b || (a === 'g' && b === 'ml') || (a === 'ml' && b === 'g');
/** a product's size in the ingredient's own unit (g, ml or each), or null */
export function packSize(p, unit, id) {
  if (unit === 'each') return p.count || (p.size && EACH_G[id] ? Math.round(p.size / EACH_G[id] * 10) / 10 : 1);
  return p.size && sameKind(p.unit, unit) ? p.size : null;
}
const near = (a, b) => Math.abs(a - b) <= 0.02 * Math.max(a, b);
const noNotes = (s) => s.replace(/\(.*?\)/g, ' ');
function sameSize(pack, p, unit, id) {
  const n = sizeOf(noNotes(pack.name));
  if (n.size && p.size && sameKind(p.unit, n.unit) && near(n.size, p.size)) return true;
  const sz = packSize(p, unit, id);
  return !!pack.size && sz !== null && near(sz, pack.size);
}

// ---------------------------------------------------------------- names
export const norm = (s) => s.normalize('NFKD').replace(/[^\x00-\x7f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/'/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const sizeKey = (s) => noNotes(s.replace(/×/g, 'x')).replace(/(\d+)\s?x\s?(\d)/g, '$1 x $2').replace(/\bx\s?(\d+)\b/g, '$1').replace(/\b(\d+)\s?x\b/g, '$1')
  .replace(/\b(\d+(?:\.\d+)?)\s?kg\b/gi, (_, v) => Math.trunc(v * 1000) + 'g').replace(/\b(\d+(?:\.\d+)?)\s?(?:l|litre|ltr)\b/gi, (_, v) => Math.trunc(v * 1000) + 'ml');
export const toks = (s) => new Set(norm(sizeKey(s)).split(' ').filter((w) => w && !STOP.has(w) && !/^\d+(g|ml|pack|pk|each)$/.test(w)).map((w) => w.length > 3 ? bare(w) : w));
const within = (a, b) => [...a].every((x) => b.has(x));
const brandOk = (name, p) => { if (OWN_PREFIX.test(name)) return !!p.own; const w = norm(name).split(' '); return !w[0] || norm(p.name).split(' ').includes(w[0]); };
const unique = (list) => { const seen = new Set(); return list.filter((p) => { const k = norm(p.name) + '|' + p.price; return seen.has(k) ? false : seen.add(k); }); };

/** { hit, how } when exactly one product is this pack, { ambiguous: [...] } when several could be, {} when none is */
export function matchPack(pack, products, unit, id) {
  const same = unique(products).filter((p) => sameSize(pack, p, unit, id) && brandOk(pack.name, p)), pt = toks(pack.name);
  const exact = same.filter((p) => { const t = toks(p.name); return t.size === pt.size && within(pt, t); });
  if (exact.length === 1) return { hit: exact[0], how: 'exact' };
  const sub = exact.length ? exact : same.filter((p) => pt.size && within(pt, toks(p.name)));
  if (sub.length === 1) return { hit: sub[0], how: 'subset' };
  if (!sub.length) return {};
  const sp = sub.filter((p) => Math.abs(p.price - pack.price) < 0.005);
  if (sp.length === 1) return { hit: sp[0], how: 'price' };
  const extra = (p) => [...toks(p.name)].filter((t) => !pt.has(t)).length, pool = [...(sp.length ? sp : sub)].sort((a, b) => extra(a) - extra(b));
  return extra(pool[0]) < extra(pool[1]) ? { hit: pool[0], how: 'closest' } : { ambiguous: pool };
}
/** the most sensible pack for an ingredient a new shop has no pack for yet; always a suggestion for a person to check */
export function proposePack(item, term, products) {
  let words = (term.toLowerCase().match(/[a-z]+/g) || []).filter((w) => !TSTOP.has(w)); let best = null;
  for (const p of products) {
    const nm = p.name.toLowerCase(), hits = words.filter((w) => nm.includes(bare(w))).length;
    if (hits < Math.max(1, words.length - (words.length > 2 ? 1 : 0)) || (BAD.test(nm) && !BAD.test(term))) continue;
    const size = packSize(p, item.unit, item.id); if (!size) continue;
    const score = [hits, p.own ? 1 : 0, -p.price / size];
    const diff = best ? score.map((s, i) => s - best.score[i]).find((d) => d) || 0 : 1;
    if (diff > 0) best = { score, p, size };
  }
  return best && { name: best.p.name, size: best.size, price: best.p.price };
}

// ---------------------------------------------------------------- reading each shop's answer
const text = (s) => s.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&(?:#39|#x27|apos);/g, "'").replace(/&pound;|&#163;|&#xA3;/gi, '£').replace(/&quot;/g, '"').replace(/&nbsp;|&#160;/g, ' ').trim();
const lines = (html) => html.replace(/<(script|style)\b.*?<\/\1>/gs, '').split(/(?=<)/).map(text).filter(Boolean);
const SIZE_LINE = /^([\d.,]+)\s*(KG|G|L|ML|Each|Pack|Pair|Pairs)$/i, POUNDS = /^£\d+\.\d\d$/;
const titled = (s) => s.toLowerCase().split(/\s+/).map((w) => w === 'uht' || w === 'bbq' ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
const make = (name, price, own, extra = '') => { const a = sizeOf(name), b = extra ? sizeOf(extra) : {}; return { name: name.replace(/\s+/g, ' ').trim(), price: +price, own, size: a.size || b.size || null, unit: a.size ? a.unit : b.unit || null, count: a.count || b.count || null }; };
export const PARSE = {
  asda: (body) => (JSON.parse(body).hits || []).flatMap((h) => {
    const price = h.PRICES?.EN?.PRICE; if (!price || (h.STATUS && h.STATUS !== 'A') || h.DISPLAY_ONLINE === false) return [];
    let name = h.NAME || ''; const brand = h.BRAND || '', pack = h.PACK_SIZE || '';
    if (!/\d\s?(g|kg|ml|l|pk|pack)\b/i.test(name) && pack) name += ' ' + pack.toLowerCase().replace(/pk/g, ' Pack').replace(/x/g, ' x ');
    return [make(name.toLowerCase().includes(brand.toLowerCase()) ? name : brand + ' ' + name, price, /ASDA|ESSENTIALS/i.test(brand), pack.toLowerCase().replace(/pk/g, ' pack'))];
  }),
  sainsburys: (body) => (JSON.parse(body).products || []).flatMap((p) => p.name && p.retail_price?.price ? [make(p.name, p.retail_price.price, /^sainsbury|stamford street|hubbard/i.test(p.name))] : []),
  aldi: (body) => body.split(/<[a-z]+[^>]*class="[^"]*\bproduct-tile(?![\w-])/).slice(1).flatMap((tile) => {
    const r = lines('<i ' + tile), i = r.findIndex((x) => SIZE_LINE.test(x)); if (i < 1) return [];
    const price = r.slice(i + 1).find((x) => POUNDS.test(x)); if (!price) return [];  // the first £ is today's price, a second is the old one
    const brand = i >= 2 && !ALDI_MARKERS.has(r[i - 2].toLowerCase()) ? r[i - 2] : '', size = r[i].replace(/,/g, '').replace(/\s*Each$/i, ' Pack').replace(/\s+(kg|g|ml|l)$/i, (_, u) => u.toLowerCase());
    let name = /\d\s?(g|kg|ml|l|pack)\b/i.test(r[i - 1]) ? r[i - 1] : r[i - 1] + ' ' + size;
    if (brand && !name.toLowerCase().includes(brand.toLowerCase())) name = titled(brand) + ' ' + name;
    return [make(name, price.slice(1), ALDI_OWN.has(brand.toUpperCase()), size)];
  }),
  tesco: (body) => body.split(/<li\b/).slice(1).filter((t) => /£\d/.test(t) && t.includes('/products/')).flatMap((t) => {
    const r = lines('<li' + t), i = r.findIndex((x) => /\d\s?(g|kg|ml|l|pack|pk|litre)\b/i.test(x) && /[A-Za-z]{3}/.test(x) && !/^[£(]|Clubcard|Offer|Price Match|Quantity|delivery/.test(x));
    const price = i < 0 ? null : r.slice(i + 1).find((x) => POUNDS.test(x));
    return price ? [make(r[i], price.slice(1), /^tesco/i.test(r[i]))] : [];
  }),
  waitrose: (body) => body.split(/<article\b/).slice(1).flatMap((t) => {
    const name = /data-product-name="([^"]+)"/.exec(t), r = lines('<article' + t), price = r.find((x) => POUNDS.test(x)), size = r.find((x) => /^\d+(\.\d+)?\s?(g|kg|ml|l|litre|pack|s)$/i.test(x));
    return name && price ? [make(text(name[1]) + (size && !/\d\s?(g|kg|ml|l)\b/i.test(name[1]) ? ' ' + size : ''), price.slice(1), /^(waitrose|essential|no\.? ?1|duchy)/i.test(text(name[1])))] : [];
  }),
  // one Ocado product page: only M&S's own food counts, never the other brands Ocado sells
  mands: (body) => [...body.matchAll(/<script[^>]*application\/ld\+json[^>]*>(.*?)<\/script>/gs)].flatMap((m) => {
    let j; try { j = JSON.parse(m[1]); } catch { return []; }
    return [].concat(j).flatMap((p) => {
      if (p?.['@type'] !== 'Product') return [];
      const o = [].concat(p.offers)[0] || {}, brand = typeof p.brand === 'string' ? p.brand : p.brand?.name || '', name = text(String(p.name || '')), size = String(p.size || '');
      if (!/^(m&s|marks & spencer)/i.test(text(brand)) || o.priceCurrency !== 'GBP' || !(+o.price > 0) || !String(o.availability).endsWith('InStock')) return [];
      return [make(size && !name.toLowerCase().includes(size.toLowerCase()) ? name + ' ' + size : name, o.price, true)];
    });
  }),
};
/** why this answer means "go away", or '' when it is a real answer */
export function refusal(status, body) {
  if (status !== 200) return 'HTTP ' + status;
  if (!body) return 'an empty page';
  if (body.length < 60000 && /access denied|captcha|are you a (robot|human)|verify you are human|pardon our interruption|unusual traffic/i.test(body)) return 'a block page';
  return '';
}

// ---------------------------------------------------------------- what to do with one ingredient
export const NEW_SHOPS = ['waitrose', 'mands'];
const MAX_JUMP = 0.25;
/** { expected, seen, rows } for one ingredient at one shop. rows are ingredient_prices rows, live or pending; nothing is ever deleted
 *  here. `stored` is every ingredient_prices row for this ingredient and shop. */
export function decide({ item, shop, term, products, stored, today }) {
  const live = stored.filter((r) => r.status === 'live'), rows = []; let seen = 0;
  const row = (pack_name, size, price, prev, status, source = 'auto') => ({ ingredient_id: item.id, shop, pack_name: pack_name.slice(0, 120), size, price, checked_at: today, source, status, prev_price: prev });
  const wait = (r) => { if (!stored.some((s) => s.status === 'rejected' && s.pack_name === r.pack_name && +s.price === r.price && +s.size === +r.size)) rows.push(r); }; // the owner has already said no to this one
  const packs = (item.packs || []).filter((p) => p.shop === shop).map((p) => { const l = live.find((r) => r.pack_name === p.name && String(r.checked_at) >= String(p.checked)); return { name: p.name, size: p.size, price: l ? +l.price : p.price }; });
  if (NEW_SHOPS.includes(shop)) for (const l of live) if (!packs.some((p) => p.name === l.pack_name)) packs.push({ name: l.pack_name, size: +l.size, price: +l.price });
  for (const pack of packs) {
    const { hit, ambiguous } = matchPack(pack, products, item.unit, item.id);
    if (hit) { // the pack keeps the name the app knows it by, so the app can find it
      seen++; const jump = Math.abs(hit.price - pack.price) / pack.price, r = row(pack.name, pack.size, hit.price, pack.price, 'live');
      if (jump <= MAX_JUMP + 1e-9) rows.push(r); else wait({ ...r, status: 'pending' });
    } else if (ambiguous) {
      seen++; const best = ambiguous[0]; wait(row(pack.name, pack.size, best.price, pack.price, 'pending'));
    } else { // same product, different size: a shrunk or grown pack is a person's call
      const pt = toks(pack.name), resized = unique(products).filter((p) => { const t = toks(p.name); return pt.size && t.size === pt.size && within(pt, t) && brandOk(pack.name, p) && !packs.some((q) => sameSize(q, p, item.unit, item.id)); }); // not one of the other sizes we already price
      const size = resized.length === 1 && packSize(resized[0], item.unit, item.id);
      if (size) { seen++; wait(row(resized[0].name, size, resized[0].price, pack.price, 'pending')); }
    }
  }
  if (!packs.length && NEW_SHOPS.includes(shop)) { const p = proposePack(item, term, products); if (p) { seen++; wait(row(p.name, p.size, p.price, null, 'pending', 'seed')); } }
  // A price the table would refuse (prices.sql: over 0 and under £200) is a mistake on the shop's page. Left out here, it no longer stops every other pack.
  const sane = rows.filter((r) => { const p = Math.round(r.price * 100); return p >= 1 && p < 20000; });
  return { expected: packs.length, seen: seen - (rows.length - sane.length), rows: sane };
}

// ---------------------------------------------------------------- one call's worth of work
export const ORDER = ['asda', 'sainsburys', 'aldi', 'waitrose', 'mands', 'tesco'];
export const GAP_MS = { asda: 2000, sainsburys: 2000, aldi: 2500, waitrose: 3000, mands: 3000, tesco: 10000 };
const ENOUGH = 0.6;
/** Read as much of the next unfinished shop as fits in `budgetMs`. One request at a time, a gap between each, and the first refusal
 *  ends that shop for the week with nothing written. All the outside world is passed in:
 *  store { runs(), start(shop), claim(run), save(run, patch), prices(shop), write(rows) }, request(shop, task) -> { status, body }. */
export async function runSlice({ shops, items, terms, pages, store, request, today, budgetMs = 100000, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const runs = await store.runs(), shop = ORDER.filter((s) => shops.includes(s)).find((s) => !runs.some((r) => r.shop === s && r.finished_at));
  if (!shop) return { done: true };
  const run = runs.find((r) => r.shop === shop) || await store.start(shop);
  if (!await store.claim(run)) return { shop, busy: true };
  const end = (patch) => store.save(run, { ...patch, work: [], finished_at: new Date(now()).toISOString() }).then(() => ({ shop, ...patch }));
  try {
    const stored = await store.prices(shop), fresh = NEW_SHOPS.includes(shop);
    const wanted = items.filter((it) => !it.hidden && !(it.choices || []).length && (fresh || (it.packs || []).some((p) => p.shop === shop)));
    const tasks = wanted.map((item) => ({ item, term: terms[item.id] || item.name, urls: (pages || {})[item.id] || [] })).filter((t) => shop !== 'mands' || t.urls.length);
    if (!tasks.length) return await end({ ok: false, seen: 0, changed: 0, pending: 0, note: 'Nothing to read for this shop yet' });
    const work = [...(run.work || [])], from = now(); let i = run.next_i || 0, last = null;
    while (i < tasks.length && now() - from < budgetMs) {
      const t = tasks[i], products = [];
      for (const ask of shop === 'mands' ? t.urls : [t.term]) {
        if (last !== null) await sleep(Math.max(0, last + GAP_MS[shop] - now()));
        const res = await request(shop, ask); last = now();
        if (shop === 'mands' && res.status === 404) continue; // that product has gone
        const no = refusal(res.status, res.body);
        if (no) return await end({ ok: false, seen: work.reduce((a, w) => a + w.seen, 0), changed: 0, pending: 0, note: `Stopped after ${i} of ${tasks.length}: ${no}. Nothing was changed.` });
        products.push(...PARSE[shop](res.body));
      }
      work.push(decide({ item: t.item, shop, term: t.term, products, stored: stored.filter((r) => r.ingredient_id === t.item.id), today })); i++;
      if (i % 10 === 0) await store.save(run, { next_i: i, work });
    }
    if (i < tasks.length) { await store.save(run, { next_i: i, work, claimed_at: null }); return { shop, next: i, of: tasks.length }; }
    const sum = (k) => work.reduce((a, w) => a + w[k], 0), expected = sum('expected'), seen = sum('seen'), rows = work.flatMap((w) => w.rows);
    if (expected && seen < ENOUGH * expected) return await end({ ok: false, seen, changed: 0, pending: 0, note: `Only ${seen} of ${expected} packs found, so nothing was changed.` });
    if (!rows.length) return await end({ ok: false, seen, changed: 0, pending: 0, note: 'Nothing found, so nothing was changed.' });
    await store.write(rows);
    return await end({ ok: true, seen, changed: rows.filter((r) => r.status === 'live' && r.price !== r.prev_price).length, pending: rows.filter((r) => r.status === 'pending').length, note: expected ? `${seen} of ${expected} packs found` : 'First run: every pack is waiting for you' });
  } catch (e) { return await end({ ok: false, seen: 0, changed: 0, pending: 0, note: ('Error: ' + (e?.message || e)).slice(0, 200) }); }
}
