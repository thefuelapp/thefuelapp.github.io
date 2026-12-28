// What Fuel remembers about you, as plain functions: your kitchen, the allergens you avoid, what is left from last week, when to offer new
// targets, your run of weeks, and what you have saved. No page and no storage here. app.js keeps the answers in S; tests/memory.test.mjs.
import { retargetFor, round2 } from './planner.js';

// ---------- kitchen ----------
export const KIT = ['hob', 'oven', 'microwave', 'air-fryer', 'slow cooker'];
export const KIT_NAMES = { hob: 'Hob', oven: 'Oven', microwave: 'Microwave', 'air-fryer': 'Air fryer', 'slow cooker': 'Slow cooker' };
/** the kit a saved setting means: never set = everything */
export const kitOf = (settings) => (Array.isArray(settings?.kit) ? settings.kit : KIT);
/** what this recipe needs that the kitchen does not have. A recipe with no equipment can be made anywhere; kit we do not ask about never rules one out */
export const missingKit = (recipe, kit) => (recipe.equipment || []).filter((e) => KIT.includes(e) && !kit.includes(e));
export const needsText = (missing) => (missing.length ? `Needs ${missing.map((k) => `${/^[aeiou]/.test(k) ? 'an' : 'a'} ${KIT_NAMES[k].toLowerCase()}`).join(' and ')}` : '');
export const FEW = 3; // under this many cookable meals in a slot, the others are shown greyed instead of leaving a near-empty page

// ---------- allergens ----------
// The 14 that UK law makes shops name. data/allergens.json says which of our ingredients obviously contain them. Anything not in that file is
// unknown, not safe: nothing built on this may say a meal is free of anything.
export const ALLERGENS = { celery: 'Celery', gluten: 'Gluten', crustaceans: 'Crustaceans', eggs: 'Eggs', fish: 'Fish', lupin: 'Lupin', milk: 'Milk', molluscs: 'Molluscs', mustard: 'Mustard', nuts: 'Tree nuts', peanuts: 'Peanuts', sesame: 'Sesame', soya: 'Soya', sulphites: 'Sulphites' };
/** the allergens we know a recipe contains. resolve = what is really bought for an ingredient (oat milk for milk) */
export function allergensIn(recipe, map, resolve = (id) => id) { const out = new Set(); for (const { id } of recipe.ingredients || []) for (const a of map[resolve(id)] || []) out.add(a); return Object.keys(ALLERGENS).filter((a) => out.has(a)); }

// ---------- foods people do not eat ----------
// What each tick under "Anything you don't eat?" hides, by ingredient. Ingredients no recipe uses yet are listed too, so a new recipe is covered
// from its first day; tests/memory.test.mjs fails when one is missing. Where it depends on the brand it is hidden (Thai curry paste can have shrimp
// in it, protein bars milk and peanuts, gravy beef, chicken burgers buttermilk).
export const AVOID = {
  fish: { label: 'Fish & tuna', ids: ['tuna', 'salmon', 'prawns', 'cod', 'white_fish_frozen', 'smoked_salmon', 'mackerel_tin', 'sardines_tin', 'fish_fingers', 'worcestershire', 'fish_sauce', 'oyster_sauce', 'curry_paste'] },
  pork: { label: 'Pork', ids: ['pork_mince_5', 'nduja', 'bacon', 'sausages', 'ham', 'chorizo', 'pepperoni', 'pork_loin', 'gammon'] },
  beef: { label: 'Beef', ids: ['beef_mince_5', 'beef_bowl', 'steak', 'thin_cut_steak', 'diced_beef', 'beef_burgers', 'meatballs_ready', 'beef_jerky', 'gravy_granules'] },
  thigh: { label: 'Chicken thighs', ids: ['chicken_thigh'] },
  eggs: { label: 'Eggs', ids: ['egg', 'egg_whites', 'eggs_free_range', 'light_mayo', 'mayo', 'sriracha_mayo', 'tagliatelle', 'egg_noodles', 'quorn_mince', 'quorn_pieces', 'peri_peri', 'gochujang'] },
  dairy: { label: 'Dairy', ids: ['cheddar', 'skyr', 'cottage_cheese', 'milk', 'butter', 'parmesan', 'greek_yoghurt', 'natural_yoghurt', 'protein_yogurt', 'cream_cheese', 'double_cream', 'sour_cream', 'quark', 'halloumi', 'feta', 'mozzarella', 'cheddar_mozzarella', 'red_leicester', 'paneer', 'cheese_slices', 'cheese_portions', 'protein_powder', 'rtd_protein_shake', 'protein_bar', 'pesto', 'naan', 'nutella', 'chicken_burgers', 'smoked_paprika'] },
  spicy: { label: 'Spicy food', ids: ['sriracha', 'chilli_powder', 'curry_paste', 'sweet_chilli', 'jalapenos', 'chilli_oil', 'chilli_flakes', 'chilli', 'chipotle_paste', 'cayenne', 'hot_sauce', 'harissa', 'gochujang', 'peri_peri', 'sriracha_mayo', 'nduja', 'chorizo', 'pepperoni', 'curry_powder', 'curry_sauce_jar', 'fajita_seasoning', 'taco_seasoning', 'cajun', 'enchilada_sauce', 'salsa'] },
  nuts: { label: 'Peanuts', ids: ['peanut_butter', 'peanuts', 'mixed_nuts', 'protein_bar'] },
  coconut: { label: 'Coconut', ids: ['coconut_milk', 'light_coconut_milk', 'coconut_cream', 'coconut_oil'] },
};

