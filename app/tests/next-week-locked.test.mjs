// "Plan next week" on Cook: on the free iPhone version next week opens on Friday. Until then the row says so and a tap opens the Premium screen, as Home's does.
// It used to land back on this week without a word. The page is drawn by app.js, run here with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const MON = '2026-12-28', NEXT = '2027-01-04', FREE = { iapWanted: () => true, storePremium: () => null }, SAYS = 'Opens on Friday, or now with Premium';
const saved = (off = []) => ({ activeWeek: MON, monFirst: true, tab: 'cook', tubs: {}, pwSeen: true, weeks: { [MON]: { grid: Array.from({ length: 7 }, (_, i) => ({ breakfast: 'eggs_toast', lunch: null, dinner: off.includes(i) ? null : 'chilli' })), portions: { eggs_toast: 7, chilli: 7 - off.length }, cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [] } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [] } });
const row = (app) => app.page.view.innerHTML.match(/<button class="nextrow"[^>]*>.*?<\/button>/s)[0];

test('Monday to Thursday the row is locked and says when next week opens', async () => {
  for (const at of ['2026-12-28T12:00', '2026-12-31T12:00']) { const app = await openApp({ at, state: saved(), swap: FREE }); const r = row(app); assert.match(r, /Plan next week/); assert.ok(r.includes('data-lock="ahead"'), at); assert.ok(r.includes(SAYS)); }
});
test('from Friday, and for everyone with next week open, it shows the dates and has no lock', async () => {
  for (const [at, swap] of [['2027-01-01T12:00', FREE], ['2026-12-28T12:00', {}]]) { const r = row(await openApp({ at, state: saved(), swap })); assert.ok(!r.includes('data-lock')); assert.match(r, /4 Jan – 10 Jan/); assert.ok(r.includes(`data-week="${NEXT}"`)); }
});
test('the same button on Plan, shown when every day left is skipped, is locked too', async () => {
  const s = saved(); s.tab = 'plan'; s.weeks[MON].days = [true, false, false, false, false, false, false]; const app = await openApp({ at: '2026-12-29T12:00', state: s, swap: FREE });
  assert.match(app.run('planTop(W())'), /data-week="2027-01-04" data-lock="ahead">Plan next week/);
});
