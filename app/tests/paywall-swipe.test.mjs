// Swiping right goes back. With the paywall over the page it used to move the page hidden behind it instead.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { openApp } from './helpers/app-in-node.mjs';
const meal = JSON.parse(fs.readFileSync(new URL('../data/recipes.json', import.meta.url), 'utf8')).items.find((r) => r.core && r.batch !== false && r.slots.includes('dinner')).id;
const PLANNED = { settings: { onboarded: true }, stepPlanned: '2026-12-01T10:00:00.000Z', pwSeen: true, tab: 'home', monFirst: true, weeks: { '2026-12-28': { portions: { [meal]: 4 }, cookDay: 0, ticks: {} } } };
const open = () => openApp({ at: '2026-12-28T12:00', state: PLANNED, swap: { iapWanted: () => true } }); // the iPhone app, free version

test('a right swipe on the paywall closes the paywall and leaves the page behind it alone', async () => {
  const app = await open(), swipe = () => app.run('backTarget()')?.go(), up = () => !app.page.paywall.hidden;
  app.press('go-tab', { to: 'shop' }); app.press('settings'); app.press('paywall', { why: 'upgrade' }); assert.ok(up(), 'the paywall opened');
  assert.equal(app.run('backTarget()')?.el?.id, 'paywall', 'the paywall is what follows the finger');
  swipe(); assert.equal(up(), false, 'the paywall is still there'); assert.equal(app.S.tab, 'settings');
  swipe(); assert.equal(app.S.tab, 'shop', 'the next swipe goes back as usual');

  app.press('go-tab', { to: 'cook' }); app.press('cook-view', { id: meal }); app.press('paywall', { why: 'upgrade' }); // the same over an open recipe
  swipe(); assert.equal(up(), false); assert.ok(app.run('cookView'), 'the recipe behind it was closed');
});

test('a right swipe does nothing to the paywall while a question is open over it', async () => {
  const app = await open(); app.press('settings'); app.press('paywall', { why: 'upgrade' }); app.run("openSheet('<p>Sure?</p>')");
  assert.equal(app.run('backTarget()'), null);
});
