// What Fuel remembers about you, as plain functions: your kitchen, the allergens you avoid, what is left from last week, when to offer new
// targets, your run of weeks, and what you have saved. No page and no storage here. app.js keeps the answers in S; tests/memory.test.mjs.
import { retargetFor, round2 } from './planner.js';

// ---------- kitchen ----------
export const KIT = ['hob', 'oven', 'microwave', 'air-fryer', 'slow cooker'];
export const KIT_NAMES = { hob: 'Hob', oven: 'Oven', microwave: 'Microwave', 'air-fryer': 'Air fryer', 'slow cooker': 'Slow cooker' };
/** the kit a saved setting means: never set = everything */
export const kitOf = (settings) => (Array.isArray(settings?.kit) ? settings.kit : KIT);
/** what this recipe needs that the kitchen does not have. A recipe with no equipment can be made anywhere; kit we do not ask about never rules one out.
 *  either = the ones in its list where any one does the job ("air-fry or bake"): with none of them, they come back together as one list */
export const missingKit = (recipe, kit) => {
  const any = (recipe.either || []).filter((e) => KIT.includes(e)), must = (recipe.equipment || []).filter((e) => KIT.includes(e) && !any.includes(e) && !kit.includes(e));
  return any.length && !any.some((e) => kit.includes(e)) ? [...must, any] : must;
};
const kitWord = (k) => `${/^[aeiou]/.test(k) ? 'an' : 'a'} ${KIT_NAMES[k].toLowerCase()}`;
export const needsText = (missing) => (missing.length ? `Needs ${missing.map((k) => [k].flat().map(kitWord).join(' or ')).join(' and ')}` : '');
/** the kit in words: "hob, oven or air fryer" */
export const kitText = (recipe) => { const any = recipe.either || [], name = (k) => (KIT_NAMES[k] || k).toLowerCase(); return [...(recipe.equipment || []).filter((k) => !any.includes(k)).map(name), any.map(name).join(' or ')].filter(Boolean).join(', '); };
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
  dairy: { label: 'Dairy', ids: ['cheddar', 'skyr', 'cottage_cheese', 'milk', 'butter', 'parmesan', 'greek_yoghurt', 'natural_yoghurt', 'protein_yogurt', 'cream_cheese', 'double_cream', 'sour_cream', 'quark', 'halloumi', 'feta', 'mozzarella', 'cheddar_mozzarella', 'red_leicester', 'paneer', 'cheese_slices', 'cheese_portions', 'protein_powder', 'rtd_protein_shake', 'protein_bar', 'pesto', 'naan', 'nutella', 'chicken_burgers'] },
  spicy: { label: 'Spicy food', ids: ['sriracha', 'chilli_powder', 'curry_paste', 'sweet_chilli', 'jalapenos', 'chilli_oil', 'chilli_flakes', 'chilli', 'chipotle_paste', 'cayenne', 'hot_sauce', 'harissa', 'gochujang', 'peri_peri', 'sriracha_mayo', 'nduja', 'chorizo', 'pepperoni', 'curry_powder', 'curry_sauce_jar', 'fajita_seasoning', 'taco_seasoning', 'cajun', 'enchilada_sauce', 'salsa'] },
  nuts: { label: 'Peanuts', ids: ['peanut_butter', 'peanuts', 'mixed_nuts', 'protein_bar'] },
  coconut: { label: 'Coconut', ids: ['coconut_milk', 'light_coconut_milk', 'coconut_cream', 'coconut_oil'] },
};

// ---------- how many they cook for ----------
export const MAX_PEOPLE = 6;
export const peopleOf = (settings) => (Number.isInteger(settings?.people) && settings.people >= 1 && settings.people <= MAX_PEOPLE ? settings.people : 1);

