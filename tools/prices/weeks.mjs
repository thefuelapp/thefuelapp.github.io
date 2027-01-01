// What example weeks cost at each shop, with any copy of the ingredients: node tools/prices/weeks.mjs [ingredients.json ...]
// One person, a full week, priced as the app prices it: whole packs, the week's food on its own, cupboard basics (oil, spices, rice, pasta) apart, and what a shop does not sell at the
// cheapest shop that does. Portions are for 2,250 kcal and 160g of protein a day. "Checked" = the share of the week's food whose price was read on the newest date in the file.
import fs from 'node:fs'; import * as P from '../../app/planner.js';
const dir = new URL('../../app/data/', import.meta.url), RAW = JSON.parse(fs.readFileSync(new URL('recipes.json', dir))).items;
export const WEEKS = {
  'The posts\' week (app/prices.html)': { chilli: 4, bang_bang_salad: 3, tuna_pasta: 3, red_curry: 2, fajitas: 1, soy_honey_chicken: 1, skyr_bowl: 4, eggs_toast: 3 },
  'The cheap one': { egg_fried_rice: 4, tuna_pasta: 4, chicken_fried_rice: 3, soy_honey_chicken: 3, eggs_toast: 7 },
  'Fakeaway week': { fajitas: 4, tikka_chicken_rice: 4, chicken_fried_rice: 3, beef_bean_burrito: 3, eggs_toast: 7 },
};
export function priceWeek(portions, ING) {
  const by = Object.fromEntries(ING.map((i) => [i.id, i])), sized = P.sizeAll(RAW, { kcal: 2250, protein: 160 }, ING), needs = P.aggregateNeeds(portions, sized);
  for (const id of Object.keys(needs)) if (by[id]?.choices?.length) { const c = by[id].choices[0]; needs[c] = (needs[c] || 0) + needs[id]; delete needs[id]; }
  const shops = P.compareShops(needs, ING), newest = ING.flatMap((i) => i.packs || []).map((p) => p.checked || '').sort().pop(), stock = (id) => !!by[id]?.staple, line = (s, id) => shops.find((b) => b.shop === s).lines.find((l) => l.id === id);
  return Object.fromEntries(shops.map((b) => { const food = b.lines.filter((l) => !stock(l.id)), away = b.missing.filter((m) => !stock(m.id)).reduce((t, m) => t + Math.min(...P.SHOPS.map((s) => line(s, m.id)?.cost ?? Infinity)), 0), total = food.reduce((t, l) => t + l.cost, 0) + away;
    return [b.shop, { week: P.round2(total), meal: P.round2(total / Object.values(portions).reduce((t, n) => t + n, 0)), basics: P.round2(b.lines.filter((l) => stock(l.id)).reduce((t, l) => t + l.cost, 0)), fresh: Math.round((food.filter((l) => l.pack.checked === newest).reduce((t, l) => t + l.cost, 0) / total) * 100) }]; }));
}
if (import.meta.url === `file://${process.argv[1]}`) for (const f of process.argv.length > 2 ? process.argv.slice(2) : [new URL('ingredients.json', dir)]) {
  const ING = JSON.parse(fs.readFileSync(f)).items; console.log(`\n${f}`);
  for (const [name, w] of Object.entries(WEEKS)) { console.log(name); for (const [s, x] of Object.entries(priceWeek(w, ING)).filter(([s]) => ['aldi', 'asda', 'tesco', 'sainsburys'].includes(s))) console.log(`  ${s.padEnd(11)} £${x.week.toFixed(2)} a week  £${x.meal.toFixed(2)} a meal  + £${x.basics.toFixed(2)} basics  ${x.fresh}% read on the newest date`); }
}
