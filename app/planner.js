// Pure planning logic. No DOM, no storage. Unit-tested in tests/planner.test.mjs.

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const SLOTS = ['breakfast', 'lunch', 'dinner'];
// The shops the app offers. The first four are always here; Waitrose and M&S join (offerShops) once enough of their prices are in,
// so everything that walks SHOPS leaves a hidden shop out without having to know about it. Lidl publishes no prices online.
export const SHOPS = ['aldi', 'asda', 'tesco', 'sainsburys'];
export const NEW_SHOPS = ['waitrose', 'mands'];
export const SHOP_NAMES = { aldi: 'Aldi', lidl: 'Lidl', asda: 'ASDA', tesco: 'Tesco', sainsburys: "Sainsbury's", waitrose: 'Waitrose', mands: 'M&S', any: 'Any shop' };
export const SHOP_COVERAGE = 0.8; // a new shop shows only when it prices this share of the foods people buy each week
/** the share of ingredients that are not staples this shop has a price for, 0 to 1 */
export function shopCoverage(ingredients, shop) {
  const core = ingredients.filter((i) => !i.staple && !i.hidden && !(i.choices || []).length);
  return core.length ? core.filter((i) => (i.packs || []).some((p) => p.shop === shop && p.price > 0 && p.size > 0)).length / core.length : 0;
}
/** put the new shops that have enough prices into SHOPS, and take out any that no longer do; returns SHOPS */
export function offerShops(ingredients) {
  const on = NEW_SHOPS.filter((s) => shopCoverage(ingredients, s) >= SHOP_COVERAGE);
  SHOPS.splice(0, SHOPS.length, ...SHOPS.filter((s) => !NEW_SHOPS.includes(s)), ...on); return SHOPS;
}

// Same list in, same lookup out: this used to be rebuilt on every call (over a thousand times per tap on the Plan tab).
// Remembered per array; rebuilt when the array grows, shrinks or has its first or last item replaced. Items edited in place are seen as-is (same objects).
const BYID = new WeakMap();
const byId = (list) => {
  const n = list.length; let m = BYID.get(list);
  if (!m || m.n !== n || m.first !== list[0] || m.last !== list[n - 1]) { m = { n, first: list[0], last: list[n - 1], map: Object.fromEntries(list.map((x) => [x.id, x])) }; BYID.set(list, m); }
  return m.map;
};

// ---------- nutrition ----------
export function kcalPerPortion(recipe, ingredients) {
  const ing = byId(ingredients);
  let k = 0;
  for (const { id, qty } of recipe.ingredients) {
    const it = ing[id]; if (!it || !it.kcal) continue;
    k += it.unit === 'each' ? it.kcal * qty : (it.kcal * qty) / 100;
  }
  return Math.round(k);
}

// Portion scaling: every quantity × factor. Returns new recipe objects; originals untouched.
export function scaleRecipes(recipes, factor = 1) {
  if (!factor || factor === 1) return recipes;
  return recipes.map((r) => ({ ...r, ingredients: r.ingredients.map((x) => ({ id: x.id, qty: Math.round(x.qty * factor * 100) / 100 })) }));
}

// Sensible portion factor from bodyweight (kg) and goal.
export function portionFactor(weightKg, goal) {
  let f = weightKg < 60 ? 0.75 : weightKg < 72 ? 0.85 : weightKg < 85 ? 0.95 : weightKg < 95 ? 1.05 : weightKg < 110 ? 1.15 : 1.25;
  if (goal === 'lose') f -= 0.1; if (goal === 'build') f += 0.1;
  return Math.round(Math.min(1.4, Math.max(0.6, f)) * 20) / 20;
}
// Rough daily calorie target for an active young adult: ~32 kcal/kg maintenance, shifted by goal.
export function kcalTargetFor(weightKg, goal) {
  const base = weightKg * 32;
  const adj = goal === 'build' ? 300 : goal === 'lose' ? -400 : goal === 'eatwell' ? -100 : 0;
  return Math.round((base + adj) / 50) * 50;
}
export function proteinTargetFor(weightKg, goal) {
  const perKg = goal === 'lose' ? 2.2 : goal === 'build' ? 2.0 : goal === 'lean' ? 1.9 : 1.4;
  return Math.round((weightKg * perKg) / 5) * 5;
}
// ---------- maintenance calories and daily targets ----------
// Maintenance = Mifflin-St Jeor resting energy × an activity factor. The daily target moves it by goal. Everything is worked out from the settings each
// time (sex, age, height, weight, activity, goal), so nothing here can go stale. Somebody set up before these were asked keeps the weight-only rule above.
export const ACTIVITY = { sitting: 1.2, light: 1.375, active: 1.55, very: 1.725, athlete: 1.9 };
export const GOAL_CHANGE = { lose: -0.2, build: 0.1, lean: 0, eatwell: 0 };
const PROTEIN_PER_KG = { lose: 2, build: 2, lean: 1.9, eatwell: 1.4 };
export const BODY_LIMITS = { age: [16, 80], height: [120, 220], weight: [30, 200] }; // years, cm, kg
export const KCAL_LIMITS = { min: 1200, max: 4500 }; // also the ends of the calorie slider in Settings
/** The lowest a cut is taken to without a professional: 1,500 kcal for men, 1,200 for women. */
export const kcalFloor = (sex) => (sex === 'm' ? 1500 : KCAL_LIMITS.min);
export const LB = 0.45359237, INCH = 2.54;
/** Whole years, whole centimetres, a tenth of a kilo: what is shown, used and saved are the same numbers. */
export const tidyBody = ({ sex, age, height, weight, activity }) => ({ sex, age: Math.floor(age), height: Math.round(height), weight: Math.round(weight * 10) / 10, activity });
/** The first answer that is missing or cannot be right: 'sex', 'age', 'height', 'weight', or 'both' when height and weight do not go together. '' = fine. */
export function bodyProblem(b) {
  if (!['m', 'f'].includes(b?.sex)) return 'sex';
  const t = tidyBody(b); for (const k of ['age', 'height', 'weight']) if (!(t[k] >= BODY_LIMITS[k][0] && t[k] <= BODY_LIMITS[k][1])) return k;
  const bmi = t.weight / (t.height / 100) ** 2; return bmi >= 12 && bmi <= 90 ? '' : 'both';
}
/** { carbs, fat } in grams that, with this protein, add up to exactly these calories (4, 4 and 9 kcal a gram). Fat is about 30%, and carbs are the rest. */
export function macrosFor(kcal, protein) {
  const left = Math.max(0, kcal - protein * 4); let fat = Math.min(Math.round((kcal * 0.3) / 9), Math.floor(left / 9));
  const r = (((left - fat) % 4) + 4) % 4; fat += r === 3 ? -1 : r; // 9 × fat leaves a remainder of fat over 4, so this is the nearest fat that leaves whole grams of carbs
  while (fat > 0 && fat * 9 > left) fat -= 4;
  return { fat: Math.max(0, fat), carbs: Math.max(0, Math.round((left - Math.max(0, fat) * 9) / 4)) };
}
/** Maintenance and the day's targets, or null when an answer is missing. held = why the target is not the goal's usual change: 'young' (under 18) and
 *  'light' (already under a healthy weight) are not given a cut, 'floor' and 'cap' are the lowest and highest we set. */