// ---------- food people like ----------
// Asked in set-up and kept in settings.likes as a plain list of these keys. A like is a push, never a rule: the week search (autoplan.js) still keeps to what they
// do not eat, their budget and their targets, and mixes in other meals. cuisine = a tag on the recipe (fakeaway = the kind of dish a takeaway sells, made at home).
export const LIKES = {
  british: { kind: 'cuisine', label: 'British classics', photo: 'pie', tag: 'british' }, fakeaway: { kind: 'cuisine', label: 'Fakeaways', photo: 'burger', tag: 'fakeaway' },
  italian: { kind: 'cuisine', label: 'Italian', photo: 'bolognese', tag: 'italian' }, mexican: { kind: 'cuisine', label: 'Mexican', photo: 'fajitas', tag: 'mexican' },
  curry: { kind: 'cuisine', label: 'Curries', photo: 'curry', tag: 'curry' }, asian: { kind: 'cuisine', label: 'Asian', photo: 'noodles-1', tag: 'asian' },
  mediterranean: { kind: 'cuisine', label: 'Greek & Med', photo: 'pitta', tag: 'mediterranean' }, cold: { kind: 'cuisine', label: 'Cold lunches', photo: 'salad-1', tag: 'cold-lunch' },
  chicken: { kind: 'protein', label: 'Chicken', ids: ['chicken_breast', 'chicken_thigh', 'chicken_mince', 'chicken_burgers', 'roast_chicken', 'whole_chicken', 'chicken_drumsticks', 'chicken_wings'] }, beef: { kind: 'protein', label: 'Beef', ids: ['beef_mince_5', 'beef_bowl', 'steak', 'thin_cut_steak', 'diced_beef', 'beef_burgers', 'meatballs_ready'] },
  pork: { kind: 'protein', label: 'Pork', ids: ['pork_mince_5', 'bacon', 'sausages', 'ham', 'chorizo', 'pork_loin', 'gammon'] }, turkey: { kind: 'protein', label: 'Turkey', ids: ['turkey_mince', 'turkey_breast'] },
  fish: { kind: 'protein', label: 'Fish & prawns', ids: ['tuna', 'salmon', 'prawns', 'cod', 'white_fish_frozen', 'smoked_salmon', 'mackerel_tin', 'sardines_tin', 'fish_fingers'] },
  eggs: { kind: 'protein', label: 'Eggs', ids: ['egg', 'egg_whites', 'eggs_free_range'] }, veggie: { kind: 'protein', label: 'Meat-free', tag: 'veggie' },
};
export const likesOf = (settings) => (Array.isArray(settings?.likes) ? Object.keys(LIKES).filter((k) => settings.likes.includes(k)) : []);
/** is this recipe one of these? A protein counts when it gives 10g or more of a portion's protein, so the egg in a fried rice does not make every rice an egg dish */
export function isLiked(recipe, key, byId) {
  const l = LIKES[key]; if (l.tag) return (recipe.tags || []).includes(l.tag);
  return (recipe.ingredients || []).reduce((t, { id, qty }) => { const i = l.ids.includes(id) && byId[id]; return i ? t + (i.unit === 'each' ? i.protein * qty : (i.protein * qty) / 100) : t; }, 0) >= 10;
}
/** how well a recipe fits what somebody likes: 1 = a cuisine and a protein they picked (or the one kind they answered), 0.5 = one of the two, 0 = neither */
export function likeScore(recipe, likes, byId) {
  const kinds = ['cuisine', 'protein'].map((k) => likes.filter((x) => LIKES[x].kind === k)).filter((x) => x.length);
  return kinds.length ? kinds.filter((ks) => ks.some((k) => isLiked(recipe, k, byId))).length / kinds.length : 0;
}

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
/** { saved, weeks, meals, spent } over the checked-in weeks: meals eaten (by everybody they cooked for) × benchmark, less what the food cost (the till, or the list when no till
 *  was given), never below 0 for a week. A week with no figure at all is left out. */
export function savedTotal(spendLog, checkins, benchmark) {
  const out = { saved: 0, weeks: 0, meals: 0, spent: 0 }; if (!(benchmark > 0)) return out;
  for (const [k, c] of Object.entries(checkins || {})) {
    const meals = total(c?.eaten) * peopleOf(c), spend = typeof c?.till === 'number' ? c.till : spendLog?.[k]?.total; if (!(spend >= 0) || spend === null) continue;
    out.weeks++; out.meals += meals; out.spent = round2(out.spent + spend); out.saved = round2(out.saved + Math.max(0, meals * benchmark - spend));
  }
  return out;
}

