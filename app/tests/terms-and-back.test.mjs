// The Terms and Privacy are pages of their own, so coming back from one starts the app again. Someone who read them from the paywall has to land on the paywall,
// with the plan they had chosen: it opens by itself only once. app.js needs a browser, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const MON = '2026-12-28', grid = Array.from({ length: 7 }, () => ({ breakfast: null, lunch: null, dinner: 'chilli' })), kept = new Map();
const sessionStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
const state = () => ({ activeWeek: MON, weeks: { [MON]: { grid, portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [] } }, library: ['chilli'], settings: { onboarded: true }, pwSeen: true, seenVersion: 'v110' });
const plans = { yearly: { price: '£19.99', perMonth: '£1.67', per: 'year' }, monthly: { price: '£4.99', per: 'month' } };
// the App Store's prices come a moment after the app has opened, as on a real phone
const phone = (premium = false) => { let here = {}; return openApp({ at: `${MON}T12:00`, state: state(), swap: { sessionStorage, iapWanted: () => true, iapReady: () => true, iapMock: () => false, iapSync: async () => { await new Promise((r) => setTimeout(r, 5)); here = plans; }, iapPlans: () => here, iapTrialDays: () => 0, plansNow: () => here, storePremium: () => (premium ? { until: '2027-12-28T00:00:00Z' } : null) } }); }, prices = () => new Promise((r) => setTimeout(r, 20));
const up = (app) => !app.page.paywall.hidden, link = (app, page) => app.page.paywall.innerHTML.match(new RegExp(`<a href="${page}"[^>]*>`))[0].match(/data-action="([\w-]+)"/)?.[1];

for (const page of ['terms.html', 'privacy.html']) test(`${page} from the paywall, then back: the paywall is there again, on the plan that was chosen`, async () => {
  const app = await phone(); app.press('paywall', { why: 'compare' }); await prices(); app.press('pw-plan', { plan: 'monthly' }); assert.ok(up(app)); const a = link(app, page); if (a) app.press(a);
  const back = await phone(); assert.ok(up(back), 'the paywall is open'); await prices(); assert.match(back.page.paywall.innerHTML, /Find the cheapest shop/); assert.match(back.page.paywall.innerHTML, /data-plan="monthly" aria-checked="true"/);
  assert.ok(!up(await phone()), 'and only that once');
});
test('nobody else is shown it: closed with "Not now", or Premium by then', async () => {
  const app = await phone(); app.press('paywall', { why: 'compare' }); app.press('pw-close'); assert.ok(!up(await phone()));
  app.press('paywall', { why: 'compare' }); const a = link(app, 'terms.html'); if (a) app.press(a); const paid = await phone(true); assert.ok(!up(paid)); assert.doesNotMatch(String(paid.hint()), /already have/);
});
