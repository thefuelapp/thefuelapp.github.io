// The website's pricing: a free week with the card up front, or pay straight away. The app's own functions, run through helpers/open-app.mjs, with pretend Stripe links.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/open-app.mjs'; import { CONFIG } from '../config.js'; import * as C from '../cloud.js';
const TRIAL = { yearly: 'https://buy.stripe.com/trial_y', monthly: 'https://buy.stripe.com/trial_m' }, NOW = { yearly: 'https://buy.stripe.com/now_y', monthly: 'https://buy.stripe.com/now_m' }, NONE = { yearly: '', monthly: '' }, DAY = 864e5;
const user = { id: '11111111-1111-4111-8111-111111111111', email: 'sam+1@example.com' }, soon = (d) => new Date(Date.now() + d * DAY).toISOString();
async function open({ trial = TRIAL, now = NOW, me = null, plan = null, source = '', expires = null, state = {} } = {}) {
  const cloud = { enabled: true, status: me ? 'signed-in' : 'signed-out', user: me, plan, planSource: source, planExpires: expires };
  const a = await openApp({ settings: { onboarded: true }, ...state }, { CONFIG: { ...CONFIG, CHECKOUT_TRIAL: trial, CHECKOUT: now }, cloud, hasAccess: () => !!cloud.plan, iapWanted: () => false });
  return { ...a, cloud, pricing: () => { a.run('paywall')('pill'); return a.el('paywall').html(); }, door: () => { a.run('gateScreen')(); return a.el('gate').hidden ? '' : a.el('gate').innerHTML; } };
}
const buttons = (h) => [...h.matchAll(/<(a|button) class="pwcta[^"]*"([^>]*)>(.*?)<\/\1>/g)].map((m) => ({ text: m[3].replace(/<[^>]+>/g, ''), href: m[2].match(/href="([^"]*)"/)?.[1].replace(/&amp;/g, '&') || '', how: m[2].match(/data-how="(\w+)"/)?.[1] || '' })), text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const planned = (o = {}) => ({ stepPlanned: soon(0), trial: { start: soon(0), planAt: soon(0), ...o } });

