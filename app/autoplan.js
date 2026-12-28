// "Plan my week for me": finds a sensible, cheap week for one person in well under a second on most phones.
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
const FAMILY = { chicken_breast: 'chicken', chicken_thigh: 'chicken', chicken_mince: 'chicken' };

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const isBreakfast = (r) => r.slots.length === 1 && r.slots[0] === 'breakfast';
const isMain = (r) => !r.slots.includes('snack') && !r.slots.includes('breakfast') && (r.slots.includes('lunch') || r.slots.includes('dinner'));

// All ways to split n portions into k mains of 2–4 portions each (largest first).
function splitsFor(n) {
  const out = [];
  const go = (left, k, max, acc) => { if (!left) { if (acc.length >= 2) out.push(acc); return; } for (let p = Math.min(4, max, left); p >= 2; p--) if (left - p === 0 || left - p >= 2) go(left - p, k, p, [...acc, p]); };
  go(n, 0, 4, []);
  return out.filter((s) => s.length >= Math.min(3, Math.ceil(n / 4)) && s.length <= 5);
}

// Prices and scores one week for planWeek below, which tries thousands of them, so nothing is worked out twice. The rules themselves stay in
// planner.js: P.autoLayout runs once per pattern of portions, P.netPantry and P.bestPack once per ingredient and amount, and the answers are kept.
// Only the adding up and the ranking of the shops are done here (tests/autoplan-score.test.mjs checks them against planner.js's own baskets).
// Recipes and ingredients are known by their place in `pool` and `ING`. A week is { b, m }: breakfasts and mains as [place in pool, portions].
export function weekScorer(o) {
  const { P, ING, pool, core = new Set(), liked = new Set(), days, cookDay = 6, kcal, protein, budget = Infinity, pantry = {}, resolve = (id) => id, choiceOf = () => null, differentFrom = null } = o;
  const D = days.filter(Boolean).length, NS = P.SHOPS.length;
  const at = new Map(pool.map((r, i) => [r.id, i])), ingAt = new Map(ING.map((x, i) => [x.id, i]));
  const mainProtein = (r) => { let best = null; for (const { id, qty } of r.ingredients) { const it = ING[ingAt.get(id)]; if (!it) continue; const p = it.unit === 'each' ? it.protein * qty : (it.protein * qty) / 100; if (!best || p > best.p) best = { id, p }; } return FAMILY[best?.id] || best?.id; };
  const kinds = new Map(), kindNo = (k) => { if (!kinds.has(k)) kinds.set(k, kinds.size); return kinds.get(k); };
  const info = P.sizeAll(pool, { kcal, protein }, ING).map((r, i) => { // v94: one size per recipe, the same whatever the week holds
    const keeps = !!r.freezer || r.cookMinutes === 0; // freezes, or is made on the day: never too old
    const kind = { slots: r.slots, freezer: keeps, fridgeDays: keeps ? 0 : r.fridgeDays }; // all that decides where a recipe lands in the week
    return { id: r.id, kind, kindNo: kindNo(JSON.stringify(kind)), protein: P.proteinPerPortion(r, ING), kcal: P.kcalPerPortion(r, ING), family: mainProtein(pool[i]), lunchOnly: r.slots.length === 1 && r.slots[0] === 'lunch', cuisines: CUISINES.map((t) => (r.tags || []).includes(t)),
      core: core.has(r.id), liked: liked.has(r.id), kept: !!differentFrom?.[r.id], uses: r.ingredients.map((x) => ({ i: ingAt.get(resolve(x.id)), qty: x.qty })).filter((x) => x.i !== undefined) };
  });

  // Where the portions land depends on how many there are of each kind of recipe, not on which recipe it is, so a few hundred layouts of stand-ins do for thousands of weeks.
  const layouts = new Map();
  function layoutFor(list) {
    let key = ''; for (const [r, n] of list) key += `${n}x${info[r].kindNo} `;
    let L = layouts.get(key); if (L) return L;
    const stand = list.map(([r], i) => ({ id: `r${i}`, cookMinutes: 1, ...info[r].kind }));
    const { grid } = P.autoLayout(Object.fromEntries(list.map(([, n], i) => [`r${i}`, n])), stand, cookDay, days, {});
    const st = P.gridStats(grid, [], [], 0, days), counts = Object.entries(P.gridCounts(grid)).map(([id, n]) => [+id.slice(1), n]);
    L = { counts, full: st.filled === st.slots, late: stand.some((r) => P.tubPlan(r, grid, cookDay, {}).late.length), twice: grid.some((d, i) => days[i] && d.lunch && d.lunch === d.dinner) };
    layouts.set(key, L); return L;
  }

  // What one ingredient costs at each shop once the pantry is taken off, or null when the pantry covers it. As app.js shopTotals: something a shop
  // doesn't sell costs what the cheapest other shop asks (away); something with no price on file counts as unpriced.
  const items = ING.map((it) => ({ have: pantry[it.id], picks: (choiceOf(it.id) || []).map((c) => ingAt.get(c)), lines: new Map() }));
  function lineFor(i, amount, have, kept) {
    let l = kept?.get(amount); if (l !== undefined) return l;
    const it = ING[i], need = P.netPantry({ [it.id]: amount }, { [it.id]: have })[it.id];
    if (need === undefined) l = null;
    else {
      const best = P.SHOPS.map((s) => P.bestPack(it, s, need)), cost = best.map((b) => (b ? P.round2(b.cost) : null));
      const other = (s) => { let m = null; cost.forEach((c, k) => { if (k !== s && c !== null && (m === null || c < m)) m = c; }); return m || 0; };
      const notSold = P.SHOPS.map((s, k) => !best[k] && (it.unavailable || []).includes(s));
      l = { stock: !!it.staple, exact: best.map((b) => (b ? b.cost : 0)), cost: cost.map((c) => c || 0), missing: best.map((b) => (b ? 0 : 1)), away: notSold.map((x, k) => (x ? other(k) : 0)), unpriced: notSold.map((x, k) => (!best[k] && !x ? 1 : 0)) };
    }
    kept?.set(amount, l); return l;
  }

  const amount = new Float64Array(ING.length), listed = new Int32Array(ING.length), generic = new Int32Array(ING.length); let order = [], lines = [], turn = 0;
  const need = (i, q) => { if (listed[i] === turn) amount[i] += q; else { listed[i] = turn; amount[i] = q; generic[i] = -1; order.push(i); } };
  function shop(list, L) { // the week's shop: which one, and what it comes to
    turn++; order = []; lines = [];
    for (const [k, n] of L.counts) for (const u of info[list[k][0]].uses) need(u.i, u.qty * n);
    for (let k = 0, end = order.length; k < end; k++) { const i = order[k], picks = items[i].picks; if (!picks.length) continue; listed[i] = 0; order[k] = -1; const q = amount[i] / picks.length; for (const c of picks) if (c !== undefined) { need(c, q); generic[c] = i; } } // "your pick" lines become the picks
    for (const i of order) {
      if (i < 0) continue; const it = items[i], g = generic[i], viaPick = it.have === undefined && g >= 0 && items[g].have !== undefined; // ticked in the Pantry as the "your pick" line
      const l = lineFor(i, amount[i], viaPick ? items[g].have : it.have, viaPick ? null : it.lines); if (l) lines.push(l);
    }
    let best = null;
    for (let s = 0; s < NS; s++) {
      let total = 0, away = 0, missing = 0, unpriced = 0; for (const l of lines) { total += l.exact[s]; away += l.away[s]; missing += l.missing[s]; unpriced += l.unpriced[s]; }
      total = P.round2(total); const all = P.round2(total + away);
      const by = !best ? -1 : (unpriced - best.unpriced) || (all - best.total) || (missing - best.missing) || (total - best.own); // anything unpriced, then the price; a tie goes as P.compareShops ranks them
      if (by < 0) best = { s, unpriced, total: all, missing, own: total };
    }
    let stock = 0; for (const l of lines) if (l.stock) stock += l.cost[best.s] + l.away[best.s];
    stock = P.round2(stock); return { shop: P.SHOPS[best.s], total: best.total, stock, weekly: P.round2(best.total - stock), priced: !best.unpriced };
  }

  const cap = Math.round(protein * 1.25);
  const total = (e, food, over, problems) => { const merit = food - 0.6 * e.classics - 0.3 * Math.max(0, Math.min(e.avg, cap) - protein) + 6 * e.shared; return merit + problems * 1000 + (over > 0 ? 200 + over * 50 : 0) + e.short * 20 + e.kShort * 0.02; };
  // Everything about a week except its price. floor = the lowest score it could end up with, as if the food were free. When even that is
  // too high (too old by Friday, four curries, low on protein), the search can turn the week down without pricing it. price(e) fills in the rest, once.
  // list = the week's recipes in the order the plan is saved in (breakfasts, then mains; most portions first, then by id), because the layout follows that order.
  function start(c, list) {
    const L = layoutFor(list), problems = [];
    let p = 0, k = 0; for (const [i, n] of L.counts) { const x = info[list[i][0]]; p += x.protein * n; k += x.kcal * n; }
    const avg = Math.round(p / D), avgKcal = Math.round(k / D);
    if (!L.full) problems.push('not full');
    if (L.late) problems.push('too old by then');
    const noPriceAt = problems.length; // where price() adds its own reason
    if (c.m.reduce((t, [i, n]) => t + (info[i].lunchOnly ? n : 0), 0) > D) problems.push('too many lunch-only portions');
    if (c.m.length > 3) CUISINES.forEach((_, t) => { if (c.m.filter(([i]) => info[i].cuisines[t]).length > 3) problems.push('cuisine'); });
    if (L.twice) problems.push('same lunch and dinner');
    if (c.m.length > 3 && c.m.some(([a]) => c.m.filter(([b]) => info[a].family === info[b].family).length > 3)) problems.push('protein family');
    const short = Math.max(0, protein - avg), kShort = kcal ? Math.max(0, Math.round(kcal * 0.93 - avgKcal)) : 0; // calories under 93% of the target cost about 2p per kcal in the score: fuller days win when the price is close
    const classics = [...c.b, ...c.m].reduce((t, [i, n]) => t + (info[i].core ? n : 0), 0) + c.m.reduce((t, [i, n]) => t + (info[i].liked ? n * 0.7 : 0), 0); // a liked main counts like a core one (0.6 × 0.7 ≈ £0.42 a portion)
    const shared = c.m.filter(([i]) => info[i].kept).length; // mains kept from the week just shown (breakfast can stay)
    const e = { list, L, problems, avg, avgKcal, short, kShort, classics, shared, noPriceAt, score: null }; e.floor = total(e, 0, 0, problems.length); return e;
  }
  function price(e) {
    if (e.score !== null) return e;
    const r = shop(e.list, e.L); if (!r.priced) e.problems.splice(e.noPriceAt, 0, 'something has no price');
    Object.assign(e, r, { over: Math.max(0, P.round2(r.weekly - budget)) }); e.score = e.floor = total(e, r.total, e.over, e.problems.length);
    e.ok = !e.problems.length && !e.short && !e.over; return e;
  }
  return { at, start, price };
}

