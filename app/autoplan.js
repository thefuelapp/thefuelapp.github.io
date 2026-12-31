// "Plan my week for me": finds a sensible, cheap week for one person in a moment, on the phone.
// A lighter port of marketing/content2/v5-budget/lib/search.mjs (the budget-video tool), sized and priced the way app.js does it
// (P.sizeAll, shopNeeds, shopTotals), so the week it picks costs what the app then shows.
//
// Rules (the same as the budget videos): one breakfast per day (one or two breakfast recipes); two lunch/dinner portions per day from
// 3–6 different mains, 2–4 portions each (nothing cooked for one portion); at most 3 mains of one cuisine and of one main protein; never
// the same main for lunch and dinner on one day; nothing the app would call "too old by then"; every ingredient priced somewhere; protein a day
// at or over the target; the week's food (stock-ups aside) at or under the budget. Meals have one size each (v94, P.sizeAll), so a day's calories
// are scored, not forced: a week short of the calorie target is still a week, and the app says a snack fills the rest.
// Among the weeks that pass, the cheapest full shop wins, with a nudge towards the app's core recipes and a little extra protein.

const CUISINES = ['asian', 'italian', 'mexican', 'curry', 'british'];
const TIE = 0.25; // pounds: between weeks that cost about the same, meals that share ingredients win. Never worth more than this, so plans do not get samey
const FAMILY = { chicken_breast: 'chicken', chicken_thigh: 'chicken', chicken_mince: 'chicken' };

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// A recipe in a week as one number, for the search (see quickly): its place in the A to Z of ids, 4,096 × (7 − portions), and 32,768 for a lunch or dinner. There are never 4,096 recipes: 300 of your own is the limit.
const ONE = 4096, NONE = 7 * ONE, MAIN = 8 * ONE, portions = (x) => 7 - ((x >> 12) & 7);

const isBreakfast = (r) => r.slots.length === 1 && r.slots[0] === 'breakfast';
const isMain = (r) => !r.slots.includes('snack') && !r.slots.includes('breakfast') && (r.slots.includes('lunch') || r.slots.includes('dinner'));

/** The recipes a week is planned from: the ones in the person's own list. A kind of meal their list cannot fill once what they do not eat is out (all
 *  five free breakfasts have dairy in them) is opened up to every recipe they do eat, on the free version too. days = how many days to fill */
export function poolFor(eats, mine, days = 7) {
  const own = eats.filter(mine), breakfasts = own.some(isBreakfast), mains = own.filter(isMain).length > Math.ceil(days / 2); // 5 for a full week: 4 is the fewest that can fill 14 lunches and dinners, and leaves no choice
  return eats.filter((r) => mine(r) || (isBreakfast(r) ? !breakfasts : isMain(r) && !mains));
}
/** how many lunches and dinners someone has to choose from, for saying why there is no week */
export const mainsIn = (eats) => eats.filter(isMain).length;

// All ways to split n portions into k mains of 2–4 portions each (largest first).
function splitsFor(n) {
  if (n === 2) return [[1, 1]]; // one day: a different lunch and dinner
  const out = [];
  const go = (left, k, max, acc) => { if (!left) { if (acc.length >= 2) out.push(acc); return; } for (let p = Math.min(4, max, left); p >= 2; p--) if (left - p === 0 || left - p >= 2) go(left - p, k, p, [...acc, p]); };
  go(n, 0, 4, []);
  return out.filter((s) => s.length >= Math.min(3, Math.ceil(n / 4)) && s.length <= 5);
}

