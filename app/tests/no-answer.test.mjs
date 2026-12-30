// On a signal that hangs, the server never answers and never fails. Every button that waits for it has to give up and say so, or it sits on "One moment…" for good.
import test from 'node:test'; import assert from 'node:assert/strict';
import { lockIn } from '../community.js'; import { planScreens } from '../share-plan.js';
const esc = (s) => String(s ?? ''), turns = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
/** the pretend server answers everything except the calls named in hangs */
function phone(hangs) {
  const calls = []; let sheet = ''; globalThis.document = { body: { classList: { add() {}, remove() {} } }, querySelector: () => null, getElementById: () => null }; globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  const server = { community_me: { ok: true, today: '2027-01-03', joined: false, profile: { name: 'Sam', guidelines: 1 } }, community_feed: { ok: true, posts: [] }, challenge_leaderboard: { ok: true, today: '2027-01-03', total: 0, rows: [], me: null } };
  const x = { S: { tab: 'home', settings: {}, checkins: {}, activeWeek: '2026-12-28' }, esc, ic: () => '', cloud: { user: { id: 'u1' }, status: 'ready', client: { rpc: (fn) => { calls.push(fn); return hangs.includes(fn) ? new Promise(() => {}) : Promise.resolve({ data: server[fn] }); } } }, openSheet: (t) => { sheet = t; }, closeSheet: () => { sheet = ''; }, sheetOpen: () => !!sheet, toast() {}, haptic() {}, render() {}, save() {}, leave() {}, locked: () => false, streak: () => 0, today: () => '2027-01-03', recipe: () => null, photo: () => '', numbers: () => ({ meals: 7, cost: 30, protein: 150, kcal: 2200, shop: 'aldi' }) };
  return { x, calls, sheet: () => sheet, L: lockIn(x) };
}
const button = () => ({ dataset: {}, disabled: false, textContent: 'Sign up' });

test('signing up for the challenge gives up and says why, with a button that works again', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const p = phone(['challenge_join']); await p.L.refresh(); p.L.action('lk-signup', { dataset: {} }); const b = button(); p.L.action('lk-join', b); await turns(); assert.equal(b.textContent, 'One moment…'); assert.ok(p.calls.includes('challenge_join')); assert.doesNotMatch(p.sheet(), /Check your signal/);
  t.mock.timers.tick(12000); await turns(); assert.match(p.sheet(), /Check your signal and try again/); assert.match(p.sheet(), /<button class="btn block" data-action="lk-join">/);
});
test('Lock-In itself says it did not load', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const p = phone(['community_me']); p.x.S.tab = 'lockin'; p.L.refresh(); await turns(); assert.match(p.L.page(), /aria-label="Loading"/); t.mock.timers.tick(12000); await turns(); assert.match(p.L.page(), /That did not load/);
});
test('making a link to a week gives up too, so posting a week does', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const p = phone(['share_plan']), w = { grid: Array.from({ length: 7 }, () => ({ breakfast: null, lunch: 'chilli', dinner: null })), portions: { chilli: 7 }, days: Array(7).fill(true), cookDay: 6, snacks: {} };
  let said = ''; planScreens(p.x).makeLink(w, 'Sam').catch((e) => { said = e.message; }); await turns(); assert.ok(p.calls.includes('share_plan')); assert.equal(said, ''); t.mock.timers.tick(12000); await turns(); assert.match(said, /Check your signal and try again/);
});