export function energyFor(st) {
  if (!st || bodyProblem(st) || !Object.hasOwn(ACTIVITY, st.activity)) return null;
  const { sex, age, height, weight, activity } = tidyBody(st), goal = Object.hasOwn(GOAL_CHANGE, st.goal) ? st.goal : 'eatwell', bmi = weight / (height / 100) ** 2;
  const bmr = 10 * weight + 6.25 * height - 5 * age + (sex === 'm' ? 5 : -161), tdee = bmr * ACTIVITY[activity], near = (x) => Math.round(x / 50) * 50; // an estimate: to the nearest 50
  let want = tdee * (1 + GOAL_CHANGE[goal]), held = '';
  if (goal === 'lose' && (age < 18 || bmi < 18.5)) { want = tdee; held = age < 18 ? 'young' : 'light'; }
  else if (goal === 'lose' && want < Math.min(kcalFloor(sex), tdee)) { want = Math.min(kcalFloor(sex), tdee); held = 'floor'; }
  if (want < KCAL_LIMITS.min) { want = KCAL_LIMITS.min; held = 'floor'; } else if (want > KCAL_LIMITS.max) { want = KCAL_LIMITS.max; held = 'cap'; }
  const kcal = near(want), lean = Math.min(weight, 30 * (height / 100) ** 2); // protein follows weight up to a BMI of 30: above that the extra weight does not need more
  const prot = Math.min(Math.round((lean * PROTEIN_PER_KG[goal]) / 5) * 5, Math.floor((kcal * 0.4) / 20) * 5, 260); // never over 40% of the calories
  return { bmr: Math.round(bmr), maintenance: near(tdee), kcal, prot, ...macrosFor(kcal, prot), held };
}
/** The targets these settings ask for: the calculator's when its questions have been answered, otherwise the weight-only rule. */
export function targetsFor(st) { const e = energyFor(st); return e ? { kcal: e.kcal, prot: e.prot } : { kcal: kcalTargetFor(st.weight, st.goal), prot: proteinTargetFor(st.weight, st.goal) }; }
// Goal or bodyweight changed in Settings: the targets the set-up questions would give now, or null when there is nothing to change (or no sensible weight).
// byHand = the current targets are not what the OLD weight and goal suggest, so the user moved the sliders and must be asked before they are overwritten. Needs no saved flag, so it works on old data.
export function retargetFor(st, oldWeight, oldGoal) {
  if (!st || !(st.weight >= 30 && st.weight <= 200)) return null;
  const { kcal, prot } = targetsFor(st), old = targetsFor({ ...st, weight: oldWeight, goal: oldGoal });
  if (kcal === st.kcalTarget && prot === st.proteinTarget) return null;
  return { kcal, prot, byHand: st.kcalTarget !== old.kcal || st.proteinTarget !== old.prot };
}

export function proteinPerPortion(recipe, ingredients) {
  const ing = byId(ingredients);
  let p = 0;
  for (const { id, qty } of recipe.ingredients) {
    const it = ing[id];
    if (!it) continue;
    p += it.unit === 'each' ? it.protein * qty : (it.protein * qty) / 100;
  }
  return Math.round(p);
}

// Cheapest per-unit price across the compared shops; null if unpriced. Packs for other shops (Lidl receipt prices kept
// on file) don't count until that shop is in SHOPS.
export function unitPrice(item) {
  let best = null;
  for (const p of item.packs || []) { if (!SHOPS.includes(p.shop) && p.shop !== 'any') continue; const u = p.price / p.size; if (best === null || u < best) best = u; }
  return best;
}

