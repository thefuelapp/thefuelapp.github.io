// "Copy a backup" and "Restore a backup" on another phone, with the real app.js. Text goes through a pretend clipboard.
import test from 'node:test'; import assert from 'node:assert/strict'; import { openApp } from './helpers/app-in-node.mjs';
const AT = '2026-12-30T12:00', MON = '2026-12-28', base = { monFirst: true, tab: 'settings', activeWeek: MON, customRecipes: [], customIngredients: [], settings: { onboarded: true, budget: 30, avoid: ['eggs'], allergens: ['fish'], weight: 80, goal: 'build', portion: 1, proteinTarget: 160, snackProtein: 24 } };
const FULL = { ...base, weeks: { [MON]: { portions: { soy_honey_chicken: 3 }, ticks: { 'aldi:rice': true }, cookDay: 0 } }, library: ['soy_honey_chicken', 'tuna_pasta'], tweaks: { soy_honey_chicken: { drop: ['honey'], add: [] } }, freshDefault: { tuna_pasta: true }, tubs: { tuna_pasta: 2 }, useBy: { chicken_breast: '2027-01-02' }, extras: [{ id: 'milk', n: 1 }], loan: { left: 900, until: '2027-03-01', perWeek: 30 },
  spendLog: { '2026-12-21': { total: 31.4, kind: 'till', meals: 18 } }, checkins: { '2026-12-21': { spent: 31.4, at: '2026-12-27' } }, meals: { tuna_pasta: { eaten: 3, skipped: 1, weeks: 1 } }, streak: { weeks: 1, best: 4, lastWeek: '2026-12-21' }, weights: [{ date: '2026-12-20', kg: 80.4 }, { date: '2026-12-27', kg: 80.9 }], look: 'olive',
  mate: { code: 'MATE99', secret: 'only-this-phone' }, trial: { start: '2026-12-01T09:00:00.000Z' }, owner: 'account-1' };
async function phone(state) { let clip = ''; const app = await openApp({ at: AT, state, swap: { navigator: { userAgent: 'test', clipboard: { writeText: async (t) => { clip = t; } } } } });
  return { app, S: app.S, copy: () => { app.press('export'); return clip; }, paste: async (txt) => { app.run(`askText = async () => ${JSON.stringify(txt)}`); app.press('import'); await new Promise((r) => setTimeout(r, 20)); return app.hint(); } }; }
test('a backup brings back everything that is yours, on a new phone', async () => {
  const b = await phone({ ...base, settings: { ...base.settings, avoid: [], allergens: [] }, weeks: {} }), said = await b.paste((await phone(FULL)).copy()); assert.match(said, /Backup restored/);
  for (const st of [b.S, b.app.saved()]) { for (const k of ['tweaks', 'freshDefault', 'tubs', 'useBy', 'extras', 'loan', 'spendLog', 'checkins', 'meals', 'weights', 'look']) assert.deepEqual(st[k], FULL[k], `${k} was left out`); assert.equal(st.streak.best, 4); for (const id of FULL.library) assert.ok(st.library.includes(id)); assert.deepEqual(st.settings.allergens, ['fish']); assert.deepEqual(st.weeks[MON].portions, FULL.weeks[MON].portions); }
});
test('what belongs to the phone or the account stays out of the text', async () => { const txt = (await phone(FULL)).copy(); assert.doesNotMatch(txt, /only-this-phone|MATE99|account-1|2026-12-01T09/); });
test('an older backup still works, and leaves what it never had alone', async () => {
  const p = await phone(FULL), before = p.app.saved().updatedAt, said = await p.paste(JSON.stringify({ weeks: { [MON]: { portions: { tuna_pasta: 2 }, ticks: {}, cookDay: 0 } }, activeWeek: MON, customRecipes: [], customIngredients: [], settings: { ...base.settings, budget: 45 }, inbox: [] }));
  assert.match(said, /Backup restored/); assert.ok(p.app.saved().updatedAt); assert.notEqual(p.app.saved().updatedAt, before, 'a restored backup is an edit, so it reaches the account'); assert.equal(p.S.settings.budget, 45); assert.deepEqual(p.S.weeks[MON].portions, { tuna_pasta: 2 }); assert.deepEqual(p.S.weights, FULL.weights);
});
test('a damaged backup changes nothing, and every page still opens', async () => {
  for (const txt of [JSON.stringify({ weeks: { [MON]: {} }, settings: {} }), JSON.stringify({ weeks: { [MON]: { portions: { tuna_pasta: 2 }, grid: 5 } }, settings: {} }), '{"weeks":{}}', 'hello']) {
    const p = await phone(FULL); p.S.tab = 'settings'; p.app.run('save()'); const at = p.app.saved().updatedAt, said = await p.paste(txt); assert.match(said, /did not look like a backup/, txt); for (const st of [p.S, p.app.saved()]) { assert.deepEqual(st.weeks[MON].portions, FULL.weeks[MON].portions, txt); assert.equal(st.settings.budget, 30); assert.equal(st.tab, 'settings'); assert.equal(st.updatedAt, at, 'it counts as an edit'); }
    for (const t of ['home', 'plan', 'shop', 'cook', 'pantry', 'settings']) { p.S.tab = t; p.app.run('render()'); }
  }
});