test('the pricing screen offers a free week and paying now, for both plans', async () => {
  const a = await open({ me: user }); let b = buttons(a.pricing());
  assert.deepEqual(b.map((x) => x.text), ['Start free week', 'Pay now, skip trial']); assert.ok(b[0].href.startsWith(TRIAL.yearly + '?')); assert.ok(b[1].href.startsWith(NOW.yearly + '?'));
  a.run('PW').plan = 'monthly'; b = buttons(a.pricing()); assert.ok(b[0].href.startsWith(TRIAL.monthly + '?')); assert.ok(b[1].href.startsWith(NOW.monthly + '?'));
});
test('every link says whose account it is, so the webhook can find it', async () => {
  for (const { href } of buttons((await open({ me: user })).pricing())) { const q = new URL(href).searchParams; assert.equal(q.get('client_reference_id'), user.id); assert.equal(q.get('prefilled_email'), user.email); }
});
test('it says when the card is charged, how much, and how to pay nothing', async () => {
  const t = text((await open({ me: user })).pricing()), day = new Date(Date.now() + 7 * DAY).getDate(); assert.match(t, /Today Free/); assert.match(t, new RegExp(`Trial ends \\w+\\s${day}`)); assert.match(t, new RegExp(`Cancel before \\w+\\s${day}\\s\\w+ and pay nothing`)); assert.match(t, /After that it is £19\.99 a year, taken by itself until you cancel/);
});
test('signed out: the prices are shown first, and the buttons make an account, then go to the one that was picked', async () => {
  const a = await open(); const b = buttons(a.pricing()); assert.deepEqual(b.map((x) => [x.text, x.how, x.href]), [['Start free week', 'trial', ''], ['Pay now, skip trial', 'now', '']]);
  a.run('onAction')({ target: { closest: () => ({ dataset: { action: 'web-pick', how: 'now' } }) }, preventDefault() {} }); assert.deepEqual(a.S.pendingBuy, { plan: 'yearly', how: 'now' });
});
test('one free week for each account: after that, only paying', async () => {
  for (const source of ['stripe:ended:sub_A1', 'stripe:sub_A1']) { const b = buttons((await open({ me: user, source })).pricing()); assert.equal(b.length, 1, source); assert.equal(b[0].text, 'Subscribe for £19.99 a year'); assert.ok(b[0].href.startsWith(NOW.yearly)); }
  const a = await open({ me: user, source: 'stripe:ended:sub_A1' }); assert.equal(a.run('checkoutUrl')('yearly', true), '');
});
test('only some of the links: no button that goes nowhere', async () => {
  assert.deepEqual(buttons((await open({ me: user, now: NONE })).pricing()).map((x) => x.text), ['Start free week']);
  const old = await open({ me: user, trial: NONE }); assert.deepEqual(buttons(old.pricing()).map((x) => x.text), ['Subscribe for £19.99 a year']);
  const none = await open({ me: user, trial: NONE, now: NONE }); none.pricing(); assert.equal(none.el('paywall').hidden, true);
});
test('nobody waits: planning is free, and leaving Plan with a week planned asks for the free week or a plan', async () => {
  const a = await open({ state: planned({ card: true }) }); assert.equal(a.door(), '', 'not while they are still planning'); a.run('toTheDoor')(); const h = a.el('gate').innerHTML;
  assert.match(h, /Your week is planned/); assert.deepEqual(buttons(h).map((x) => x.text), ['Start free week', 'Pay now, skip trial']); assert.match(h, /Back to my plan/);
  a.run('onAction')({ target: { closest: () => ({ dataset: { action: 'door-back' } }) }, preventDefault() {} }); assert.equal(a.el('gate').hidden, true); assert.equal(a.S.tab, 'plan');
});
test('a week planned once the links are in counts for the card week; one planned before keeps the old free week', async () => {
  const grid = Array.from({ length: 7 }, () => ({ dinner: 'curry' })), weeks = (k) => ({ [k]: { grid, portions: { curry: 7 } } });
  for (const [trial, card] of [[TRIAL, true], [NONE, undefined]]) { const a = await open({ trial }); Object.assign(a.S.weeks, weeks(a.S.thisMon)); a.run('notePlanned')(); assert.equal(a.S.trial.card, card); assert.ok(a.S.trial.planAt); }
  const a = await open({ state: planned() }); assert.equal(a.door(), ''); a.run('toTheDoor')(); assert.equal(a.el('gate').hidden, true); assert.ok(a.run('trialEnd')());
  const over = await open({ state: { stepPlanned: soon(-30), trial: { start: soon(-40), planAt: soon(-30) } } }); assert.match(over.door(), /Your free week’s up/); assert.equal(buttons(over.door())[0].text, 'Start free week');
});
test('in the free week Premium is on, and it says when the card is charged', async () => {
  const a = await open({ me: user, plan: 'premium', source: 'stripe:sub_A1|trial', expires: soon(10), state: planned({ card: true, asked: true }) }); assert.equal(a.door(), ''); assert.equal(a.run('premium')(), true);
  const day = a.run('dayName')(new Date(Date.now() + 7 * DAY)); assert.match(text(a.pricing()), new RegExp(`runs until ${day}\\. Your card is charged then`)); assert.match(text(a.run('renderSettings')()), new RegExp(`Free week until ${day}, then your plan starts`)); assert.match(a.run('renderSettings')(), /Manage or cancel/);
});
test('cancelled, lapsed or refunded: the door, with what they had still there', async () => { const a = await open({ me: user, source: 'stripe:ended:sub_A1', expires: soon(-1), state: planned({ card: true, asked: true }) }); assert.match(a.door(), /Subscribe for/); });
test('what an account row says', () => {
  assert.equal(C.onCardTrial({ plan: 'premium', planSource: 'stripe:sub_A1|trial' }), true); assert.equal(C.onCardTrial({ plan: null, planSource: 'stripe:sub_A1|trial' }), false); assert.equal(C.onCardTrial({ plan: 'premium', planSource: 'stripe:sub_A1' }), false);
  assert.equal(C.hadSubscription({ user, planSource: 'stripe:cs_1|pi_1' }), false); assert.equal(C.hadSubscription({ user: null, planSource: 'stripe:ended:sub_A1' }), false);
});
test('a yearly renewal says the year once', async () => { const a = await open({ me: user, source: 'stripe:ended:sub_A1' }); assert.doesNotMatch(text(a.pricing()), /(20\d\d) \1/); });