// Estimated ingredient cost of one portion at the cheapest listed prices. `unpriced` lists ingredients with no price.
export function costPerPortion(recipe, ingredients) {
  const ing = byId(ingredients);
  let cost = 0; const unpriced = [];
  for (const { id, qty } of recipe.ingredients) {
    const it = ing[id]; if (!it) continue;
    const u = unitPrice(it);
    if (u === null) unpriced.push(it.name); else cost += u * qty;
  }
  return { cost: round2(cost), unpriced };
}

// ---------- needs ----------
// `resolve` maps an ingredient id to what will actually be bought (a chosen fruit, thighs for breast).
export function aggregateNeeds(portions, recipes, resolve = (id) => id) {
  const rec = byId(recipes);
  const needs = {};
  for (const [rid, n] of Object.entries(portions)) {
    const r = rec[rid];
    if (!r || n <= 0) continue;
    for (const { id, qty } of r.ingredients) { const t = resolve(id); needs[t] = (needs[t] || 0) + qty * n; }
  }
  return needs;
}

// Empty cells per slot on enabled days.
export function freeSlots(grid, days = [true, true, true, true, true, true, true]) {
  const free = { breakfast: 0, lunch: 0, dinner: 0 };
  grid.forEach((d, i) => { if (days[i]) for (const s of SLOTS) if (!d[s]) free[s] += 1; });
  return free;
}
export const roomFor = (recipe, free) => recipe.slots.reduce((n, s) => n + free[s], 0);

// pantry[id] === true means "plenty"; a number means that much on hand (in the ingredient's unit).
export function netPantry(needs, pantry) {
  const out = {};
  for (const [id, q] of Object.entries(needs)) {
    const have = pantry[id];
    if (have === true) continue;
    const left = typeof have === 'number' ? q - have : q;
    if (left > 1e-9) out[id] = round1(left);
  }
  return out;
}

// Portions actually on the grid (what will be eaten), per recipe.
export const isOut = (v) => v === 'out';
export const isTub = (v) => typeof v === 'string' && v.startsWith('tub:');
export const tubRecipe = (v) => (isTub(v) ? v.slice(4) : null);
export const isRecipeCell = (v) => !!v && !isOut(v) && !isTub(v);

// Portions to buy/cook per recipe. Tubs (already cooked) and 'out' never count.
// opts.fresh = {"d-s": true}; opts.skipFresh drops those (for the batch-cook list).
export function gridCounts(grid, opts = {}) {
  const counts = {};
  grid.forEach((d, i) => { for (const s of SLOTS) { const v = d[s]; if (!isRecipeCell(v)) continue; if (opts.skipFresh && opts.fresh?.[`${i}-${s}`]) continue; counts[v] = (counts[v] || 0) + 1; } });
  return counts;
}
export function freshCells(grid, fresh = {}) {
  const out = [];
  grid.forEach((d, i) => { for (const s of SLOTS) if (isRecipeCell(d[s]) && fresh[`${i}-${s}`]) out.push({ day: i, slot: s, id: d[s] }); });
  return out;
}

export const packsFor = (need, size) => Math.max(1, Math.ceil(need / size - 1e-9));

function packsAvailable(item, shop) {
  return (item.packs || []).filter((p) => p.shop === shop || p.shop === 'any');
}

// Cheapest way to cover `need` at one shop: pick the pack with the lowest total cost.
function bestPack(item, shop, need) {
  let best = null;
  for (const p of packsAvailable(item, shop)) {
    const n = packsFor(need, p.size);
    const cost = n * p.price;
    if (!best || cost < best.cost - 1e-9) best = { pack: p, n, cost };
  }
  return best;
}

export function basketAt(shop, needs, ingredients) {
  const ing = byId(ingredients);
  const lines = [];
  const missing = [];
  let total = 0;
  let oldest = null;
  for (const [id, need] of Object.entries(needs)) {
    const item = ing[id];
    if (!item) continue;
    const b = bestPack(item, shop, need);
    if (!b) { missing.push({ id, name: item.name, need, unit: item.unit }); continue; }
    lines.push({ id, name: item.name, need, unit: item.unit, pack: b.pack, n: b.n, cost: round2(b.cost) });
    total += b.cost;
    if (b.pack.checked && (!oldest || b.pack.checked < oldest)) oldest = b.pack.checked;
  }
  lines.sort((a, b) => b.cost - a.cost);
  return { shop, lines, missing, total: round2(total), oldest };
}

export function compareShops(needs, ingredients, shops = SHOPS) {
  const baskets = shops.map((s) => basketAt(s, needs, ingredients));
  // Rank: full coverage first, then total.
  baskets.sort((a, b) => (a.missing.length - b.missing.length) || (a.total - b.total));
  return baskets;
}

