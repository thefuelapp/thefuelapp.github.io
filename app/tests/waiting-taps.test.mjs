// Taps that wait for the server say so at once, and always end in an answer. The real app.js (helpers/open-app.mjs), with a server that answers when the test says so.
import { test, mock } from 'node:test'; import assert from 'node:assert/strict'; import { openApp } from './helpers/open-app.mjs';
const later = () => { let ok, no; const p = new Promise((a, b) => { ok = a; no = b; }); return { p, ok, no }; }, turn = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
async function app(stand = {}) {
  const said = [], A = await openApp({ settings: { onboarded: true } }, stand); A.run('(f) => { showHint = f.on; hideHint = f.off; }')({ on: (t) => said.push(t), off: () => said.push('(gone)') }); return { ...A, said };
}
const signedIn = (extra) => ({ cloud: { enabled: true, user: { id: 'me' }, plan: null }, hasAccess: () => false, track: () => {}, ...extra });

test('"I’ve paid, refresh": words at once, then what came of it', async () => {
  const ask = later(), { run, said } = await app(signedIn({ refreshAccess: () => ask.p })); const done = run('recheckAccess(true)');
  assert.deepEqual(said, ['Checking your payment…']); ask.ok(); await done; assert.match(said.at(-1), /^Not unlocked yet/);
});
test('a server that never answers: it says so after ten seconds, and the next tap asks again', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] }); try { let asked = 0; const { run, said } = await app(signedIn({ refreshAccess: () => { asked++; return new Promise(() => {}); } }));
    run('recheckAccess(false)'); run('recheckAccess(true)'); assert.equal(asked, 1); assert.equal(said.at(-1), 'Checking your payment…'); // the tap joins the look that is under way
    mock.timers.tick(10001); await turn(); assert.match(said.at(-1), /^No answer from FU£L/); mock.timers.tick(20000); run('recheckAccess(true)'); assert.equal(asked, 2);
  } finally { mock.timers.reset(); }
});
test('paid: thanked and counted once, however many looks and taps were waiting', async () => {
  let paid = false; const ask = later(), counted = [], { run, said } = await app(signedIn({ hasAccess: () => paid, track: (x) => counted.push(x), refreshAccess: () => ask.p.then(() => { paid = true; }) }));
  run('S.settings.onboarded = true; render = () => {}; gateScreen = () => {}; closeSheet = () => {}; closePaywall = () => {};'); const all = [run('recheckAccess(false)'), run('recheckAccess(true)'), run('recheckAccess(true)')]; ask.ok(); await Promise.all(all); await turn();
  assert.deepEqual(counted, ['paid']); assert.equal(said.filter((t) => /yours for life|Payment received/.test(t)).length, 1); assert.ok(!said.some((t) => /Not unlocked/.test(t)));
});
test('"Send my link" the first time: words at once, one request for two taps, and a plain answer when it fails', async () => {
  const ask = later(); let asked = 0; const { run, said } = await app({ mateCode: () => { asked++; return ask.p; } }); const a = run('shareMates()'), b = run('shareMates()');
  assert.deepEqual(said, ['Making your link…']); assert.equal(asked, 1); ask.no(new Error('no code')); await a; await b; assert.match(said.at(-1), /^Can’t make your link right now/);
});
test('"Send my link" when the code is already on the phone: straight on, no words in between', async () => {
  const { run, said } = await app({ mateCode: async () => ({ code: 'ABC', secret: 's' }), nativeShare: async () => 'shared', track: () => {} }); run('S.mate = { code: "ABC", secret: "s" }'); await run('shareMates()'); assert.ok(!said.some((t) => /Making/.test(t)));
});
test('sharing where the mates offer is hidden (the iPhone app): a code that does not come holds it up for a second, once, and is on the next link; elsewhere the code is waited for', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] }); try { const cloud = { enabled: true, user: null, status: 'signed-out' }, state = async (p) => { let v = 'waiting'; p.then((x) => { v = x; }); await turn(); return v; };
    for (const hidden of [true, false]) { const ask = later(); let there = null; const { run } = await app({ cloud, matesHidden: () => hidden, mateCode: async () => there || ask.p });
      const a = run('matesCode()'); assert.equal(await state(a), 'waiting'); mock.timers.tick(1001); assert.equal(await state(a), hidden ? '' : 'waiting'); const b = run('matesCode()'); assert.equal(await state(b), hidden ? '' : 'waiting', 'the picture asks too');
      there = { code: 'LATE', secret: 's' }; ask.ok(there); await turn(); assert.equal(await run('matesCode()'), 'LATE'); if (!hidden) assert.equal(await a, 'LATE'); }
    const { run } = await app({ cloud, matesHidden: () => true, mateCode: async () => ({ code: 'QUICK', secret: 's' }) }); assert.equal(await run('matesCode()'), 'QUICK');
    const gone = await app({ cloud, matesHidden: () => true, mateCode: async () => { throw new Error('no signal'); } }); assert.equal(await gone.run('matesCode()'), ''); assert.equal(await gone.run('matesCode()'), '');
  } finally { mock.timers.reset(); }
});
// The two forms need a page: read from the source that each says something before it asks the server.
test('forgot password and a code: the words come before the request', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  for (const [words, ask] of [["show('', 'Sending you a link…')", 'resetPassword(email)'], ["b.textContent = 'Checking…'", 'redeemCode(code)']]) { const at = src.indexOf(words); assert.ok(at > 0, words); assert.ok(src.indexOf(ask, at) - at < 260, ask); }
});
test('a link code: one request for several asks, given up after 20 seconds, and kept when it comes late', async () => {
  mock.timers.enable({ apis: ['setTimeout'] }); const kept = new Map(), was = [globalThis.localStorage, globalThis.fetch], asks = [];
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) }; globalThis.fetch = () => { const a = later(); asks.push(a); return a.p; };
  try { const { mateCode } = await import('../growth.js'), says = (code) => ({ ok: true, text: async () => JSON.stringify({ ok: true, code, secret: 's' }) });
    const a = mateCode(), b = mateCode(); assert.equal(asks.length, 1); const refused = [assert.rejects(a, /no answer/), assert.rejects(b, /no answer/)]; mock.timers.tick(20001); await Promise.all(refused);
    const c = mateCode(); assert.equal(asks.length, 2); asks[1].ok(says('NEW')); assert.equal((await c).code, 'NEW'); assert.equal((await mateCode()).code, 'NEW'); assert.equal(asks.length, 2);
    kept.delete('fuel:mate'); const d = mateCode(), no = assert.rejects(d); mock.timers.tick(20001); await no; asks[2].ok(says('LATE')); for (let i = 0; i < 12; i++) await Promise.resolve(); assert.equal((await mateCode()).code, 'LATE'); assert.equal(asks.length, 3);
  } finally { mock.timers.reset(); [globalThis.localStorage, globalThis.fetch] = was; }
});
test('"Share my week" with slow photos: it says so after a moment, one picture for two taps, and the words go when it is there', async () => {
  mock.timers.enable({ apis: ['setTimeout'] }); try { const { run, said } = await app({ cloud: { enabled: false }, nativeShare: async () => 'shared', track: () => {} }), slow = later(); let made = 0;
    globalThis.File ||= class {}; run('(f) => { shareCard = f; PLANS.address = async () => ""; }')(() => { made++; return slow.p; });
    const a = run('shareWeek()'); run('shareWeek()'); await turn(); assert.equal(made, 1); assert.deepEqual(said, []); mock.timers.tick(301); assert.deepEqual(said, ['Making your picture…']);
    slow.ok({ blob: new Blob(['x']), url: 'u', text: 't' }); await a; assert.equal(said.at(-1), '(gone)'); run('(f) => { shareCard = f; }')(async () => null); await run('shareWeek()'); assert.equal(said.at(-1), 'Plan some meals first', 'and it can be tapped again');
  } finally { mock.timers.reset(); }
});
test('a photo that never comes does not hold up the picture: ten seconds, then it is made without it', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../share-plan.js', import.meta.url), 'utf8'), made = src.match(/^const pic = .*$/m)[0]; mock.timers.enable({ apis: ['setTimeout'] });
  try { let img; const pic = new Function('Image', `${made}\nreturn pic;`)(class { constructor() { img = this; } }); const never = pic('a.webp'); mock.timers.tick(10000); assert.equal(await never, null); const comes = pic('b.webp'); img.onload(); assert.equal(await comes, img); } finally { mock.timers.reset(); }
});
