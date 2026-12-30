// "Plan my week for me": finds a sensible, cheap week for one person in a second or two, on the phone.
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
  function evaluate(c, portions = portionsOf(c), r = priceSlowly(portions)) {
    const problems = [];
    if (r.st.filled !== r.st.slots - (noBreakfast ? D : 0)) problems.push('not full');
    if (r.late) problems.push('too old by then');
    if (!r.priced) problems.push('something has no price');
    if (c.m.filter(([id]) => lunchOnly(id)).reduce((t, [, n]) => t + n, 0) > D) problems.push('too many lunch-only portions');
    for (const tag of CUISINES) if (c.m.filter(([id]) => (recById[id].tags || []).includes(tag)).length > 3) problems.push('cuisine');
    if (r.grid.some((d, i) => days[i] && d.lunch && d.lunch === d.dinner)) problems.push('same lunch and dinner');
    const fam = {}; for (const [id] of c.m) fam[mainProtein[id]] = (fam[mainProtein[id]] || 0) + 1; if (Object.values(fam).some((n) => n > 3)) problems.push('protein family');
    const short = Math.max(0, protein - r.st.avg), kShort = kcal ? Math.max(0, Math.round(kcal * 0.93 - r.st.avgKcal)) : 0; // calories under 93% of the target cost about 2p per kcal in the score: fuller days win when the price is close
    const classics = [...c.b, ...c.m].reduce((t, [id, n]) => t + (core.has(id) ? n : 0), 0) + c.m.reduce((t, [id, n]) => t + (liked.has(id) ? n * 0.7 : 0), 0); // a liked main counts like a core one (0.6 × 0.7 ≈ £0.42 a portion)
    const shared = differentFrom ? c.m.filter(([id]) => differentFrom[id]).length : 0; // mains kept from the week just shown (breakfast can stay)
    const uses = {}; const ids = [...c.b, ...c.m].map(([id]) => id); for (const id of ids) for (const x of new Set(recById[id].ingredients.map((y) => y.id))) if (!isStock(x)) uses[x] = (uses[x] || 0) + 1;
    const others = Object.fromEntries(Object.entries(uses).map(([x, n]) => [x, n - 1])), overlap = ids.reduce((t, id) => t + P.overlapScore(recById[id], others), 0) / ids.length; // how much the meals share fresh food with each other
    return withPrice({ st: r.st, problems, short, kShort, classics, shared, overlap, portions }, r);
  }
  function withPrice(e, r) { // the last step of the score, on its own because the search often knows everything else about a week before it knows the price
    const over = Math.max(0, P.round2(r.weekly - budget));
    const merit = r.total - TIE * e.overlap - 0.6 * e.classics - 0.3 * Math.max(0, Math.min(e.st.avg, cap) - protein) + 6 * e.shared;
    e.shop = r.shop; e.total = r.total; e.weekly = r.weekly; e.stock = r.stock; e.over = over;
    e.score = merit + e.problems.length * 1000 + (over > 0 ? 200 + over * 50 : 0) + e.short * 20 + e.kShort * 0.02;
    e.ok = !e.problems.length && !e.short && !over; return e;
  }

  // ----- the same answer, quickly -----
  function quickly() {
    // Where the portions land depends on how many there are of each kind of recipe, not on which recipe it is, so a few hundred layouts of stand-ins do for thousands of weeks.
    const kinds = new Map(), info = new Map(), layouts = new Map(), at = new Map(ING.map((x, i) => [x.id, i]));
    for (const r of sizedList) {
      const keeps = !!r.freezer || r.cookMinutes === 0, kind = { slots: r.slots, freezer: keeps, fridgeDays: keeps ? 0 : r.fridgeDays, cookMinutes: 1 }, k = JSON.stringify(kind); if (!kinds.has(k)) kinds.set(k, kinds.size); // keeps: freezes, or is made on the day, so never too old
      info.set(r.id, { kind, kindNo: kinds.get(k), protein: P.proteinPerPortion(r, ING), kcal: P.kcalPerPortion(r, ING), uses: r.ingredients.map((x) => ({ i: at.get(resolve(x.id)), qty: x.qty })).filter((x) => x.i !== undefined) });
    }
    function layoutFor(portions) {
      let key = ''; const week = []; for (const id in portions) { const x = info.get(id); week.push(x); key += `${portions[id]}x${x.kindNo} `; }
      let L = layouts.get(key);
      if (!L) {
        const stand = week.map((x, i) => ({ id: `r${i}`, ...x.kind })), n = Object.values(portions);
        const { grid } = P.autoLayout(Object.fromEntries(stand.map((r, i) => [r.id, n[i]])), stand, cookDay, days, {}), { filled, slots } = P.gridStats(grid, [], [], 0, days);
        L = { grid, filled, slots, counts: Object.entries(P.gridCounts(grid)).map(([id, k]) => [+id.slice(1), k]), late: stand.reduce((t, r) => t + P.tubPlan(r, grid, cookDay, {}).late.length, 0) }; layouts.set(key, L);
      }
      let p = 0, k = 0; for (const [i, n] of L.counts) { p += week[i].protein * n; k += week[i].kcal * n; }
      return { grid: L.grid, late: L.late, counts: L.counts, week, st: { filled: L.filled, slots: L.slots, avg: Math.round(p / D), avgKcal: Math.round(k / D) }, total: 0, weekly: 0, priced: true }; // no price yet: see look()
    }

    // What one ingredient costs at each shop once the pantry is taken off, or null when the pantry covers it. Something a shop doesn't sell costs what the
    // cheapest other shop asks (away); something with no price on file counts as unpriced.
    const NS = P.SHOPS.length, items = ING.map((it) => ({ have: pantry[it.id], picks: (choiceOf(it.id) || []).map((c) => at.get(c)), lines: new Map() }));
    function lineFor(i, amount, have, kept) {
      let l = kept?.get(amount); if (l !== undefined) return l;
      const it = ING[i], need = P.netPantry({ [it.id]: amount }, { [it.id]: have })[it.id];
      if (need === undefined) l = null;
      else {
        const best = P.SHOPS.map((s) => P.bestPack(it, s, need)), cost = best.map((b) => (b ? P.round2(b.cost) : null));
        const other = (s) => { let m = null; cost.forEach((c, k) => { if (k !== s && c !== null && (m === null || c < m)) m = c; }); return m || 0; };
        const notSold = P.SHOPS.map((s, k) => !best[k] && (it.unavailable || []).includes(s));
        l = { stock: isStock(it.id), exact: best.map((b) => (b ? b.cost : 0)), cost: cost.map((c) => c || 0), missing: best.map((b) => (b ? 0 : 1)), away: notSold.map((x, k) => (x ? other(k) : 0)), unpriced: notSold.map((x, k) => (!best[k] && !x ? 1 : 0)) };
      }
      kept?.set(amount, l); return l;
    }
    const amount = new Float64Array(ING.length), listed = new Int32Array(ING.length), generic = new Int32Array(ING.length); let order = [], turn = 0;
    const need = (i, q) => { if (listed[i] === turn) amount[i] += q; else { listed[i] = turn; amount[i] = q; generic[i] = -1; order.push(i); } };
    function shopFor({ week, counts }) { // the same sums as priceSlowly, in the same order
      turn++; order = []; const lines = [];
      for (const [k, n] of counts) for (const u of week[k].uses) need(u.i, u.qty * n);
      for (let k = 0, end = order.length; k < end; k++) { const i = order[k], picks = items[i].picks; if (!picks.length) continue; listed[i] = 0; order[k] = -1; const q = amount[i] / picks.length; for (const c of picks) if (c !== undefined) { need(c, q); generic[c] = i; } } // "your pick" lines become the picks
      for (const i of order) {
        if (i < 0) continue; const it = items[i], g = generic[i], viaPick = it.have === undefined && g >= 0 && items[g].have !== undefined; // ticked in the Pantry as the "your pick" line
        const l = lineFor(i, amount[i], viaPick ? items[g].have : it.have, viaPick ? null : it.lines); if (l) lines.push(l);
      }
      let best = null;
      for (let s = 0; s < NS; s++) {
        let own = 0, away = 0, missing = 0, unpriced = 0; for (const l of lines) { own += l.exact[s]; away += l.away[s]; missing += l.missing[s]; unpriced += l.unpriced[s]; }
        own = P.round2(own); const total = P.round2(own + away);
        const by = !best ? -1 : (unpriced - best.unpriced) || (total - best.total) || (missing - best.missing) || (own - best.own); // a tie goes as P.compareShops ranks them
        if (by < 0) best = { s, unpriced, total, missing, own };
      }
      let stock = 0; for (const l of lines) if (l.stock) stock += l.cost[best.s] + l.away[best.s];
      stock = P.round2(stock); return { shop: P.SHOPS[best.s], total: best.total, weekly: P.round2(best.total - stock), stock, priced: !best.unpriced };
    }

    // A first look scores a week as if its food were free. That is the lowest it can score (floor), and when even that is too high the search turns the week down without pricing it.
    function look(c, portions = portionsOf(c)) { const r = layoutFor(portions), e = evaluate(c, portions, r); e.r = r; e.floor = e.score; e.score = null; return e; }
    function price(e) { if (e.score !== null) return e; const r = shopFor(e.r); if (!r.priced) e.problems.push('something has no price'); return withPrice(e, r); }
    return { look, price };
  }
  return { recById, portionsOf, evaluate, quickly };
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
  const B = pool.filter(isBreakfast).map((r) => r.id), M = pool.filter(isMain).map((r) => r.id);
  if (!D || M.length < 2) return null;
  const { recById, portionsOf, evaluate, quickly } = weekScorer(o), { look, price } = quick ? quickly() : { look: (c, p) => { const e = evaluate(c, p); e.floor = e.score; return e; }, price: (e) => e };

  const rand = rng(seed); const pick = (xs) => xs[Math.floor(rand() * xs.length)];
  const SPLITS = splitsFor(2 * D).filter((s) => s.length <= M.length);
  if (!SPLITS.length) return null;
  const seen = new Map();
  const ev = (c) => { const p = portionsOf(c), k = JSON.stringify(p); let e = seen.get(k); if (!e) { e = look(c, p); seen.set(k, e); } return e; };
  const clone = (c) => ({ b: c.b.map((x) => [...x]), m: c.m.map((x) => [...x]) });
  const bSplit = (b1, b2) => (b2 ? [[b1, Math.ceil(D / 2)], [b2, Math.floor(D / 2)]] : [[b1, D]]);
  const randomStart = () => {
    const split = pick(SPLITS); const ms = []; let g = 0; while (ms.length < split.length && g++ < 200) { const id = pick(M); if (!ms.includes(id)) ms.push(id); }
    const b1 = pick(B); let b2 = null; if (B.length > 1 && D > 1 && rand() < 0.4) { b2 = pick(B); while (b2 === b1) b2 = pick(B); }
    return { b: b1 ? bSplit(b1, b2) : [], m: ms.map((id, i) => [id, split[i]]) };
  };
  const neighbour = (c0) => {
    const c = clone(c0); const k = Math.floor(rand() * 5); const inM = new Set(c.m.map(([id]) => id)), inB = new Set(c.b.map(([id]) => id));
    if (k <= 1 && M.length > c.m.length) { const i = Math.floor(rand() * c.m.length); let id = pick(M); let g = 0; while (inM.has(id) && g++ < 20) id = pick(M); if (!inM.has(id)) c.m[i][0] = id; }
    else if (k === 2) { const i = Math.floor(rand() * c.m.length), j = Math.floor(rand() * c.m.length); if (i !== j && c.m[i][1] > 2 && c.m[j][1] < 4) { c.m[i][1]--; c.m[j][1]++; } }
    else if (k === 3 && B.length > 1) { const i = Math.floor(rand() * c.b.length); let id = pick(B); let g = 0; while (inB.has(id) && g++ < 20) id = pick(B); if (!inB.has(id)) c.b[i][0] = id; }
    else if (B.length > 1 && D > 1) { if (c.b.length === 1) { let id = pick(B); let g = 0; while (inB.has(id) && g++ < 20) id = pick(B); if (!inB.has(id)) c.b = bSplit(c.b[0][0], id); } else c.b = bSplit(c.b[Math.floor(rand() * 2)][0]); }
    return c;
  };
  const better = (a, b) => a.score < b.score - 1e-9 || (Math.abs(a.score - b.score) < 1e-9 && a.total < b.total);
  let best = null; const restarts = 6, iters = 2000;
  for (let r = 0; r < restarts && Date.now() - t0 < budgetMs; r++) {
    let cur = randomStart(); let e = price(ev(cur));
    for (let i = 0; i < iters; i++) {
      if ((i & 63) === 0 && Date.now() - t0 > budgetMs) break;
      const temp = 3 * Math.pow(0.004, i / iters); const nxt = neighbour(cur); const e2 = ev(nxt);
      const r = e2.floor > e.score || !(price(e2).score <= e.score) ? rand() : 0; // worse than this week: taken now and then all the same, less often as the search goes on
      if (r < Math.exp((e.score - e2.floor) / temp) && r < Math.exp((e.score - price(e2).score) / temp)) { cur = nxt; e = e2; }
      if (!best || better(e, best)) best = e;
    }
  }
  // Polish the best one: try every single swap and keep anything better, while time allows.
  if (best) {
    const asCand = (x) => { const b = [], m = []; for (const [id, n] of Object.entries(x.portions)) (isBreakfast(recById[id]) ? b : m).push([id, n]); return { b, m }; };
    let cur = asCand(best), e = best, improved = true;
    while (improved && Date.now() - t0 < budgetMs * 1.5) {
      improved = false; const inM = new Set(cur.m.map(([id]) => id));
      const moves = [];
      cur.m.forEach((_, i) => { for (const id of M) if (!inM.has(id)) { const d = clone(cur); d.m[i][0] = id; moves.push(d); } });
      cur.m.forEach((_, i) => cur.m.forEach((__, j) => { if (i !== j && cur.m[i][1] > 2 && cur.m[j][1] < 4) { const d = clone(cur); d.m[i][1]--; d.m[j][1]++; moves.push(d); } }));
      const inB = new Set(cur.b.map(([id]) => id));
      cur.b.forEach((_, i) => { for (const id of B) if (!inB.has(id)) { const d = clone(cur); d.b[i][0] = id; moves.push(d); } }); // breakfasts too
      if (cur.b.length > 1) for (const keep of cur.b) moves.push({ b: bSplit(keep[0]), m: cur.m.map((x) => [...x]) });
      for (const d of moves) { const e2 = ev(d); if (e2.floor < e.score - 1e-9 && price(e2).score < e.score - 1e-9) { cur = d; e = e2; improved = true; } }
    }
    best = quick ? evaluate(asCand(e)) : e;
    if (quick && !(Math.abs(best.score - e.score) < 1e-6 && best.shop === e.shop && best.total === e.total)) return WRONG;
  }
  return best && { portions: best.portions, ok: best.ok, total: best.total, weekly: best.weekly, stock: best.stock, shop: best.shop, protein: best.st.avg, kcal: best.st.avgKcal, noBreakfast: !B.length, overBudget: best.over, shortProtein: best.short, problems: best.problems, tried: seen.size, ms: Date.now() - t0 };
}