export function cheapestSplit(needs, ingredients, shops = SHOPS, threshold = 1) {
  const ing = byId(ingredients);
  const single = compareShops(needs, ingredients, shops)[0];
  if (!single) return null;
  let best = null;
  for (let i = 0; i < shops.length; i++) {
    for (let j = i + 1; j < shops.length; j++) {
      const a = shops[i], b = shops[j];
      const alloc = { [a]: {}, [b]: {} };
      const missing = [];
      let total = 0;
      for (const [id, need] of Object.entries(needs)) {
        const item = ing[id];
        if (!item) continue;
        const pa = bestPack(item, a, need), pb = bestPack(item, b, need);
        if (!pa && !pb) { missing.push(id); continue; }
        if (!pb || (pa && pa.cost <= pb.cost)) { alloc[a][id] = need; total += pa.cost; }
        else { alloc[b][id] = need; total += pb.cost; }
      }
      if (!best || (missing.length < best.missing.length) || (missing.length === best.missing.length && total < best.total)) {
        best = { shops: [a, b], total: round2(total), missing, baskets: [basketAt(a, alloc[a], ingredients), basketAt(b, alloc[b], ingredients)] };
      }
    }
  }
  if (!best) return null;
  const saving = round2(single.total - best.total);
  if (best.missing.length > single.missing.length) return null;
  if (best.missing.length === single.missing.length && saving < threshold) return null;
  return { ...best, saving, versus: single.shop };
}

// ---------- what is left in the packs ----------
/** each basket line with what is left once the week is cooked: { id, name, unit, bought, leftover, share } */
export function packLeftovers(lines) {
  return lines.map((l) => { const bought = l.n * l.pack.size, leftover = Math.max(0, round1(bought - l.need)); return { id: l.id, name: l.name, unit: l.unit, bought, leftover, share: bought ? leftover / bought : 0 }; });
}
export const LEFTOVER_SHARE = 0.25; // under a quarter of the pack is not worth a mention
/** a rounded amount to say out loud: "400g", "1.2kg", "3" */
export function about(q, unit) { return fmtQty(unit === 'each' ? Math.max(1, Math.round(q)) : q >= 1000 ? Math.round(q / 100) * 100 : q >= 100 ? Math.round(q / 50) * 50 : Math.max(5, Math.round(q / 5) * 5), unit); }
/** up to `max` recipes that use up a leftover, one per leftover, the one that uses most of it first.
 *  opts: planned (Set of recipe ids already in the week), ok (recipe -> can this person cook and eat it), resolve (as aggregateNeeds) */
export function useUpIdeas(leftovers, recipes, { planned = new Set(), ok = () => true, resolve = (id) => id, max = 3 } = {}) {
  const pool = recipes.filter((r) => !planned.has(r.id) && !r.slots.includes('snack') && ok(r)), out = [], taken = new Set();
  for (const l of [...leftovers].filter((x) => x.share >= LEFTOVER_SHARE).sort((a, b) => b.share - a.share || (a.id < b.id ? -1 : 1))) {
    let best = null;
    for (const r of pool) {
      if (taken.has(r.id)) continue;
      const uses = r.ingredients.reduce((t, x) => t + (resolve(x.id) === l.id ? x.qty : 0), 0); if (!uses) continue;
      const used = Math.min(1, uses / l.leftover); if (!best || used > best.used + 1e-9) best = { recipe: r, leftover: l, used };
    }
    if (best) { out.push(best); taken.add(best.recipe.id); }
    if (out.length === max) break;
  }
  return out;
}
/** how much of a recipe is already on the week's list, 0 to 1 */
export function overlapScore(recipe, needs) {
  const ids = [...new Set(recipe.ingredients.map((x) => x.id))]; return ids.length ? ids.filter((id) => needs[id] > 0).length / ids.length : 0;
}

// ---------- layout ----------
// 1. Fixed-slot recipes claim their slot. 2. Flexible recipes go, portion by portion, to the slot
// where they break up the most repetition. 3. Each slot is filled day by day from the cook day:
// a recipe that can't be frozen and would otherwise run out of fridge life is placed first;
// after that, avoid repeating yesterday's meal and lead with whatever has most portions left.
export function autoLayout(portions, recipes, cookDay = 0, days = [true, true, true, true, true, true, true], locked = {}) {
  const rec = byId(recipes);
  const grid = DAYS.map(() => ({ breakfast: null, lunch: null, dinner: null }));
  for (const [k, v] of Object.entries(locked)) { const [d, sl] = k.split('-'); if (days[+d]) grid[+d][sl] = v; }
  // A Sunday cook is the Sunday BEFORE the week starts (the Cook tab says so), so the week runs Mon → Sun from it and its own Sunday is
  // seven days on, not cook day. Any other cook day sits inside the week and the days wrap round it.
  const order = (cookDay === 6 ? [0, 1, 2, 3, 4, 5, 6] : Array.from({ length: 7 }, (_, k) => (cookDay + k) % 7)).filter((d) => days[d]);
  const targetsFor = (sl) => order.filter((d) => !grid[d][sl]);
  const capOf = { breakfast: targetsFor('breakfast').length, lunch: targetsFor('lunch').length, dinner: targetsFor('dinner').length };
  const entries = Object.entries(portions).filter(([rid, n]) => rec[rid] && n > 0).sort((a, b) => b[1] - a[1]);
  const counts = { breakfast: {}, lunch: {}, dinner: {} };
  const load = { breakfast: 0, lunch: 0, dinner: 0 };
  const overflow = [];
  const add = (slot, rid) => { counts[slot][rid] = (counts[slot][rid] || 0) + 1; load[slot] += 1; };
  for (const [rid, n] of entries) if (rec[rid].slots.length === 1) { if (!counts[rec[rid].slots[0]]) overflow.push({ id: rid, unplaced: n }); else for (let i = 0; i < n; i++) add(rec[rid].slots[0], rid); } // a snack has no slot of its own
  for (const [rid, n] of entries) {
    if (rec[rid].slots.length === 1) continue;
    let unplaced = 0;
    for (let i = 0; i < n; i++) {
      const open = rec[rid].slots.filter((s) => load[s] < capOf[s]);
      if (!open.length) { unplaced++; continue; }
      const score = (s) => Math.max(0, ...Object.entries(counts[s]).filter(([r]) => r !== rid).map(([, c]) => c)) - (counts[s][rid] || 0);
      const slot = open.reduce((best, s) => (score(s) >= score(best) ? s : best), open[0]);
      add(slot, rid);
    }
    if (unplaced) overflow.push({ id: rid, unplaced });
  }
  for (const slot of SLOTS) {
    const targets = targetsFor(slot);
    const seq = sequence(counts[slot], rec, targets.length, cookDay === 6 ? 1 : 0);
    seq.forEach((rid, k) => { grid[targets[k]][slot] = rid; });
    const left = { ...counts[slot] };
    for (const rid of seq) left[rid] -= 1;
    for (const [rid, unplaced] of Object.entries(left)) {
      if (unplaced <= 0) continue;
      const o = overflow.find((x) => x.id === rid);
      if (o) o.unplaced += unplaced; else overflow.push({ id: rid, unplaced });
    }
  }
  return { grid, overflow };
}

