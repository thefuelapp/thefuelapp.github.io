// Signing out on one phone signs the other out too, sometimes with a post half written. Lock-In has to say so in plain words, and keep what was typed.
import test from 'node:test'; import assert from 'node:assert/strict';
import { lockIn } from '../community.js';
const esc = (s) => String(s ?? ''), turns = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
async function phone() {
  let sheet = '', toast = '', server = null; const box = { value: '' }, accounts = []; globalThis.document = { body: { classList: { add() {}, remove() {} } }, querySelector: () => null, getElementById: (id) => (id === 'lk-text' ? box : id === 'lk-left' ? {} : null) }; globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  const post = { id: 5, kind: 'streak', name: 'Jo', author: 'u2', streak_weeks: 2, likes: 0, created_at: '2027-01-03T10:00:00Z' };
  const x = { S: { tab: 'lockin', settings: {}, checkins: {}, activeWeek: '2026-12-28' }, esc, ic: () => '', W: () => ({ portions: { chilli: 7 } }), plans: { ready: () => true, makeLink: async () => 'Ab3dEf7h' }, cloud: { user: { id: 'u1' }, status: 'ready', client: { rpc: async (fn) => (server?.(fn) || { data: { community_me: { ok: true, today: '2027-01-03', profile: x.cloud.user && { name: 'Sam', guidelines: 1 } }, community_feed: { ok: true, posts: [{ ...post }] }, challenge_leaderboard: { ok: true, today: '2027-01-03', total: 0, rows: [], me: null } }[fn] }) } },
    openSheet: (t) => { sheet = t; }, closeSheet: () => { sheet = ''; }, sheetOpen: () => !!sheet, accountSheet: (mode, why) => { accounts.push([mode, why]); sheet = 'ACCOUNT'; }, toast: (t) => { toast = t; }, haptic() {}, render() {}, save() {}, leave() {}, locked: () => false, streak: () => 2, today: () => '2027-01-03', recipe: () => null, photo: () => '', numbers: () => ({ meals: 7, cost: 30, protein: 150, kcal: 2200, shop: 'aldi' }) };
  const L = lockIn(x); await L.refresh(); const said = { textContent: '', hidden: true }, btn = { disabled: false, textContent: 'Post as Sam' }, form = { id: 'lk-post', querySelector: (q) => (q === '[type=submit]' ? btn : said) };
  return { x, L, accounts, said, form, sheet: () => sheet, toast: () => toast, answer: (f) => { server = f; }, type: (t) => { box.value = t; box.oninput(); } };
}
test('signed out with a post half written: it asks for a sign-in, and the words are there afterwards', async () => {
  const p = await phone(); p.L.action('lk-new', { dataset: {} }); assert.match(p.sheet(), /Post as Sam/); p.type('Half a post');
  p.x.cloud.user = null; await p.L.refresh(); p.L.submit(p.form); await turns(); assert.equal(p.said.textContent, '', 'no message from the program itself'); assert.equal(p.accounts.at(-1)?.[0], 'signin'); assert.match(p.accounts.at(-1)[1], /signed out/);
  p.x.cloud.user = { id: 'u1' }; await p.L.refresh(); assert.match(p.sheet(), /Post as Sam/); assert.match(p.sheet(), /Half a post/);
});
test('a tap the server refuses because the sign-in has run out does not blame the signal', async () => {
  const p = await phone(); p.answer((fn) => (fn === 'community_like' ? { data: null, error: { code: '42501', message: 'permission denied' }, status: 401 } : null)); p.L.action('lk-like', { dataset: { id: '5' } }); await turns(); assert.match(p.toast(), /signed out/); assert.doesNotMatch(p.toast(), /signal/);
  p.answer((fn) => (fn === 'community_like' ? { data: null, error: { message: 'Failed to fetch' }, status: 0 } : null)); p.L.action('lk-like', { dataset: { id: '5' } }); await turns(); assert.match(p.toast(), /Check your signal/);
});
