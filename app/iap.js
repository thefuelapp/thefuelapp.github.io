// Buying FU£L Premium inside the iPhone app: Apple subscriptions through RevenueCat (@revenuecat/purchases-capacitor).
// Apple does not allow the iPhone app to sell through Stripe (App Review 3.1.1), so in the app the Stripe link is never shown and
// this file is the only way to pay. The website and the home-screen web app never load a purchase from here: iapWanted() is false.
//
// What is on sale: two auto-renewable subscriptions in one subscription group, yearly and monthly. Both open the RevenueCat entitlement
// "premium". No account is needed to buy: RevenueCat keeps the purchase under an anonymous id and moves it to the FU£L account when the
// person signs in (logIn).
//
// THE FREE TRIAL (27 Dec 2026): 7 days, yearly only, once per phone. It is Apple's introductory offer on the yearly product, which Apple limits
// to once per Apple ID. On top of that this phone keeps a note in the Keychain (trialUsed) that survives deleting the app, so a new email, account
// or Apple ID on the same phone is not offered another. Monthly never shows a trial, whatever the store says.
//
// THE PRETEND SHOP: with no RevenueCat key, a simulator debug build (or localhost with ?mock_iap=1) runs the same screens against a shop that
// charges nothing. A release build cannot reach it: see mockAllowed(). STILL TO DO before this can take money: IOS-APP-STORE.md.
import { CONFIG } from './config.js';
import { isIOSApp, isNative, plugin, deviceFlag, setDeviceFlag, setTrialNote, NOTE } from './native.js';
import { cloud } from './cloud.js';

const IAP = () => CONFIG.IAP || {};
const ENT = () => IAP().ENTITLEMENT_ID || 'premium';
export const PRODUCTS = () => ({ yearly: 'com.thefuelapp.fuel.yearly', monthly: 'com.thefuelapp.fuel.monthly', ...(IAP().PRODUCTS || {}) });
// localhost?mock_iap=1: the iPhone app's screens in a desktop browser, for development. The app itself is served from capacitor://, so it can never match.
const localMock = () => { try { return !isNative() && location.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).get('mock_iap') === '1'; } catch { return false; } };
// FUEL_SIM_DEBUG is put on the page by MainViewController.swift inside `#if DEBUG && targetEnvironment(simulator)`: that code is not compiled into a
// release (TestFlight, App Store) build at all, nor into a debug build on a real phone.
const mockAllowed = () => localMock() || (isIOSApp() && (globalThis.FUEL_SIM_DEBUG === true || IAP().MOCK_PURCHASES === true));
export const iapWanted = () => isIOSApp() || localMock();                                 // the iPhone app: never show Stripe
export const iapMock = () => !IAP().REVENUECAT_IOS_KEY && mockAllowed();                  // the pretend shop
export const iapReady = () => iapWanted() && (iapMock() || (!!IAP().REVENUECAT_IOS_KEY && !!plugin('Purchases')));
export const codesHidden = () => iapWanted() && IAP().HIDE_CODES !== false;
export const matesHidden = () => iapWanted() && IAP().HIDE_MATES !== false;