// Lay the week out again. from = today: the days before it have gone, so their meals stay as they are and every other portion goes on the days from then on.
// Once a day that has gone had a meal in it the plan is being changed, not made, so the meals still to come stay put too: one more portion takes a free slot,
// one fewer comes out of the last day that has it. shuffle = the person asked for a new order. A snack somebody put in a slot always stays in that slot. Mutates w.
export function layWeek(w, recipes, from = 0, shuffle = false) {
  const rec = byId(recipes), days = w.days.map((on, i) => on && i >= from), gone = (w.grid || []).slice(0, from), running = !shuffle && gone.some((d) => SLOTS.some((s) => d[s]));
  const left = { ...w.portions }, locked = {};
  for (const d of gone) for (const s of SLOTS) if (isRecipeCell(d[s])) left[d[s]] -= 1;
  (w.grid || []).forEach((d, i) => { if (days[i]) for (const s of SLOTS) { const v = d[s]; if (isOut(v) || isTub(v)) locked[`${i}-${s}`] = v; else if ((running || rec[v]?.slots.every((x) => !SLOTS.includes(x))) && left[v] > 0) { locked[`${i}-${s}`] = v; left[v] -= 1; } } });
  let { grid, overflow } = autoLayout(left, recipes, w.cookDay, days, locked); const over = overflow.length > 0;
  // The week can't hold more than its slots: trim portions to what fits rather than carrying phantom extras.
  if (over) { const fit = gridCounts(grid); for (const v of Object.values(locked)) if (isRecipeCell(v)) fit[v] -= 1; ({ grid, overflow } = autoLayout(fit, recipes, w.cookDay, days, locked)); }
  gone.forEach((d, i) => { for (const s of SLOTS) grid[i][s] = isRecipeCell(d[s]) && !rec[d[s]] ? null : d[s]; }); // a deleted recipe has nothing left to show
  const at = (g, k) => g?.[+k[0]]?.[k.slice(2)], old = Object.keys(w.fresh || {}).map((k) => [k, at(w.grid, k)]).filter(([, id]) => isRecipeCell(id));
  w.grid = grid; w.overflow = overflow; if (over || from) w.portions = gridCounts(grid);
  // "Made fresh" belongs to the meal: if the meals were laid out again its tick goes with it, to the one kept longest after the cook.
  w.fresh = {}; for (const [k, id] of old) if (at(grid, k) === id) w.fresh[k] = true;
  const age = (i) => (w.cookDay !== 6 && i < w.cookDay ? -1 : cookAge(i, w.cookDay)); // eaten before the cook: last choice
  if (!running) for (const [k, id] of old) if (at(grid, k) !== id) {
    const to = grid.flatMap((d, i) => SLOTS.map((s) => [i, s])).filter(([i, s]) => i >= from && grid[i][s] === id && !w.fresh[`${i}-${s}`]).sort(([a], [b]) => age(b) - age(a))[0];
    if (to) w.fresh[to.join('-')] = true;
  }
}
// Skip a day, or put it back. Its own meals wait in w.skipped, so nothing else in the week moves and they come back with the day. A freezer tub goes back to the
// freezer meanwhile. ok(id) = may this meal come back? Mutates w and tubs.
export function toggleDay(w, i, tubs = {}, ok = () => true) {
  const day = { breakfast: null, lunch: null, dinner: null }, was = w.skipped?.[i];
  if (w.days[i]) {
    (w.skipped ||= {})[i] = { meals: w.grid[i], fresh: SLOTS.filter((s) => w.fresh?.[`${i}-${s}`]) };
    for (const s of SLOTS) { const v = w.grid[i][s]; if (isTub(v)) tubs[tubRecipe(v)] = (tubs[tubRecipe(v)] || 0) + 1; delete w.fresh?.[`${i}-${s}`]; }
  } else if (was) {
    for (const s of SLOTS) { const v = was.meals?.[s]; if (isOut(v)) day[s] = v; else if (isTub(v)) { if (tubs[tubRecipe(v)] > 0) { tubs[tubRecipe(v)] -= 1; day[s] = v; } } else if (v && ok(v)) { day[s] = v; if (was.fresh?.includes(s)) (w.fresh ||= {})[`${i}-${s}`] = true; } }
    delete w.skipped[i];
  }
  w.days[i] = !w.days[i]; w.grid[i] = day; w.portions = gridCounts(w.grid); w.overflow = [];
}

