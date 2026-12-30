// The free trial turns into a payment by itself, so people are told in time to stop it: a notification two days before, and a card on Home.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { CONFIG } = await import('../config.js');
const N = await import('../native.js');
const I = await import('../iap.js');

const YEAR = 'com.thefuelapp.fuel.yearly';
const at = (d) => new Date(d).getTime();
const sub = (until, extra = {}) => ({ product: YEAR, trial: true, renews: true, until: new Date(until).toISOString(), ...extra });

test('a trial that renews: reminded two days before, and cancelling by the day before costs nothing', () => {
  const t = I.trialFacts(sub('2027-01-08T10:15:00'), at('2027-01-01T10:15:00'));
  assert.equal(t.daysLeft, 7); assert.equal(+t.ends, at('2027-01-08T10:15:00')); assert.equal(+t.cancelBy, at('2027-01-07T10:15:00')); assert.equal(+t.remindAt, at('2027-01-06T10:15:00'));
});
test('the reminder never comes in the night, and always leaves time to cancel', () => {
  for (const [end, want] of [['2027-01-08T03:30:00', '2027-01-06T09:00:00'], ['2027-01-08T23:40:00', '2027-01-06T20:00:00'], ['2027-01-08T09:00:00', '2027-01-06T09:00:00']]) {
    const t = I.trialFacts(sub(end), at('2027-01-01T12:00:00')); assert.equal(+t.remindAt, at(want), end); assert.ok(t.cancelBy - t.remindAt >= 12 * 3600000, end);
  }
});
test('nothing to warn about: a paid plan, no plan, or a trial that has ended', () => {
  const now = at('2027-01-01T12:00:00');
  assert.equal(I.trialFacts(null, now), null); assert.equal(I.trialFacts(sub('2027-01-08T10:00:00', { trial: false }), now), null); assert.equal(I.trialFacts(sub('2026-12-30T10:00:00'), now), null);
});
test('the notification says when it ends, what it costs and the last moment to cancel', () => {
  const n = I.trialNote(sub('2027-01-08T10:15:00'), '£19.99', at('2027-01-01T10:15:00'));
  assert.equal(n.id, N.NOTE.TRIAL); assert.equal(n.title, 'Your free trial ends on Friday');
  assert.equal(n.body, 'Then it is £19.99 a year. To pay nothing, cancel by 10:15 on Thursday. Already cancelled? You are done.');
  assert.equal(+n.schedule.at, at('2027-01-06T10:15:00')); assert.ok(n.sound);
  assert.match(I.trialNote(sub('2027-01-08T10:15:00'), '', at('2027-01-01T10:15:00')).body, /^Then your yearly plan starts\. /); // the App Store has not given a price: never a made-up one
});
test('no notification once it is cancelled, or when the moment to send it has gone', () => {
  assert.equal(I.trialNote(sub('2027-01-08T10:15:00', { renews: false }), '£19.99', at('2027-01-01T10:15:00')), null);
  assert.equal(I.trialNote(sub('2027-01-08T10:15:00'), '£19.99', at('2027-01-07T08:00:00')), null);
});

test('until the App Store has answered, nothing is claimed about a reminder either way', () => assert.equal(I.trialReminderSet(), null));

// ---- the whole way through: buy, cancel, and a phone that says no ----
let calls, perm, info;
const ends = () => new Date(Date.now() + 7 * 86400000).toISOString();
const premium = (extra) => ({ entitlements: { active: { premium: { isActive: true, productIdentifier: YEAR, periodType: 'TRIAL', expirationDate: ends(), willRenew: true, ...extra } } } });
const notes = () => calls.filter((c) => c[0] === 'schedule').flatMap((c) => c[1].notifications).filter((n) => n.id === N.NOTE.TRIAL);
const settle = async () => { for (let i = 0; i < 20; i++) await null; };
beforeEach(() => {
  calls = []; perm = 'granted'; info = { entitlements: { active: {} } }; store.clear(); CONFIG.IAP.REVENUECAT_IOS_KEY = 'appl_test';
  const rec = (name, out) => async (arg) => { calls.push([name, arg]); return typeof out === 'function' ? out(arg) : out; };
  const yearly = { identifier: '$rc_annual', packageType: 'ANNUAL', product: { identifier: YEAR, price: 19.99, priceString: '£19.99', currencyCode: 'GBP', introPrice: { price: 0, cycles: 1, periodUnit: 'WEEK', periodNumberOfUnits: 1 } } };
  globalThis.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: {
    LocalNotifications: { checkPermissions: rec('check', () => ({ display: perm })), requestPermissions: rec('request', () => ({ display: perm === 'prompt' ? (perm = 'granted') : perm })), cancel: rec('cancel'), schedule: rec('schedule') },
    Purchases: { configure: rec('configure'), logIn: rec('logIn'), logOut: rec('logOut'), getOfferings: rec('offerings', { current: { availablePackages: [yearly] }, all: {} }), checkTrialOrIntroductoryPriceEligibility: rec('eligible', {}), getCustomerInfo: rec('info', () => ({ customerInfo: info })), purchasePackage: rec('buy', () => ({ customerInfo: (info = premium()) })), restorePurchases: rec('restore', () => ({ customerInfo: info })) },
  } };
});
test('starting the trial sets the reminder, asking for permission then', async () => {
  perm = 'prompt'; const r = await I.iapBuy('yearly'); await settle();
  assert.equal(r.ok, true); assert.ok(calls.some((c) => c[0] === 'request')); assert.equal(notes().length, 1); assert.match(notes()[0].body, /£19\.99 a year/); assert.equal(I.trialReminderSet(), true);
});
test('opening the app never asks for permission out of the blue, and says plainly when no reminder can come', async () => {
  perm = 'prompt'; info = premium(); await I.iapSync(); await settle();
  assert.equal(calls.some((c) => c[0] === 'request'), false); assert.equal(notes().length, 0); assert.equal(I.trialReminderSet(), false);
});
test('cancelling the trial takes the reminder away the next time the app opens', async () => {
  info = premium(); await I.iapSync(); await settle(); assert.equal(notes().length, 1);
  calls = []; info = premium({ willRenew: false }); await I.iapSync(); await settle();
  assert.equal(notes().length, 0); assert.ok(calls.some((c) => c[0] === 'cancel' && c[1].notifications.some((n) => n.id === N.NOTE.TRIAL)));
});
test('a trial that went while the app was closed (a refund, say) leaves no reminder behind', async () => {
  const fresh = await import('../iap.js?opened-again'); await fresh.iapSync(); await settle(); // a new start of the app: nothing remembered
  assert.ok(calls.some((c) => c[0] === 'cancel' && c[1].notifications.some((n) => n.id === N.NOTE.TRIAL))); assert.equal(notes().length, 0);
});
test('someone who never had a trial is never asked and gets nothing', async () => {
  perm = 'prompt'; await I.iapSync(); await settle(); assert.equal(calls.some((c) => c[0] === 'request' || c[0] === 'schedule'), false);
});
