// "Make this one fresh on the day" belongs to the meal, so it goes with the meal when it is moved, by tapping or by dragging.
// The code lives in app.js, run here with a stand-in page (helpers/app-in-node.mjs), so the finger is a stand-in too; the drag was also done in a real browser.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const MON = '2026-12-28', D = ['tuna_pasta', 'chilli', 'bolognese', 'fajitas', null, 'red_curry', 'chilli'];
const saved = (fresh) => ({ activeWeek: MON, monFirst: true, tab: 'plan', tubs: {}, weeks: { [MON]: { grid: D.map((dinner) => ({ breakfast: 'eggs_toast', lunch: null, dinner })), portions: {}, cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh, snacks: {}, overflow: [] } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [] } });
const cell = (d) => `({ dataset: { day: '${d}', slot: 'dinner' }, classList: { contains: () => false, add() {}, remove() {} }, removeEventListener() {}, addEventListener() {}, setPointerCapture() {}, closest() { return this; }, cloneNode() { return { classList: this.classList, style: {}, remove() {} }; } })`;
const HOW = {
  tap: (app, a, b) => app.run(`picked = { d: ${a}, s: 'dinner' }; dropPicked(${cell(b)})`),
  drag: (app, a, b) => app.run(`document.elementFromPoint = () => ${cell(b)}; onDragStart({ target: ${cell(a)}, button: 0, clientX: 0, clientY: 0, pointerType: 'mouse' }); onDragMove({ clientX: 90, clientY: 90, preventDefault() {} }); onDragEnd({ clientX: 90, clientY: 90, type: 'pointerup' })`),
};

for (const [how, move] of Object.entries(HOW)) test(`${how}: the fresh tick moves with its meal`, async () => {
  const go = async (fresh, a, b) => { const app = await openApp({ at: `${MON}T12:00`, state: saved(fresh) }); move(app, a, b); return app.week(); };
  let w = await go({ '1-dinner': true }, 1, 3); assert.equal(w.grid[3].dinner, 'chilli'); assert.deepEqual(w.fresh, { '3-dinner': true }, 'onto another meal');
  w = await go({ '3-dinner': true }, 1, 3); assert.deepEqual(w.fresh, { '1-dinner': true }, 'the other meal takes its own along');
  w = await go({ '1-dinner': true, '3-dinner': true, '5-dinner': true }, 1, 3); assert.deepEqual(w.fresh, { '1-dinner': true, '3-dinner': true, '5-dinner': true }, 'both fresh, and one that did not move');
  w = await go({ '1-dinner': true }, 1, 4); assert.equal(w.grid[4].dinner, 'chilli'); assert.deepEqual(w.fresh, { '4-dinner': true }, 'onto an empty slot');
});