// Day-by-day pick for one slot. The k-th pick is eaten k + startAge days after the cook (startAge 1 for the Sunday-before cook: Monday is day 1).
export function sequence(countMap, rec, cap = 7, startAge = 0) {
  const left = { ...countMap };
  const out = [];
  let prev = null;
  const isFresh = (rid) => rec[rid].cookMinutes === 0; // made on the day: no shelf-life constraint
  const deadline = (rid) => (rec[rid].freezer || isFresh(rid) ? Infinity : Math.max(0, rec[rid].fridgeDays - 1));
  for (let i = 0; i < cap; i++) {
    const k = i + startAge;
    let pool = Object.keys(left).filter((rid) => left[rid] > 0);
    if (!pool.length) break;
    // Must go now or it spoils: non-freezable recipes whose remaining portions need every day left in their window.
    const must = pool.filter((rid) => deadline(rid) !== Infinity && k <= deadline(rid) && left[rid] >= deadline(rid) - k + 1);
    if (must.length) pool = must;
    const notPrev = pool.filter((rid) => rid !== prev);
    if (notPrev.length) pool = notPrev;
    const notLate = pool.filter((rid) => k <= deadline(rid));
    if (notLate.length) pool = notLate;
    pool.sort((a, b) => (deadline(a) - deadline(b)) || (left[b] - left[a]));
    const pick = pool[0];
    out.push(pick); left[pick] -= 1; prev = pick;
  }
  return out;
}

export function gridStats(grid, recipes, ingredients, extra = { protein: 0, kcal: 0 }, days = [true, true, true, true, true, true, true]) {
  const rec = byId(recipes);
  const ex = typeof extra === 'number' ? { protein: extra, kcal: 0 } : extra;
  const perDay = [], kcalPerDay = [];
  grid.forEach((d, i) => {
    if (!days[i]) { perDay.push(0); kcalPerDay.push(0); return; }
    let p = ex.protein || 0, k = ex.kcal || 0;
    for (const s of SLOTS) { const v = d[s]; const rid = isTub(v) ? tubRecipe(v) : v; if (rid && rec[rid]) { p += proteinPerPortion(rec[rid], ingredients); k += kcalPerPortion(rec[rid], ingredients); } }
    perDay.push(Math.round(p)); kcalPerDay.push(Math.round(k));
  });
  const filled = grid.reduce((n, d, i) => n + (days[i] ? SLOTS.filter((s) => d[s] && !isOut(d[s])).length : 0), 0); // skipped slots aren't planned meals
  const skipped = grid.reduce((n, d, i) => n + (days[i] ? SLOTS.filter((s) => isOut(d[s])).length : 0), 0);
  const distinct = new Set(grid.flatMap((d) => SLOTS.map((s) => (isTub(d[s]) ? tubRecipe(d[s]) : d[s])).filter((v) => v && v !== 'out'))).size;
  const active = days.filter(Boolean).length || 1;
  return { perDay, kcalPerDay, filled, distinct, skipped, slots: active * 3 - skipped, activeDays: active, avg: Math.round(perDay.reduce((a, b) => a + b, 0) / active), avgKcal: Math.round(kcalPerDay.reduce((a, b) => a + b, 0) / active) };
}

// ---------- storage ----------
// Days between the cook and eating on day d. Sunday cooks happen the day before the week starts, so Mon = 1 … Sun = 7.
export const cookAge = (d, cookDay) => (cookDay === 6 ? d + 1 : (d - cookDay + 7) % 7);
// Eaten before the cook, so there is no tub for it: an earlier day of the week, or breakfast and lunch on the day itself (you cook "tonight"). The app makes those fresh (freshMap).
export const beforeCook = (d, slot, cookDay) => cookDay !== 6 && (d < cookDay || (d === cookDay && slot !== 'dinner'));
// cookDay: index into DAYS (0 = Monday, 6 = Sunday). Portions eaten within fridgeDays of cooking go in the fridge.
export function tubPlan(recipe, grid, cookDay = 0, fresh = {}) {
  const days = [];
  if (recipe.cookMinutes === 0) return { total: 0, fridge: [], freezer: [], late: [], eatBy: null, fresh: true };
  grid.forEach((d, i) => { for (const s of SLOTS) if (d[s] === recipe.id && !fresh[`${i}-${s}`]) days.push(i); });
  const fridge = [], freezer = [], late = [];
  for (const d of days) {
    const age = cookAge(d, cookDay); // days after cooking
    if (age < recipe.fridgeDays) fridge.push(d);
    else if (recipe.freezer) freezer.push(d);
    else late.push(d);
  }
  const eatBy = DAYS[(cookDay + recipe.fridgeDays - 1) % 7];
  return { total: days.length, fridge, freezer, late, eatBy };
}