/**
 * @param o.P          planner.js
 * @param o.ING        every ingredient (with the user's own)
 * @param o.pool       recipes the person can be given (already filtered for what they don't eat), unscaled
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
 * @param o.budgetMs   time budget for the search
 */
export function planWeek(o) {
  const { P, pool, days, seed = 1, budgetMs = 1600 } = o;
  const t0 = Date.now(), D = days.filter(Boolean).length, { at, start, price } = weekScorer(o);
  const B = pool.filter(isBreakfast).map((r) => at.get(r.id)), M = pool.filter(isMain).map((r) => at.get(r.id)); // as places in pool, which is how the scorer knows them
  if (!D || !B.length || M.length < 2) return null;

  // The same week always has the same key: a code per recipe, most portions first, then by id (the order the plan is saved in).
  const N = pool.length, byId = [...at.keys()].sort((a, b) => (a < b ? -1 : 1)).map((id) => at.get(id)), rank = []; byId.forEach((i, k) => { rank[i] = k; });
  let codes = []; const coded = (xs) => { const from = codes.length; for (const [i, n] of xs) { const x = (7 - n) * N + rank[i]; let k = codes.length; while (k > from && codes[k - 1] > x) { codes[k] = codes[k - 1]; k--; } codes[k] = x; } };
  const keyOf = (c) => { codes = []; coded(c.b); coded(c.m); return codes.join(); };
  const listOf = () => codes.map((x) => [byId[x % N], 7 - Math.floor(x / N)]);

  const rand = rng(seed); const pick = (xs) => xs[Math.floor(rand() * xs.length)];
  const SPLITS = splitsFor(2 * D).filter((s) => s.length <= M.length);
  if (!SPLITS.length) return null;
  const seen = new Map();
  const ev = (c) => { const k = keyOf(c); let e = seen.get(k); if (!e) { e = start(c, listOf()); seen.set(k, e); } return e; };
  const clone = (c) => ({ b: c.b.map((x) => [...x]), m: c.m.map((x) => [...x]) });
  const bSplit = (b1, b2 = null) => (b2 !== null ? [[b1, Math.ceil(D / 2)], [b2, Math.floor(D / 2)]] : [[b1, D]]);
  const randomStart = () => {
    const split = pick(SPLITS); const ms = []; let g = 0; while (ms.length < split.length && g++ < 200) { const id = pick(M); if (!ms.includes(id)) ms.push(id); }
    const b1 = pick(B); let b2 = null; if (B.length > 1 && D > 1 && rand() < 0.4) { b2 = pick(B); while (b2 === b1) b2 = pick(B); }
    return { b: bSplit(b1, b2), m: ms.map((id, i) => [id, split[i]]) };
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
    const asCand = (x) => { const b = [], m = []; for (const [id, n] of x.list) (isBreakfast(pool[id]) ? b : m).push([id, n]); return { b, m }; };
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
    best = e;
  }
  return best && { portions: Object.fromEntries(best.list.map(([i, n]) => [pool[i].id, n])), ok: best.ok, total: best.total, weekly: best.weekly, stock: best.stock, shop: best.shop, protein: best.avg, kcal: best.avgKcal, overBudget: best.over, shortProtein: best.short, problems: best.problems, tried: seen.size, ms: Date.now() - t0 };
}
