// Holding a meal in the lowest row you can see, and dragging it. The real drag functions; the page is a view from 60 to 560 that counts how far it was scrolled.
import test from 'node:test'; import assert from 'node:assert/strict'; import { openApp } from './helpers/app-in-node.mjs';
async function hold(y) {
  let frames = []; const app = await openApp({ at: '2026-12-30T12:00', swap: { requestAnimationFrame: (f) => frames.push(f) } }), v = app.page.view; v.getBoundingClientRect = () => ({ top: 60, bottom: 560 }); v.scrollTop = 200;
  const drag = app.run('drag'), still = () => { for (let i = 0; i < 10; i++) { const now = frames; frames = []; now.forEach((f) => f()); } }; Object.assign(drag, { src: v, active: true, x: 100, y, lx: 100, ly: y }); app.run('startGhost')({ clientX: 100, clientY: y }); still();
  return { scrolled: () => v.scrollTop - 200, to: (y2) => { drag.ly = y2; app.run('moveGhost')(100, y2); still(); } };
}
test('a meal held still in the lowest or the highest row does not scroll the page', async () => { for (const y of [530, 80]) { const h = await hold(y); assert.equal(h.scrolled(), 0, `held at ${y}`); h.to(y + 4); h.to(y - 4); assert.equal(h.scrolled(), 0, 'a finger is never quite still'); } });
test('dragging it up to another day does not scroll down on the way', async () => { const h = await hold(540); for (const y of [530, 515, 500, 480, 400, 300]) h.to(y); assert.equal(h.scrolled(), 0); });
test('going on towards the edge, or coming to it from the middle, scrolls as before', async () => {
  const on = await hold(530); on.to(545); assert.ok(on.scrolled() > 0); const up = await hold(100); up.to(80); assert.ok(up.scrolled() < 0);
  const mid = await hold(300); mid.to(520); assert.ok(mid.scrolled() > 0); const back = await hold(530); back.to(300); back.to(525); assert.ok(back.scrolled() > 0);
});
