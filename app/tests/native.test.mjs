// The iPhone-app layer (native.js, iap.js) and the bits of cloud.js it leans on. Run from app/: node --test tests/*.mjs
// A pretend Capacitor is put on globalThis; with none there, everything must stand down so the website is untouched.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

const N = await import('../native.js');
const { CONFIG } = await import('../config.js');
const C = await import('../cloud.js');
const I = await import('../iap.js');

let calls;
function fakeApp({ platform = 'ios', perm = 'granted', plugins = {} } = {}) {
  calls = [];
  const rec = (name, out) => async (arg) => { calls.push([name, arg]); return typeof out === 'function' ? out(arg) : out; };
  globalThis.Capacitor = {
    isNativePlatform: () => true, getPlatform: () => platform,
    Plugins: {
      Haptics: { impact: rec('impact'), notification: rec('notification') },
      Share: { share: rec('share') },
      Filesystem: { writeFile: rec('writeFile', { uri: 'file:///cache/x.png' }) },
      LocalNotifications: { checkPermissions: rec('check', { display: perm }), requestPermissions: rec('request', { display: perm }), cancel: rec('cancel'), schedule: rec('schedule') },
      ...plugins,
    },
  };
}
beforeEach(() => { delete globalThis.Capacitor; store.clear(); calls = []; C.cloud.user = null; C.cloud.plan = null; });

