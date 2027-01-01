// Set-up's budget step: a figure typed in wins over "what's left", and both stay between £10 and £300 a week.
// The step lives in app.js, run here with a stand-in page (helpers/app-in-node.mjs). That typing in one empties the other was seen in a real browser.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const AT = '2026-12-28T12:00', loan = (left, until) => ({ left, until, perWeek: 1, set: '2026-12-28' });
const next = async ({ typed = '', left = '', until = '', was = null }) => { const app = await openApp({ at: AT }); if (was) { app.S.loan = was; app.S.settings.budget = was.perWeek; } app.fill('intro-budget', typed); app.fill('intro-loan-left', left); app.fill('intro-loan-until', until); app.press('intro-budget-custom'); return app; };

test('a typed budget is used even when the "what\'s left" boxes are filled in', async () => {
  const app = await next({ typed: 45, left: 900, until: '2026-12-31', was: loan(900, '2026-12-31') }); assert.equal(app.S.settings.budget, 45); assert.equal(app.S.loan, undefined); assert.equal(app.run('STEPS[INTRO.step]'), 'likes');
});
test('"what\'s left" still works out the week, but not under £10 or over £300', async () => {
  const ok = await next({ left: 200, until: '2027-01-25' }); assert.equal(ok.S.settings.budget, 50); assert.equal(ok.S.loan.left, 200);
  for (const [left, until, week] of [[900, '2026-12-31', 900], [5, '2026-12-31', 5]]) { const app = await openApp({ at: AT }), had = app.S.settings.budget; app.fill('intro-budget', ''); app.fill('intro-loan-left', left); app.fill('intro-loan-until', until); app.press('intro-budget-custom'); assert.equal(app.S.settings.budget, had, `£${week} a week`); assert.equal(app.S.loan, undefined); assert.match(app.hint(), new RegExp(`£${week} a week.*£10.*£300`)); }
});
test('one of the ready amounts replaces "what\'s left" too', async () => {
  const app = await openApp({ at: AT }); app.S.loan = loan(200, '2027-01-25'); app.press('intro-budget', { budget: '40' }); assert.equal(app.S.settings.budget, 40); assert.equal(app.S.loan, undefined);
});
