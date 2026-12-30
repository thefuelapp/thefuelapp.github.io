import test from 'node:test'; import assert from 'node:assert/strict';
import * as G from '../getting-started.js';
const base = { today: '2026-12-30', meals: 0, slots: 15, own: false, event: '' };

test('the flag is off for anything it does not know, and a test build can set its own', () => {
  for (const v of [undefined, null, '', true, 'yes', 'off']) assert.equal(G.flagMode(v), 'off');
  assert.equal(G.flagMode('half'), 'half'); assert.equal(G.flagMode('off', 'on'), 'on'); assert.equal(G.flagMode('on', 'nonsense'), 'on');
});
test('half means about half, and a phone keeps its side', () => {
  const ids = Array.from({ length: 4000 }, (_, i) => `phone-${i}-abcdef`), on = ids.filter((x) => G.armFor('half', x) === 'on').length;
  assert.ok(on > 1850 && on < 2150, String(on)); assert.equal(G.armFor('half', ids[7]), G.armFor('half', ids[7])); assert.equal(G.armFor('on', 'x'), 'on'); assert.equal(G.armFor('off', 'x'), 'off');
});
test('starts at one of five; each step is done by its own event, once', () => {
  const gs = G.begin('2026-12-30', 'on'); assert.deepEqual(Object.keys(gs.done), ['targets']);
  assert.deepEqual(G.mark(gs, { ...base, meals: 6 }), []); assert.deepEqual(G.mark(gs, { ...base, meals: 7 }), ['plan']); assert.deepEqual(G.mark(gs, { ...base, meals: 7 }), []);
  assert.deepEqual(G.mark(gs, { ...base, event: 'cookday' }), ['cook']); assert.deepEqual(G.mark(gs, { ...base, own: true }), ['own']);
});
test('the last step cannot be done on the first day', () => {
  const gs = G.begin('2026-12-30', 'on');
  for (const event of ['tick', 'cooked']) assert.deepEqual(G.mark(gs, { ...base, event }), []);
  assert.deepEqual(G.mark(gs, { ...base, today: '2026-12-31' }), ['day2'], 'only opening the app is not the step'); assert.deepEqual(G.mark(gs, { ...base, today: '2026-12-31', event: 'tick' }), ['next']);
  const late = G.begin('2026-12-30', 'on'); assert.deepEqual(G.mark(late, { ...base, today: '2027-01-01', event: 'cooked' }), ['next'], 'two days later is not day 2');
  assert.deepEqual(G.mark(G.begin('2026-12-30', 'on'), { ...base, today: '2027-01-06', event: 'tick' }), [], 'gone after a week');
});
test('a short week needs fewer meals', () => { assert.deepEqual([21, 9, 6, 3].map(G.mealsNeeded), [7, 6, 4, 2]); });
test('a saved list is cut to its shape', () => {
  assert.equal(G.clean(null), null); assert.equal(G.clean({ day: 'x', arm: 'on' }), null); assert.equal(G.clean({ day: '2026-12-30', arm: '<b>' }), null);
  assert.deepEqual(G.clean({ day: '2026-12-30', arm: 'on', done: { plan: '2026-12-30T10:00:00.000Z', evil: 'x', own: 5 }, hidden: 'yes' }), { day: '2026-12-30', arm: 'on', done: { plan: '2026-12-30T10:00:00.000Z' } });
});

test('each step is sent once, even while the older step count is being sent, and again only if it failed', async () => {
  const kept = new Map(), calls = []; let fail = false; const was = { ls: Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), fetch: globalThis.fetch };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) } });
  globalThis.fetch = async (u, o) => { const fn = u.split('/').pop(); calls.push(`${fn}:${JSON.parse(o.body).p_step}`); await new Promise((r) => setTimeout(r, fn === 'track' ? 30 : 5)); return { ok: !fail, status: fail ? 500 : 204, text: async () => '' }; };
  try {
    const { track, trackStart } = await import('../growth.js'); const wait = () => new Promise((r) => setTimeout(r, 60));
    track('planned'); trackStart('on', 'start'); trackStart('on', 'start'); await wait(); trackStart('on', 'start'); await wait();
    assert.deepEqual(calls, ['track:planned', 'track_start:start']);
    fail = true; trackStart('on', 'plan'); await wait(); fail = false; trackStart('on', 'plan'); await wait(); trackStart('on', 'plan'); await wait();
    assert.equal(calls.filter((c) => c === 'track_start:plan').length, 2);
  } finally { if (was.ls) Object.defineProperty(globalThis, 'localStorage', was.ls); else delete globalThis.localStorage; globalThis.fetch = was.fetch; }
});