test('on the website (no Capacitor) every native helper stands down, so the browser way is used', async () => {
  assert.equal(N.isNative(), false); assert.equal(N.isIOSApp(), false); assert.equal(N.plugin('Haptics'), null);
  assert.equal(N.nativeHaptic('save'), false);
  assert.equal(await N.nativeShare({ text: 'hi' }), false);
  assert.equal(await N.setReminders(true, 6), false);
  assert.equal(await N.setTimerNote(Date.now() + 60000, 'Chilli'), false);
  assert.equal(I.iapWanted(), false); assert.equal(I.iapReady(), false); assert.equal(I.codesHidden(), false);
});
test('a web page that merely has window.Capacitor (the web build) is not the app', () => {
  globalThis.Capacitor = { isNativePlatform: () => false, getPlatform: () => 'web', Plugins: { Haptics: {} } };
  assert.equal(N.isNative(), false); assert.equal(N.plugin('Haptics'), null); assert.equal(I.iapWanted(), false);
});
test('haptics: each kind of tap maps to a Taptic Engine call', () => {
  assert.deepEqual(N.hapticCall('tick'), ['impact', { style: 'LIGHT' }]);
  assert.deepEqual(N.hapticCall('tap'), ['impact', { style: 'MEDIUM' }]);
  assert.deepEqual(N.hapticCall('save'), ['notification', { type: 'SUCCESS' }]);
  assert.deepEqual(N.hapticCall('warn'), ['notification', { type: 'WARNING' }]);
  fakeApp(); assert.equal(N.nativeHaptic('save'), true); assert.deepEqual(calls, [['notification', { type: 'SUCCESS' }]]);
});
test('share sheet: text and link go to the Share plugin; a cancel is reported as cancelled, not as a failure', async () => {
  fakeApp(); assert.equal(await N.nativeShare({ title: 'FU£L', text: 'my week', url: 'https://thefuelapp.github.io/?c=AB' }), 'shared');
  assert.deepEqual(calls, [['share', { title: 'FU£L', text: 'my week', url: 'https://thefuelapp.github.io/?c=AB' }]]);
  fakeApp({ plugins: { Share: { share: async () => { throw new Error('Share canceled'); } } } });
  assert.equal(await N.nativeShare({ text: 'x' }), 'cancelled');
  fakeApp({ plugins: { Share: { share: async () => { throw new Error('boom'); } } } });
  assert.equal(await N.nativeShare({ text: 'x' }), false);
});
test('weekdays: the app counts Monday = 0, iOS counts Sunday = 1', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(N.iosWeekday), [2, 3, 4, 5, 6, 7, 1]);
  assert.equal(N.iosWeekday(-1), 1); // the day before Monday is Sunday
});
test('reminders: shop the evening before cook day, cook that morning', () => {
  const [shop, cook] = N.reminderPlan(6); // cook on Sunday
  assert.deepEqual(shop.schedule.on, { weekday: 7, hour: 17, minute: 0 }); // Saturday 5pm
  assert.deepEqual(cook.schedule.on, { weekday: 1, hour: 10, minute: 0 }); // Sunday 10am
  assert.deepEqual(N.reminderPlan(0)[0].schedule.on.weekday, 1); // cook Monday: shop Sunday
  assert.notEqual(shop.id, cook.id);
});
test('reminders: switching on asks permission and schedules both; switching off only cancels', async () => {
  fakeApp(); assert.equal(await N.setReminders(true, 6), true);
  assert.deepEqual(calls.map((c) => c[0]), ['cancel', 'check', 'schedule']); assert.equal(calls[2][1].notifications.length, 2);
  fakeApp(); assert.equal(await N.setReminders(false, 6), true); assert.deepEqual(calls.map((c) => c[0]), ['cancel']);
});
test('the timer and both reminders make a sound: iOS shows a note silently unless it names one', async () => {
  fakeApp(); await N.setTimerNote(Date.now() + 60000, 'Chilli'); await N.setReminders(true, 6);
  const notes = calls.filter((c) => c[0] === 'schedule').flatMap((c) => c[1].notifications); assert.equal(notes.length, 3); // an empty name is silent too (LocalNotificationsPlugin.swift)
  for (const n of notes) assert.ok(typeof n.sound === 'string' && n.sound, `${n.title}: no sound`);
});
test('reminders: if the phone says no to notifications, nothing is scheduled and the caller is told', async () => {
  fakeApp({ perm: 'denied' }); assert.equal(await N.setReminders(true, 6), false);
  assert.deepEqual(calls.map((c) => c[0]), ['cancel', 'check', 'request']);
});
test('cooking timer: a notification at the moment it ends; stopping the timer cancels it', async () => {
  const end = Date.now() + 5 * 60000; const n = N.timerNote(end, 'Chilli con carne');
  assert.equal(n.schedule.at.getTime(), end); assert.match(n.body, /Chilli con carne/);
  fakeApp(); assert.equal(await N.setTimerNote(end, 'Chilli'), true); assert.deepEqual(calls.map((c) => c[0]), ['cancel', 'check', 'schedule']);
  fakeApp(); assert.equal(await N.setTimerNote(0), true); assert.deepEqual(calls.map((c) => c[0]), ['cancel']);
});