// Scores one week. evaluate() is the judge: every number in it comes from planner.js. It is also far too slow to run thousands of times, so the search
// uses look() and price() further down, which give the same answer quickly, and has evaluate() check the week it ends up with.
export function weekScorer(o) {
  const { P, ING, pool, core = new Set(), liked = new Set(), days, cookDay = 6, kcal, protein, budget = Infinity, pantry = {}, resolve = (id) => id, choiceOf = () => null, differentFrom = null } = o;
  const ingById = Object.fromEntries(ING.map((i) => [i.id, i]));
  const recById = Object.fromEntries(pool.map((r) => [r.id, r]));
  const D = days.filter(Boolean).length, noBreakfast = !pool.some(isBreakfast);
  const mainProtein = Object.fromEntries(pool.map((r) => { let best = null; for (const { id, qty } of r.ingredients) { const it = ingById[id]; if (!it) continue; const p = it.unit === 'each' ? it.protein * qty : (it.protein * qty) / 100; if (!best || p > best.p) best = { id, p }; } return [r.id, FAMILY[best?.id] || best?.id]; }));
  const lunchOnly = (id) => { const s = recById[id].slots; return s.length === 1 && s[0] === 'lunch'; };
  const sizedList = P.sizeAll(pool, { kcal, protein }, ING); const S2 = { list: sizedList, byId: Object.fromEntries(sizedList.map((r) => [r.id, r])) }; // v94: one size per recipe, the same whatever the week holds
  const isStock = (id) => !!ingById[id]?.staple;

  function priceSlowly(portions) {
    const { grid } = P.autoLayout(portions, pool, cookDay, days, {});
    const st = P.gridStats(grid, S2.list, ING, { protein: 0, kcal: 0 }, days);
    let late = 0; for (const id of Object.keys(P.gridCounts(grid))) late += P.tubPlan(S2.byId[id], grid, cookDay, {}).late.length;
    const needsAll = P.aggregateNeeds(P.gridCounts(grid), S2.list, resolve);
    const genericOf = {};
    for (const id of Object.keys(needsAll)) { const picks = choiceOf(id); if (!picks) continue; const q = needsAll[id]; delete needsAll[id]; for (const c of picks) { needsAll[c] = (needsAll[c] || 0) + q / picks.length; genericOf[c] = id; } }
    const pf = {}; for (const id of Object.keys(needsAll)) { const g = genericOf[id]; pf[id] = pantry[id] !== undefined ? pantry[id] : (g && pantry[g] !== undefined ? pantry[g] : undefined); }
    const needs = P.netPantry(needsAll, pf);
    // as app.js shopTotals: what a shop doesn't sell is priced at the cheapest other shop; shops are ranked by anything unpriced, then by that total
    const ranked = P.compareShops(needs, ING).map((b) => { const notSold = b.missing.filter((m) => (ingById[m.id]?.unavailable || []).includes(b.shop)); return { ...b, notSold, unpriced: b.missing.length - notSold.length }; });
    const byShop = Object.fromEntries(ranked.map((b) => [b.shop, b]));
    const elsewhere = (id, not) => { let m = null; for (const s of P.SHOPS) { if (s === not) continue; const l = byShop[s]?.lines.find((x) => x.id === id); if (l && (m === null || l.cost < m)) m = l.cost; } return m || 0; };
    for (const b of ranked) {
      b.comparable = P.round2(b.total + b.notSold.reduce((t, m) => t + elsewhere(m.id, b.shop), 0));
      b.stock = P.round2(b.lines.filter((l) => isStock(l.id)).reduce((t, l) => t + l.cost, 0) + b.notSold.filter((m) => isStock(m.id)).reduce((t, m) => t + elsewhere(m.id, b.shop), 0));
    }
    ranked.sort((a, b) => (a.unpriced - b.unpriced) || (a.comparable - b.comparable));
    const ch = ranked[0];
    return { grid, st, late, shop: ch.shop, total: ch.comparable, weekly: P.round2(ch.comparable - ch.stock), stock: ch.stock, priced: !ch.unpriced };
  }

  const portionsOf = (c) => { const o2 = {}; const sort = (xs) => [...xs].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); for (const [id, n] of sort(c.b)) o2[id] = n; for (const [id, n] of sort(c.m)) o2[id] = n; return o2; };
  const cap = Math.round(protein * 1.25);
  function evaluate(c) {
    const portions = portionsOf(c), r = priceSlowly(portions), problems = [];
    if (r.st.filled !== r.st.slots - (noBreakfast ? D : 0)) problems.push('not full');
    if (r.late) problems.push('too old by then');
    if (!r.priced) problems.push('something has no price');
    if (c.m.filter(([id]) => lunchOnly(id)).reduce((t, [, n]) => t + n, 0) > D) problems.push('too many lunch-only portions');
    for (const tag of CUISINES) if (c.m.filter(([id]) => (recById[id].tags || []).includes(tag)).length > 3) problems.push('cuisine');
    if (r.grid.some((d, i) => days[i] && d.lunch && d.lunch === d.dinner)) problems.push('same lunch and dinner');
    const fam = {}; for (const [id] of c.m) fam[mainProtein[id]] = (fam[mainProtein[id]] || 0) + 1; if (Object.values(fam).some((n) => n > 3)) problems.push('protein family');
    const short = Math.max(0, protein - r.st.avg), over = Math.max(0, P.round2(r.weekly - budget)), kShort = kcal ? Math.max(0, Math.round(kcal * 0.93 - r.st.avgKcal)) : 0; // calories under 93% of the target cost about 2p per kcal in the score: fuller days win when the price is close
    const classics = [...c.b, ...c.m].reduce((t, [id, n]) => t + (core.has(id) ? n : 0), 0) + c.m.reduce((t, [id, n]) => t + (liked.has(id) ? n * 0.7 : 0), 0); // a liked main counts like a core one (0.6 × 0.7 ≈ £0.42 a portion)
    const shared = differentFrom ? c.m.filter(([id]) => differentFrom[id]).length : 0; // mains kept from the week just shown (breakfast can stay)
    const uses = {}; const ids = [...c.b, ...c.m].map(([id]) => id); for (const id of ids) for (const x of new Set(recById[id].ingredients.map((y) => y.id))) if (!isStock(x)) uses[x] = (uses[x] || 0) + 1;
    const others = Object.fromEntries(Object.entries(uses).map(([x, n]) => [x, n - 1])), overlap = ids.reduce((t, id) => t + P.overlapScore(recById[id], others), 0) / ids.length; // how much the meals share fresh food with each other
    const e = { shop: r.shop, total: r.total, weekly: r.weekly, stock: r.stock, avg: r.st.avg, avgKcal: r.st.avgKcal, problems, short, over, kShort, classics, shared, overlap, portions, ok: !problems.length && !short && !over };
    e.score = scoreOf(e, r.total, over, problems.length); return e;
  }
  // The score, in pounds. In one place, because the quick scorer below has to come to exactly the same.
  const scoreOf = (e, total, over, problems) => total - TIE * e.overlap - 0.6 * e.classics - 0.3 * Math.max(0, Math.min(e.avg, cap) - protein) + 6 * e.shared + problems * 1000 + (over > 0 ? 200 + over * 50 : 0) + e.short * 20 + e.kShort * 0.02;

  // ----- the same answer, quickly -----
  // In the search a week is a list of plain numbers, one for each recipe in it: main or breakfast, how few portions, and the recipe's place in the A to Z of ids.
  // In order of size they are in the order portionsOf lists them: breakfasts first, then most portions first, then by id.
  const ids = [...new Set(pool.map((r) => r.id))].sort(), place = new Map(ids.map((id, i) => [id, i]));
  const code = (id, main, n = 0) => (main ? MAIN : 0) + (7 - n) * ONE + place.get(id), named = (week) => { const c = { b: [], m: [] }; for (const x of week) (x < MAIN ? c.b : c.m).push([ids[x % ONE], portions(x)]); return c; };

  function quickly() {
    // Everything about a recipe that does not change from week to week, worked out once. What the recipes are made of is kept in long rows of numbers, each recipe with its own stretch of them:
    // which and qty (what is bought for a portion), and fresh (the ingredients that are not stock-ups, for how much the meals share). Packs too: sizes and prices, a stretch for each shop.
    const { packsFor, round1, round2 } = P, NS = P.SHOPS.length, at = new Map(ING.map((x, i) => [x.id, i])), number = (map, k) => { let n = map.get(k); if (n === undefined) map.set(k, n = map.size); return n; };
    const items = [], sizes = [], prices = [], packs = new Int32Array(ING.length * (NS + 1)), item = (id) => {
      const i = at.get(id); if (i === undefined || items[i]) return i; const it = ING[i]; items[i] = { have: pantry[it.id], stock: isStock(it.id), notSold: P.SHOPS.map((s) => (it.unavailable || []).includes(s)), picks: null };
      P.SHOPS.forEach((s, k) => { packs[i * (NS + 1) + k] = sizes.length; for (const p of it.packs || []) if (p.shop === s || p.shop === 'any') { sizes.push(+p.size); prices.push(+p.price); } }); packs[i * (NS + 1) + NS] = sizes.length;
      items[i].picks = choiceOf(it.id)?.map(item) || null; return i;
    };
    const facts = [], which = [], qty = [], fresh = [], kinds = new Map(), names = new Map(), families = new Map(); for (const r of sizedList) {
      const keeps = !!r.freezer || r.cookMinutes === 0; // freezes, or is made on the day, so never too old
      const own = new Set(recById[r.id].ingredients.map((x) => x.id)), from = which.length, freshFrom = fresh.length;
      for (const x of r.ingredients) { const i = item(resolve(x.id)); if (i !== undefined) { which.push(i); qty.push(x.qty); } } for (const id of own) if (!isStock(id)) fresh.push(number(names, id));
      facts[place.get(r.id)] = { from, to: which.length, freshFrom, freshTo: fresh.length, all: own.size, picky: which.slice(from).some((i) => items[i].picks),
        kind: number(kinds, JSON.stringify([r.slots, keeps || r.fridgeDays])) * 8, slots: r.slots.map((s) => P.SLOTS.indexOf(s)), keeps, fridgeDays: r.fridgeDays, lastDay: keeps ? Infinity : Math.max(0, r.fridgeDays - 1),
        protein: P.proteinPerPortion(r, ING), kcal: P.kcalPerPortion(r, ING), core: core.has(r.id), liked: liked.has(r.id), lunchOnly: lunchOnly(r.id), shown: !!differentFrom?.[r.id], family: number(families, String(mainProtein[r.id])),
        cuisines: CUISINES.reduce((t, tag, i) => t + ((r.tags || []).includes(tag) ? 1 << (3 * i) : 0), 0) };
    }

    // Where the portions land, as P.autoLayout and P.sequence put them. It depends on how many there are of each kind of recipe, not on which recipe it is, so a few hundred layouts do for thousands of weeks.
    const order = P.DAYS.map((_, k) => (cookDay === 6 ? k : (cookDay + k) % 7)).filter((d) => days[d]), layouts = [];
    function layoutOf(week) {
      const left = P.SLOTS.map(() => []), who = P.SLOTS.map(() => []), load = [0, 0, 0], grid = [], rs = week.map((x) => facts[x % ONE]), most = week.map((_, i) => i).sort((a, b) => portions(week[b]) - portions(week[a]));
      const add = (s, i, n) => { if (!left[s][i]) { left[s][i] = 0; who[s].push(i); } left[s][i] += n; load[s] += n; };
      for (const i of most) if (rs[i].slots.length === 1) add(rs[i].slots[0], i, portions(week[i])); // one slot only: these claim it first
      for (const i of most) if (rs[i].slots.length > 1) for (let n = portions(week[i]); n; n--) { // then the rest, one by one, where they break up the most repetition
        let to = -1, top; for (const s of rs[i].slots) if (load[s] < D) { let score = 0; for (const j of who[s]) if (j !== i && left[s][j] > score) score = left[s][j]; score -= left[s][i] || 0; if (to < 0 || score >= top) { to = s; top = score; } }
        if (to >= 0) add(to, i, 1);
      }
      for (let s = 0; s < 3; s++) for (let k = 0, was = -1; k < D; k++) { // day by day from the cook: what would spoil first, then not the same as yesterday, then not too late, then the shortest life, then whatever has most left
        const age = k + (cookDay === 6 ? 1 : 0); let next = -1, top, last, n;
        for (const i of who[s]) { const l = left[s][i], d = rs[i].lastDay; if (!l) continue; const p = (d !== Infinity && age <= d && l >= d - age + 1 ? 4 : 0) + (i !== was ? 2 : 0) + (age <= d ? 1 : 0); if (next < 0 || p > top || (p === top && ((d - last) || (n - l)) < 0)) { next = i; top = p; last = d; n = l; } }
        if (next < 0) break; left[s][next]--; was = next; grid[order[k] * 3 + s] = next;
      }
      const counts = []; let filled = 0, late = 0, twice = 0; // counts: portions on the grid (place in the week × 8 + how many), in the order the days come across them, which is the order they are added up in
      for (let d = 0; d < 7; d++) for (let s = 0; s < 3; s++) { const i = grid[d * 3 + s]; if (i === undefined) continue; filled++; const k = counts.findIndex((x) => x >> 3 === i); if (k < 0) counts.push(i * 8 + 1); else counts[k]++; if (!rs[i].keeps && !(P.cookAge(d, cookDay) < rs[i].fridgeDays)) late = 1; if (s === 2 && grid[d * 3 + 1] === i) twice = 1; }
      return { counts, wrong: (filled !== D * 3 - (noBreakfast ? D : 0) ? 1 : 0) + late + twice };
    }

    // What an amount of one ingredient costs: a line of the till receipt, kept as a row of numbers, one for each shop. A recipe's lines for 1 to 7 portions are worked out once (row = place in
    // which × 8 + portions). An ingredient that several meals of the week use has one line for them all (row = shared + ingredient), worked out again only when the amount leaves the range the
    // same packs cover (low to high). Something a shop doesn't sell costs what the cheapest other shop asks (away); something with no price on file counts as unpriced: see gaps.
    const N = ING.length, shared = which.length * 8, rows = new Float64Array((shared + N) * NS), low = new Float64Array(shared + N), high = new Float64Array(shared + N), gaps = [];
    const state = new Uint8Array(shared + N), COVERED = 1, PLAIN = 2, STOCK = 4, GAPS = 8; // state of a row: 0 = not worked out yet, COVERED = the pantry has it, or PLAIN, with STOCK (a stock-up) and GAPS (some shop doesn't sell it) on top
    function line(row, i, left) {
      const need = round1(left); let st = items[i].stock ? PLAIN + STOCK : PLAIN, gap = false, lo = 0, hi = Infinity;
      for (let s = 0, k = i * (NS + 1); s < NS; s++, k++) { // as P.bestPack
        let best = 0; const from = packs[k], to = packs[k + 1]; if (from === to) gap = true;
        for (let p = from; p < to; p++) { const n = packsFor(need, sizes[p]), c = n * prices[p]; if (p === from || c < best - 1e-9) best = c; lo = Math.max(lo, (n - 1) * sizes[p]); hi = Math.min(hi, n * sizes[p]); }
        rows[row * NS + s] = best;
      }
      if (gap) {
        const sells = P.SHOPS.map((_, s) => packs[i * (NS + 1) + s] < packs[i * (NS + 1) + s + 1]), least = sells.reduce((m, yes, s) => { const c = round2(rows[row * NS + s]); return yes && (m === null || c < m) ? c : m; }, null) || 0;
        gaps[row] = sells.map((yes, s) => (yes ? null : { away: items[i].notSold[s] ? least : 0, unpriced: items[i].notSold[s] ? 0 : 1 })); st += GAPS;
      }
      low[row] = lo + 0.1; high[row] = hi - 0.1; return (state[row] = st); // 0.1: need is rounded to one decimal, so keep clear of the edges
    }
    const amount = new Float64Array(N), [listed, rowOf, generic, list, lines, holes, basics] = Array.from({ length: 7 }, () => new Int32Array(N * 2)); let turn = 0;
    function price(e) { // the same sums as priceSlowly, in the same order
      if (e.score !== null) return e;
      const { week, counts } = e; let size = 0, picky = false, end = 0, open = 0, stocks = 0, stock = 0; turn++;
      for (let j = 0; j < counts.length; j++) {
        const n = counts[j] & 7, f = facts[week[counts[j] >> 3] % ONE]; if (f.picky) picky = true;
        for (let u = f.from; u < f.to; u++) { const i = which[u]; if (listed[i] === turn) { amount[i] += qty[u] * n; rowOf[i] = shared + i; } else { listed[i] = turn; amount[i] = qty[u] * n; rowOf[i] = u * 8 + n; list[size++] = i; } }
      }
      if (picky) { // "your pick" lines become the picks
        for (let k = 0; k < size; k++) generic[list[k]] = -1;
        for (let k = 0, all = size; k < all; k++) {
          const i = list[k], picks = items[i].picks; if (!picks) continue; listed[i] = 0; list[k] = -1; const q = amount[i] / picks.length;
          for (const c of picks) if (c !== undefined) { if (listed[c] === turn) amount[c] += q; else { listed[c] = turn; amount[c] = q; list[size++] = c; } rowOf[c] = shared + c; generic[c] = i; }
        }
      }
      for (let k = 0; k < size; k++) {
        const i = list[k]; if (i < 0) continue; const row = rowOf[i]; let st = state[row];
        if (!st || row >= shared) {
          let { have } = items[i]; if (have === undefined && picky && generic[i] >= 0) have = items[generic[i]].have; // ticked in the Pantry as the "your pick" line
          const left = have === true ? 0 : typeof have === 'number' ? amount[i] - have : amount[i]; // as P.netPantry
          if (!(left > 1e-9)) { if (row < shared) state[row] = COVERED; continue; } if (!st || !(left > low[row] && left < high[row])) st = line(row, i, left);
        }
        if (st === COVERED) continue; lines[end++] = row * NS; if (st > PLAIN) { if (st & GAPS) holes[open++] = row; if (st & STOCK) basics[stocks++] = row; }
      }
      let shop = -1, own = 0, total = 0, missing = 0, unpriced = 0;
      for (let s = 0; s < NS; s++) {
        let o = 0, away = 0, m = 0, u = 0; for (let k = 0; k < end; k++) o += rows[lines[k] + s]; for (let k = 0; k < open; k++) { const gap = gaps[holes[k]][s]; if (gap) { away += gap.away; m++; u += gap.unpriced; } }
        o = round2(o); const t = round2(o + away);
        if (shop < 0 || ((u - unpriced) || (t - total) || (m - missing) || (o - own)) < 0) { shop = s; own = o; total = t; missing = m; unpriced = u; } // a tie goes as P.compareShops ranks them
      }
      for (let k = 0; k < stocks; k++) { const row = basics[k]; stock += round2(rows[row * NS + shop]) || 0; if (state[row] & GAPS) stock += gaps[row][shop]?.away || 0; }
      e.shop = P.SHOPS[shop]; e.total = total; e.stock = round2(stock); e.weekly = round2(total - e.stock); if (unpriced) e.problems++;
      e.overlap = overlapOf(e.c); e.over = Math.max(0, round2(e.weekly - budget)); e.score = scoreOf(e, total, e.over, e.problems); return e;
    }
    const met = new Int32Array(names.size), alike = new Int32Array(families.size);
    function overlapOf(c) { // how much the meals share fresh food with each other. met: this turn = one meal has it, minus this turn = two or more
      let t = 0; for (let j = 0; j < c.length; j++) { const f = facts[c[j] % ONE]; for (let u = f.freshFrom; u < f.freshTo; u++) { const x = fresh[u], was = met[x]; if (was === turn) met[x] = -turn; else if (was !== -turn) met[x] = turn; } }
      for (let j = 0; j < c.length; j++) { const f = facts[c[j] % ONE]; let n = 0; for (let u = f.freshFrom; u < f.freshTo; u++) if (met[fresh[u]] === -turn) n++; if (n) t += n / f.all; }
      return t / c.length;
    }

    // A first look scores a week as if its food were free and its meals shared everything. That is the lowest it can score (floor), and when even that is too high the search turns the week
    // down without pricing it. c = the week as the search made it, week = the same in order. Sums run in the order evaluate runs them, so they come out the same to the last digit.
    function look(c, week) {
      let L = layouts, p = 0, k = 0; for (let j = 0; j < week.length; j++) { const to = facts[week[j] % ONE].kind + portions(week[j]); L = L[to] ||= []; } const { counts, wrong } = L.is ||= layoutOf(week);
      for (let j = 0; j < counts.length; j++) { const n = counts[j] & 7, f = facts[week[counts[j] >> 3] % ONE]; p += f.protein * n; k += f.kcal * n; }
      const avg = Math.round(p / D), avgKcal = Math.round(k / D); let classics = 0, extra = 0, shown = 0, lunches = 0, cuisines = 0, problems = wrong, family = 0;
      for (let j = 0; j < c.length; j++) {
        const f = facts[c[j] % ONE], n = portions(c[j]); if (f.core) classics += n; if (c[j] < MAIN) continue;
        if (f.liked) extra += n * 0.7; if (f.shown) shown++; if (f.lunchOnly) lunches += n; cuisines += f.cuisines; if (++alike[f.family] > 3) family = 1;
      }
      for (let j = 0; j < c.length; j++) alike[facts[c[j] % ONE].family] = 0;
      problems += family; if (lunches > D) problems++; for (let i = cuisines & 0o44444; i; i &= i - 1) problems++; // cuisines: a count of up to 7 for each, side by side, so the top bit of each says four or more
      const e = { c, week, counts, avg, avgKcal, problems, short: Math.max(0, protein - avg), kShort: kcal ? Math.max(0, Math.round(kcal * 0.93 - avgKcal)) : 0, classics: classics + extra, shared: shown, overlap: 1, floor: 0, score: null, shop: '', total: 0, weekly: 0, stock: 0, over: 0, key: week, next: undefined };
      e.floor = scoreOf(e, 0, 0, problems); return e;
    }
    return { look, price };
  }
  // The old way: every week judged in full by evaluate. Its recipes stay in the order they come out of the object, which for ids made only of digits is another one.
  const slowly = () => ({ look: (c) => { const e = evaluate(named(c)), all = Object.entries(e.portions).map(([id, n]) => code(id, !isBreakfast(recById[id]), n)); e.floor = e.score; e.week = [...all.filter((x) => x < MAIN), ...all.filter((x) => x >= MAIN)]; return e; }, price: (e) => e });
  return { code, named, evaluate, quickly, slowly };
}

