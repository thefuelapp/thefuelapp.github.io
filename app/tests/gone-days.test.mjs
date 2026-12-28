// A day that has gone keeps its record: a meal cannot be moved onto it, or off it, by tapping or by dragging.
// The code lives in app.js, run here with a stand-in page (helpers/app-in-node.mjs), so the finger is a stand-in too; the drag was also done in a real browser.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const MON = '2026-12-28', D = ['tuna_pasta', 'chilli', 'bolognese', 'fajitas', 'chicken_curry', 'red_curry', 'chilli'], copy = (x) => JSON.parse(JSON.stringify(x));
const saved = () => { const grid = D.map((dinner) => ({ breakfast: 'eggs_toast', lunch: null, dinner })); return { activeWeek: MON, monFirst: true, tab: 'plan', tubs: {}, weeks: { [MON]: { grid, portions: {}, cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [] } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [] } }; };
const TUESDAY = { at: '2026-12-29T12:00' }, cell = (d) => `({ dataset: { day: '${d}', slot: 'dinner' }, classList: { contains: () => false, add() {}, remove() {} }, removeEventListener() {}, addEventListener() {}, setPointerCapture() {}, closest() { return this; }, cloneNode() { return { classList: this.classList, style: {}, remove() {} }; } })`;
const HOW = {
  tap: (app, a, b) => app.run(`picked = { d: ${a}, s: 'dinner' }; dropPicked(${cell(b)})`),
  drag: (app, a, b) => app.run(`document.elementFromPoint = () => ${cell(b)}; onDragStart({ target: ${cell(a)}, button: 0, clientX: 0, clientY: 0, pointerType: 'mouse' }); onDragMove({ clientX: 90, clientY: 90, preventDefault() {} }); onDragEnd({ clientX: 90, clientY: 90, type: 'pointerup' })`),
};

for (const [how, move] of Object.entries(HOW)) test(`${how}: nothing moves onto or off a day that has gone, and the days to come still swap`, async () => {
  const app = await openApp({ ...TUESDAY, state: saved() }), w = app.week(), was = copy(w.grid);
  move(app, 1, 0); assert.deepEqual(w.grid, was, 'Tuesday onto Monday'); if (how === 'tap') assert.match(app.hint(), /has gone/);
  if (how === 'drag') { move(app, 0, 2); assert.deepEqual(w.grid, was, 'Monday onto Wednesday'); }
  move(app, 1, 3); assert.equal(w.grid[1].dinner, 'fajitas'); assert.equal(w.grid[3].dinner, 'chilli');
});