test('in-app purchase: Premium, and whether it is the free trial, from RevenueCat\'s answer', () => {
  assert.equal(I.entitled(null), false); assert.equal(I.entitled({ entitlements: { active: {} } }), false);
  assert.equal(I.entitled({ entitlements: { active: { lifetime: { isActive: true } } } }), false, 'the old lifetime entitlement is not Premium');
  const info = (e) => ({ entitlements: { active: { premium: e } } });
  assert.deepEqual(I.activeSub(info({ isActive: true, productIdentifier: 'com.thefuelapp.fuel.yearly', periodType: 'TRIAL', expirationDate: '2026-12-05T10:00:00Z', willRenew: true })),
    { product: 'com.thefuelapp.fuel.yearly', trial: true, until: '2026-12-05T10:00:00Z', renews: true });
  assert.equal(I.activeSub(info({ isActive: true, productIdentifier: 'com.thefuelapp.fuel.monthly', periodType: 'NORMAL', willRenew: false })).renews, false);
  assert.equal(I.activeSub(info({ isActive: false })), null);
  assert.equal(I.entitled({ entitlements: { active: { pro: {} } } }, 'pro'), true);
});
test('in-app purchase: the yearly and monthly plans are found in the offerings, by product id or by package type', () => {
  const y = { identifier: '$rc_annual', packageType: 'ANNUAL', product: { identifier: 'com.thefuelapp.fuel.yearly' } };
  const m = { identifier: '$rc_monthly', packageType: 'MONTHLY', product: { identifier: 'com.thefuelapp.fuel.monthly' } };
  const odd = { identifier: 'custom', packageType: 'CUSTOM', product: { identifier: 'something.else' } };
  assert.deepEqual(I.pickPlans({ current: { availablePackages: [odd, m, y] }, all: {} }), { yearly: y, monthly: m });
  assert.deepEqual(I.pickPlans({ current: null, all: { main: { availablePackages: [y] } } }), { yearly: y, monthly: null });
  const y2 = { identifier: 'x', packageType: 'ANNUAL', product: { identifier: 'renamed_yearly' } }; // the id changed in App Store Connect
  assert.equal(I.pickPlans({ current: { availablePackages: [y2] } }).yearly, y2);
  assert.deepEqual(I.pickPlans(null), { yearly: null, monthly: null });
});
test('paywall numbers: £19.99 a year is £1.67 a month and saves 58% on twelve months at £3.99; a 1-week offer is 7 days free', () => {
  const yearly = { identifier: 'com.thefuelapp.fuel.yearly', price: 19.99, priceString: '£19.99', currencyCode: 'GBP', introPrice: { price: 0, cycles: 1, periodUnit: 'WEEK', periodNumberOfUnits: 1 } };
  const monthly = { identifier: 'com.thefuelapp.fuel.monthly', price: 3.99, priceString: '£3.99', currencyCode: 'GBP', introPrice: null };
  const f = I.planFacts({ yearly: { product: yearly }, monthly: { product: monthly } });
  assert.deepEqual(f.yearly, { id: 'com.thefuelapp.fuel.yearly', price: '£19.99', per: 'year', perMonth: '£1.67', trialDays: 7, save: 58 });
  assert.deepEqual(f.monthly, { id: 'com.thefuelapp.fuel.monthly', price: '£3.99', per: 'month', trialDays: 0, yearTotal: '£47.88' });
  assert.equal(I.planFacts({ monthly: { product: { ...monthly, introPrice: yearly.introPrice } } }).monthly.trialDays, 0, 'monthly never offers a trial');
  assert.equal(I.introDays({ introPrice: { price: 0, periodUnit: 'DAY', periodNumberOfUnits: 7 } }), 7);
  assert.equal(I.introDays({ introPrice: { price: 0.99, periodUnit: 'MONTH', periodNumberOfUnits: 1 } }), 0, 'a cheap first month is not a free trial');
  assert.equal(I.money(1.5, { priceString: '1,99 €' }), '1.50 €');
  assert.deepEqual(I.planFacts({ yearly: null, monthly: null }), {});
});
test('the next charge: the day the trial ends, or one period on, and never a day that does not exist', () => {
  const on = (d, t, per) => { const n = I.nextCharge(new Date(d + 'T10:00:00'), t, per); return `${n.getFullYear()}-${n.getMonth() + 1}-${n.getDate()}`; };
  assert.equal(on('2026-12-30', 7, 'year'), '2027-1-6'); assert.equal(on('2026-12-30', 0, 'year'), '2027-12-30'); assert.equal(on('2026-12-30', 0, 'month'), '2027-1-30');
  assert.equal(on('2027-01-31', 0, 'month'), '2027-2-28'); assert.equal(on('2028-02-29', 0, 'year'), '2029-2-28');
});
test('a purchase that fails says why in plain words, never the store\'s own error text', () => {
  assert.match(I.buyProblem({ code: '10', message: 'NSURLErrorDomain -1009' }), /No signal/); assert.match(I.buyProblem({ code: 20 }), /Waiting for approval/);
  assert.match(I.buyProblem({ code: '6' }), /Restore purchases/); assert.equal(I.buyProblem({ message: 'SKErrorDomain 0' }), 'The purchase did not go through. Try again.'); assert.equal(I.buyProblem(), I.buyProblem({}));
});
test('the free trial is offered only if the plan has one, Apple has not said no, and this phone has never had one', () => {
  const f = { trialDays: 7 };
  assert.equal(I.trialFor(f), 7); assert.equal(I.trialFor(f, { appleEligible: true }), 7);
  assert.equal(I.trialFor(f, { appleEligible: false }), 0, 'this Apple ID used it');
  assert.equal(I.trialFor(f, { appleEligible: true, phoneUsed: true }), 0, 'this phone used it, whatever the Apple ID or email');
  assert.equal(I.trialFor({ trialDays: 0 }), 0); assert.equal(I.trialFor(undefined), 0);
});
test('in-app purchase: closing Apple\'s sheet is a cancel, not an error', () => {
  assert.equal(I.cancelled({ userCancelled: true }), true); assert.equal(I.cancelled({ code: '1' }), true);
  assert.equal(I.cancelled({ message: 'Purchase was cancelled.' }), true); assert.equal(I.cancelled({ code: '2', message: 'Store problem' }), false);
});
test('the phone\'s own flag: the Keychain plugin when the app has it, localStorage otherwise', async () => {
  assert.equal(await N.deviceFlag('trialUsed'), false); await N.setDeviceFlag('trialUsed'); assert.equal(await N.deviceFlag('trialUsed'), true);
  const kc = new Map();
  fakeApp({ plugins: { FuelDevice: { get: async ({ key }) => ({ value: kc.get(key) ?? null }), set: async ({ key, value }) => { kc.set(key, value); }, remove: async ({ key }) => { kc.delete(key); } } } });
  store.clear(); assert.equal(await N.deviceFlag('trialUsed'), false);
  await N.setDeviceFlag('trialUsed'); assert.equal(kc.get('trialUsed'), '1');
  store.clear(); assert.equal(await N.deviceFlag('trialUsed'), true, 'deleting the app (its localStorage) leaves the Keychain flag');
  await N.setDeviceFlag('trialUsed', false); assert.equal(await N.deviceFlag('trialUsed'), false);
});
test('in the iPhone app Stripe, codes and the mates unlock are out, and with no key and no test shop buying is off', async () => {
  fakeApp(); assert.equal(I.iapWanted(), true); assert.equal(I.codesHidden(), true); assert.equal(I.matesHidden(), true);
  assert.equal(CONFIG.IAP.REVENUECAT_IOS_KEY, '', 'no RevenueCat key may be committed');
  try { assert.equal(I.iapMock(), false, 'an app without the simulator mark is a release build: no pretend shop'); assert.equal(I.iapReady(), false); assert.equal(await I.iapSync(), false); const r = await I.iapBuy('yearly'); assert.equal(r.ok, false); assert.ok(r.error); }
  finally { delete globalThis.Capacitor; }
});
test('the pretend shop: off in the committed config, on for a simulator debug build, never beside a real key', () => {
  assert.strictEqual(CONFIG.IAP.MOCK_PURCHASES, false);
  fakeApp(); assert.equal(I.iapMock(), false);
  globalThis.FUEL_SIM_DEBUG = true;
  try { assert.equal(I.iapMock(), true); CONFIG.IAP.REVENUECAT_IOS_KEY = 'appl_test_only'; assert.equal(I.iapMock(), false); } finally { CONFIG.IAP.REVENUECAT_IOS_KEY = ''; delete globalThis.FUEL_SIM_DEBUG; }
});
test('?mock_iap=1 works on localhost only, and not inside the app (capacitor://localhost)', () => {
  const at = (href) => { globalThis.location = new URL(href); };
  try {
    at('http://localhost:8765/?mock_iap=1'); assert.equal(I.iapMock(), true); assert.equal(I.iapWanted(), true);
    for (const u of ['http://localhost:8765/', 'http://localhost:8765/?mock_iap=0', 'https://thefuelapp.github.io/app/?mock_iap=1', 'https://localhost/?mock_iap=1', 'http://localhost.evil.test/?mock_iap=1']) { at(u); assert.equal(I.iapMock(), false, u); assert.equal(I.iapWanted(), false, u); }
    fakeApp(); at('capacitor://localhost/?mock_iap=1'); assert.equal(I.iapMock(), false); at('http://localhost/?mock_iap=1'); assert.equal(I.iapMock(), false, 'the app never takes it from the address');
  } finally { delete globalThis.location; }
});
test('test shop: 7 days free on yearly once per phone, none on monthly; a new Apple ID on the same phone pays from day one', async () => {
  globalThis.FUEL_SIM_DEBUG = true;
  try {
    fakeApp(); await I.mockAction('reset'); await I.mockAction('phone'); assert.equal(await I.iapSync(), true);
    const p = I.iapPlans(); assert.equal(p.yearly.price, '£19.99'); assert.equal(p.yearly.perMonth, '£1.67'); assert.equal(p.yearly.save, 58); assert.equal(p.monthly.price, '£3.99');
    assert.equal(I.iapTrialDays('yearly'), 7); assert.equal(I.iapTrialDays('monthly'), 0); assert.equal(I.storePremium(), null);
    let r = await I.iapBuy('yearly'); assert.equal(r.sub.trial, true); const left = Date.parse(r.sub.until) - Date.now(); assert.ok(left > 6.9 * 864e5 && left < 7.1 * 864e5);
    assert.equal(store.get('fuel:device:trialUsed'), '1', 'the phone is marked');
    await I.mockAction('end'); assert.equal(I.storePremium().trial, false, 'the trial rolls on to a paid year');
    await I.mockAction('reset'); assert.equal(I.storePremium(), null); assert.equal(I.iapTrialDays('yearly'), 0, 'a fresh Apple ID on this phone is not offered another');
    r = await I.iapBuy('yearly'); assert.equal(r.sub.trial, false); assert.ok(Date.parse(r.sub.until) - Date.now() > 360 * 864e5);
    await I.mockAction('cancel'); assert.equal(I.storePremium().renews, false); await I.mockAction('end'); assert.equal(I.storePremium(), null);
    r = await I.iapBuy('monthly'); assert.equal(r.sub.trial, false); await I.mockAction('end'); assert.ok(I.storePremium(), 'a renewing plan rolls on');
  } finally { await I.mockAction('reset'); await I.mockAction('phone'); delete globalThis.FUEL_SIM_DEBUG; }
});
test('people who paid before keep access: lifetime and founder for good, year and term to their date', async () => {
  const day = (n) => new Date(Date.now() + n * 864e5).toISOString(); let row;
  C.cloud.user = { id: 'u1' }; const was = C.cloud.client; C.cloud.client = { from: () => ({ select() { return this; }, eq() { return this; }, maybeSingle: async () => ({ data: row, error: null }) }) };
  try {
    for (const plan of ['lifetime', 'founder', 'mates']) { row = { plan, expires_at: null, source: 'stripe:cs_1|pi_1' }; await C.refreshAccess(); assert.equal(C.hasAccess(), true, plan); }
    for (const plan of ['year', 'term', 'premium']) { row = { plan, expires_at: day(30) }; await C.refreshAccess(); assert.equal(C.hasAccess(), true, plan); row = { plan, expires_at: day(-1) }; await C.refreshAccess(); assert.equal(C.hasAccess(), false, `${plan}, run out`); }
    row = null; await C.refreshAccess(); assert.equal(C.hasAccess(), false);
  } finally { C.cloud.client = was; }
});
test('in-app purchase, with a key: no account needed to buy, sign-in moves to RevenueCat; Apple decides the trial and starting one marks the phone', async () => {
  const y = { identifier: '$rc_annual', packageType: 'ANNUAL', product: { identifier: 'com.thefuelapp.fuel.yearly', price: 19.99, priceString: '£19.99', currencyCode: 'GBP', introPrice: { price: 0, cycles: 1, periodUnit: 'WEEK', periodNumberOfUnits: 1 } } };
  const m = { identifier: '$rc_monthly', packageType: 'MONTHLY', product: { identifier: 'com.thefuelapp.fuel.monthly', price: 3.99, priceString: '£3.99', currencyCode: 'GBP' } };
  const trial = { entitlements: { active: { premium: { isActive: true, productIdentifier: 'com.thefuelapp.fuel.yearly', periodType: 'TRIAL', expirationDate: new Date(Date.now() + 7 * 864e5).toISOString(), willRenew: true } } }, managementURL: 'https://apps.apple.com/account/subscriptions' };
  const none = { entitlements: { active: {} } };
  const log = []; let eligible = 2;
  fakeApp({ plugins: { Purchases: {
    configure: async (a) => { log.push(['configure', a]); }, logIn: async (a) => { log.push(['logIn', a]); return { customerInfo: none }; }, logOut: async () => { log.push(['logOut']); return { customerInfo: none }; },
    getOfferings: async () => ({ current: { availablePackages: [y, m] }, all: {} }), getCustomerInfo: async () => ({ customerInfo: none }),
    checkTrialOrIntroductoryPriceEligibility: async ({ productIdentifiers }) => Object.fromEntries(productIdentifiers.map((id) => [id, { status: id === 'com.thefuelapp.fuel.yearly' ? eligible : 3 }])),
    purchasePackage: async (a) => { log.push(['purchase', a.aPackage.identifier]); return { customerInfo: trial }; }, restorePurchases: async () => ({ customerInfo: trial }),
  } } });
  CONFIG.IAP.REVENUECAT_IOS_KEY = 'appl_test_only';
  try {
    assert.equal(I.iapMock(), false);
    assert.equal(await I.iapSync(), true); assert.deepEqual(log[0], ['configure', { apiKey: 'appl_test_only', appUserID: null }]);
    assert.equal(I.iapTrialDays('yearly'), 7); assert.equal(I.storePremium(), null);
    const r = await I.iapBuy('yearly'); assert.equal(r.ok, true); assert.deepEqual(log.at(-1), ['purchase', '$rc_annual']);
    assert.equal(I.storePremium().trial, true); assert.equal(store.get('fuel:device:trialUsed'), '1');
    C.cloud.user = { id: 'user-1' }; await I.iapSync(); assert.deepEqual(log.at(-1), ['logIn', { appUserID: 'user-1' }]);
    assert.equal(I.storePremium(), null, 'RevenueCat answers for the account now (this pretend one has nothing)');
    eligible = 1; store.delete('fuel:device:trialUsed'); await I.iapSync(); assert.equal(I.iapTrialDays('yearly'), 0, 'Apple says this Apple ID has had it');
    assert.deepEqual(await I.iapRestore(), { ok: true, sub: I.storePremium() }); assert.ok(I.storePremium());
    C.cloud.user = null; await I.iapSync(); assert.deepEqual(log.at(-1), ['logOut']);
  } finally { CONFIG.IAP.REVENUECAT_IOS_KEY = ''; }
});
test('no secrets in config.js: only the publishable Supabase key and an empty RevenueCat slot', async () => {
  const { readFileSync } = await import('node:fs'); const src = readFileSync(new URL('../config.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /sk_(live|test)_|service_role|sb_secret_|whsec_|appl_[A-Za-z0-9]{8,}|eyJ[A-Za-z0-9_-]{20,}/);
});