/**
 * @param o.P          planner.js
 * @param o.ING        every ingredient (with the user's own)
 * @param o.pool       recipes the person can be given (already filtered for what they don't eat), unscaled. No breakfast in it = a week of lunches and dinners
 * @param o.core       Set of recipe ids that are the app's core recipes (nudged towards)
 * @param o.liked      Set of recipe ids the person has eaten every time at a Sunday check-in (nudged towards, v86)
 * @param o.days       which days to fill (7 booleans)
 * @param o.cookDay    the week's batch-cook day
 * @param o.kcal, o.protein, o.budget  the person's targets and weekly budget
 * @param o.pantry     the week's pantry ticks
 * @param o.resolve    id → id actually bought (thighs for breast, oat milk for milk)
 * @param o.choiceOf   generic id → the picked option(s) (frozen fruit), as shopNeeds splits them
 * @param o.seed       a different seed gives a different week
 * @param o.differentFrom  portions of the week just shown: "Try another week" is steered away from it (£6 per main kept)
 * @param o.budgetMs   time limit for the search, only there for a phone that is far too slow: the quick search always does the same amount of work, so everyone gets the same week
 */
export function planWeek(o) {
  // Recipe ids that are only digits come out of an object in another order, which the quick layout does not copy.
  if (!o.pool.some((r) => /^\d+$/.test(r.id))) try { const r = search(o, true); if (r !== WRONG) return r; } catch { /* the slow search below still works */ }
  return search(o, false); // exactly the search there was before v111, with its time limit
}
const WRONG = {}; // the quick scorer and planner.js do not agree on the week it picked
function search(o, quick) {
  const { pool, days, seed = 1, budgetMs = quick ? 10000 : 1600 } = o;
  const t0 = Date.now();
  const D = days.filter(Boolean).length;
  if (!D || pool.filter(isMain).length < 2) return null;
  const { code, named, evaluate, quickly, slowly } = weekScorer(o), { look, price } = quick ? quickly() : slowly();
  const B = pool.filter(isBreakfast).map((r) => code(r.id, false)), M = pool.filter(isMain).map((r) => code(r.id, true)); // each as a number with no portions yet: take away ONE for every portion

  const rand = rng(seed); const pick = (xs) => xs[Math.floor(rand() * xs.length)];
  const SPLITS = splitsFor(2 * D).filter((s) => s.length <= M.length);
  if (!SPLITS.length) return null;
  // The weeks looked at so far, so none is looked at twice: found by a number made from the recipes and portions in it, then compared one by one, as two weeks can have the same number.
  const seen = new Array(1 << 15).fill(undefined), week = []; let tried = 0;
  const ev = (c) => {
    const all = c.length; week.length = all; let h = 0;
    for (let i = 0; i < all; i++) { const x = c[i]; let j = i; for (; j && week[j - 1] > x; j--) week[j] = week[j - 1]; week[j] = x; } // in order
    for (let i = 0; i < all; i++) h = Math.imul(h ^ week[i], 0x9E3779B1) ^ (h >>> 15); h = (h ^ (h >>> 16)) & 32767;
    for (let e = seen[h]; e; e = e.next) { const k = e.key; let i = k.length === all ? 0 : all + 1; while (i < all && k[i] === week[i]) i++; if (i === all) return e; }
    tried++; const key = week.slice(), e = look(c, key); e.key = key; e.next = seen[h]; return (seen[h] = e);
  };
  const breakfasts = (c) => { let n = 0; while (n < c.length && c[n] < MAIN) n++; return n; }; // a week in the search: its breakfasts, then its mains
  const has = (c, r) => { for (let i = 0; i < c.length; i++) if ((c[i] | NONE) === r) return true; return false; }, put = (c, i, r) => { const d = c.slice(); d[i] = r - portions(c[i]) * ONE; return d; }, shift = (c, i, j) => { const d = c.slice(); d[i] += ONE; d[j] -= ONE; return d; };
  const bSplit = (b1, b2) => (b2 !== undefined ? [b1 - Math.ceil(D / 2) * ONE, b2 - Math.floor(D / 2) * ONE] : [b1 - D * ONE]);
  const randomStart = () => {
    const split = SPLITS[Math.floor(rand() * SPLITS.length)]; const ms = []; let g = 0; while (ms.length < split.length && g++ < 200) { const r = pick(M); if (!ms.includes(r)) ms.push(r); }
    const b1 = pick(B); let b2; if (B.length > 1 && D > 1 && rand() < 0.4) { b2 = pick(B); while (b2 === b1) b2 = pick(B); }
    return [...(b1 !== undefined ? bSplit(b1, b2) : []), ...ms.map((r, i) => r - split[i] * ONE)];
  };
  const neighbour = (c) => {
    const k = Math.floor(rand() * 5), nb = breakfasts(c), nm = c.length - nb; const other = (from) => { let r = pick(from), g = 0; while (has(c, r) && g++ < 20) r = pick(from); return r; }; // a recipe that is not in the week yet
    if (k <= 1 && M.length > nm) { const i = nb + Math.floor(rand() * nm), r = other(M); if (!has(c, r)) return put(c, i, r); }
    else if (k === 2) { const i = nb + Math.floor(rand() * nm), j = nb + Math.floor(rand() * nm); if (i !== j && portions(c[i]) > 2 && portions(c[j]) < 4) return shift(c, i, j); }
    else if (k === 3 && B.length > 1) { const i = Math.floor(rand() * nb), r = other(B); if (!has(c, r)) return put(c, i, r); }
    else if (B.length > 1 && D > 1) { if (nb === 1) { const r = other(B); if (!has(c, r)) return [...bSplit(c[0] | NONE, r), ...c.slice(1)]; } else return [...bSplit(c[Math.floor(rand() * 2)] | NONE), ...c.slice(2)]; }
    return c;
  };
  const better = (a, b) => a.score < b.score - 1e-9 || (Math.abs(a.score - b.score) < 1e-9 && a.total < b.total);
  let best = null; const restarts = 6, iters = 2000, temps = Array.from({ length: iters }, (_, i) => 3 * Math.pow(0.004, i / iters));
  for (let r = 0; r < restarts && Date.now() - t0 < budgetMs; r++) {
    let cur = randomStart(); let e = price(ev(cur));
    for (let i = 0; i < iters; i++) {
      if ((i & 63) === 0 && Date.now() - t0 > budgetMs) break;
      const temp = temps[i]; const nxt = neighbour(cur); const e2 = nxt === cur ? e : ev(nxt);
      const r = e2.floor > e.score || !(price(e2).score <= e.score) ? rand() : 0; // worse than this week: taken now and then all the same, less often as the search goes on
      if (r < Math.exp((e.score - e2.floor) / temp) && r < Math.exp((e.score - price(e2).score) / temp)) { cur = nxt; e = e2; }
      if (!best || better(e, best)) best = e;
    }
  }
  // Polish the best one: try every single swap and keep anything better, while time allows.
  if (best) {
    let cur = best.week, e = best, improved = true;
    while (improved && Date.now() - t0 < budgetMs * 1.5) {
      improved = false; const moves = [], nb = breakfasts(cur), mains = cur.slice(nb);
      mains.forEach((_, i) => { for (const r of M) if (!has(cur, r)) moves.push(put(cur, nb + i, r)); });
      mains.forEach((x, i) => mains.forEach((y, j) => { if (i !== j && portions(x) > 2 && portions(y) < 4) moves.push(shift(cur, nb + i, nb + j)); }));
      for (let i = 0; i < nb; i++) for (const r of B) if (!has(cur, r)) moves.push(put(cur, i, r)); // breakfasts too
      if (nb > 1) for (let i = 0; i < nb; i++) moves.push([...bSplit(cur[i] | NONE), ...mains]);
      for (const d of moves) { const e2 = ev(d); if (e2.floor < e.score - 1e-9 && price(e2).score < e.score - 1e-9) { cur = d; e = e2; improved = true; } }
    }
    best = quick ? evaluate(named(e.week)) : e;
    if (quick && !(Math.abs(best.score - e.score) < 1e-6 && best.shop === e.shop && best.total === e.total)) return WRONG;
  }
  return best && { portions: best.portions, ok: best.ok, total: best.total, weekly: best.weekly, stock: best.stock, shop: best.shop, protein: best.avg, kcal: best.avgKcal, noBreakfast: !B.length, overBudget: best.over, shortProtein: best.short, problems: best.problems, tried, ms: Date.now() - t0 };
}
