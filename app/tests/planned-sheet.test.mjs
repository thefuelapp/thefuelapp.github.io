// "Your week is planned", in the iPhone app's free version and with Premium. The app's own functions, run through helpers/open-app.mjs.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/open-app.mjs'; import { SHOPS, SHOP_NAMES } from '../planner.js';

async function sheet({ premium = false, iPhone = true, myShop } = {}) {
  const a = await openApp({ settings: { onboarded: true, ...(myShop ? { myShop } : {}) } }, { iapWanted: () => iPhone, storePremium: () => (premium ? { until: null } : null), cloud: { enabled: true }, hasAccess: () => premium, matesHtml: () => '' }), w = a.S.weeks[a.S.activeWeek]; // the week on screen: from Friday that is next week
  for (const d of w.grid) { d.lunch = 'chicken_curry'; d.dinner = 'bolognese'; } a.run('portionsFromGrid')(w); await a.run('autoPlanSheet')({}, 1);
  const html = a.el('sheet-inner').innerHTML; return { html, rows: html.match(/<div class="shoprows onp">(.*?)<\/div><\/div>|<div class="shoprows onp">(.*)/s)[0].split(/(?=<div class="(?:best)?")/).slice(1) };
}
const name = (row) => row.match(/<b>(.*?)<\/b>/)[1].replace('&#39;', "'");
test('free version: only your own shop has a price, the others a padlock, and nothing says which is cheapest', async () => {
  const { html, rows } = await sheet({ myShop: 'tesco' }); assert.equal(rows.length, 4); assert.doesNotMatch(html, /<em>Cheapest/);
  assert.deepEqual(rows.filter((r) => /£/.test(r)).map(name), ['Tesco']); const others = rows.filter((r) => !/£/.test(r)); assert.equal(others.length, 3); for (const r of others) { assert.match(r, /class="lockic"/); assert.match(r, /data-lock="compare"/); }
  assert.deepEqual(rows.map(name), SHOPS.map((k) => SHOP_NAMES[k])); // always this order, so it gives nothing away
});
for (const [who, o] of [['Premium', { premium: true }], ['the website', { iPhone: false }]]) test(`${who}: every shop's price, cheapest first, as before`, async () => {
  const { rows } = await sheet(o); assert.equal(rows.filter((r) => /£/.test(r)).length, 4); assert.match(rows[0], /<em>Cheapest<\/em>/); assert.equal(rows.filter((r) => /lockic|data-lock/.test(r)).length, 0);
});