// A planned portion that was not eaten: is it still good to keep? Days count from the week's own Monday (0), so today can be 7 or more.
// frozen = it was boxed for the freezer, and only the person knows if it is still in there. freeze = it has been in the fridge, is not past its eat-by day, and freezes.
export function uneatenTub(recipe, cell, day, cookDay, fresh, today) {
  const age = fresh || !recipe.cookMinutes ? 0 : cookAge(day, cookDay);
  if (isTub(cell) || (age && age >= recipe.fridgeDays && recipe.freezer)) return { frozen: true };
  const eatBy = day - age + Math.max(1, recipe.fridgeDays) - 1; return { eatBy, past: today > eatBy, freeze: recipe.freezer && today <= eatBy };
}
// Cooked rice keeps ONE day in the fridge: the day it is cooked (fridge day 1) and the next. What is eaten later than that is frozen, or cooked on the day when the
// dish does not freeze (notFromBatch). Known by the ingredient's name, so a person's own recipe, a shared one and a changed one follow the same rule.
const RICE = /\b(rice|basmati|arborio|risotto|paella)\b/i, NOT_RICE = /noodle|cake|vinegar|paper|wine|flour|cracker|krispies|cauliflower|milk/i;
export const isRice = (item) => RICE.test(item?.name || '') && !NOT_RICE.test(item.name);
export function riceKeeps(recipe, ingredients) {
  const ing = byId(ingredients); if (!(recipe.ingredients || []).some((x) => isRice(ing[x.id]))) return recipe;
  return { ...recipe, rice: true, fridgeDays: Math.min(recipe.fridgeDays, 2) };
}
/** a rice dish that does not freeze, eaten later than the batch keeps: that portion is cooked on the day */
export const notFromBatch = (recipe, d, cookDay) => !!recipe?.rice && !recipe.freezer && recipe.cookMinutes > 0 && cookAge(d, cookDay) >= recipe.fridgeDays;
/** how long to say it keeps, in days (1 for rice), and in words */
export const keepsDays = (recipe) => (recipe.rice ? Math.min(1, recipe.fridgeDays) : recipe.fridgeDays);
export const keepsFor = (recipe) => { const n = keepsDays(recipe); return `${n} day${n === 1 ? '' : 's'}`; };

export function runSheet(portions, recipes) {
  const rec = byId(recipes);
  const list = Object.entries(portions)
    .filter(([rid, n]) => rec[rid] && n > 0 && rec[rid].cookMinutes > 0)
    .map(([rid, n]) => ({ recipe: rec[rid], portions: n }))
    .sort((a, b) => b.recipe.cookMinutes - a.recipe.cookMinutes);
  const minutes = list.reduce((m, x) => m + x.recipe.cookMinutes, 0);
  return { list, minutes };
}

export function scaleIngredients(recipe, portions, ingredients) {
  const ing = byId(ingredients);
  return recipe.ingredients.map(({ id, qty }) => {
    const it = ing[id] || { name: id, unit: 'g' };
    return { id, name: it.name, unit: it.unit, qty: it.unit === 'each' ? Math.ceil(qty * portions * 2) / 2 : round1(qty * portions) };
  });
}

export const round2 = (x) => Math.round(x * 100) / 100;
// One total, one verdict. 'stock' = over budget only because of one-off stock-ups (oil, spices, rice): said kindly, not painted red.
export function budgetVerdict(total, stock, budget) {
  const pct = budget > 0 ? Math.min(100, Math.round((total / budget) * 100)) : 100;
  const over = round2(total - budget);
  if (over <= 0.004) return { state: 'ok', left: round2(budget - total), pct };
  return { state: round2(total - stock) <= budget ? 'stock' : 'over', over, pct };
}
// Replace one recipe with another from fromDay onwards, keeping every slot where it is (eaten days, 'out' and freezer tubs are left alone). Mutates grid; returns the cells changed.
export function swapRecipe(grid, from, to, fromDay = 0) { const cells = []; grid.forEach((d, i) => { if (i < fromDay) return; for (const s of SLOTS) if (d[s] === from) { d[s] = to; cells.push([i, s]); } }); return cells; }
// Would every batch-cooked portion still be good on the day it is eaten, sitting where it is?
export const keepsInPlace = (recipe, grid, cookDay = 0, fresh = {}) => tubPlan(recipe, grid, cookDay, fresh).late.length === 0;
export const round1 = (x) => Math.round(x * 10) / 10;
export const fmtQty = (qty, unit) => (unit === 'each' ? `${qty}` : qty >= 1000 ? `${round2(qty / 1000)}${unit === 'ml' ? 'l' : 'kg'}` : `${qty}${unit}`);
export const gbp = (x) => `£${x.toFixed(2)}`;
// Optional use-by dates (Pantry). Dates are 'YYYY-MM-DD'; today is passed in so tests and the recording clock control it. UTC maths, so clock changes can't shift a day.
export const daysBetween = (fromISO, toISO) => Math.round((Date.parse(toISO + 'T00:00:00Z') - Date.parse(fromISO + 'T00:00:00Z')) / 86400000);
export function useByState(dateISO, todayISO, soonDays = 3) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO || '')) return null;
  const days = daysBetween(todayISO, dateISO); if (!Number.isFinite(days)) return null;
  return { days, state: days < 0 ? 'past' : days <= soonDays ? 'soon' : 'ok' };
}
export const useByDay = (dateISO, todayISO) => { const d = daysBetween(todayISO, dateISO); return d === 0 ? 'today' : d === 1 ? 'tomorrow' : DAYS[(new Date(dateISO + 'T00:00:00Z').getUTCDay() + 6) % 7]; };
export function useByLabel(dateISO, todayISO) { const s = useByState(dateISO, todayISO); return !s || s.state === 'ok' ? '' : s.state === 'past' ? 'Past its date' : s.days === 0 ? 'Use today' : `Use by ${useByDay(dateISO, todayISO)}`; }