// ---- what the App Store says, turned into plain facts (pure; tested in tests/native.test.mjs) ----
// The active Premium entitlement, if any: which plan, whether it is the free trial, when this period ends, whether it renews.
export function activeSub(info, id = ENT()) {
  const e = info?.entitlements?.active?.[id];
  if (!e || e.isActive === false) return null;
  return { product: e.productIdentifier || '', trial: e.periodType === 'TRIAL', until: e.expirationDate || null, renews: e.willRenew !== false };
}
export const entitled = (info, id) => !!activeSub(info, id);
// The two plans in the current offering (or any offering): matched by product id, then by RevenueCat's package type.
export function pickPlans(offerings, ids = PRODUCTS()) {
  const all = [offerings?.current, ...Object.values(offerings?.all || {})].filter(Boolean).flatMap((o) => o.availablePackages || []);
  const find = (pid, type, rc) => all.find((p) => p?.product?.identifier === pid) || all.find((p) => p?.packageType === type) || all.find((p) => p?.identifier === rc) || null;
  return { yearly: find(ids.yearly, 'ANNUAL', '$rc_annual'), monthly: find(ids.monthly, 'MONTHLY', '$rc_monthly') };
}
// Days of free trial a product's introductory offer gives. 0 = no offer, or a cheaper first period rather than a free one.
export function introDays(product) {
  const i = product?.introPrice; if (!i || +i.price > 0) return 0;
  const unit = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 }[String(i.periodUnit || '').toUpperCase()] || 0;
  return unit * (+i.periodNumberOfUnits || 0) * Math.max(1, +i.cycles || 1);
}
// An amount in the product's own currency ("£1.67").
export function money(amount, product) {
  const code = product?.currencyCode;
  if (code) try { return new Intl.NumberFormat('en-GB', { style: 'currency', currency: code }).format(amount); } catch {}
  const m = String(product?.priceString || '').match(/^([^\d]*)[\d.,]+(.*)$/);
  return `${m ? m[1] : ''}${amount.toFixed(2)}${m ? m[2] : ''}`;
}
// What the paywall says about each plan. The per-month figure is rounded up to the penny, so it never undersells the cost; the saving is
// against twelve monthly payments. The billed total ("£19.99" a year) is always shown with them, at least as large (App Review 3.1.2).
export function planFacts(plans) {
  const y = plans?.yearly?.product, m = plans?.monthly?.product, out = {};
  if (y) out.yearly = { id: y.identifier, price: y.priceString, per: 'year', perMonth: money(Math.ceil((y.price / 12) * 100) / 100, y), trialDays: introDays(y) };
  if (m) out.monthly = { id: m.identifier, price: m.priceString, per: 'month', trialDays: 0 };
  if (y && m && m.price > 0) { const save = Math.round((1 - y.price / (m.price * 12)) * 100); if (save > 0) out.yearly.save = save; }
  return out;
}
// Offer the free trial? Only if the plan has one, Apple has not said this Apple ID already used it (unknown counts as yes: Apple's own
// sheet has the last word), and this phone has never had one.
export function trialFor(facts, { appleEligible = null, phoneUsed = false } = {}) {
  if (!facts?.trialDays || phoneUsed || appleEligible === false) return 0;
  return facts.trialDays;
}
export const cancelled = (e) => e?.userCancelled === true || String(e?.code) === '1' || /cancel/i.test(String(e?.message || ''));

