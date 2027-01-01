// A request that a test has not replaced is refused (helpers/offline.mjs). That file is not loaded here on purpose: npm test and scripts/check.sh must do it for
// every test. The address is this machine, on a port nothing uses, so nothing goes out even when the guard is missing.
import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http';
const NO = /tests do not use the network/, AT = '127.0.0.1:9';
test('fetch is refused', async () => { await assert.rejects(fetch(`http://${AT}/`), NO); await assert.rejects(fetch(new Request(`http://${AT}/`)), NO); });
test('a web socket is refused', () => { assert.throws(() => new WebSocket(`ws://${AT}/`).addEventListener('error', () => {}), NO); });
test('a script from another address is refused', async () => { await assert.rejects(import(`https://${AT}/x.mjs`), NO); });
test('Node’s own http is refused', async () => { const e = await new Promise((ok) => http.get(`http://${AT}/`, () => ok(null)).on('error', ok)); assert.match(e?.message || 'answered', NO); });
test('a test can still answer for the server itself', async () => { const was = globalThis.fetch; globalThis.fetch = async () => ({ ok: true }); assert.deepEqual(await fetch('/x'), { ok: true }); globalThis.fetch = was; });
