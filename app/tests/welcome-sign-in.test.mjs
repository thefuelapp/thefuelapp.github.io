// Someone with an account opens FU£L on a new phone. The welcome screen had no way to sign in: five questions first, then Settings.
// app.js needs a browser, so the real app is run with a stand-in page (helpers/app-in-node.mjs) and a stand-in account.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js'; import { cloud, pushState } from '../cloud.js';
const MON = '2026-12-28', week = () => { const grid = Array.from({ length: 7 }, () => ({ breakfast: null, lunch: null, dinner: 'bolognese' })); return { grid, portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [] }; };
const saved = (more = {}) => ({ data: { settings: { onboarded: true, weight: 72, budget: 33, avoid: ['fish'], allergens: ['milk'] }, weeks: { [MON]: week() }, activeWeek: MON, ...more }, updated_at: '2026-12-20T10:00:00Z' });
async function newPhone({ remote = null, enabled = true, state = null } = {}) {
  let changed; const sent = [], cloud = { enabled, user: null, status: enabled ? 'out' : 'off', client: { rpc: async () => ({}) } };
  const app = await openApp({ at: `${MON}T12:00`, state, swap: { cloud, onCloudChange: (f) => { changed = f; }, pullState: async () => remote, pushStateSoon: (f) => { if (cloud.user) sent.push(JSON.parse(JSON.stringify(f()))); }, track() {} } });
  return { app, sent, intro: () => app.page.intro.innerHTML, open: () => !app.page.intro.hidden, sheet: () => app.page['sheet-inner'].innerHTML, signIn: async () => { cloud.user = { id: 'u1', email: 'a@example.com' }; cloud.status = 'in'; await changed(); await new Promise((r) => setTimeout(r, 0)); } };
}
const LINK = /data-action="account" data-mode="signin"/;

test('the welcome screen offers Sign in, and the account\'s week opens straight away', async () => {
  const { app, intro, open, sheet, signIn } = await newPhone({ remote: saved() }); assert.ok(open()); assert.match(intro(), LINK);
  app.press('account', { mode: 'signin' }); assert.match(sheet(), /<h3>Sign in<\/h3>/); await signIn(); assert.equal(open(), false); assert.equal(app.S.settings.budget, 33); assert.equal(app.S.weeks[MON].portions.bolognese, 7);
});
test('an account with settings and recipes but no week planned is not wiped by the blank phone', async () => {
  const { app, sent, open, signIn } = await newPhone({ remote: saved({ weeks: {}, library: ['bolognese', 'chilli'] }) }); await signIn(); assert.equal(open(), false); assert.deepEqual([...app.S.settings.allergens], ['milk']); assert.deepEqual([...app.S.library], ['bolognese', 'chilli']);
  for (const s of sent) assert.deepEqual(s.settings.allergens, ['milk'], 'nothing blank is sent to the account');
});
test('with a week from a shared link on the phone, it asks which to keep', async () => {
  const { app, sheet, signIn } = await newPhone({ remote: saved(), state: { setupFirst: true, activeWeek: MON, weeks: { [MON]: week() }, updatedAt: '2026-12-28T11:00:00Z', settings: {} } });
  await Promise.race([signIn(), new Promise((r) => setTimeout(r, 50))]); assert.match(sheet(), /both have a plan/);
});
test('a phone that has not been set up never writes over the account', async () => {
  const sent = [], out = { user: { id: 'u1' }, client: { from: () => ({ upsert: async (x) => { sent.push(x); return {}; } }) } }; Object.assign(cloud, out);
  await pushState({ settings: { budget: 50 } }); assert.equal(sent.length, 0); // the account could not be read just after signing in
  Object.assign(cloud, { user: null, client: null });
});
test('a new account carries on with set-up, without being asked to sign in again', async () => { const { intro, open, signIn } = await newPhone(); await signIn(); assert.ok(open()); assert.match(intro(), /Build my week/); assert.doesNotMatch(intro(), LINK); });
test('no Sign in where there are no accounts', async () => { const { intro } = await newPhone({ enabled: false }); assert.match(intro(), /Build my week/); assert.doesNotMatch(intro(), LINK); });
