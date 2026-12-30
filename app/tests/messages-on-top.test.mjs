// A short message ("No subscription found for this Apple ID.") has to be drawn above whatever screen is open, or a failed payment says nothing at all.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '');
const level = {}; for (const [, names, body] of read('styles.css').matchAll(/([^{}]+)\{([^{}]*)\}/g)) { const z = body.match(/(?:^|;)\s*z-index:\s*(-?\d+)/); if (z) for (const n of names.split(',')) level[n.trim()] = +z[1]; } // the last rule for a name wins, as in a browser
const screens = [...read('index.html').matchAll(/<div id="(\w+)"[^>]* hidden/g)].map((m) => `#${m[1]}`);

test('a message is drawn above the paywall and every other screen that covers the app', () => {
  assert.ok(['#paywall', '#gate', '#sheet', '#cookmode', '#planview', '#intro'].every((s) => screens.includes(s) && level[s]), 'the screens were found');
  assert.deepEqual(screens.filter((s) => level[s] >= level['#hint']), []);
});
test('and above the sheet that January sign-up lifts over the door', () => { assert.ok(level['body.joining #hint'] > level['body.joining #sheet']); assert.ok(level['body.joining #hint'] > level['#gate']); });
