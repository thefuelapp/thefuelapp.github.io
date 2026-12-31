// When a newer version that is ready may take over from the one that is open (app.js; how it gets there is in offline-copy.test.mjs). The page is a stand-in, so reloads are counted, not done.
import test from 'node:test'; import assert from 'node:assert/strict'; import { openApp as openPage } from './helpers/open-app.mjs';
async function openedApp(over = {}) {
  const kept = new Map(), seen = { reloads: 0, stops: 0 }, location = { search: '', hash: '', protocol: 'https:', hostname: 'app.test', reload: () => { seen.reloads++; } };
  const app = await openPage({ settings: { onboarded: true } }, { location, window: { stop: () => { seen.stops++; }, addEventListener() {}, removeEventListener() {} }, performance: { now: () => seen.at ?? 5000 }, sessionStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) }, ...over });
  const page = { hidden: false, activeElement: null, querySelector: () => null }; app.run('(d) => { document = d; }')(new Proxy(app.run('document'), { get: (t, k) => (k in page ? page[k] : t[k]), set: (t, k, v) => { page[k] = v; return true; } }));
  app.el('view').scrollTop = 420;
  return { ...app, seen, kept, location, page, newer: app.run('newer'), put: (away) => { page.hidden = away; app.run('putAway')(); } };
}
test('a newer version waits while the app is in use, and takes over when it is put away: at the same place on the page, once', async () => {
  const a = await openedApp(); a.put(true); assert.equal(a.seen.reloads, 0, 'nothing newer'); a.put(false);
  a.run('touched = true'); a.newer('fuel-next'); assert.equal(a.seen.reloads, 0, 'never under their hands'); a.put(true); assert.equal(a.seen.reloads, 1); assert.equal(a.kept.get('fuel:at'), '420');
  a.run('moving = false'); a.put(true); assert.equal(a.seen.reloads, 1, 'once for a version, whatever happens');
  const slow = await openedApp(); slow.seen.at = 60000; slow.newer('fuel-next'); assert.equal(slow.seen.reloads, 0); slow.put(true); assert.equal(slow.seen.reloads, 1, 'one that took a minute to arrive too');
});
test('put away in the middle of something, the app stays as it was', async () => {
  const cases = { 'cook mode': "document.getElementById('cookmode').hidden = false", 'a recipe page': "cookView = 'x'", 'a timer on the hob': 'CM.timer = { end: 1 }', 'a sheet': "document.getElementById('sheet').hidden = false", 'the payment screen': "document.getElementById('paywall').hidden = false", 'the door, with an email half typed': "document.getElementById('gate').hidden = false", 'set-up': "document.getElementById('intro').hidden = false", 'a shared week': "document.getElementById('planview').hidden = false", 'adding meals': 'planAdd = true', 'a meal picked up': 'picked = { d: 0, s: 0 }', 'a switch that can be undone': 'saveUndo = {}', 'a recipe half typed': 'halfRecipe = []', 'a link being made': 'linking = true', 'a password email on its way': 'resetting = true', 'a week being shared': 'sharing = true', 'a field': "document.activeElement = { matches: () => true }", 'an undo on offer': "document.querySelector = (q) => (q === '#undo.on' ? {} : null)", 'a sign-in being renewed': "cloud.status = 'loading'", 'an address that opens something': "location.search = '?plan=abc'" };
  for (const [name, code] of Object.entries(cases)) { const a = await openedApp(), was = a.run('cloud.status'); a.run('touched = true'); a.newer('fuel-next'); a.run(code); a.put(true); a.run(`cloud.status = ${JSON.stringify(was)}`); assert.equal(a.seen.reloads, 0, name); }
});
test('back before it had moved: it stays, and tries again the next time it is put away', async () => {
  const a = await openedApp(); a.run('touched = true'); a.newer('fuel-next'); a.put(true); a.put(false); assert.deepEqual([a.seen.reloads, a.seen.stops, a.kept.size], [1, 1, 0]); a.put(true); assert.equal(a.seen.reloads, 2); assert.equal(a.kept.get('fuel:newer'), 'fuel-next');
});
test('an urgent release does not wait for the app to be put away, only for what somebody is in the middle of', async () => {
  const waits = [], a = await openedApp({ setTimeout: (f, ms, ...x) => { waits.push([ms, () => f(...x)]); } }), next = () => waits.splice(0).forEach(([, go]) => go()); a.run('touched = true'); a.seen.at = 60000; waits.length = 0;
  a.run('cookView = "x"'); a.newer('fuel-next', true); assert.equal(a.seen.reloads, 0); assert.deepEqual(waits.map(([ms]) => ms), [2000]); next(); assert.equal(a.seen.reloads, 0, 'still cooking');
  a.run('cookView = null'); next(); assert.equal(a.seen.reloads, 1); assert.equal(a.kept.get('fuel:at'), '420'); assert.equal(waits.length, 0);
  a.run('moving = false'); a.newer('fuel-next', true); assert.deepEqual([a.seen.reloads, waits.length], [1, 0], 'once for a version, whatever happens');
});
test('a tap in the moment before it moves stops it: the tap counts, and it moves when the app is put away', async () => {
  const a = await openedApp(); a.run("cloud.status = 'off'"); a.newer('fuel-next'); assert.deepEqual([a.seen.reloads, a.seen.stops], [1, 0], 'nobody had touched it'); a.run('touch')(); assert.deepEqual([a.seen.stops, a.kept.size], [1, 0]);
  a.newer('fuel-next'); assert.equal(a.seen.reloads, 1); a.put(true); assert.equal(a.seen.reloads, 2); const b = await openedApp(); b.run('touch')(); assert.equal(b.seen.stops, 0, 'nothing to stop');
});
