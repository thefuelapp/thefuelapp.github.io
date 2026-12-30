// The cooking timer when cook mode is left. The app's own functions, run through helpers/open-app.mjs.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/open-app.mjs';

const T0 = Date.UTC(2026, 11, 28, 18, 0);
async function cooking(t) {
  const notes = [], a = await openApp({ settings: { onboarded: true } }, { setTimerNote: async (end, what) => { notes.push(end ? what : 'cancelled'); } }), tap = (action, more = {}) => a.run('onAction')({ target: { closest: () => ({ dataset: { action, ...more } }) }, preventDefault() {} });
  t.mock.timers.enable({ apis: ['Date', 'setInterval', 'setTimeout'], now: T0 }); tap('cm-open', { id: 'soy_honey_chicken' }); tap('cm-timer', { mins: '2' }); assert.deepEqual(notes.splice(0), [a.run('recById')('soy_honey_chicken').name]);
  return { a, tap, notes, hint: () => a.el('hint').textContent, wait: (min) => t.mock.timers.tick(min * 60000), screen: () => a.el('cookmode').innerHTML };
}
test('leaving cook mode keeps the timer and its notification, and says so', async (t) => {
  const { tap, notes, hint, wait, screen } = await cooking(t); wait(0.5); tap('cm-close');
  assert.deepEqual(notes, []); assert.match(hint(), /timer.*1:30/i);
  tap('cm-open', { id: 'soy_honey_chicken' }); assert.match(screen(), /1:30.*tap to stop/s);
});
test('it still goes off, on whatever screen you are on, and then it is finished with', async (t) => {
  const { a, tap, hint, wait, screen } = await cooking(t); tap('cm-close'); wait(3); assert.match(hint(), /soy.*time is up/i);
  assert.equal(a.run('CM.timer'), null); tap('cm-open', { id: 'soy_honey_chicken' }); assert.doesNotMatch(screen(), /Time is up/);
});
test('on another recipe the timer says whose it is, and can be stopped there', async (t) => {
  const { tap, notes, screen } = await cooking(t); tap('cm-close'); tap('cm-open', { id: 'bolognese' }); assert.match(screen(), /soy.*tap to stop/is); tap('cm-timer-stop'); assert.deepEqual(notes, ['cancelled']); assert.doesNotMatch(screen(), /tap to stop/);
});
