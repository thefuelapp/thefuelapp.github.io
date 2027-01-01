// Deleting a "My week" post takes it out of Lock-In, but the week's own link goes on working. The question asked first has to say so.
import test from 'node:test'; import assert from 'node:assert/strict';
import { lockIn } from '../community.js';
async function asked(posted) {
  let words = ''; globalThis.document = { body: { classList: { add() {}, remove() {} } }, querySelector: () => null, getElementById: () => null }; globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  const post = { id: 5, name: 'Sam', author: 'u1', mine: true, likes: 0, created_at: '2027-01-03T10:00:00Z', ...posted }, answers = { community_me: { ok: true, today: '2027-01-03', profile: { name: 'Sam', guidelines: 1 } }, community_feed: { ok: true, posts: [post] }, challenge_leaderboard: { ok: true, today: '2027-01-03', total: 0, rows: [], me: null } };
  const L = lockIn({ S: { tab: 'lockin', settings: {}, checkins: {} }, esc: String, ic: () => '', cloud: { user: { id: 'u1' }, status: 'ready', client: { rpc: async (fn) => ({ data: answers[fn] }) } }, ask: async (t) => { words = t; return false; }, openSheet() {}, closeSheet() {}, sheetOpen: () => false, toast() {}, haptic() {}, render() {}, save() {}, leave() {}, locked: () => false, streak: () => 2, today: () => '2027-01-03', recipe: () => null, photo: () => '' });
  await L.refresh(); L.action('lk-more', { dataset: { id: '5' } }); await new Promise((r) => setImmediate(r)); return words;
}
test('deleting a shared week says its link still works', async () => { const words = await asked({ kind: 'plan', plan: { id: 'Ab3dEf7h', week_cost: 30, meals: 14, protein_day: 150, top: [] } }); assert.match(words, /Delete this post\?/); assert.match(words, /link .*still works/); assert.doesNotMatch(words, /goes for everyone/); });
test('a post with no link goes for everyone', async () => { assert.equal(await asked({ kind: 'streak', streak_weeks: 2 }), 'Delete this post? It goes for everyone.'); });
