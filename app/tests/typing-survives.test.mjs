// While somebody types in a box on a page, a redraw nobody pressed for (an account save landing) waits until they leave the box.
// The page is drawn by app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs). The box here says what a real one says about itself.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : nothing), apply: () => nothing, construct: () => nothing });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(tab) {
  const win = new Proxy({ event: undefined }, { get: (t, k) => (k in t ? t[k] : nothing) }); let landed;
  const app = await openApp({ at: '2026-12-28T12:00', state: { monFirst: true, tab, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [] } }, swap: { window: win, onCloudChange: (fn) => { landed = fn; } } });
  const view = app.page.view, focus = (kind = 'number', where = '#view') => { const left = []; app.run('document').activeElement = { matches: (sel) => kind !== 'checkbox' || !sel.includes(':not([type="checkbox"])'), closest: (sel) => (sel === where ? {} : null), addEventListener: (type, fn) => { if (type === 'blur') left.push(fn); } }; return () => { app.run('document').activeElement = null; left.splice(0).forEach((fn) => fn()); }; };
  view.innerHTML = 'being typed in'; return { app, view, win, focus, landed: () => landed() };
}
test('a save that lands leaves every page with a text box alone until the box is left, then the page catches up', async () => {
  for (const tab of ['pantry', 'settings', 'recipes', 'plan']) { const p = await open(tab), leave = p.focus('number'); await p.landed(); p.app.run('render()'); assert.equal(p.view.innerHTML, 'being typed in', tab); leave(); await wait(350); assert.match(p.view.innerHTML, /<h1/, tab); }
});
test('straight from one box to the next: still nothing is wiped', async () => {
  const p = await open('pantry'), leave = p.focus(); await p.landed(); leave(); const next = p.focus('search'); await wait(350); assert.equal(p.view.innerHTML, 'being typed in'); next(); await wait(350); assert.match(p.view.innerHTML, /<h1/);
});
test('something the person did redraws at once, box or not', async () => {
  const p = await open('pantry'); p.focus(); p.win.event = { type: 'click' }; p.app.run('render()'); assert.match(p.view.innerHTML, /<h1/);
  const q = await open('pantry'); q.focus(); q.app.run('render({ top: true })'); assert.match(q.view.innerHTML, /<h1/, 'a new page');
});
test('with nobody typing, a save redraws as before', async () => {
  for (const set of [() => {}, (p) => p.focus('checkbox'), (p) => p.focus('number', '#sheet')]) { const p = await open('pantry'); set(p); await p.landed(); assert.match(p.view.innerHTML, /<h1/); }
});