// ---- this phone's Premium ----
// What the App Store last said, kept so Premium still opens with no signal (in a shop). Replaced by every answer from the store.
const STORE_KEY = 'fuel:store';
const st = { configured: false, uid: null, src: null, plans: null, eligible: {}, phoneUsed: false, sub: null, manageURL: null };
try { st.sub = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch {}
function keep(sub) { st.sub = sub; try { if (sub) localStorage.setItem(STORE_KEY, JSON.stringify(sub)); else localStorage.removeItem(STORE_KEY); } catch {} }
// Premium bought in this app (the trial counts), still inside its period. A renewing plan gets three days' grace with no signal.
export function storePremium(now = Date.now()) {
  const s = st.sub; if (!s) return null;
  return !s.until || Date.parse(s.until) + (s.renews ? 3 * 86400000 : 0) > now ? s : null;
}
export const iapPlans = () => (st.plans ? planFacts(st.plans) : {});
export const iapTrialDays = (plan) => trialFor(iapPlans()[plan], { appleEligible: st.eligible[PRODUCTS()[plan]] ?? null, phoneUsed: st.phoneUsed });
export const iapPhoneUsedTrial = () => st.phoneUsed;
export const iapManageURL = () => st.manageURL || 'https://apps.apple.com/account/subscriptions';
// The free trial turns into a payment by itself, so FU£L says so in time to stop it. Apple renews up to 24 hours early, so the day before is the last
// moment to cancel; the reminder comes two days before, never in the night. Null = no trial running.
const HOUR = 3600000;
export function trialFacts(sub, now = Date.now()) {
  const end = Date.parse(sub?.until || ''); if (!sub?.trial || !(end > now)) return null;
  const remindAt = new Date(end - 48 * HOUR), h = remindAt.getHours();
  if (h < 9) remindAt.setHours(9, 0, 0, 0); else if (h >= 20) remindAt.setHours(20, 0, 0, 0);
  return { ends: new Date(end), cancelBy: new Date(end - 24 * HOUR), remindAt, daysLeft: Math.ceil((end - now) / (24 * HOUR)), renews: !!sub.renews };
}
const clock = (d) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const weekday = (d) => d.toLocaleDateString('en-GB', { weekday: 'long' });
export function trialNote(sub, price, now = Date.now()) {
  const t = trialFacts(sub, now); if (!t?.renews || +t.remindAt <= now) return null;
  return { id: NOTE.TRIAL, title: `Your free trial ends on ${weekday(t.ends)}`, sound: 'default', schedule: { at: t.remindAt, allowWhileIdle: true },
    body: `${price ? `Then it is ${price} a year.` : 'Then your yearly plan starts.'} To pay nothing, cancel by ${clock(t.cancelBy)} on ${weekday(t.cancelBy)}. Already cancelled? You are done.` };
}
// Is the "your trial ends" notification set (null = not known yet)? Worked out again with every answer from the store, so cancelling takes it away. fn: called when that changes.
let trialSet = null, onTrialSet = () => {};
export const trialReminderSet = () => trialSet;
export const onTrialReminder = (fn) => { onTrialSet = fn; };
function remindTrial(sub, bought) {
  if (!sub?.trial && trialSet === false) return; // the first answer after opening always looks, in case the trial went while FU£L was closed
  setTrialNote(trialNote(sub, iapPlans().yearly?.price || ''), bought).then((on) => { if (on === trialSet) return; trialSet = on; onTrialSet(); });
}
function apply(info, bought = false) {
  const sub = activeSub(info); keep(sub); st.manageURL = info?.managementURL || null; remindTrial(sub, bought);
  if (sub?.trial && !st.phoneUsed) { st.phoneUsed = true; setDeviceFlag('trialUsed'); } // this phone has now had its free trial
  return sub;
}

// Call at start-up and whenever the signed-in account changes. Safe to call again and again.
export async function iapSync() {
  if (!iapReady()) return false;
  st.phoneUsed = await deviceFlag('trialUsed');
  if (iapMock()) { st.plans = pickPlans(mockOfferings()); st.src = 'mock'; const used = !!mockState().appleTrialUsed; st.eligible = { [PRODUCTS().yearly]: !used, [PRODUCTS().monthly]: false }; apply(mockInfo()); return true; }
  const Pu = plugin('Purchases'); const uid = cloud.user?.id || null;
  try {
    if (!st.configured) { await Pu.configure({ apiKey: IAP().REVENUECAT_IOS_KEY, appUserID: uid }); st.configured = true; st.uid = uid; }
    else if (uid && uid !== st.uid) { await Pu.logIn({ appUserID: uid }); st.uid = uid; }
    else if (!uid && st.uid) { await Pu.logOut(); st.uid = null; }
    if (st.src !== 'store' || (!st.plans?.yearly && !st.plans?.monthly)) { st.plans = pickPlans(await Pu.getOfferings()); st.src = 'store'; }
    const ids = Object.values(PRODUCTS());
    try { const el = await Pu.checkTrialOrIntroductoryPriceEligibility({ productIdentifiers: ids }); st.eligible = Object.fromEntries(ids.map((id) => { const s = el?.[id]?.status; return [id, s === 2 ? true : s === 1 || s === 3 ? false : null]; })); } catch {}
    const { customerInfo } = await Pu.getCustomerInfo(); apply(customerInfo); // also takes Premium away when it has ended or been refunded
    return true;
  } catch { return false; }
}
// plan: 'yearly' or 'monthly'. Returns { ok, sub, cancelled, error }. ok = Apple took it (or started the trial) and Premium is on.
export async function iapBuy(plan = 'yearly') {
  if (!(await iapSync())) return { ok: false, error: 'The App Store did not answer. Check your signal and try again.' };
  const pkg = st.plans?.[plan]; if (!pkg) return { ok: false, error: 'That plan is not on sale right now. Try again later.' };
  if (iapMock()) return mockBuy(pkg.product);
  try {
    const { customerInfo } = await plugin('Purchases').purchasePackage({ aPackage: pkg });
    const sub = apply(customerInfo, true);
    return sub ? { ok: true, sub } : { ok: false, error: 'Paid, but Premium has not switched on yet. Tap Restore purchases in a moment.' };
  } catch (e) { return cancelled(e) ? { ok: false, cancelled: true } : { ok: false, error: e?.message || 'The purchase did not go through.' }; }
}
// "Restore purchases": Apple requires the button. Finds a subscription on this Apple ID and puts it on this phone (and account).
export async function iapRestore() {
  if (!(await iapSync())) return { ok: false, error: 'The App Store did not answer. Check your signal and try again.' };
  if (iapMock()) { const sub = apply(mockInfo()); return { ok: !!sub, sub }; }
  try { const { customerInfo } = await plugin('Purchases').restorePurchases(); const sub = apply(customerInfo); return { ok: !!sub, sub }; }
  catch (e) { return { ok: false, error: e?.message || 'Could not restore.' }; }
}

// ---- the pretend shop (no key, and mockAllowed()). Shaped like RevenueCat's answers so the code above runs unchanged. ----
// It plays Apple's part too: the trial once per "Apple ID" (appleTrialUsed). The phone's own flag is the real one, in the Keychain.
const MOCK_KEY = 'fuel:mock-store';
const DAY = 86400000;
const MOCK = {
  yearly: () => ({ identifier: PRODUCTS().yearly, title: 'FU£L Premium, yearly', price: 19.99, priceString: '£19.99', currencyCode: 'GBP', subscriptionPeriod: 'P1Y', introPrice: { price: 0, cycles: 1, periodUnit: 'DAY', periodNumberOfUnits: 7 } }),
  monthly: () => ({ identifier: PRODUCTS().monthly, title: 'FU£L Premium, monthly', price: 4.99, priceString: '£4.99', currencyCode: 'GBP', subscriptionPeriod: 'P1M', introPrice: null }),
};
function mockState() { try { return JSON.parse(localStorage.getItem(MOCK_KEY) || '{}') || {}; } catch { return {}; } }
function mockSave(m) { try { localStorage.setItem(MOCK_KEY, JSON.stringify(m)); } catch {} }
function mockOfferings() { return { current: { identifier: 'default', availablePackages: [{ identifier: '$rc_annual', packageType: 'ANNUAL', product: MOCK.yearly() }, { identifier: '$rc_monthly', packageType: 'MONTHLY', product: MOCK.monthly() }] }, all: {} }; }
function mockInfo(now = Date.now()) {
  const s = mockState().sub; const on = s && Date.parse(s.until) > now;
  return { entitlements: { active: on ? { [ENT()]: { isActive: true, productIdentifier: s.product, periodType: s.trial ? 'TRIAL' : 'NORMAL', expirationDate: s.until, willRenew: s.renews } } : {} }, managementURL: null };
}
function mockBuy(product) {
  const m = mockState(); const days = m.appleTrialUsed || st.phoneUsed ? 0 : introDays(product); const len = product.subscriptionPeriod === 'P1Y' ? 365 : 30;
  m.sub = { product: product.identifier, trial: days > 0, until: new Date(Date.now() + (days || len) * DAY).toISOString(), renews: true };
  if (days) m.appleTrialUsed = true; mockSave(m);
  const sub = apply(mockInfo(), true); return { ok: !!sub, sub, mock: true };
}
// Buttons for testing (Settings → Test build, only when iapMock()):
//   'cancel' stops it renewing (it runs to the end of the period), 'end' jumps to the end of the period (a renewing plan rolls on,
//   paid; a cancelled one stops), 'reset' forgets the pretend Apple ID's purchases and trial, 'phone' clears this phone's trial flag.
export async function mockAction(kind) {
  if (!iapMock()) return false;
  const m = mockState(); const s = m.sub; const len = (p) => (p === PRODUCTS().yearly ? 365 : 30) * DAY;
  if (kind === 'cancel' && s) s.renews = false;
  else if (kind === 'end' && s) { if (s.renews) { s.trial = false; s.until = new Date(Date.now() + len(s.product)).toISOString(); } else delete m.sub; }
  else if (kind === 'reset') { delete m.sub; delete m.appleTrialUsed; }
  else if (kind === 'phone') { await setDeviceFlag('trialUsed', false); }
  mockSave(m); await iapSync(); return true;
}
