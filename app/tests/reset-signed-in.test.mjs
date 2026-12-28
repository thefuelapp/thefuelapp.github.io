// "Reset everything" while signed in: the account's copy came back within seconds. The real app.js, pressing the button that is on the Settings page.
import test from 'node:test'; import assert from 'node:assert/strict'; import { openApp } from './helpers/app-in-node.mjs';
const MON = '2026-12-28', PLAN = { monFirst: true, tab: 'settings', activeWeek: MON, updatedAt: '2026-12-30T09:00:00.000Z', settings: { onboarded: true, budget: 30, avoid: [], weight: 85, goal: 'build', portion: 1, proteinTarget: 180, snackProtein: 24 }, customRecipes: [], customIngredients: [], weeks: { [MON]: { portions: { 'sundried-chicken': 4 }, ticks: {}, cookDay: 0 } } };
async function settings(user) {
  const log = [], cloud = { enabled: true, user, access: null, status: user ? 'signed-in' : 'signed-out' }; let account = PLAN;
  const app = await openApp({ at: '2026-12-30T12:00', state: PLAN, swap: { cloud, pushState: async (st) => { account = structuredClone(st); }, pullState: async () => ({ data: account }), agreed: () => ({ at: account.updatedAt }), signOut: async () => { cloud.user = null; log.push('signed out'); }, location: Object.assign(new URL('http://localhost/app/'), { reload: () => log.push('reload') }) } });
  app.S.tab = 'settings'; app.run('render()'); const row = app.page.view.innerHTML.match(/<button class="gr danger"([^>]*)><span class="gr-l">Reset everything/); assert.ok(row, 'no Reset everything row');
  const { action, ...data } = Object.fromEntries([...row[1].matchAll(/data-(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]])); app.press(action, data); const words = app.page['sheet-inner'].innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  return { log, words, account: () => account, saved: () => app.run("localStorage.getItem('fuel:v1')"), pick: async (v) => { await app.answer(v); await new Promise((r) => setTimeout(r, 30)); } };
}
test('signed in: it says the plan is in the account too, signs out and clears, so nothing comes back by itself', async () => {
  const p = await settings({ id: 'me', email: 'me@example.com' }); assert.match(p.words, /You are signed in/); assert.match(p.words, /stays in your account/); await p.pick('clear');
  assert.deepEqual(p.log, ['signed out', 'reload']); assert.equal(p.saved(), null); assert.deepEqual(p.account().weeks[MON].portions, { 'sundried-chicken': 4 });
});
test('signed in, then Cancel: nothing happens', async () => { const p = await settings({ id: 'me', email: 'me@example.com' }); await p.pick(''); assert.deepEqual(p.log, []); assert.ok(p.saved()); });
test('signed out: as before, one question and the phone is wiped', async () => { const p = await settings(null); assert.match(p.words, /Wipe plans, pantry and your own recipes on this phone\?/); await p.pick('1'); assert.deepEqual(p.log, ['reload']); assert.equal(p.saved(), null); });