// ---------- left from last week ----------
/** what a week started with: [{ id, amount }], amount true = plenty. rolled = answers from the check-in; staples = carried over by carryStaples */
export function carriedOver(week, last, isStaple = () => false) {
  const have = week?.pantry || {}, out = Object.keys(week?.rolled || {}).filter((id) => typeof have[id] === 'number' && have[id] > 0).map((id) => ({ id, amount: have[id] }));
  const before = new Set([...Object.entries(last?.pantry || {}).filter(([, v]) => v === true).map(([id]) => id), ...Object.entries(last?.ticks || {}).filter(([, on]) => on).map(([k]) => k.split(':')[1])]);
  for (const id of Object.keys(have)) if (have[id] === true && before.has(id) && isStaple(id)) out.push({ id, amount: true });
  return out;
}

// ---------- targets ----------
/** After a weigh-in: { weight, kcal, prot, byHand } when it is 1 kg or more from the weight the targets are based on and they would change;
 *  otherwise null. declined = the weight at the last "not now", so the same kilo is not offered twice. */
export function weighInOffer(settings, kg, declined = null) {
  if (!(kg >= 30 && kg <= 200) || Math.abs(kg - settings.weight) < 1 - 1e-9 || (declined != null && Math.abs(kg - declined) < 1 - 1e-9)) return null;
  const t = retargetFor({ ...settings, weight: kg }, settings.weight, settings.goal);
  return t && { weight: Math.round(kg * 10) / 10, ...t };
}

// ---------- a run of weeks ----------
const back = (iso, days) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - days); return d.toISOString().slice(0, 10); };
const total = (o) => Object.values(o || {}).reduce((t, n) => t + (n > 0 ? +n : 0), 0);
export const STREAK_MEALS = 7;
/** { weeks, best, lastWeek, due }: a week counts when 7 or more meals were planned and its Sunday check-in was done. Worked out from the
 *  weeks and check-ins each time. A missed week puts `weeks` back to 0 and `best` stays. This week, and last week while its check-in can
 *  still be done, are not missed yet; due = last week is the one to do. */
export function streakFor(state, thisMon) {
  const checkins = state.checkins || {}, weeks = state.weeks || {}, planned = (k) => Math.max(total(checkins[k]?.planned), total(weeks[k]?.portions)) >= STREAK_MEALS;
  const counts = (k) => !!checkins[k] && planned(k), run = (k) => { let n = 0; while (counts(k)) { n++; k = back(k, 7); } return n; };
  const last = back(thisMon, 7); let from = counts(thisMon) ? thisMon : last, due = false;
  if (from === last && !counts(last) && !checkins[last] && planned(last)) { due = true; from = back(last, 7); }
  const n = run(from), all = Object.keys(checkins).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && k <= thisMon && counts(k)).sort();
  return { weeks: n, best: Math.max(n, +state.streak?.best || 0, ...all.map(run)), lastWeek: all.at(-1) || null, due: due && n > 0 };
}

// ---------- money saved ----------
export const MEAL_DEAL = { normal: 4.25, clubcard: 3.85 }; // Tesco, reported by Which? (prices.html)
// There is no takeaway figure we can point to, so there is no default: the person types their own. Cameron to confirm one if he wants it.
export const TAKEAWAY_DEFAULT = null;
/** what one meal is compared with, in pounds, or null when it is a takeaway and nobody has said what one costs */
export function benchmarkOf(settings) {
  if (settings?.savedVs === 'takeaway') return settings.takeawayPrice > 0 ? settings.takeawayPrice : TAKEAWAY_DEFAULT;
  return settings?.savedClubcard ? MEAL_DEAL.clubcard : MEAL_DEAL.normal;
}
/** { saved, weeks, meals, spent } over the checked-in weeks: meals eaten × benchmark, less what the food cost (the till, or the list when no till
 *  was given), never below 0 for a week. A week with no figure at all is left out. */
export function savedTotal(spendLog, checkins, benchmark) {
  const out = { saved: 0, weeks: 0, meals: 0, spent: 0 }; if (!(benchmark > 0)) return out;
  for (const [k, c] of Object.entries(checkins || {})) {
    const meals = total(c?.eaten), spend = typeof c?.till === 'number' ? c.till : spendLog?.[k]?.total; if (!(spend >= 0) || spend === null) continue;
    out.weeks++; out.meals += meals; out.spent = round2(out.spent + spend); out.saved = round2(out.saved + Math.max(0, meals * benchmark - spend));
  }
  return out;
}
