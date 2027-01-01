// The codes people arrive with (growth.js). The server here is a pretend one: nothing is called.
import { test, beforeEach } from 'node:test'; import assert from 'node:assert/strict';
const store = new Map(); globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
let server; globalThis.fetch = async (...a) => server(...a); const { codeKind } = await import('../growth.js');
beforeEach(() => store.clear());
const says = (o) => async () => new Response(JSON.stringify(o));

test('a request for a creator code that fails is not taken for an answer, so the app asks again next time', async () => {
  // app.js notes "asked" (S.trial.codeAsked) only when this promise is kept, and never asks again after that
  for (const bad of [async () => new Response('{}', { status: 503 }), async () => { throw new TypeError('Failed to fetch'); }]) { store.clear(); server = bad; await assert.rejects(codeKind('SAMFIT')); }
  server = says({ ok: true, kind: 'creator', name: 'Sam' }); assert.deepEqual(await codeKind('SAMFIT'), { kind: 'creator', name: 'Sam' });
  server = async () => { throw new TypeError('Failed to fetch'); }; assert.deepEqual(await codeKind('SAMFIT'), { kind: 'creator', name: 'Sam' }, 'answered once, kept');
});
test('a code the server does not know is an answer', async () => { server = says({ ok: false }); assert.equal(await codeKind('NOPE'), null); assert.equal(await codeKind(''), null); });
