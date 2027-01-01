// The January Challenge closes with January. A check-in on the last week done from 1 February earns no points there, so Home and More have to say so next to it.
// The real app is run with a stand-in page (helpers/app-in-node.mjs) and a pretend Lock-In server.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const LAST = '2027-01-25', NEXT = '2027-02-01', weeks4 = ['2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18'];
const grid = () => Array.from({ length: 7 }, () => ({ breakfast: null, lunch: 'tuna_pasta', dinner: 'soy_honey_chicken' })), week = () => ({ grid: grid(), portions: { tuna_pasta: 7, soy_honey_chicken: 7 }, cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], shop: 'aldi' });
const checked = (k) => ({ at: `${k}T19:00:00Z`, planned: { tuna_pasta: 7, soy_honey_chicken: 7 }, eaten: { tuna_pasta: 7, soy_honey_chicken: 7 }, out: 0, till: 25, shop: 'aldi', portions: 'same', weight: null });
async function open(at, joined = true) {
  const app = await openApp({ at, state: { activeWeek: at.slice(0, 10) >= NEXT ? NEXT : LAST, monFirst: true, tab: 'home', tubs: {}, weeks: Object.fromEntries([...weeks4, LAST, NEXT].map((k) => [k, week()])), checkins: Object.fromEntries(weeks4.map((k) => [k, checked(k)])), settings: { onboarded: true, budget: 40, kcalTarget: 2600, proteinTarget: 160, weight: 80, goal: 'build', avoid: [], allergens: [] } } });
  const today = at.slice(0, 10), server = { community_me: { ok: true, today, joined, profile: { name: 'Sam', guidelines: 1 } }, community_feed: { ok: true, posts: [] }, challenge_leaderboard: { ok: true, today, total: 1, rows: [], me: joined ? { rank: 1, name: 'Sam', points: 80, checkins: 4, streak: 4, budget: 4, me: true } : null }, challenge_update: { ok: false } };
  Object.assign(app.run('cloud'), { client: { rpc: async (fn) => ({ data: server[fn] }) }, user: { id: 'u1', email: 'sam@example.com' }, plan: 'premium', status: 'signed-in' }); await app.run('LOCK').refresh(); app.run('cloud').user = null; /* or the plan would be saved to an account that is not there */ return app;
}
const more = (app) => app.run('renderMore()'), home = (app) => app.run('homeTop(W())'), WORDS = /Too late for January points/;

test('from 1 February the last January check-in says it is too late for points, on Home and on More', async () => {
  const app = await open('2027-02-01T08:00'); assert.match(more(app), /week of 25 Jan/); assert.match(more(app), WORDS); assert.match(home(app), WORDS);
  assert.match(more(app), /still counts for your weeks in a row/); const run = () => app.run('streakNow()').weeks, was = run(); app.S.checkins[LAST] = checked(LAST); assert.equal(run(), was + 1, 'and it does');
});
test('on Sunday 31 January it says nothing: there is still time', async () => { const app = await open('2027-01-31T19:00'); assert.match(more(app), /Check in on this week/); assert.doesNotMatch(more(app) + home(app), WORDS); });
test('somebody who never signed up is not told about it', async () => { const app = await open('2027-02-01T08:00', false); assert.match(more(app), /week of 25 Jan/); assert.doesNotMatch(more(app) + home(app), WORDS); });
