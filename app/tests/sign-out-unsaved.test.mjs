// "Sign out and clear this phone" when the last changes have not reached the account. app.js needs a browser, so the real code behind the button is lifted out
// of it and run here with stand-ins for the page and the account. Run from app/: node --test tests/*.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const lift = (from, to) => { const i = src.indexOf(from); return i < 0 ? '' : src.slice(i, src.indexOf(to, i) + to.length); };
const CODE = `${lift('async function savedToAccount(', '\n}\n')}\n if (0) ; ${lift("else if (a === 'signout') {", '\n  }\n')}`;

// line: whether a save reaches the account at each go; answers: what the person taps, sheet by sheet; agreed: what the phone has noted as being in the account.
function phone({ line = () => true, answers, agreed = null }) {
  const s = { asked: [], cleared: false, signedOut: false, goes: 0, account: { updatedAt: 'old' }, S: { updatedAt: 'new' } }; const picks = [...answers];
  const known = { a: 'signout', S: s.S, KEY: 'k', syncable: () => ({ ...s.S }), pushState: async (st) => { s.goes += 1; const ok = line(s.goes); if (ok === 'never') return new Promise(() => {}); if (ok) s.account = st; }, agreed: () => agreed || { at: s.account.updatedAt },
    signOut: async () => { s.signedOut = true; }, askChoice: async (title, options) => { s.asked.push([title, ...options.map((o) => `${o.label}: ${o.sub}`)].join(' | ')); return picks.shift() ?? null; },
    localStorage: { removeItem: () => { s.cleared = true; } }, location: { reload() {} }, setTimeout: (f, ms) => setTimeout(f, Math.min(ms, 20) / 4), toast: () => {} };
  const env = new Proxy(known, { has: (t, k) => typeof k === 'string' && (k in t || !(k in globalThis)), get: (t, k) => (k in t ? t[k] : k === Symbol.unscopables ? undefined : () => {}) });
  new Function('env', `with (env) { ${CODE} }`)(env); return new Promise((r) => setTimeout(() => r(s), 150));
}

test('everything is in the account: it signs out and clears with no more questions', async () => {
  const s = await phone({ answers: ['clear'] }); assert.equal(s.asked.length, 1); assert.equal(s.signedOut, true); assert.equal(s.cleared, true); assert.equal(s.account.updatedAt, 'new');
});
test('the last changes did not reach the account: it says so, and clears nothing until told to', async () => {
  for (const line of [() => false, () => 'never']) {
    const s = await phone({ line, answers: ['clear'] }); assert.equal(s.asked.length, 2); assert.match(s.asked[1], /not in your account yet.*[Ww]ait.*clear anyway.*lost/); assert.equal(s.cleared, false); assert.equal(s.signedOut, false);
    const go = await phone({ line, answers: ['clear', 'clear'] }); assert.equal(go.cleared, true); assert.equal(go.signedOut, true);
  }
});
test('waiting: once the changes are in the account, it signs out and clears by itself', async () => {
  const s = await phone({ line: (n) => n > 2, answers: ['clear', 'wait'] }); assert.equal(s.asked.length, 2); assert.equal(s.account.updatedAt, 'new'); assert.equal(s.cleared, true);
});
test('plain "Sign out" keeps the plan on the phone, so it asks nothing more', async () => {
  const s = await phone({ line: () => 'never', answers: ['keep'] }); assert.equal(s.asked.length, 1); assert.equal(s.signedOut, true); assert.equal(s.cleared, false);
});
test('no signal, but nothing has changed since the account last had it: no question. A note that is only a guess does ask', async () => {
  const s = await phone({ line: () => false, answers: ['clear'], agreed: { at: 'new' } }); assert.equal(s.asked.length, 1); assert.equal(s.cleared, true);
  const guess = await phone({ line: () => false, answers: ['clear'], agreed: { at: 'new', first: true } }); assert.equal(guess.asked.length, 2); assert.equal(guess.cleared, false);
});
