// A creator's link: the server says "14 days, Sam's code" a moment after the welcome screen is drawn. The real app.js, with that answer held back.
import test from 'node:test'; import assert from 'node:assert/strict'; import { openApp } from './helpers/app-in-node.mjs';
async function visit(answer) {
  let say; const app = await openApp({ at: '2026-12-30T12:00', swap: { cloud: { enabled: true, user: null, status: 'signed-out' }, attribution: () => ({ code: 'SAMFIT' }), codeKind: () => new Promise((ok, no) => { say = () => (answer instanceof Error ? no(answer) : ok(answer)); }) } });
  return { app, words: () => app.page.intro.innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), arrive: async () => { say(); await new Promise((r) => setTimeout(r, 5)); } };
}
const SAM = { kind: 'creator', name: 'Sam' };
test('the welcome screen says whose code it is and 14 days as soon as the answer is there', async () => { const v = await visit(SAM); assert.match(v.words(), /Free for 7 days/); await v.arrive(); assert.match(v.words(), /Sam’s code · Free for 14 days/); });
test('so does the last step of the set-up', async () => { const v = await visit(SAM); v.app.run('introStep(LAST_STEP)'); assert.match(v.words(), /first week is free/); await v.arrive(); assert.match(v.words(), /first 14 days are free/); });
test('a step with something to fill in is left alone, and so is a friend’s code', async () => {
  const v = await visit(SAM); v.app.run('introStep(2)'); v.app.page.intro.innerHTML += '<!-- typed -->'; await v.arrive(); assert.match(v.app.page.intro.innerHTML, /typed/); v.app.run('introStep(0)'); assert.match(v.words(), /Free for 14 days/);
  for (const other of [{ kind: 'mate' }, null, new Error('no signal')]) { const f = await visit(other); await f.arrive(); assert.match(f.words(), /Free for 7 days/); }
});