// v88: one bright solid colour per meal. bg + a text colour that reads on it. Same id → same colour everywhere;
// inside one week two ids that hash to the same colour are told apart (the later one, sorted, takes the next free one).
export const MEAL_COLOURS = [['#ffd60a', '#14122a'], ['#7c3aed', '#ffffff'], ['#ff7a1a', '#ffffff'], ['#2f7bff', '#ffffff'], ['#17c964', '#06301a'], ['#ff2e7e', '#ffffff'], ['#0ea5a6', '#ffffff'], ['#e63946', '#ffffff']];
const colourIndex = (id) => { let h = 7; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % MEAL_COLOURS.length; };
export function mealColour(id) { const [bg, fg] = MEAL_COLOURS[colourIndex(id)]; return { bg, fg }; }
export function mealColours(ids) {
  const out = new Map(), taken = new Set();
  for (const id of [...new Set(ids)].sort()) {
    let i = colourIndex(id), tries = 0;
    while (taken.has(i) && tries < MEAL_COLOURS.length) { i = (i + 1) % MEAL_COLOURS.length; tries++; }
    taken.add(i); const [bg, fg] = MEAL_COLOURS[i]; out.set(id, { bg, fg });
  }
  return out;
}
export const dayProteinState = (protein, target, live) => (!live ? 'off' : protein >= target ? 'ok' : 'low');

// ---------- portion sizing (v90) ----------
// ---------- portion sizing (v94) ----------
// Each recipe has ONE size for a person, worked out from their two targets and nothing else: never from what else is in the week. So a
// meal's numbers are the same on the picker tile, in the week grid, on Shop and on Cook, and never move as meals are picked.
// A breakfast is sized as 26% of the day's protein and calories, a lunch or dinner as 37% (26 + 37 + 37 = 100; snacks sit on top and are
// never resized). Protein first: everything but the carbs is sized so the meal's protein is its share, then the carbs (rice, pasta, oats,
// bread, wraps, potatoes) are sized so the calories come as close as they can. Both in quarter steps, never under 0.5× or over 1.5× the
// recipe as written: a salad written for two tins of tuna is never "four tins", and a day that is still short shows it so a snack can fill it.
// Until v93 the week was solved as a whole (every recipe re-sized against the day totals, up to 2.5×), which put 2.4 tins of tuna in that
// salad on a 3,000 kcal target and moved every number each time a meal was picked.
export const SIZE_LIMITS = { min: 0.5, max: 1.5, step: 0.25 };
export const MEAL_SHARE = { breakfast: 0.26, main: 0.37 };
export const isCarb = (item) => item?.category === 'carb';
export const mealShare = (recipe) => (recipe.slots.includes('snack') ? 0 : recipe.slots[0] === 'breakfast' ? MEAL_SHARE.breakfast : MEAL_SHARE.main);
// A meal's kcal and protein at 1×, split into carbs (c) and everything else (p).
// A line marked `side: true` (a salad on the side) is an extra: it is left out of the split and never resized, so adding a side
// cannot shrink the main part of the meal.
export function mealSplit(recipe, ingredients) {
  const ing = byId(ingredients); const o = { pk: 0, pg: 0, ck: 0, cg: 0 };
  for (const { id, qty, side } of recipe.ingredients) {
    const it = ing[id]; if (!it || side) continue;
    const m = it.unit === 'each' ? qty : qty / 100; const c = isCarb(it);
    o[c ? 'ck' : 'pk'] += (it.kcal || 0) * m; o[c ? 'cg' : 'pg'] += (it.protein || 0) * m;
  }
  return o;
}
// { p, c }: one recipe's factors for a person (p for everything but the carbs, c for the carbs). target = { kcal, protein } a day.
export function sizeFor(recipe, target, ingredients) {
  const L = SIZE_LIMITS, fit = (x) => Math.min(L.max, Math.max(L.min, Math.round(x / L.step) * L.step));
  const share = mealShare(recipe); if (!share) return { p: 1, c: 1 };
  const m = mealSplit(recipe, ingredients);
  const K = (target?.kcal || 0) * share, G = (target?.protein || 0) * share;
  const p = G && m.pg ? fit((G - m.cg) / m.pg) : 1; // the carbs' own protein counts, at the written amount
  const c = K && m.ck ? fit((K - p * m.pk) / m.ck) : 1;
  return { p, c };
}
// Every recipe at its size for the person. Snacks, and anything that lands on 1×, come back as the same object.
export function sizeAll(recipes, target, ingredients) {
  const ing = byId(ingredients);
  return recipes.map((r) => {
    const f = sizeFor(r, target, ingredients); if (f.p === 1 && f.c === 1) return r;
    return { ...r, ingredients: r.ingredients.map((q) => (q.side ? q : { id: q.id, qty: Math.round(q.qty * (isCarb(ing[q.id]) ? f.c : f.p) * 100) / 100 })) };
  });
}
