// The first "Share a link" on a phone needs two things from the server: the saved week, and the friend code for the end of the link. The real app.js and growth.js, with a server that answers when the test says so.
import { test, mock } from 'node:test'; import assert from 'node:assert/strict'; import { openApp } from './helpers/open-app.mjs';
const later = () => { let ok; const p = new Promise((r) => { ok = r; }); return { p, ok }; }, turn = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };
const WEEK = { data: { ok: true, id: 'Ab3dEf7h' }, error: null }, CODE = { ok: true, code: 'ABC234', secret: 's' };
async function share({ week, code }) {
  const asked = [], stored = []; let said = ''; const cloud = { enabled: true, user: { id: 'me' }, client: { rpc: async (fn) => { asked.push(fn); const r = await week(); if (r.data?.ok) stored.push(r.data.id); return r; } } };
  globalThis.fetch = async (url) => { asked.push(url.split('/').at(-1)); const r = await code(); if (!r) throw new TypeError('no signal'); return { ok: true, status: 200, text: async () => JSON.stringify(r) }; };
  const { run, el } = await openApp({ settings: { onboarded: true } }, { cloud }); run('drawCard = async () => null'); run('(f) => { showHint = f; }')((t) => { said = t; }); await turn(); asked.length = 0;
  run('Object.assign(W(), { grid: Array.from({ length: 7 }, () => ({ breakfast: null, lunch: "chilli", dinner: "curry" })), days: Array(7).fill(true) })');
  const btn = { textContent: 'Share a link', disabled: false }; run('PLANS').action('sp-link', btn); await turn(); return { asked, stored, btn, code: () => run('S.mate?.code'), said: () => said, link: () => (el('sheet-inner').innerHTML.match(/shurl">([^<]*)/) || [])[1] || '' };
}
test('the week and the code are asked for together, and the link waits for both', async () => {
  const week = later(), code = later(), s = await share({ week: () => week.p, code: () => code.p }); assert.deepEqual([...s.asked].sort(), ['make_mate_code', 'share_plan']); assert.equal(s.btn.textContent, 'Making your link…');
  week.ok(WEEK); await turn(); assert.equal(s.link(), '', 'not without its code while that may still come'); code.ok(CODE); await turn(); assert.match(s.link(), /\?plan=Ab3dEf7h&amp;c=ABC234$/); assert.equal(s.asked.length, 2, 'each asked once'); assert.deepEqual(s.stored, ['Ab3dEf7h']);
});
test('no code, for whatever reason: the link is still made, once, without it', async () => {
  for (const [why, code] of [['no signal for it', async () => null], ['refused', async () => ({ ok: false })]]) { const s = await share({ week: async () => WEEK, code }); assert.match(s.link(), /\?plan=Ab3dEf7h$/, why); assert.deepEqual(s.stored, ['Ab3dEf7h'], why); }
  mock.timers.enable({ apis: ['setTimeout'] }); try { const s = await share({ week: async () => WEEK, code: () => new Promise(() => {}) }); for (let i = 0; i < 3; i++) { mock.timers.tick(20000); await turn(); } assert.match(s.link(), /\?plan=Ab3dEf7h$/, 'never answered'); assert.deepEqual(s.stored, ['Ab3dEf7h']); } finally { mock.timers.reset(); }
});
test('the week did not go up: said as before, nothing is shared, and the code is kept for the next go', async () => {
  const s = await share({ week: async () => ({ data: null, error: { message: 'Failed to fetch' } }), code: async () => CODE }); assert.match(s.said(), /^Could not make the link just now/); assert.equal(s.link(), ''); assert.deepEqual([s.btn.textContent, s.btn.disabled], ['Share a link', false]); assert.equal(s.code(), 'ABC234'); assert.deepEqual(s.stored, []);
});
