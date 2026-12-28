// Someone's first week cooks on the day they start. On a Monday it kept Sunday, the day before they had the app, and said it had gone.
// app.js needs a browser, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';

test('start on any day from Monday to Saturday and this week cooks that day, never one that has gone', async () => {
  for (const day of ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']) {
    const app = await openApp({ at: `${day}T09:00` }); assert.equal(app.run('cookDate(S.weeks[S.thisMon], S.thisMon)'), day); assert.equal(app.run('S.weeks[S.nextMon].cookDay'), 6, 'next week still cooks on the Sunday before it');
  }
});
test('start on a Sunday and it is next week that opens, cooking today', async () => {
  const app = await openApp({ at: '2027-01-03T09:00' }); assert.equal(app.S.activeWeek, app.S.nextMon); assert.equal(app.run('cookDate(W(), S.activeWeek)'), '2027-01-03');
});