// ---------- words typed under "Anything else?" ----------
// A typed word hides every meal with it in the meal's name or an ingredient's. These words also mean something wider: an allergen (allergens.json),
// one of the ticks (AVOID), or foods without the word in their name. A word that could mean two things hides both.
const MEANS = [
  [/\b(gluten\w*|wheat|c[oe]+liacs?|barley|rye|spelt|semolina)\b/, { allergens: ['gluten'] }],
  [/\b(d(ai|ia)ry|lactose|milk|whey|casein)\b/, { allergens: ['milk'], groups: ['dairy'] }],
  [/\beggs?\b/, { allergens: ['eggs'], groups: ['eggs'] }],
  [/\bfish\b/, { allergens: ['fish'], groups: ['fish'] }],
  [/\bsea ?food\b/, { allergens: ['fish', 'crustaceans', 'molluscs'], groups: ['fish'] }],
  [/\b(shell ?fish|crustaceans?|mollus[ck]s?|prawns?|shrimps?|crabs?|lobsters?|mussels?|oysters?|clams?|scallops?|squid|calamari)\b/, { allergens: ['crustaceans', 'molluscs'], words: ['curry paste'] }], // Thai curry paste can have shrimp in it
  [/\bnuts?\b/, { allergens: ['nuts', 'peanuts'], groups: ['nuts'] }],
  [/\b(almonds?|cashews?|walnuts?|hazelnuts?|pecans?|pistachios?|macadamias?|pine ?nuts?)\b/, { allergens: ['nuts'] }],
  [/\b(pea|ground)nuts?\b/, { allergens: ['peanuts'], groups: ['nuts'] }],
  [/\b(soya?|soja|soya? ?beans?)\b/, { allergens: ['soya'] }],
  [/\bsesame\b/, { allergens: ['sesame'] }], [/\bmustard\b/, { allergens: ['mustard'] }], [/\bceler(y|iac)\b/, { allergens: ['celery'] }], [/\blupin\b/, { allergens: ['lupin'] }], [/\bsul(ph|f)(ite|ur)/, { allergens: ['sulphites'] }],
  [/\bpork\b/, { groups: ['pork'] }], [/\bbeef\b|^steaks?$/, { groups: ['beef'] }], [/\b(spicy|spices?|chill?i(es|s)?)\b/, { groups: ['spicy'] }],
  [/^meat$/, { groups: ['pork', 'beef'], words: ['chicken', 'turkey', 'lamb', 'duck'] }], [/^red meat$/, { groups: ['pork', 'beef'], words: ['lamb'] }], [/^poultry$/, { words: ['chicken', 'turkey', 'duck'] }],
  [/^cheeses?$/, { words: ['cheddar', 'parmesan', 'mozzarella', 'halloumi', 'feta', 'leicester', 'paneer', 'pesto'] }], [/^yogh?o?urts?$/, { words: ['yogurt', 'yoghurt', 'skyr'] }],
  [/^pasta$/, { words: ['penne', 'spaghetti', 'fusilli', 'tagliatelle', 'lasagne', 'gnocchi'] }],
];
const plain = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const stem = (t) => t.replace(/oes$/, 'o').replace(/([a-z]{3}[^aeiou])(ies|y)$/, '$1').replace(/s$/, ''); // potatoes, berries, prawns
/** "nuts, eggs and milk" is three foods */
export const typedFoods = (text) => String(text || '').split(/[,;&/\n]|\band\b|\bor\b/i).map((t) => t.trim().toLowerCase().slice(0, 40)).filter((t) => plain(t));
/** what one typed line covers: { words, allergens, groups }. names = every food and meal name: two words that are already in one mean just that
 *  food, so "coconut milk" is not read as "milk" */
export function typedMeans(text, names = []) {
  const t = plain(text), w = stem(t), out = { words: w ? [w] : [], allergens: [], groups: [] };
  if (t.includes(' ') && names.some((n) => plain(n).includes(w))) return out;
  for (const [re, m] of MEANS) if (re.test(t)) for (const k of Object.keys(m)) out[k].push(...m[k]);
  return out;
}
/** does a meal have anything these typed lines cover. byId = ingredients, resolve = what is really bought, allergens = the file, groups = the ticks */
export function typedHides(recipe, means, { byId, resolve = (id) => id, allergens, groups }) {
  const ids = [...new Set((recipe.ingredients || []).flatMap(({ id }) => [id, resolve(id), ...(byId[id]?.choices || [])]))], names = [recipe.name, ...ids.map((id) => byId[id]?.name || id)].map(plain).join(' | ');
  return means.some((m) => m.words.some((w) => names.includes(w)) || ids.some((id) => m.groups.some((g) => groups[g]?.ids.includes(id)) || (allergens?.[id] || []).some((a) => m.allergens.includes(a))));
}

// ---------- meals planned before a food was ticked ----------
const mealIn = (cell) => (typeof cell === 'string' && cell !== 'out' ? cell.replace(/^tub:/, '') : null); // a freezer tub is still that meal
/** the meals (from day `from` on) and snacks in a week that `test` picks out, each once */
export function plannedThat(week, test, from = 0) {
  const meals = (week?.grid || []).slice(from).flatMap((d) => Object.values(d || {}).map(mealIn)), snacks = Object.keys(week?.snacks || {}).filter((id) => week.snacks[id] > 0);
  return [...new Set([...meals, ...snacks])].filter((id) => id && test(id));
}
/** leaves their places in the week empty. Days before `from` stay as they were. Returns the freezer tubs it took out, one entry each, to go back in the freezer */
export function takeOut(week, ids, from = 0) {
  const tubs = []; (week.grid || []).forEach((d, i) => { for (const s of Object.keys(d)) { const id = mealIn(d[s]); if (i < from || !ids.includes(id)) continue; if (d[s] !== id) tubs.push(id); d[s] = null; delete week.fresh?.[`${i}-${s}`]; } });
  for (const id of ids) delete week.snacks?.[id];
  return tubs;
}
