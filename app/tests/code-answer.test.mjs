// A code the server took while its answer got lost. The real cloud.js, with a pretend server that keeps one single-use code.
import test from 'node:test'; import assert from 'node:assert/strict'; import * as C from '../cloud.js';
/** lose: how many answers get lost after the server has done the work; dark: from then on nothing answers at all */
function server({ lose = 0, dark = false, taken = false, months = 12 } = {}) {
  const sv = { uses: taken ? 1 : 0, has: null, goes: 0 }, lostAnswer = { data: null, error: { message: 'TypeError: Load failed' }, status: 0 };
  C.cloud.user = { id: 'me' }; C.cloud.plan = null; C.cloud.planSource = ''; C.cloud.planExpires = null;
  C.cloud.client = { rpc: async (name, { p_code }) => { sv.goes++; let data; if (p_code.trim().toUpperCase() !== 'CLUB-1') data = { ok: false, error: "That code isn't valid." }; else if (sv.uses) data = { ok: false, error: 'That code has been used up.' }; else { sv.uses = 1; sv.has = { plan: 'full', expires_at: new Date(Date.now() + months * 2.6e9).toISOString(), source: 'code:CLUB-1' }; data = { ok: true, plan: 'full', expires_at: sv.has.expires_at }; }
      if (lose-- > 0) { sv.off = dark; return lostAnswer; } return { data, error: null, status: 200 }; },
    from: () => { const q = { select: () => q, eq: () => q, maybeSingle: async () => (sv.off ? lostAnswer : { data: sv.has, error: null, status: 200 }) }; return q; } }; return sv;
}
test('the answer is lost but the account has it: the code is accepted, not refused', async () => { const sv = server({ lose: 1 }), r = await C.redeemCode(' club-1 '); assert.equal(r.ok, true); assert.equal(r.plan, 'full'); assert.equal(r.expires_at, sv.has.expires_at); assert.equal(C.cloud.plan, 'full'); });
test('no signal after that either: it says so plainly, and the second go works instead of "used up"', async () => {
  const sv = server({ lose: 1, dark: true }); await assert.rejects(C.redeemCode('CLUB-1'), /No answer from FU£L/); sv.off = false; const r = await C.redeemCode('CLUB-1'); assert.equal(r.ok, true); assert.equal(sv.uses, 1);
});
test('a code somebody else used, and a wrong one, are still refused, also for someone who already has Premium', async () => {
  const sv = server({ taken: true }); await assert.rejects(C.redeemCode('CLUB-1'), /used up/); await assert.rejects(C.redeemCode('NOPE'), /isn't valid/);
  sv.has = { plan: 'full', expires_at: null, source: 'stripe:sub' }; await assert.rejects(C.redeemCode('CLUB-1'), /used up/);
});
test('a code that works says what it gives, as before', async () => { server(); const r = await C.redeemCode('CLUB-1'); assert.equal(r.ok, true); assert.equal(C.cloud.plan, 'full'); });
