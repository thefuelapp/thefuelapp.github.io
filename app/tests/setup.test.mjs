// The set-up questions. introStep() lives in app.js, which needs a browser, so the real function is cut out of the file and run with stand-ins for everything it reads.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8').match(/\nfunction introStep\(n\) \{[\s\S]*?\n\}\n/)[0];
const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? undefined : any), apply: () => any }); // reads, calls and prints as nothing
function setup() {
  const intro = { scrollTop: 0, hidden: true, innerHTML: '', querySelectorAll: () => [], querySelector: () => null }, mine = { INTRO: { step: 1, goal: null }, AVOID: {}, Object, document: { getElementById: (id) => (id === 'intro' ? intro : null) } };
  const scope = new Proxy(mine, { has: () => true, get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : any) });
  return { intro, step: new Function('scope', `with (scope) { ${src}; return introStep; }`)(scope) };
}
test('every set-up step opens at its top, and ticking something on a step leaves the page where it is', () => {
  const { intro, step } = setup(); step(0);
  for (const n of [1, 2, 3, 4, 5, 6, 7, 6]) { intro.scrollTop = 180; step(n); assert.equal(intro.scrollTop, 0, `step ${n}`); }
  intro.scrollTop = 120; step(6); assert.equal(intro.scrollTop, 120, 'the same step drawn again');
});
