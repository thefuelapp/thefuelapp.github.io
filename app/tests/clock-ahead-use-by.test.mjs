// A phone whose date is ahead for a while, then put right, still warns about food going off. Use-by dates more than three days gone tidy themselves away, and that
// was judged by the wrong date and for good. app.js needs a browser, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const MON = '2026-12-28', NOW = '2026-12-30T12:00', DATES = { skyr: '2026-12-31', chicken_breast: '2026-12-30' }, plus = (n) => `${new Date(Date.parse('2026-12-30') + n * 864e5).toISOString().slice(0, 10)}T12:00`;
const saved = (useBy = DATES) => ({ activeWeek: MON, monFirst: true, tab: 'pantry', tubs: {}, useBy: { ...useBy }, weeks: { [MON]: { grid: null, portions: {}, cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: { skyr: true, chicken_breast: true }, fresh: {}, snacks: {}, overflow: [] } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [] } });
const again = (app, at) => openApp({ at, state: JSON.parse(JSON.stringify(app.S)) }), warning = (app) => app.run("useByInner('pantry')"); // closed and opened, with whatever the phone had saved

test('the date is put right: the dates are back, and so is the warning', async () => {
  for (const days of [5, 10, 400]) {
    const wrong = await openApp({ at: plus(days), state: saved() }), right = await again(await again(wrong, plus(days)), NOW);
    assert.deepEqual(right.S.useBy, DATES, `${days} days ahead`); assert.match(warning(right), /Use soon:<\/b> chicken breast fillets \(today\), skyr natural 0% \(tomorrow\)/);
  }
});
test('the same when the date is put right with the app still open', async () => {
  const app = await openApp({ at: plus(10), state: saved() }); app.clock(NOW); app.back(); assert.deepEqual(app.S.useBy, DATES);
});
test('a newer date typed meanwhile wins over the old one', async () => {
  const app = await openApp({ at: plus(10), state: saved() }); app.S.useBy.skyr = '2027-01-12'; const right = await again(app, NOW); assert.deepEqual(right.S.useBy, { ...DATES, skyr: '2027-01-12' });
});
test('on a phone with the right date nothing changes: long-gone dates go quietly, and one you have dealt with stays away', async () => {
  const later = await openApp({ at: plus(6), state: saved() }); assert.deepEqual(later.S.useBy, {}); assert.equal(warning(later), ''); const next = await again(later, plus(7)); assert.deepEqual(next.S.useBy, {}); assert.equal(warning(next), '');
  const done = await openApp({ at: NOW, state: saved() }); done.press('useby-clear'); assert.deepEqual((await again(done, NOW)).S.useBy, {});
});
