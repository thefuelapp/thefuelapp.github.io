// The free trial's card on Home (the iPhone app): app.js needs a browser, so its real source for the card is run on its own here.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { trialFacts } from '../iap.js';
const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const body = src.slice(src.indexOf('function trialCard()'), src.indexOf('onTrialReminder(() =>'));
const HOUR = 3600000, day = (d) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
function card({ hours = 160, renews = true, price = '£19.99', set = true, tiered = true, trial = true } = {}) {
  const sub = { trial, renews, until: new Date(Date.now() + hours * HOUR).toISOString() };
  const make = new Function('tiered', 'storePremium', 'trialFacts', 'iapPlans', 'dayName', 'esc', 'ic', 'trialReminderSet', `${body}; return trialCard();`);
  return { html: make(() => tiered, () => sub, trialFacts, () => (price ? { yearly: { price } } : {}), day, String, () => '', () => set), t: trialFacts(sub) };
}
test('it says when the trial ends, the price, the last moment to cancel, and has the button to do it', () => {
  const { html, t } = card(); assert.ok(html.includes(`Ends ${day(t.ends)}.`)); assert.match(html, /Then £19\.99 a year/); assert.ok(html.includes(`on ${day(t.cancelBy)}.`)); assert.match(html, /data-action="iap-manage"/); assert.ok(html.includes(`We will remind you on ${day(t.remindAt)}.`));
});
test('a reminder is only promised when one is set', () => {
  assert.match(card({ set: false }).html, /cannot remind you/); assert.doesNotMatch(card({ set: null }).html, /remind you/); assert.doesNotMatch(card({ hours: 30 }).html, /remind you/);
});
test('once cancelled it says nothing will be charged, and stops asking', () => { const { html } = card({ renews: false }); assert.match(html, /nothing will be charged/); assert.doesNotMatch(html, /£|iap-manage/); });
test('in the last day it does not claim there is still time', () => { const { html } = card({ hours: 10 }); assert.match(html, /may be too late/); assert.doesNotMatch(html, /pay nothing/); });
test('with no price from the App Store it does not make one up; the website and paid plans show no card', () => {
  assert.doesNotMatch(card({ price: '' }).html, /£/); assert.equal(card({ tiered: false }).html, ''); assert.equal(card({ trial: false }).html, '');
});
